// Uses the real app on an emulator, with made-up statements only.
// Usage: node android/tests/app.mjs build/Kooshi-debug.apk build/Kooshi-release.apk folder-for-screenshots
import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';

const [apk, release, shots] = process.argv.slice(2);
const APP = 'io.github.arashdma.kooshi';
const PORT = 9333;
mkdirSync(shots, { recursive: true });

/** An emulator that hangs does not answer at all, hence the time limit. */
const LIMITS = { maxBuffer: 64 * 1024 * 1024, timeout: 120_000 };
const adb = (...args) => execFileSync('adb', args, { encoding: 'utf8', ...LIMITS }).trim();
const shell = (command) => adb('shell', command);
const wait = (ms) => new Promise((done) => setTimeout(done, ms));
async function until(what, check, seconds = 30) {
  const end = Date.now() + seconds * 1000;
  let reason = '';
  for (;;) {
    const value = await Promise.resolve()
      .then(check)
      .catch((error) => void (reason = ` (${error.message})`));
    if (value) return value;
    if (Date.now() > end) throw new Error(`Timed out: ${what}${reason}`);
    await wait(300);
  }
}
const screen = (name) =>
  writeFileSync(
    `${shots}/${name}.png`,
    execFileSync('adb', ['exec-out', 'screencap', '-p'], LIMITS),
  );
const saved = () => JSON.parse(shell(`run-as ${APP} cat files/state.json`));
function check(what, value, expected = true) {
  const [a, b] = [JSON.stringify(value), JSON.stringify(expected)];
  if (a !== b) throw new Error(`${what}: got ${a}, expected ${b}`);
}

const problems = [];
/** Answers to requests of the page. The shell itself answers with 403; anything else came from outside. */
const responses = [];
const fromOutside = () =>
  responses
    .filter(
      (r) =>
        /^(http|ws)/.test(r.url) &&
        (r.status !== 403 || r.statusText !== 'Offline' || r.remoteIPAddress),
    )
    .map((r) => `${r.url} ${r.status} ${r.remoteIPAddress ?? ''}`);
let page;
/** The connection to an emulator drops now and then. The page itself must still be the same one. */
async function reconnect() {
  const before = page.target;
  await connect(before);
}
/** Connects to the page through the debugging socket, which only a test build opens. */
async function connect(expected) {
  for (let tries = 1; ; tries++) {
    const target = await findPage();
    if (expected && target.id !== expected) throw new Error('the page had ended by itself');
    try {
      return await talkTo(target);
    } catch (error) {
      if (error.message !== GONE || tries === 5) throw error;
      console.log('The connection was lost, so it is made again.');
      expected = target.id;
    }
  }
}
const GONE = 'the page is gone';
async function findPage() {
  const pid = await until('the app runs', () => shell(`pidof ${APP}`));
  return until('the page opens', async () => {
    adb('forward', `tcp:${PORT}`, `localabstract:webview_devtools_remote_${pid}`);
    const targets = await (await fetch(`http://127.0.0.1:${PORT}/json`)).json();
    return targets.find((t) => t.url.includes('index.html'));
  });
}
async function talkTo(target) {
  const socket = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise(
    (done, fail) => ((socket.onopen = done), (socket.onerror = () => fail(new Error(GONE)))),
  );
  const waiting = new Map();
  let id = 0;
  socket.onmessage = ({ data }) => {
    const message = JSON.parse(data);
    if (message.id) waiting.get(message.id)?.(message);
    if (message.method === 'Network.responseReceived') responses.push(message.params.response);
    if (message.method === 'Runtime.exceptionThrown')
      problems.push(message.params.exceptionDetails.exception?.description);
  };
  const send = (method, params = {}) =>
    new Promise((done, fail) => {
      if (socket.readyState !== WebSocket.OPEN) return fail(new Error(GONE));
      waiting.set(++id, (m) => (m.error ? fail(new Error(m.error.message)) : done(m.result)));
      socket.send(JSON.stringify({ id, method, params }));
    });
  // A page that goes away answers nothing more, so say so instead of waiting for ever.
  socket.onclose = () => {
    for (const answer of waiting.values()) answer({ error: { message: GONE } });
    waiting.clear();
  };
  const run = async (expression) => {
    const answer = await send('Runtime.evaluate', {
      expression,
      awaitPromise: true,
      returnByValue: true,
    });
    if (answer.exceptionDetails) throw new Error(answer.exceptionDetails.exception?.description);
    return answer.result.value;
  };
  await send('Runtime.enable');
  await until('React has drawn', () => {
    if (socket.readyState !== WebSocket.OPEN) return 'lost';
    return run('!!document.querySelector("#root")?.children.length');
  });
  if (socket.readyState !== WebSocket.OPEN) throw new Error(GONE);
  page = {
    target: target.id,
    isLost: () => socket.readyState !== WebSocket.OPEN,
    send,
    run,
    text: () => ask('document.body.innerText'),
  };
}
const start = async () => {
  shell(`am start -n ${APP}/.MainActivity`);
  await connect();
};
/** Files that came over the cable show up in Android's own lists only after this. */
const findNewFiles = () =>
  shell(
    'content call --uri content://media --method scan_volume --arg external_primary >/dev/null 2>&1 || true',
  );
