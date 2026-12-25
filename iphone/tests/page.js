/* Runs inside the page, in the iPhone's Safari. app.mjs adds it, and SAMPLE, a made-up statement. */
/* global SAMPLE */
const step = new URLSearchParams(location.search).get('step');
// Safari cannot be told to use the home screen, so the page is told that it is on it.
if (step !== 'install') Object.defineProperty(navigator, 'standalone', { value: true });

const pause = (ms) => new Promise((done) => setTimeout(done, ms));
const words = () => document.body?.innerText ?? '';
async function until(what, check) {
  for (let i = 0; i < 240; i++) {
    if (check()) return;
    await pause(500);
  }
  throw new Error(`Timed out: ${what}. The page says: ${words().slice(0, 300)}`);
}
const STEPS = {
  async install() {
    await until('Kooshi says hello', () => words().includes('سلام'));
    // Time for a picture of it.
    await pause(20_000);
    document.querySelector('[data-kooshi]').click();
    await until('the way to the home screen', () => words().includes('Add to Home Screen'));
    return navigator.userAgent;
  },
  async start() {
    await until('the first question', () => words().includes('دنبال پولت'));
    await until(
      'its files are on the phone',
      () => navigator.serviceWorker.controller?.state === 'activated',
    );
    const reached = await fetch('/').then(
      () => true,
      () => false,
    );
    if (reached) throw new Error('The page can use the network');
    return 'and the network is refused';
  },
  async offline() {
    await until('it opens without the server', () => words().includes('دنبال پولت'));
    const input = document.querySelector('input[type=file]');
    const files = new DataTransfer();
    files.items.add(
      new File([Uint8Array.from(atob(SAMPLE), (c) => c.charCodeAt(0))], 'sample.pdf'),
    );
    input.files = files.files;
    input.dispatchEvent(new Event('change', { bubbles: true }));
    await until('the statement is read', () => words().includes('۵ تراکنش جدید'));
    const width = document.documentElement.scrollWidth;
    if (width > innerWidth) throw new Error(`Scrolls sideways: ${width} in ${innerWidth}`);
    return 'and the statement is read';
  },
  async again() {
    await until('it is still there', () => words().includes('خرج آذر'));
    const category = document.querySelector('.report-grid ul button');
    const [name, amount] = category.innerText.split('\n').map((s) => s.trim());
    category.click();
    await until(`a category opens its own transactions: ${name}, ${amount}`, () => {
      const [title, sum] = [...document.querySelectorAll('main h1, main header p')];
      return title?.innerText === 'تراکنش‌ها' && sum?.innerText.includes(amount);
    });
    return 'and the statement is still there';
  },
};
const errors = [];
addEventListener('error', (event) => errors.push(event.message));
addEventListener('unhandledrejection', (event) => errors.push(String(event.reason)));
if (STEPS[step])
  addEventListener('load', async () => {
    let says;
    try {
      says = `ok ${await STEPS[step]()}`;
      if (errors.length) says = 'Errors in the page';
    } catch (error) {
      says = error.message;
    }
    // Time for a picture of how it ended.
    await pause(step === 'install' ? 20_000 : 8000);
    location.href = `http://localhost:8951/?${new URLSearchParams({ step, says: [says, ...errors].join(' | ') })}`;
  });
