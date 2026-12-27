// Installs nothing and downloads nothing: drives a built Kooshi.exe the way a person would, on Windows.
// Usage: node windows/tests/app.mjs path\to\Kooshi.exe folder-for-screenshots [--no-keyboard]
// --no-keyboard is for GitHub's ARM machines, where Windows lets no program come to the front to be typed in.
// It uses made-up statements only, and a data folder of its own with a Persian name.
import { execFileSync, spawn } from 'node:child_process';
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

const [exe, shots] = process.argv.slice(2, 4).map((path) => resolve(path));
const hasKeyboard = !process.argv.includes('--no-keyboard');
const PORT = 9333;
const root = mkdtempSync(join(tmpdir(), 'kooshi-'));
const folder = join(root, 'داده‌ی تست');
const stateFile = join(folder, 'state.json');
mkdirSync(shots, { recursive: true });

const wait = (ms) => new Promise((done) => setTimeout(done, ms));
async function until(what, check, seconds = 20) {
  const end = Date.now() + seconds * 1000;
  for (;;) {
    const value = await Promise.resolve(check()).catch(() => undefined);
    if (value) return value;
    if (Date.now() > end) throw new Error(`Timed out: ${what}`);
    await wait(150);
  }
}
const powershell = (script) =>
  execFileSync('powershell', ['-NoProfile', '-Command', script], { encoding: 'utf8' }).trim();
const kooshiCount = () =>
  Number(powershell('@(Get-Process Kooshi -ErrorAction SilentlyContinue).Count'));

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
let current;