const stop = () => shell(`am force-stop ${APP}`);
/** Asks the page, over a new connection if the old one was lost. */
const ask = async (expression) => {
  if (page.isLost()) await reconnect();
  return page.run(expression);
};
const give = (name, file) =>
  ask(
    `window.openKooshiBytes(${JSON.stringify(name)}, '${readFileSync(file).toString('base64')}')`,
  );
/** The home screen of a slow emulator hangs, and Android says so on top of every app. */
async function closeForeignMessages() {
  const hung = shell('dumpsys window windows').match(/Application Not Responding: ([\w.]+)/)?.[1];
  if (!hung) return;
  if (hung === APP) throw new Error('Kooshi does not respond');
  console.log(`${hung} does not respond, so its message is closed.`);
  await tap('Close app');
  await wait(1500);
}
const FIELD = 'the first field';
/** Taps what the system shows, which is outside our page. */
async function tap(label, holdFor = 0) {
  const [x1, y1, x2, y2] = await until(
    `«${label}» on the screen`,
    async () => {
      if (label !== 'Close app') await closeForeignMessages();
      shell('uiautomator dump /sdcard/ui.xml');
      const node = shell('cat /sdcard/ui.xml')
        .split('<node')
        .find((n) =>
          label === FIELD
            ? n.includes('class="android.widget.EditText"')
            : n.includes(`text="${label}"`) || n.includes(`content-desc="${label}"`),
        );
      return node
        ?.match(/bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"/)
        ?.slice(1)
        .map(Number);
      // The first window of the system is slow on an emulator.
    },
    90,
  );
  const point = `${(x1 + x2) >> 1} ${(y1 + y2) >> 1}`;
  shell(holdFor ? `input swipe ${point} ${point} ${holdFor}` : `input tap ${point}`);
}
const click = (text) =>
  until(`button «${text}»`, () =>
    ask(`(() => {
      const found = [...document.querySelectorAll('button')].find((b) => b.offsetParent && !b.disabled && b.innerText.includes(${JSON.stringify(text)}));
      found?.click();
      return !!found;
    })()`),
  );
const SCREENS = {
  income: 'از کجا؟',
  identify: 'چی بود؟',
  transactions: 'تراکنش‌ها',
  settings: 'تنظیمات',
};
const go = (label) =>
  ask(
    `[...document.querySelectorAll('aside button')].find((b) => b.offsetParent && (b.innerText.includes('${label}') || b.ariaLabel === '${label}')).click()`,
  );
const hasReport = () => ask(`!!document.querySelector('aside nav')`);

const DONUT = `(() => {
  const donut = document.querySelector('main circle[stroke-dasharray]').closest('svg').getBoundingClientRect();
  return [donut.width, donut.height, donut.top - document.querySelector('main ul').getBoundingClientRect().top];
})()`;

const tests = {
  async 'asks for no permission'() {
    const asked = shell(`dumpsys package ${APP}`).match(/requested permissions:\s*\n\s+(\S+)/);
    check('permissions', asked?.[1].startsWith('android.permission') ?? false, false);
  },
  async 'opens in Persian'() {
    await start();
    await wait(1500);
    screen('1-first-open');
    check('direction', await ask('document.dir'), 'rtl');
    check('no sideways scrolling', await ask('document.documentElement.scrollWidth <= innerWidth'));
  },
  async 'opens a statement through the file picker of Android'() {
    adb('push', 'windows/tests/sample.pdf', '/sdcard/Download/sample.pdf');
    findNewFiles();
    await click('آره');
    await wait(3000);
    await click('رد کن');
    await wait(1000);
    const box = await ask(
      `(() => { const b = [...document.querySelectorAll('button')].find((b) => b.innerText.includes('PDF')).getBoundingClientRect(); return [b.x + b.width / 2, b.y + b.height / 2, devicePixelRatio] })()`,
    );
    const top = Number(
      shell('dumpsys window displays').match(/statusBars[^\n]*frame=\[0,0\]\[\d+,(\d+)\]/)?.[1] ??
        0,
    );
    await closeForeignMessages();
    shell(`input tap ${Math.round(box[0] * box[2])} ${Math.round(box[1] * box[2]) + top}`);
    await wait(3000);
    screen('2-picker');
    await tap('sample.pdf');
    await until('the report', hasReport);
    check('Mellat from the PDF', saved().transactions.filter((t) => t.bank === 'ملت').length, 5);
  },
  async 'reads Excel files that another app shares'() {
    await give('melli.xlsx', 'tests/fixtures/melli.xlsx');
    await give('melli.xls', 'tests/fixtures/melli.xls');
    await until('Melli', () => saved().transactions.some((t) => t.bank === 'ملی'));
    await wait(1500);
    check('once, not twice', saved().transactions.filter((t) => t.bank === 'ملی').length, 3);
    screen('3-report');
  },
  async 'shows every screen'() {
    for (const [name, label] of Object.entries(SCREENS)) {
      await go(label);
      await wait(2000);
      check(
        `${name} has something on it`,
        (await ask(`document.querySelector('main').innerText`)).length > 60,
      );
      screen(`4-${name}`);
      check(`${name} fits`, await ask('document.documentElement.scrollWidth <= innerWidth'));
    }
    check('it is called a phone', (await page.text()).includes('گوشی جدید'));
  },
  async 'brings the number keyboard, and takes what it types'() {
    const NUMBER = 2;
    const value = () => ask(`document.querySelector('dialog input, [role=dialog] input').value`);
    // The emulator thinks it has a keyboard of its own.
    shell('settings put secure show_ime_with_hard_keyboard 1');
    await go(SCREENS.transactions);
    await click('خرج نقدی');
    await wait(1000);
    await tap(FIELD);
    await wait(2000);
    screen('4-number-keyboard');
    // Android lists fields of other apps too, from before.
    const state = shell('dumpsys input_method');
    const lines = state.split('\n').filter((l) => /inputType=|mInputShown|packageName=/.test(l));
    const kinds = [...state.matchAll(/inputType=(?:0x)?([0-9a-f]+)/g)].map((m) =>
      parseInt(m[1], 16),
    );
    if (!kinds.some((kind) => (kind & 15) === NUMBER))
      throw new Error(`Not the number keyboard: ${lines.map((l) => l.trim()).join(' | ')}`);
    shell('input text 1500000');
    await until('Persian digits', async () => (await value()) === '۱٬۵۰۰٬۰۰۰');
    screen('4-number-typed');
    await click('بی‌خیال');
    await wait(1000);
    await go(SCREENS.settings);
  },
  async 'the back button goes to the report, then leaves'() {
    shell('input keyevent BACK');
    await until('the report', () =>
      ask(`document.querySelector('nav [aria-current]').innerText.includes('کجا رفت')`),
    );
    shell('input keyevent BACK');
    await until(
      'the home screen',
      () => !shell('dumpsys activity activities | grep -m1 ResumedActivity').includes(APP),
    );
    await start();
  },
  async 'saves a backup where the user says'() {
    await go('تنظیمات');
    await click('ذخیره کن');
    await wait(3000);
    screen('5-save');
    await tap('SAVE').catch(() => tap('Save'));
    const file = await until('the backup', () =>
      shell('ls /sdcard/Download/*.kooshi /sdcard/Documents/*.kooshi 2>/dev/null || true')
        .split('\n')
        .find((f) => f.endsWith('.kooshi')),
    );
    const kept = await until(
      'the backup is complete',
      () => JSON.parse(shell(`cat ${file}`)).transactions,
    );
    check('same transactions', kept, saved().transactions);
    await until('Kooshi remembers the backup', () => saved().backup.count > 0);
  },
  async 'cannot reach the network, even without the page’s own policy'() {
    check('this computer is online', (await fetch('https://example.com')).ok);
    // Android tried the internet itself, and marks a connection that works.
    await until('the phone is online', () => shell('dumpsys connectivity').includes('VALIDATED'));
    await page.send('Network.enable');
    await page.send('Page.setBypassCSP', { enabled: true });
    // The policy is read when a page opens, so open it once more without.
    await page.send('Page.navigate', { url: 'file:///android_asset/index.html?without-policy' });
    await wait(2500);
    check('the page is open', await hasReport());
    const got = await ask(`(async () => {
      let refused = 0
      addEventListener('securitypolicyviolation', () => refused++)
      const tryTo = (make) => new Promise((done) => { make(() => done(true), () => done(false)); setTimeout(done, 6000, false) })
      return {
        fetch: await tryTo((yes, no) => fetch('https://example.com', { mode: 'no-cors' }).then((r) => (r.ok ? yes() : no()), no)),
        address: await tryTo((yes, no) => fetch('https://1.1.1.1', { mode: 'no-cors' }).then(yes, no)),
        image: await tryTo((yes, no) => { const i = new Image(); i.onload = yes; i.onerror = no; i.src = 'https://www.google.com/favicon.ico' }),
        socket: await tryTo((yes, no) => { const s = new WebSocket('wss://echo.websocket.org'); s.onopen = yes; s.onerror = no }),
        refusedByPolicy: refused,
      }
    })()`);
    check('image and socket', [got.image, got.socket], [false, false]);
    check('refused by the page itself', got.refusedByPolicy, 0);
    check('answers from outside', fromOutside(), []);
    check(
      'allowed to use the network',
      /android\.permission\.INTERNET/.test(shell(`dumpsys package ${APP}`)),
      false,
    );
  },
  async 'keeps everything after being stopped'() {
    const before = saved();
    stop();
    await start();
    await until('the report', hasReport);
    check('same data', saved().transactions, before.transactions);
    const copies = shell(`run-as ${APP} ls files`)
      .split('\n')
      .filter((n) => /^state-20\d\d-\d\d-\d\d\.json$/.test(n));
    check('a copy for today', copies.length, 1);
  },
  async 'opens a file that another app hands over'() {
    adb('push', 'windows/tests/sample.pdf', '/sdcard/Download/shared.pdf');
    findNewFiles();
    const row = await until('Android knows the file', () =>
      shell(
        `content query --uri content://media/external/downloads --projection _id:_display_name | grep shared.pdf || true`,
      ).match(/_id=(\d+)/),
    );
    await go('تنظیمات');
    shell(
      `am start -W -a android.intent.action.VIEW -t application/pdf -d content://media/external/downloads/${row[1]} --grant-read-uri-permission -n ${APP}/.MainActivity`,
    );
    await until('it was read, and nothing was new', async () =>
      (await page.text()).includes('۵ تکراری'),
    );
    screen('5-shared');
  },
  /** The way most people will do it: Files, a long press, Share, Kooshi. */
  async 'takes statements from the share menu, also the very first time'() {
    stop();
    shell(`pm clear ${APP}`);
    shell('rm -f /sdcard/Download/*');
    adb('push', 'windows/tests/sample.pdf', '/sdcard/Download/mellat.pdf');
    adb('push', 'tests/fixtures/melli.xlsx', '/sdcard/Download/melli.xlsx');
    findNewFiles();
    await wait(2000);
    shell(
      'am force-stop com.android.documentsui; am start -a android.intent.action.VIEW_DOWNLOADS',
    );
    await wait(4000);
    await tap('mellat.pdf', 1500);
    await tap('melli.xlsx');
    await wait(1000);
    screen('6-files');
    await tap('Share');
    await wait(4000);
    screen('6-share-menu');
    await tap('کوشی');
    await connect();
    await until('the report', hasReport);
    await until('both files', () => saved().transactions.length === 8);
    await wait(1500);
    screen('6-shared-both');
    check('Mellat', saved().transactions.filter((t) => t.bank === 'ملت').length, 5);
    check('Melli', saved().transactions.filter((t) => t.bank === 'ملی').length, 3);
  },
  async 'looks right with a month full of spending'() {
    stop();
    shell(`pm clear ${APP}`);
    await start();
    await click('آره');
    await wait(3000);
    screen('7-question');
    await click('رد کن');
    await click('فعلاً با نمونه');
    await until('the report', hasReport);
    const drawn = await ask(`(async () => {
      const start = performance.now();
      for (let i = 0; i < 3; i++) await new Promise(requestAnimationFrame);
      return Math.round(performance.now() - start);
    })()`);
    console.log(`three frames of the report took ${drawn} ms`);
    await wait(4000);
    screen('7-report');
    const [width, height, top] = await ask(DONUT);
    check('the donut is round', Math.abs(width - height) < 1);
    check('the donut comes before the list', top < 0);
    await ask('scrollTo(0, 620)');
    await wait(1000);
    screen('7-report-below');
    await click('چقدرش از قبل رفته');
    await wait(1500);
    screen('7-ahead');
    for (const [name, label] of Object.entries(SCREENS)) {
      await go(label);
      await wait(1500);
      screen(`7-${name}`);
    }
  },
  async 'opens only for the owner of the phone, once that is turned on'() {
    const isInFront = () =>
      shell('dumpsys activity activities | grep -m1 ResumedActivity').includes(APP);
    /** A slow emulator shows the question late, and loses what is typed before that. */
    const code = async () => {
      await until('the phone asks for its code', () => !isInFront());
      for (let tries = 0; tries < 4 && !isInFront(); tries++) {
        await wait(2500);
        shell('input text 1234');
        shell('input keyevent ENTER');
        await until('Kooshi is back', isInFront, 10).catch(() => {});
      }
      check('the phone takes its code', isInFront());
      await wait(1000);
    };
    shell('locksettings clear --old 1234 >/dev/null 2>&1 || true');
    await go('تنظیمات');
    await click('روشنش کن');
    await tap('باشه');
    check('not without a code on the phone itself', await ask('KooshiAndroid.isLocked()'), false);
    shell('locksettings set-pin 1234');
    await click('روشنش کن');
    await code();
    await until('the lock is on', () => ask('KooshiAndroid.isLocked()'));
    await until('the page knows', async () => (await page.text()).includes('خاموشش کن'));
    screen('8-lock-on');
    stop();
    shell(`am start -n ${APP}/.MainActivity`);
    // The cover is there from the first moment; the question of the phone comes when it can.
    await until('the phone asks before Kooshi opens', () => !isInFront(), 30);
    await wait(1500);
    screen('8-lock-asks');
    shell('input keyevent BACK');
    await wait(2000);
    shell('input keyevent BACK');
    await wait(2000);
    if (!isInFront()) shell(`am start -n ${APP}/.MainActivity`);
    await wait(2000);
    if (!isInFront()) shell('input keyevent BACK');
    await wait(1500);
    screen('8-lock-closed');
    if (isInFront()) await tap('باز کن');
    await code();
    await connect();
    await until('the report', hasReport);
    check('open', isInFront());
    screen('8-lock-open');
    await go('تنظیمات');
    await click('خاموشش کن');
    await code();
    await until('the lock is off', async () => !(await ask('KooshiAndroid.isLocked()')));
    shell('locksettings clear --old 1234');
  },
  async 'survives turning, big text and the end of its web process'() {
    shell(
      'settings put system accelerometer_rotation 0; settings put system user_rotation 1; settings put system font_scale 1.3',
    );
    await wait(3000);
    screen('6-sideways');
    check('still there', await hasReport());
    shell('settings put system user_rotation 0; settings put system font_scale 1.0');
    await page.send('Page.enable');
    page.send('Page.crash').catch(() => {});
    await wait(4000);
    await connect();
    await until('the report', hasReport);
  },
};

console.log(shell('dumpsys webviewupdate | grep -m1 "Current WebView package"'));
/** Android closes the window a little later, and would take a newly installed Kooshi with it. */
async function remove() {
  shell(`am force-stop ${APP}; input keyevent HOME; pm uninstall ${APP} >/dev/null 2>&1 || true`);
  await wait(5000);
}
// Nothing may be left of an earlier try. The log stays, so a crash is never forgotten.
await remove();
shell(`rm -f /sdcard/Download/*.kooshi /sdcard/Documents/*.kooshi`);
adb('install', apk);
shell('logcat -G 16M');
const log = (pattern, last) =>
  adb('logcat', '-d', '-b', 'all')
    .split('\n')
    .filter((line) => pattern.test(line))
    .slice(-last)
    .join('\n');
/** How Android ended the app or the process of its page, whatever the reason. */
const ends = () =>
  log(
    /(am_crash|am_anr|am_kill|am_proc_died|Process: |ANR in |Killing |has died).*(kooshi|webview)|Fatal signal|F DEBUG|aw_browser_terminator|Renderer process/i,
    40,
  );
const brokenByUs = () => log(/(am_crash|am_anr|Process: |ANR in ).*arashdma\.kooshi/, 20);
let failed = 0;
for (const [name, test] of Object.entries(tests)) {
  try {
    if (page?.isLost()) await reconnect();
    await closeForeignMessages();
    await test();
    if (problems.length) throw new Error(`errors on the page: ${problems.splice(0).join(' | ')}`);
    console.log('PASS', name);
  } catch (error) {
    failed++;
    problems.length = 0;
    console.log('FAIL', name, '\n    ', error.message);
    screen(`failed-${failed}`);
    console.log(ends());
    if (!page) break;
    // Do not let a window that stayed open spoil the next test.
    stop();
    shell('am force-stop com.google.android.documentsui; am force-stop com.android.documentsui');
    await start();
  }
}
// What people get: not open to debugging, so it is looked at from outside.
await remove();
adb('install', release);
const timesShown = () =>
  log(/Displayed io\.github\.arashdma\.kooshi/, 1000)
    .split('\n')
    .filter(Boolean).length;
const shownBefore = timesShown();
shell(`am start -n ${APP}/.MainActivity`);
// Android writes this once the first picture of an app is on the screen.
const isShown = await until(
  'the signed app is on the screen',
  () => timesShown() > shownBefore,
  60,
).catch((error) => void console.log(error.message));
await wait(4000);
screen('8-release');
const isOpen = shell('dumpsys activity activities | grep -m1 ResumedActivity').includes(APP);
let canLookInside = true;
try {
  shell(`run-as ${APP} ls`);
} catch {
  canLookInside = false;
}
console.log(
  isShown && isOpen && !canLookInside ? 'PASS' : 'FAIL',
  'the signed app opens, and is closed to others',
);
if (!isShown || !isOpen || canLookInside) failed++;

const broken = brokenByUs();
console.log(broken.length ? 'FAIL' : 'PASS', 'never crashes or hangs', broken);
if (broken.length) failed++;

if (failed) console.log(log(/kooshi|AndroidRuntime|chromium|ActivityTaskManager/i, 60));
console.log(failed ? `${failed} failed` : 'All passed');
process.exit(failed ? 1 : 0);
