const $ = (q) => document.querySelector(q), wait = (ms) => new Promise((r) => setTimeout(r, ms));
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
document.querySelectorAll('[data-logo]').forEach((e) => (e.innerHTML = logoSVG(e.dataset.logo || undefined)));

/* The live face: springs, eyes on the pointer. */
const pointer = { x: 0, y: 0, at: -Infinity };
for (const type of ['pointermove', 'pointerdown'])
  addEventListener(type, (e) => Object.assign(pointer, { x: e.clientX, y: e.clientY, at: performance.now() }));
class Kooshi {
  constructor(holder, mood = 'idle') {
    holder.innerHTML = faceSVG(mood);
    this.svg = holder.firstChild;
    this.svg.setAttribute('role', 'img');
    this.svg.setAttribute('aria-label', 'کوشی');
    this.body = this.svg.querySelector('[data-body]');
    this.eyes = [...this.svg.querySelectorAll('[data-eye]')];
    this.pupils = [...this.svg.querySelectorAll('[data-pupil]')];
    this.mouth = this.svg.querySelector('[data-mouth]');
    this.mood = mood;
    this.face = { ...FACES[mood] };
    this.speed = Object.fromEntries(Object.keys(this.face).map((k) => [k, 0]));
    this.look = [-0.7, 0.5];
    this.jump = this.jumpSpeed = 0;
    this.shake = 0;
    new IntersectionObserver(([e]) => (this.visible = e.isIntersecting)).observe(this.svg);
  }
  set(mood) {
    if (mood !== this.mood) this.jumpSpeed = { open: 1.1, chew: -1.7, happy: 2, idle: 0 }[mood];
    this.mood = mood;
  }
  target(now) {
    if (this.shake > now) return [Math.sin(now / 70), 0];
    if (now - pointer.at > 2500) return [[-0.75, 0.55], [0.8, 0.5], [0.7, -0.4], [-0.8, -0.1]][calm ? 0 : Math.floor(now / 1700) % 4];
    const b = this.svg.getBoundingClientRect(), x = (pointer.x - b.x - b.width / 2) / 220, y = (pointer.y - b.y - b.height * 0.3) / 220, far = Math.max(1, Math.hypot(x, y));
    return [x / far, y / far];
  }
  draw(now, dt) {
    const { face, speed, look } = this, goal = FACES[this.mood];
    for (const k in face) {
      if (calm) { face[k] = goal[k]; continue; }
      speed[k] += ((goal[k] - face[k]) * 230 - speed[k] * 20) * dt;
      face[k] += speed[k] * dt;
    }
    const f = { ...face };
    if (this.mood === 'idle' && f.w < 3) f.w = 0;
    if (this.mood === 'chew' && !calm) { f.low += 7 * Math.sin(now / 53); f.w += 6 * Math.cos(now / 53); }
    if (!calm && now % 4200 > 4050) f.top = f.bottom = 4;
    this.eyes.forEach((e) => e.setAttribute('d', lens(+e.dataset.eye, 64, 57, f.top, f.bottom)));
    this.mouth.setAttribute('d', lens(150, f.y, f.w, f.up, f.low, 0.85));
    const to = this.target(now), ease = calm ? 1 : 1 - Math.exp(-dt * 11);
    look[0] += (to[0] - look[0]) * ease;
    look[1] += (to[1] - look[1]) * ease;
    this.pupils.forEach((p) => {
      const [cx, cy] = pupilAt(+p.dataset.pupil, f, look);
      p.setAttribute('cx', cx); p.setAttribute('cy', cy); p.setAttribute('r', f.pupil);
    });
    this.jumpSpeed += (-this.jump * 170 - this.jumpSpeed * 11) * dt;
    this.jump += this.jumpSpeed * dt;
    const j = calm ? 0 : this.jump;
    this.body.setAttribute('transform', `translate(150 120) scale(${1 - j * 0.6} ${1 + j}) translate(-150 -120)`);
  }
}
const faces = [];
const live = (holder, mood) => (faces.push(new Kooshi(holder, mood)), faces.at(-1));

$('#moods').innerHTML = [['idle', 'کوش؟'], ['open', 'گشنمه!'], ['chew', 'دارم می‌خورم.'], ['happy', 'پیداش کردم.']]
  .map(([m, t]) => `<div class="mood"><div data-mood="${m}"></div><p>${t}</p><span class="get"><a href="assets/mascot-${m}.svg" download>SVG</a><a href="assets/mascot-${m}.png" download>PNG</a></span></div>`).join('');
document.querySelectorAll('[data-mood]').forEach((e) => live(e, e.dataset.mood));
const hero = live($('#hero-face')), taster = live($('#taster'));
live($('#last'), 'open');
hero.svg.addEventListener('pointerenter', () => hero.set('happy'));
hero.svg.addEventListener('pointerleave', () => hero.set('idle'));

