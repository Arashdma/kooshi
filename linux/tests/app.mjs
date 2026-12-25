// Drives the installed Kooshi the way a person would, on a Linux desktop without a screen.
// Usage, inside a D-Bus session with a display and a window manager: node linux/tests/app.mjs folder-for-screenshots
// It uses made-up statements only, and a data folder of its own with a Persian name.
import { execFileSync, spawn } from 'node:child_process';
import {
  chmodSync,
  copyFileSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { basename, join, resolve } from 'node:path';
import { createInterface } from 'node:readline';

const shots = resolve(process.argv[2]);
const INSTALLED = '/usr/lib/kooshi';
const root = mkdtempSync(join(tmpdir(), 'kooshi-'));
const folder = join(root, 'داده‌ی تست');
const stateFile = join(folder, 'state.json');
mkdirSync(shots, { recursive: true });

// Stands in for the browser, and writes down what it is asked to open and whether it is online.
const opened = join(root, 'opened');
mkdirSync(join(root, 'bin'));
writeFileSync(
  join(root, 'bin/xdg-open'),
  `#!/bin/sh\necho "$1 $(sed -n 's/^Seccomp_filters:[^0-9]*//p' /proc/self/status)" >> '${opened}'\n`,
);
chmodSync(join(root, 'bin/xdg-open'), 0o755);
const env = { ...process.env, PATH: `${join(root, 'bin')}:${process.env.PATH}` };

const wait = (ms) => new Promise((done) => setTimeout(done, ms));
async function until(what, check, seconds = 20) {
  const end = Date.now() + seconds * 1000;
  for (;;) {
    const value = await Promise.resolve()
      .then(check)
      .catch(() => undefined);
    if (value) return value;
    if (Date.now() > end) throw new Error(`Timed out: ${what}`);
    await wait(150);
  }
}
const sh = (command, ...args) => execFileSync(command, args, { encoding: 'utf8' }).trim();
const saved = () => JSON.parse(readFileSync(stateFile, 'utf8'));
function check(what, value, expected = true) {
  const [a, b] = [JSON.stringify(value), JSON.stringify(expected)];
  if (a !== b) throw new Error(`${what}: got ${a}, expected ${b}`);
}

/** This process and all it started. */
function family(pid) {
  const parents = readdirSync('/proc')
    .filter((name) => /^\d+$/.test(name))
    .flatMap((name) => {
      try {
        return [[+name, +/^PPid:\s+(\d+)/m.exec(readFileSync(`/proc/${name}/status`, 'utf8'))[1]]];
      } catch {
        return [];
      }
    });
  const all = [pid];
  for (const one of all) all.push(...parents.filter(([, p]) => p === one).map(([child]) => child));
  return all;
}

/** How many times something was forbidden to a process. A container forbids a few things as well. */
const filters = (pid) =>
  /^Seccomp_filters:\s+(\d+)/m.exec(readFileSync(`/proc/${pid}/status`, 'utf8'))[1];

let current;
async function start({ program = 'kooshi', files = [] } = {}) {
  // Still open after a test that failed.
  if (current && current.app.exitCode === null && !current.app.killed) {
    current.app.kill('SIGKILL');
    await current.exited;
  }
  const app = spawn(program, ['--test', folder, ...files], {
    env,
    stdio: ['pipe', 'pipe', 'pipe'],
  });
  const exited = new Promise((done) => app.on('exit', done));
  let log = '';
  app.stderr.on('data', (text) => (log += text));
  const answers = [];
  createInterface({ input: app.stdout }).on('line', (line) => {
    const [, kind, json] = /^kooshi-(answer|error) (.*)$/.exec(line) ?? [];
    if (!kind) log += `${line}\n`;
    else if (kind === 'answer') answers.shift()?.done(JSON.parse(json));
    else answers.shift()?.fail(new Error(json));
  });
  const run = (expression) =>
    new Promise((done, fail) => {
      answers.push({ done, fail });
      app.stdin.write(`${JSON.stringify(`return await (${expression})`)}\n`);
      setTimeout(fail, 40_000, new Error(`No answer to ${expression.slice(0, 80)}\n${log}`));
    });
  const page = {
    app,
    exited,
    run,
    log: () => log,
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
    choose: (...paths) =>
      run(`(() => {
        const chosen = new DataTransfer();
        for (const [name, data] of ${JSON.stringify(paths.map((p) => [basename(p), readFileSync(p, 'base64')]))})
          chosen.items.add(new File([Uint8Array.from(atob(data), (c) => c.charCodeAt(0))], name));
        const input = document.querySelector('input[type=file]');
        input.files = chosen.files;
        input.dispatchEvent(new Event('change', { bubbles: true }));
      })()`),
    close: async () => {
      sh('wmctrl', '-x', '-c', 'io.github.arashdma.kooshi');
      await Promise.race([
        exited,
        wait(10_000).then(() => Promise.reject(new Error('did not close'))),
      ]);
    },
  };
  current = page;
  await until('React has drawn', () =>
    run('!!document.querySelector("#root")?.children.length'),
  ).catch((error) => Promise.reject(new Error(`${error.message}\n${log}`)));
  return page;
}
/** The whole screen, with the title bar and native dialogs. */
const screen = async (name) => {
  await wait(900);
  sh('import', '-window', 'root', join(shots, `${name}.png`));
};
const press = (...keys) => sh('xdotool', 'key', '--clearmodifiers', ...keys);
const type = (text) => sh('xdotool', 'type', '--delay', '80', text);

const tests = {
  async 'opens in Persian and calls the machine a computer'() {
    await start();
    await screen('1-first-open');
    check('direction', await current.run('document.dir'), 'rtl');
    check(
      'font',
      await current.run(
        `document.fonts.ready.then(() => [...document.fonts].some((f) => f.status === 'loaded'))`,
      ),
    );
    // The dots of a letter stand above it, and not inside it. See linux/font.py.
    check(
      'the letters are drawn right',
      await current.run(`(() => {
        const height = (text) => {
          const { width, height } = Object.assign(document.createElement('canvas'), { width: 200, height: 200 });
          const pen = Object.assign(document.createElement('canvas'), { width, height }).getContext('2d');
          pen.font = "100px 'Estedad Variable'";
          pen.fillText(text, 50, 130);
          const { data } = pen.getImageData(0, 0, width, height);
          return 130 - Math.floor(data.findIndex((value, i) => i % 4 === 3 && value > 128) / 4 / width);
        };
        return height('ش') > height('س') + 10 && height('ز') > height('ر') + 10;
      })()`),
    );
    check('computer', (await current.text()).includes('مک'), false);
    check('only for this user', statSync(folder).mode & 0o777, 0o700);
  },
  async 'every page draws with a month full of spending'() {
    await current.click('آره، کوش؟');
    await current.click('رد کن');
    await current.click('فعلاً با نمونه');
    await until('the report', () => current.run(`!!document.querySelector('aside nav')`));
    await screen('2-report');
    for (const label of [
      'ماه بعد چی؟',
      'از کجا اومد؟',
      'این چی بود؟',
      'تراکنش‌ها',
      'پولم کجا رفت؟',
    ]) {
      await current.click(label);
      await screen(`2-${label.replace('؟', '')}`);
    }
  },
  async 'reads Excel and PDF, and saves'() {
    await current.choose(
      'tests/fixtures/melli.xlsx',
      'tests/fixtures/melli.xls',
      'windows/tests/sample.pdf',
    );
    await until('the report', async () => (await current.text()).includes('ملت'));
    await until('both are saved', () => saved().transactions.length >= 8);
    const { transactions } = saved();
    check('Melli once, not twice', transactions.filter((t) => t.bank === 'ملی').length, 3);
    check('Mellat from the PDF', transactions.filter((t) => t.bank === 'ملت').length, 5);
    check('only for this user', statSync(stateFile).mode & 0o777, 0o600);
  },
  async 'shortcuts work from the real keyboard, also a Persian one'() {
    for (const layout of ['us', 'ir']) {
      sh('setxkbmap', layout);
      await wait(500);
      // 10 is the place of 1, and 41 that of F, whatever the keyboard writes there.
      sh('xdotool', 'key', 'ctrl+10');
      await until('no search', () => current.run(`document.activeElement.type !== 'search'`));
      sh('xdotool', 'key', 'ctrl+41');
      await until(`search has focus (${layout})`, () =>
        current.run(`document.activeElement.type === 'search'`),
      );
    }
    sh('setxkbmap', 'us');
    press('ctrl+comma');
    await until('settings', async () => (await current.text()).includes('کامپیوتر جدید'));
    await screen('4-settings');
  },
  async 'a link opens in the browser, which is still online'() {
    await current.click('تازه‌ترش اومده؟');
    await until('the browser was asked', () => existsSync(opened));
    // Nothing more is refused to it than to this test.
    check(
      'browser',
      readFileSync(opened, 'utf8')
        .trim()
        .split(' ')
        .map((p) => p.slice(0, 50)),
      ['https://github.com/Arashdma/kooshi/releases/latest', filters('self')],
    );
  },
  async 'saves a backup through the file dialog'() {
    const file = join(root, 'backup.kooshi');
    press('ctrl+s');
    await wait(3000);
    await screen('5-save-dialog');
    press('ctrl+a');
    type(file);
    press('Return');
    await until('the backup file', () => existsSync(file));
    await until('Kooshi remembers the backup', () => saved().backup.count > 0);
    check(
      'same transactions',
      JSON.parse(readFileSync(file, 'utf8')).transactions,
      saved().transactions,
    );
  },
  async 'chooses a file through the file dialog'() {
    press('ctrl+o');
    await wait(3000);
    press('ctrl+l');
    type(resolve('tests/fixtures/melli.xlsx'));
    await screen('5-open-dialog');
    press('Return');
    await until('Kooshi says it had these', async () => {
      const text = await current.text();
      return text.includes('تکراری') && !text.includes('ملت:');
    });
    await screen('5-opened');
  },
  async 'a second copy hands its file to the first and leaves'() {
    const second = spawn('kooshi', ['--test', folder, join(root, 'backup.kooshi')], { env });
    await new Promise((done) => second.on('exit', done));
    await until('asks before replacing', () =>
      current.run(`!!document.querySelector('dialog[open]')`),
    );
    await screen('6-restore');
    await current.click('برگردون');
    await until('restored', async () => (await current.text()).includes('نسخه‌ی پشتیبان برگشت'));
  },
  async 'other pages cannot open, and a reload does nothing'() {
    const address = await current.run('location.href');
    await current.run(`(window.marker = 1, location.href = 'https://example.com/', 1)`);
    await wait(1500);
    await current.run('(location.reload(), 1)');
    await wait(1500);
    check('address', await current.run('location.href'), address);
    check('same page', await current.run('window.marker'), 1);
  },
  async 'every process of it is refused the internet by the system'() {
    // The one that opens links is the only one that is not, and it has no page and no data.
    const all = family(current.app.pid).map((pid) => [
      readFileSync(`/proc/${pid}/comm`, 'utf8').trim(),
      filters(pid),
    ]);
    console.log('  ', all.map((p) => p.join(':')).join(' '));
    check('web view processes were found', all.length >= 4);
    check(
      'free to use the internet',
      all.filter(([, count]) => count === filters('self')).length,
      1,
    );
  },
  async 'cannot reach the network, even without the page’s own policy'() {
    await current.close();
    check('this computer is online', (await fetch('https://example.com')).ok);
    let visits = 0;
    const server = createServer((_, answer) => {
      visits++;
      answer.writeHead(200, { 'Access-Control-Allow-Origin': '*' }).end('hello');
    });
    await new Promise((done) => server.listen(0, '127.0.0.1', done));
    const near = `http://127.0.0.1:${server.address().port}`;
    await fetch(near);
    check('the server counts', visits, 1);

    const copy = join(root, 'copy');
    mkdirSync(copy);
    copyFileSync(`${INSTALLED}/kooshi`, join(copy, 'kooshi'));
    const page = readFileSync(`${INSTALLED}/index.html`, 'utf8');
    const open = page.replace(/<meta http-equiv="Content-Security-Policy"[^>]*>/, '');
    check('the policy is out', open.length < page.length);
    writeFileSync(join(copy, 'index.html'), open);
    const app = await start({ program: join(copy, 'kooshi') });
    const got = await app.run(`(async () => {
      let refused = 0
      addEventListener('securitypolicyviolation', () => refused++)
      const tryTo = (make) => new Promise((done) => { make(() => done(true), () => done(false)); setTimeout(done, 6000, false) })
      const get = (url) => tryTo((yes, no) => fetch(url, { mode: 'no-cors' }).then(yes, no))
      return {
        near: await get('${near}'),
        name: await get('https://example.com'),
        address: await get('https://1.1.1.1'),
        image: await tryTo((yes, no) => { const i = new Image(); i.onload = yes; i.onerror = no; i.src = 'https://www.google.com/favicon.ico' }),
        socket: await tryTo((yes, no) => { const s = new WebSocket('${near.replace('http', 'ws')}'); s.onopen = yes; s.onerror = no }),
        refused,
      }
    })()`);
    check(
      'was let through',
      Object.keys(got).filter((way) => got[way]),
      [],
    );
    check('ways that were tried', Object.keys(got).length, 6);
    check('visits to the server', visits, 1);
    server.close();
    await app.close();
  },
  async 'keeps everything after closing'() {
    const before = saved();
    await start();
    await until('the report', () => current.run(`!!document.querySelector('aside nav')`));
    check('same data', saved().transactions, before.transactions);
  },
  async 'keeps everything after being killed'() {
    const before = saved();
    for (const pid of family(current.app.pid)) process.kill(pid, 'SIGKILL');
    await current.exited;
    await start();
    await until('the report', () => current.run(`!!document.querySelector('aside nav')`));
    check('same data', saved().transactions, before.transactions);
    const files = readdirSync(folder).filter((name) => name.startsWith('state'));
    check('one file and a copy for today', files.length, 2);
  },
  async 'opens again when the web view crashes'() {
    const web = family(current.app.pid).find((pid) =>
      readFileSync(`/proc/${pid}/cmdline`, 'utf8').includes('WebKitWebProcess'),
    );
    process.kill(web, 'SIGKILL');
    await wait(3000);
    await until('the report', () => current.run(`!!document.querySelector('aside nav')`));
    await current.close();
  },
  async 'opens with a big file of data'() {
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
    await start();
    await until('the report', () => current.run(`!!document.querySelector('aside nav')`), 40);
    await current.close();
    writeFileSync(stateFile, JSON.stringify(state));
  },
  async 'opens when the data is damaged'() {
    writeFileSync(stateFile, '{"transactions": [');
    await start();
    check('something is on the page', (await current.text()).length > 10);
    await current.close();
  },
};

let failed = 0;
for (const [name, test] of Object.entries(tests)) {
  try {
    await test();
    console.log('PASS', name);
  } catch (error) {
    failed++;
    console.log('FAIL', name, '\n    ', error.message);
    await screen(`failed-${failed}`).catch(() => {});
    if (!current || name === Object.keys(tests)[0]) break;
    console.log('     log:', current.log().slice(-1500));
  }
}
current?.app.kill('SIGKILL');
console.log(failed ? `${failed} failed` : 'All passed');
process.exit(failed ? 1 : 0);
