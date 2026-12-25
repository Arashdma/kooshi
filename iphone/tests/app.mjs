/**
 * Uses the web app in the Safari of an iPhone simulator: opens it, switches the server off, opens it
 * again and gives it a made-up statement. The page does the steps itself (see page.js) and then goes
 * to a second address to say how it went. Needs a booted simulator. Usage: node app.mjs <shots>
 */
import { execFile } from 'node:child_process';
import { mkdirSync, readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { extname } from 'node:path';
import { promisify } from 'node:util';

const shots = process.argv[2] ?? 'build/shots';
mkdirSync(shots, { recursive: true });
const APP = 'http://localhost:8950/app/';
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
const simctl = (...args) => promisify(execFile)('xcrun', ['simctl', ...args], { timeout: 90_000 });

const steps = `const SAMPLE = '${readFileSync('windows/tests/sample.pdf').toString('base64')}';
${readFileSync('iphone/tests/page.js')}`;
const server = createServer((request, response) => {
  const path = new URL(request.url, APP).pathname;
  const name = path.endsWith('/') ? `${path}index.html` : path;
  try {
    let body = path === '/app/steps.js' ? steps : readFileSync(`site${name}`);
    if (name === '/app/index.html')
      body = String(body).replace('<title>', '<script src="steps.js"></script><title>');
    if (path === '/app/sw.js') body = String(body).replace('["./"', '["./","steps.js"');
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
}).listen(8950);

const answers = {};
const listener = createServer((request, response) => {
  const { searchParams } = new URL(request.url, 'http://localhost');
  if (searchParams.has('step')) answers[searchParams.get('step')] = searchParams.get('says');
  response.writeHead(200, { 'Content-Type': 'text/plain', 'Cache-Control': 'no-store' }).end('ok');
}).listen(8951);

async function step(name) {
  // A phone that has just started may refuse the first time.
  for (let left = 5; ; left--)
    try {
      await simctl('openurl', 'booted', `${APP}?step=${name}`);
      break;
    } catch (error) {
      if (!left) throw error;
      await wait(5000);
    }
  let picture = 0;
  const end = Date.now() + 240_000;
  while (!(name in answers) && Date.now() < end) {
    await simctl('io', 'booted', 'screenshot', `${shots}/${name}-${picture++}.png`).catch(() => {});
    await wait(1500);
  }
  if (!answers[name]?.startsWith('ok'))
    throw new Error(`${name}: ${answers[name] ?? 'the page said nothing'}`);
  console.log(name, answers[name]);
}

try {
  await step('install');
  await step('start');
  server.closeAllConnections();
  await new Promise((done) => server.close(done));
  await step('offline');
  await step('again');
  console.log('PASS');
} catch (error) {
  console.log(`FAIL ${error.message}`);
  process.exitCode = 1;
} finally {
  server.closeAllConnections();
  server.close();
  listener.closeAllConnections();
  listener.close();
}