/* The brand test: does it make things simpler? Then it gets eaten. */
let turn = 0;
$('#ideas').addEventListener('click', async ({ target }) => {
  const b = target.closest('button');
  if (!b) return;
  const mine = ++turn;
  if (b.dataset.no) {
    b.className = 'refused';
    taster.set('idle');
    taster.shake = performance.now() + 700;
    $('#says').textContent = b.dataset.no;
    return;
  }
  taster.set('open');
  if (!calm) {
    const bite = Object.assign(document.createElement('span'), { className: 'bite', textContent: b.textContent });
    document.body.append(bite);
    const at = (r, dy, s) => `translate(${r.x + r.width / 2}px,${r.y + r.height / 2 + dy}px) translate(-50%,-50%) scale(${s})`;
    const from = b.getBoundingClientRect(), to = taster.svg.getBoundingClientRect();
    await bite.animate([{ transform: at(from, 0, 1) }, { transform: at(to, -to.height * 0.4, 0.7), offset: 0.6 }, { transform: at(to, to.height * 0.28, 0.1) }], { duration: 560, easing: 'ease-in-out' }).finished;
    bite.remove();
  }
  b.className = 'eaten';
  if (mine !== turn) return;
  taster.set('chew');
  $('#says').textContent = 'هوم…';
  await wait(900);
  if (mine !== turn) return;
  taster.set('happy');
  $('#says').textContent = b.dataset.yes;
});

document.querySelectorAll('#bands button').forEach((b) => {
  const { hex } = b.dataset, small = b.appendChild(Object.assign(document.createElement('small'), { textContent: hex }));
  b.addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(hex);
    } catch {
      const t = document.body.appendChild(Object.assign(document.createElement('textarea'), { value: hex }));
      t.select(); document.execCommand('copy'); t.remove();
    }
    small.textContent = 'کپی شد';
    setTimeout(() => (small.textContent = hex), 1200);
  });
});
$('#weight').addEventListener('input', (e) => ($('#sample').style.fontWeight = e.target.value));

document.querySelectorAll('.films video').forEach((v) => {
  const gone = () => {
    if (!v.isConnected) return;
    v.parentElement.querySelector('.get').remove();
    v.replaceWith(Object.assign(document.createElement('div'), { className: 'soon', textContent: 'هنوز سر صحنه‌ام.' }));
  };
  v.addEventListener('error', gone);
  v.addEventListener('play', () => document.querySelectorAll('.films video').forEach((o) => o !== v && o.pause()));
  if (v.error) gone();
});

const GROUPS = [
  [5, 1080, 1920, [['story-1-poolam-koosh', 'استوری، پولم کوش؟'], ['story-2-goshname', 'استوری، گشنمه'], ['story-3-koja-raft', 'استوری، کجا رفت'], ['story-4-bi-internet', 'استوری، بی‌اینترنت'], ['story-5-mah-e-bad', 'استوری، ماه بعد']]],
  [5, 1080, 1350, [['post-1-in-chi-bood', 'پست، این چی بود؟'], ['post-2-nasihat-nadare', 'پست، بی‌نصیحت'], ['post-3-hame-ja', 'پست، همه‌جا'], ['post-4-dahanam-ghorse', 'پست، دهنم قرصه'], ['square-peyda-shod', 'مربعی، پیدا شد']]],
  [1, 1500, 500, [['banner-1500x500', 'بنر ایکس و تلگرام']]],
  [4, 1080, 1920, [['store-1-koja-raft', 'اپ، کجا رفت'], ['store-2-share', 'اپ، اشتراک‌گذاری'], ['store-3-in-chi-bood', 'اپ، می‌پرسه'], ['store-4-az-koja', 'اپ، از کجا اومد'], ['store-5-tarakonesh', 'اپ، تراکنش‌ها'], ['store-6-mah-e-bad', 'اپ، ماه بعد'], ['store-7-chi-avaz-shod', 'اپ، چی عوض شد'], ['poster-qr-android', 'پوستر QR اندروید']]],
];
$('#gallery').innerHTML = GROUPS.map(([n, w, h, files]) => `<div class="g${n === 1 ? ' one' : ''}" style="--n:${n}">${files.map(([f, t]) =>
  `<figure><img src="assets/${f}.png" width="${w}" height="${f.startsWith('square') ? 1080 : h}" loading="lazy" alt="${t}"><figcaption>${t}<span class="get"><a href="assets/${f}.png" download>PNG</a></span></figcaption></figure>`).join('')}</div>`).join('');

let previous = performance.now();
requestAnimationFrame(function loop(now) {
  const dt = Math.min(0.033, Math.max(0, now - previous) / 1000);
  previous = now;
  faces.forEach((k) => k.visible && k.draw(now, dt));
  requestAnimationFrame(loop);
});