/** Starts the app and connects to its page through the debugging port, which only this test opens. */
async function start(...files) {
  const app = spawn(exe, ['--test', folder, String(PORT), ...files]);
  const exited = new Promise((done) => app.on('exit', done));
  let answer = 'no answer';
  const target = await until('the page opens', async () => {
    answer = await (await fetch(`http://127.0.0.1:${PORT}/json`)).text();
    return JSON.parse(answer).find((t) => t.type === 'page' && t.url.includes('index.html'));
  }).catch((error) => {
    const command = powershell(
      `(Get-CimInstance Win32_Process -Filter "Name='msedgewebview2.exe'" | Where-Object CommandLine -notmatch '--type=' | Select-Object -First 1).CommandLine`,
    );
    throw new Error(`${error.message}\n${answer}\n${command}`);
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
    if (message.method === 'Log.entryAdded' && message.params.entry.level === 'error')
      problems.push(message.params.entry.text);
  };
  const send = (method, params = {}) =>
    new Promise((done, fail) => {
      waiting.set(++id, (m) =>
        m.error ? fail(new Error(`${method}: ${m.error.message}`)) : done(m.result),
      );
      socket.send(JSON.stringify({ id, method, params }));
    });
  const run = async (expression) => {
    const { result, exceptionDetails } = await send('Runtime.evaluate', {
      expression,
      awaitPromise: true,
      returnByValue: true,
      userGesture: true,
    });
    if (exceptionDetails) throw new Error(exceptionDetails.exception?.description);
    return result.value;
  };
  await send('Runtime.enable');
  await send('Log.enable');
  await send('DOM.enable');
  await until('React has drawn', () => run('!!document.querySelector("#root")?.children.length'));
  current = {
    app,
    exited,
    run,
    send,
    text: () => run('document.body.innerText'),
    click: (label) =>
      until(`button «${label}»`, () =>
        run(`(() => {
          const all = [...document.querySelectorAll('button, a')].filter((e) => e.offsetParent && !e.disabled);
          const found = all.find((e) => e.innerText.trim() === ${JSON.stringify(label)})
            ?? all.find((e) => e.innerText.includes(${JSON.stringify(label)}));
          found?.click();
          return !!found;
        })()`),
      ),
    choose: async (...paths) => {
      const { root: page } = await send('DOM.getDocument');
      const { nodeId } = await send('DOM.querySelector', {
        nodeId: page.nodeId,
        selector: 'input[type=file]',
      });
      await send('DOM.setFileInputFiles', { nodeId, files: paths.map((p) => resolve(p)) });
    },
    /** A key press with Ctrl, as a Persian keyboard sends it: the letter is Persian, the place is not. */
    ctrl: async (code, key, keyCode) => {
      for (const type of ['rawKeyDown', 'keyUp'])
        await send('Input.dispatchKeyEvent', {
          type,
          modifiers: 2,
          code,
          key,
          windowsVirtualKeyCode: keyCode,
        });
    },
    shot: async (name) => {
      await wait(900);
      const { data } = await send('Page.captureScreenshot');
      writeFileSync(join(shots, `${name}.png`), Buffer.from(data, 'base64'));
    },
    close: async () => {
      powershell(`(Get-Process -Id ${app.pid}).CloseMainWindow() | Out-Null`);
      await Promise.race([
        exited,
        wait(10_000).then(() => Promise.reject(new Error('did not close'))),
      ]);
      socket.close();
      await wait(1500);
    },
  };
  return current;
}
/** The whole screen, with the title bar and native dialogs. */
const screen = (name) =>
  powershell(`Add-Type -AssemblyName System.Windows.Forms,System.Drawing
    $b = [System.Windows.Forms.Screen]::PrimaryScreen.Bounds
    $i = New-Object System.Drawing.Bitmap $b.Width, $b.Height
    [System.Drawing.Graphics]::FromImage($i).CopyFromScreen($b.Location, [System.Drawing.Point]::Empty, $b.Size)
    $i.Save('${join(shots, `${name}.png`)}')`);
/** PowerShell that brings Kooshi, or its open dialog, to the front. Windows allows that only after a key press. */
const front = () => `
  $w = Add-Type -PassThru -Name Front -Namespace Test -MemberDefinition '
    [DllImport("user32.dll")] public static extern bool SetForegroundWindow(IntPtr w);
    [DllImport("user32.dll")] public static extern IntPtr GetForegroundWindow();
    [DllImport("user32.dll")] public static extern IntPtr GetLastActivePopup(IntPtr w);
    [DllImport("user32.dll")] public static extern void keybd_event(byte key, byte place, uint flags, IntPtr extra);'
  $window = $w::GetLastActivePopup((Get-Process -Id ${current.app.pid}).MainWindowHandle)
  for ($i = 0; $i -lt 20 -and $w::GetForegroundWindow() -ne $window; $i++) {
    $w::keybd_event(0x87, 0, 0, 0); $w::keybd_event(0x87, 0, 2, 0)
    $w::SetForegroundWindow($window) | Out-Null
    Start-Sleep -Milliseconds 200
  }
  if ($w::GetForegroundWindow() -ne $window) { throw 'Another window stays in front' }
`;
const type = (keys) =>
  powershell(
    `${front()}
    Add-Type -AssemblyName System.Windows.Forms; [System.Windows.Forms.SendKeys]::SendWait('${keys}')`,
  );
const saved = () => JSON.parse(readFileSync(stateFile, 'utf8'));

function check(what, value, expected = true) {
  const [a, b] = [JSON.stringify(value), JSON.stringify(expected)];
  if (a !== b) throw new Error(`${what}: got ${a}, expected ${b}`);
}

const tests = {
  async 'opens in Persian and calls the machine a computer'() {
    const app = await start();
    await app.shot('1-first-open');
    screen('1-window');
    check('direction', await app.run('document.dir'), 'rtl');
    check(
      'font',
      await app.run(
        `document.fonts.ready.then(() => [...document.fonts].some((f) => f.status === 'loaded'))`,
      ),
    );
  },
  async 'looks right with a month full of spending, also on a scaled screen'() {
    await current.click('آره، کوش؟');
    await current.click('رد کن');
    await current.click('فعلاً با نمونه');
    await until('the report', () => current.run(`!!document.querySelector('aside nav')`));
    for (const scale of [1, 1.25, 1.5]) {
      await current.send('Emulation.setDeviceMetricsOverride', {
        width: 1280,
        height: 860,
        deviceScaleFactor: scale,
        mobile: false,
      });
      await current.shot(`8-report-${scale * 100}`);
      const [width, height] = await current.run(`(() => {
        const { width, height } = document.querySelector('main circle[stroke-dasharray]').closest('svg').getBoundingClientRect();
        return [width, height];
      })()`);
      check(`the donut is round at ${scale * 100}%`, Math.abs(width - height) < 1 && width > 200);
    }
    for (const label of [
      'ماه بعد چی؟',
      'از کجا اومد؟',
      'این چی بود؟',
      'تراکنش‌ها',
      'پولم کجا رفت؟',
    ]) {
      await current.click(label);
      await current.shot(`8-${label.replace('؟', '')}`);
    }
    await current.send('Emulation.clearDeviceMetricsOverride');
  },
  async 'reads Excel and PDF, and saves'() {
    await current.choose(
      'tests/fixtures/melli.xlsx',
      'tests/fixtures/melli.xls',
      'windows/tests/sample.pdf',
    );
    await until('the report', async () => (await current.text()).includes('ملت'));
    await current.shot('2-report');
    const { transactions } = saved();
    check('Melli once, not twice', transactions.filter((t) => t.bank === 'ملی').length, 3);
    check('Mellat from the PDF', transactions.filter((t) => t.bank === 'ملت').length, 5);
  },
  async 'shortcuts work with a Persian keyboard'() {
    await current.ctrl('KeyF', 'ب', 70);
    await until('search has focus', () => current.run(`document.activeElement.type === 'search'`));
    await current.send('Input.insertText', { text: 'خرید' });
    await current.shot('3-search');
    await current.ctrl('Comma', 'و', 188);
    await until('settings', async () => (await current.text()).includes('کامپیوتر جدید'));
    await current.shot('4-settings');
  },
  async 'a shortcut from the real keyboard reaches the page'() {
    // Ctrl+1 with the places of the keys, as a keyboard sends them; SendKeys leaves those out.
    powershell(`${front()}
      $keys = Add-Type -PassThru -Name Keys -Namespace Test -MemberDefinition '[DllImport("user32.dll")] public static extern void keybd_event(byte key, byte place, uint flags, IntPtr extra);'
      $keys::keybd_event(0x11, 0x1D, 0, 0); $keys::keybd_event(0x31, 0x02, 0, 0)
      $keys::keybd_event(0x31, 0x02, 2, 0); $keys::keybd_event(0x11, 0x1D, 2, 0)`);
    await until('the report', async () => !(await current.text()).includes('کامپیوتر جدید'));
  },
  async 'saves a backup through the Windows dialog'() {
    const file = join(root, 'backup.kooshi');
    await current.ctrl('KeyS', 'س', 83);
    await wait(3000);
    screen('5-save-dialog');
    type(file.replace(/[+^%~(){}[\]]/g, '{$&}'));
    type('{ENTER}');
    await until('the backup file', () => existsSync(file));
    await until('Kooshi remembers the backup', () => saved().backup.count > 0);
    check(
      'same transactions',
      JSON.parse(readFileSync(file, 'utf8')).transactions,
      saved().transactions,
    );
  },
  async 'a second copy hands its file to the first and leaves'() {
    if (!hasKeyboard) writeFileSync(join(root, 'backup.kooshi'), readFileSync(stateFile));
    const second = spawn(exe, ['--test', folder, String(PORT), join(root, 'backup.kooshi')]);
    await new Promise((done) => second.on('exit', done));
    check('one window', kooshiCount(), 1);
    await until('asks before replacing', () =>
      current.run(`!!document.querySelector('dialog[open]')`),
    );
    await current.shot('6-restore');
    await current.click('برگردون');
    await until('restored', async () => (await current.text()).includes('نسخه‌ی پشتیبان برگشت'));
  },
  async 'other pages cannot open, and a reload does nothing'() {
    const address = await current.run('location.href');
    await current.run(`window.marker = 1; location.href = 'https://example.com/'; 1`);
    await wait(1500);
    await current.run('location.reload(); 1');
    await wait(1500);
    check('address', await current.run('location.href'), address);
    check('same page', await current.run('window.marker'), 1);
  },
  async 'cannot reach the network, even without the page’s own policy'() {
    problems.length = 0;
    check('this computer is online', (await fetch('https://example.com')).ok);
    await current.send('Network.enable');
    await current.send('Page.setBypassCSP', { enabled: true });
    // The policy is read when a page opens, so open it once more without.
    await current.send('Page.navigate', {
      url: `${await current.run('location.href')}?without-policy`,
    });
    await wait(2500);
    check(
      'the page is open again',
      await current.run(
        'location.search === "?without-policy" && !!document.querySelector("#root").children.length',
      ),
    );
    const tries = `(async () => {
      window.refusedByPolicy = 0
      addEventListener('securitypolicyviolation', () => window.refusedByPolicy++)
      const tryTo = (make) => new Promise((done) => { make(() => done(true), () => done(false)); setTimeout(done, 6000, false) })
      const image = (src) => tryTo((yes, no) => { const i = new Image(); i.onload = yes; i.onerror = no; i.src = src })
      return {
        fetch: await tryTo((yes, no) => fetch('https://example.com', { mode: 'no-cors' }).then((r) => (r.ok ? yes() : no()), no)),
        address: await tryTo((yes, no) => fetch('https://1.1.1.1', { mode: 'no-cors' }).then(yes, no)),
        image: await image('https://www.google.com/favicon.ico?' + Math.random()),
        socket: await tryTo((yes, no) => { const s = new WebSocket('wss://echo.websocket.org'); s.onopen = yes; s.onerror = no }),
      }
    })()`;
    const got = await current.run(tries);
    check('image and socket', [got.image, got.socket], [false, false]);
    check('answers from outside', fromOutside(), []);
    check('refused by the page itself', await current.run('window.refusedByPolicy'), 0);
    problems.length = 0;
    const remote = powershell(`$all = Get-CimInstance Win32_Process
      $ids = @(${current.app.pid})
      do { $n = $ids.Count; $ids = @($all | Where-Object { $ids -contains $_.ProcessId -or $ids -contains $_.ParentProcessId } | ForEach-Object ProcessId) } while ($ids.Count -ne $n)
      "processes: $($ids.Count)"
      Get-NetTCPConnection | Where-Object { $ids -contains $_.OwningProcess -and $_.RemoteAddress -notin '127.0.0.1', '::1', '0.0.0.0', '::' } | ForEach-Object { "$($_.RemoteAddress):$($_.RemotePort)" }`);
    console.log('  ', remote.replace(/\s+/g, ' '));
    check('connections to other computers', remote.split(/\r?\n/).length, 1);
    check('the app’s own processes were found', Number(remote.match(/\d+/)[0]) > 3);
  },
  async 'keeps everything after closing'() {
    const before = saved();
    await current.close();
    const app = await start();
    await until('the report', () => app.run(`!!document.querySelector('aside nav')`));
    check('same data', saved().transactions, before.transactions);
    check(
      'no half-written file',
      readdirSync(folder).filter((n) => n.endsWith('.new')),
      [],
    );
  },
  async 'keeps everything after being killed'() {
    const before = saved();
    execFileSync('taskkill', ['/F', '/T', '/PID', String(current.app.pid)]);
    await current.exited;
    await wait(1500);
    const app = await start();
    await until('the report', () => app.run(`!!document.querySelector('aside nav')`));
    check('same data', saved().transactions, before.transactions);
    const today = readdirSync(folder).filter((n) => /^state-20\d\d-\d\d-\d\d\.json$/.test(n));
    check('a copy for today, with a Gregorian date', today.length, 1);
  },
  async 'opens with a big file of data'() {
    await current.close();
    const state = saved();
    const [sample] = state.transactions;
    const many = Array.from({ length: 30_000 }, (_, i) => ({
      ...sample,
      id: `big-${i}`,
      amount: -10_000 - i,
    }));
    writeFileSync(
      stateFile,
      JSON.stringify({ ...state, transactions: [...state.transactions, ...many] }),
    );
    const app = await start();
    await until('the report', () => app.run(`!!document.querySelector('aside nav')`), 40);
    await app.shot('7-big');
    writeFileSync(stateFile, JSON.stringify(state));
    await app.close();
  },
  async 'opens when the data is damaged'() {
    writeFileSync(stateFile, '{"transactions": [');
    const app = await start();
    check('something is on the page', (await app.text()).length > 10);
    await app.close();
  },
};

/** Runs before the others, without the page: what a person sees when Kooshi cannot start. */
async function saysWhatIsMissing() {
  const env = { ...process.env, WEBVIEW2_BROWSER_EXECUTABLE_FOLDER: join(root, 'nothing') };
  const first = spawn(exe, ['--test', folder, String(PORT)], { env });
  const title = () => powershell(`(Get-Process -Id ${first.pid}).MainWindowTitle`);
  await until('a message', () => title().length > 0);
  // Another click must bring that message forward and leave, not add a second one.
  const second = spawn(exe, ['--test', folder, String(PORT)], { env });
  await Promise.race([
    new Promise((done) => second.on('exit', done)),
    wait(10_000).then(() => Promise.reject(new Error('the second copy stayed'))),
  ]);
  screen('0-no-webview');
  check('the message is still there', first.exitCode, null);
  first.kill();
  await wait(1000);
}

let failed = 0;
try {
  await saysWhatIsMissing();
  console.log('PASS says that WebView2 is missing');
} catch (error) {
  failed++;
  console.log('FAIL says that WebView2 is missing\n    ', error.message);
  spawn('taskkill', ['/F', '/IM', 'Kooshi.exe', '/T']);
  await wait(1500);
}
const needKeyboard = [
  'a shortcut from the real keyboard reaches the page',
  'saves a backup through the Windows dialog',
];
for (const [name, test] of Object.entries(tests)) {
  if (!hasKeyboard && needKeyboard.includes(name)) {
    console.log('SKIP', name);
    continue;
  }
  try {
    await test();
    if (problems.length) throw new Error(`errors on the page: ${problems.splice(0).join(' | ')}`);
    console.log('PASS', name);
  } catch (error) {
    failed++;
    problems.length = 0;
    console.log('FAIL', name, '\n    ', error.message);
    if (!current) break;
    try {
      screen(`failed-${failed}`);
      console.log('     page:', (await current.text()).slice(0, 300).replace(/\s+/g, ' '));
    } catch {}
  }
}
try {
  execFileSync('taskkill', ['/F', '/IM', 'Kooshi.exe', '/T'], { stdio: 'ignore' });
} catch {}
console.log(failed ? `${failed} failed` : 'All passed');
process.exit(failed ? 1 : 0);
