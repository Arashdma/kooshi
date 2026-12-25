/**
 * Uses the web app in the Safari of an iPhone simulator: opens it, gives it a made-up statement, then
 * switches the server off and opens it again. Needs a booted simulator. Usage: node app.mjs <shots>
 */
import { execFileSync, spawn } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { extname } from 'node:path';

const shots = process.argv[2] ?? 'build/shots';
mkdirSync(shots, { recursive: true });
const PORT = 8950;
const APP = `http://localhost:${PORT}/app/`;
const DRIVER = 'http://localhost:8951';
const TYPES = {
  '.html': 'text/html',
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.png': 'image/png',
  '.woff2': 'font/woff2',
  '.webmanifest': 'application/manifest+json',
};
const PAGE =
  "default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self'; manifest-src 'self'; worker-src 'self'; connect-src 'none'";
const wait = (ms) => new Promise((done) => setTimeout(done, ms));

/** Safari cannot be told to use the home screen, so the page is told that it is on it. */
const isInstalled = { now: false };
const server = createServer((request, response) => {
  const path = new URL(request.url, APP).pathname;
  const name = path.endsWith('/') ? `${path}index.html` : path;
  try {
    let body =
      path === '/app/home-screen.js'
        ? "Object.defineProperty(navigator, 'standalone', { value: true });"
        : readFileSync(`site${name}`);
    if (name === '/app/index.html' && isInstalled.now)
      body = String(body).replace('<title>', '<script src="home-screen.js"></script><title>');
    if (path === '/app/sw.js') body = String(body).replace('["./"', '["./","home-screen.js"');
    response.writeHead(200, {
      'Content-Type': TYPES[extname(name)] ?? 'application/octet-stream',
      'Content-Security-Policy':
        path === '/app/sw.js' ? "default-src 'none'; connect-src 'self'" : PAGE,
      'Cache-Control': 'no-store',
    });
    response.end(body);
  } catch {
    response.writeHead(404).end();
  }
}).listen(PORT);

let driver;
let session = '';
async function call(method, path, body) {
  const answer = await fetch(`${DRIVER}/session${session && `/${session}`}${path}`, {
    method,
    body: body && JSON.stringify(body),
  });
  const { value } = await answer.json();
  if (value?.error) throw new Error(`${path}: ${value.message}`);
  return value;
}
/** On a machine that has just started, both the driver and Safari can take minutes to be ready. */
async function connect() {
  execFileSync('xcrun', ['simctl', 'openurl', 'booted', APP]);
  driver = spawn('safaridriver', ['-p', '8951', '--diagnose'], { stdio: 'inherit' });
  driver.on('exit', (code, signal) => console.log(`safaridriver ended: ${code ?? signal}`));
  for (let left = 90; !(await fetch(`${DRIVER}/status`).catch(() => false)); left--) {
    if (!left) throw new Error('safaridriver does not answer');
    await wait(2000);
  }
  console.log('safaridriver answers');
  for (let left = 5; ; left--) {
    try {
      ({ sessionId: session } = await call('POST', '', {
        capabilities: {
          alwaysMatch: { browserName: 'Safari', platformName: 'iOS', 'safari:useSimulator': true },
        },
      }));
      return;
    } catch (error) {
      console.log(`No Safari yet: ${error.message} ${error.cause ?? ''}`);
      if (!left) throw error;
      screen(`waiting-${left}`);
      await wait(10_000);
    }
  }
}
const run = (script, ...args) => call('POST', '/execute/sync', { script, args });
const open = (url) => call('POST', '/url', { url });
const text = () => run('return document.body.innerText');
async function until(what, check) {
  for (let i = 0; i < 60; i++) {
    if (await check().catch(() => false)) return;
    await wait(500);
  }
  throw new Error(`Timed out: ${what}. The page says: ${await text().catch(String)}`);
}
const screen = (name) =>
  execFileSync('xcrun', ['simctl', 'io', 'booted', 'screenshot', `${shots}/${name}.png`]);
const has = (words) => async () => (await text()).includes(words);

try {
  await connect();
  console.log(await run('return navigator.userAgent'));
  await open(APP);
  await until('the way to the home screen', has('Add to Home Screen'));
  screen('1-install');

  isInstalled.now = true;
  await run(
    'navigator.serviceWorker.getRegistrations().then((all) => all.forEach((r) => r.unregister()))',
  );
  await wait(1000);
  await open(`${APP}?again`);
  await until('the first question', has('دنبال پولت'));
  await until('its files are on the phone', () =>
    run('return navigator.serviceWorker.controller?.state === "activated"'),
  );
  screen('2-start');

  // Safari itself is refused as well, so nothing can come from anywhere but the phone.
  server.closeAllConnections();
  await new Promise((done) => server.close(done));
  await open(APP);
  await until('it opens without the server', has('دنبال پولت'));
  await run(
    `const [data, name] = arguments;
     const input = document.querySelector('input[type=file]');
     const files = new DataTransfer();
     files.items.add(new File([Uint8Array.from(atob(data), (c) => c.charCodeAt(0))], name));
     input.files = files.files;
     input.dispatchEvent(new Event('change', { bubbles: true }));`,
    readFileSync('windows/tests/sample.pdf').toString('base64'),
    'sample.pdf',
  );
  await until('the statement is read', has('۵ تراکنش جدید'));
  screen('3-report');
  const width = await run('return [document.documentElement.scrollWidth, innerWidth]');
  if (width[0] > width[1]) throw new Error(`Scrolls sideways: ${width}`);
  await open(APP);
  await until('it is still there', has('خرج آذر'));
  screen('4-again');
  const reached = await run("return fetch('/').then(() => 'reached', () => 'refused')");
  if (reached !== 'refused') throw new Error('The page can use the network');
  console.log('PASS');
} catch (error) {
  try {
    screen('failed');
  } catch {
    // The simulator is gone.
  }
  console.log(`FAIL ${error.message} ${error.cause ?? ''}`);
  process.exitCode = 1;
} finally {
  if (session) await call('DELETE', '').catch(() => {});
  driver?.kill();
  server.close();
}
