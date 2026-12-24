// Uses the real app on an emulator, with made-up statements only.
// Usage: node android/tests/app.mjs build/Kooshi-debug.apk build/Kooshi-release.apk folder-for-screenshots
import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';

const [apk, release, shots] = process.argv.slice(2);
const APP = 'io.github.arashdma.kooshi';
const PORT = 9333;
mkdirSync(shots, { recursive: true });

const adb = (...args) =>
  execFileSync('adb', args, { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 }).trim();
const shell = (command) => adb('shell', command);
const wait = (ms) => new Promise((done) => setTimeout(done, ms));
async function until(what, check, seconds = 30) {
  const end = Date.now() + seconds * 1000;
  for (;;) {
    const value = await Promise.resolve()
      .then(check)
      .catch(() => undefined);
    if (value) return value;
    if (Date.now() > end) throw new Error(`Timed out: ${what}`);
    await wait(300);
  }
}
const screen = (name) =>
  writeFileSync(
    `${shots}/${name}.png`,
    execFileSync('adb', ['exec-out', 'screencap', '-p'], { maxBuffer: 64 * 1024 * 1024 }),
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
/** Connects to the page through the debugging socket, which only a test build opens. */
async function connect() {
  const pid = await until('the app runs', () => shell(`pidof ${APP}`));
  const target = await until('the page opens', async () => {
    adb('forward', `tcp:${PORT}`, `localabstract:webview_devtools_remote_${pid}`);
    const targets = await (await fetch(`http://127.0.0.1:${PORT}/json`)).json();
    return targets.find((t) => t.url.includes('index.html'));
  });
  const socket = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((done, fail) => ((socket.onopen = done), (socket.onerror = fail)));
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
    new Promise((done) => {
      waiting.set(++id, (m) => done(m.result));
      socket.send(JSON.stringify({ id, method, params }));
    });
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
  await until('React has drawn', () => run('!!document.querySelector("#root")?.children.length'));
  page = { send, run, text: () => run('document.body.innerText') };
}
const start = async () => {
  shell(`am start -W -n ${APP}/.MainActivity`);
  await connect();
};
const stop = () => shell(`am force-stop ${APP}`);
const give = (name, file) =>
  page.run(
    `window.openKooshiBytes(${JSON.stringify(name)}, '${readFileSync(file).toString('base64')}')`,
  );
/** Taps what the system shows, which is outside our page. */
async function tap(label) {
  const [x1, y1, x2, y2] = await until(
    `«${label}» on the screen`,
    () => {
      shell('uiautomator dump /sdcard/ui.xml');
      const node = shell('cat /sdcard/ui.xml')
        .split('<node')
        .find((n) => n.includes(`text="${label}"`) || n.includes(`content-desc="${label}"`));
      return node
        ?.match(/bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"/)
        ?.slice(1)
        .map(Number);
      // The first window of the system is slow on an emulator.
    },
    90,
  );
  shell(`input tap ${(x1 + x2) >> 1} ${(y1 + y2) >> 1}`);
}
const click = (text) =>
  until(`button «${text}»`, () =>
    page.run(`(() => {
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
  page.run(
    `[...document.querySelectorAll('aside button')].find((b) => b.offsetParent && (b.innerText.includes('${label}') || b.ariaLabel === '${label}')).click()`,
  );
const hasReport = () => page.run(`!!document.querySelector('aside nav')`);

const tests = {
  async 'asks for no permission'() {
    const asked = shell(`dumpsys package ${APP}`).match(/requested permissions:\s*\n\s+(\S+)/);
    check('permissions', asked?.[1].startsWith('android.permission') ?? false, false);
  },
  async 'opens in Persian'() {
    await start();
    await wait(1500);
    screen('1-first-open');
    check('direction', await page.run('document.dir'), 'rtl');
    check(
      'no sideways scrolling',
      await page.run('document.documentElement.scrollWidth <= innerWidth'),
    );
  },
  async 'opens a statement through the file picker of Android'() {
    adb('push', 'windows/tests/sample.pdf', '/sdcard/Download/sample.pdf');
    await click('آره');
    await wait(3000);
    await click('رد کن');
    await wait(1000);
    const box = await page.run(
      `(() => { const b = [...document.querySelectorAll('button')].find((b) => b.innerText.includes('PDF')).getBoundingClientRect(); return [b.x + b.width / 2, b.y + b.height / 2, devicePixelRatio] })()`,
    );
    const top = Number(
      shell('dumpsys window displays').match(/statusBars[^\n]*frame=\[0,0\]\[\d+,(\d+)\]/)?.[1] ??
        0,
    );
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
        (await page.run(`document.querySelector('main').innerText`)).length > 60,
      );
      screen(`4-${name}`);
      check(`${name} fits`, await page.run('document.documentElement.scrollWidth <= innerWidth'));
    }
    check('it is called a phone', (await page.text()).includes('گوشی جدید'));
  },
  async 'the back button goes to the report, then leaves'() {
    shell('input keyevent BACK');
    await until('the report', () =>
      page.run(`document.querySelector('nav [aria-current]').innerText.includes('کجا رفت')`),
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
    const got = await page.run(`(async () => {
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
    shell(
      'content call --uri content://media --method scan_volume --arg external_primary >/dev/null 2>&1 || true',
    );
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
  async 'survives turning, big text and the end of its web process'() {
    shell(
      'settings put system accelerometer_rotation 0; settings put system user_rotation 1; settings put system font_scale 1.3',
    );
    await wait(3000);
    screen('6-sideways');
    check('still there', await hasReport());
    shell('settings put system user_rotation 0; settings put system font_scale 1.0');
    await page.send('Page.enable');
    void page.send('Page.crash');
    await wait(4000);
    await connect();
    await until('the report', hasReport);
  },
};

console.log(shell('dumpsys package com.google.android.webview | grep -m1 versionName'));
adb('install', '-r', apk);
let failed = 0;
for (const [name, test] of Object.entries(tests)) {
  try {
    await test();
    if (problems.length) throw new Error(`errors on the page: ${problems.splice(0).join(' | ')}`);
    console.log('PASS', name);
  } catch (error) {
    failed++;
    problems.length = 0;
    console.log('FAIL', name, '\n    ', error.message);
    screen(`failed-${failed}`);
    if (!page) break;
    // Do not let a window that stayed open spoil the next test.
    stop();
    shell('am force-stop com.google.android.documentsui; am force-stop com.android.documentsui');
    await start();
  }
}
// What people get: not open to debugging, so it is looked at from outside.
adb('uninstall', APP);
adb('install', release);
shell(`am start -W -n ${APP}/.MainActivity`);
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
  isOpen && !canLookInside ? 'PASS' : 'FAIL',
  'the signed app opens, and is closed to others',
);
if (!isOpen || canLookInside) failed++;

if (failed)
  console.log(
    shell(`logcat -d -t 200 | grep -iE 'kooshi|AndroidRuntime|chromium' | tail -40 || true`),
  );
console.log(failed ? `${failed} failed` : 'All passed');
process.exit(failed ? 1 : 0);
