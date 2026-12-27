// The page works without this file. It adds Kooshi, the sounds and one small game.
document.documentElement.classList.add('js');
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, calm ? ms / 2 : ms));

/* One system at a time: the visitor's own, until they choose the other one. */
const chooseSystem = (name) => {
  document.documentElement.dataset.system = name;
  document
    .querySelectorAll('.systems button')
    .forEach((b) => b.setAttribute('aria-pressed', b.dataset.choose === name));
};
const agent = navigator.userAgent;
// An iPad calls itself a Mac, but no Mac has a touch screen.
const isApplePhone =
  /iPhone|iPad|iPod/.test(agent) || (/Mac/.test(agent) && navigator.maxTouchPoints > 1);
chooseSystem(
  isApplePhone
    ? 'iphone'
    : /Android/.test(agent)
      ? 'android'
      : /Windows/.test(agent)
        ? 'windows'
        : /Linux|X11/.test(agent)
          ? 'linux'
          : 'mac',
);
document.querySelectorAll('.systems, .other').forEach((element) => (element.hidden = false));
document
  .querySelectorAll('[data-choose]')
  .forEach((b) => b.addEventListener('click', () => chooseSystem(b.dataset.choose)));

/* Sounds are made here, not loaded, and only ever answer a click. */

let audio;
let soundOn = true;
try {
  soundOn = localStorage.getItem('sound') !== 'off';
} catch {
  // Storage is blocked: the choice lasts until the page closes.
}
function tone(from, to, start, length, volume, type = 'sine') {
  const at = audio.currentTime + start;
  const source = audio.createOscillator();
  const gain = audio.createGain();
  source.type = type;
  source.frequency.setValueAtTime(from, at);
  source.frequency.exponentialRampToValueAtTime(to, at + length);
  gain.gain.setValueAtTime(0.0001, at);
  gain.gain.exponentialRampToValueAtTime(volume, at + 0.008);
  gain.gain.exponentialRampToValueAtTime(0.0001, at + length);
  source.connect(gain).connect(audio.destination);
  source.start(at);
  source.stop(at + length);
}
function crunch(start) {
  const length = 0.07;
  const buffer = audio.createBuffer(1, audio.sampleRate * length, audio.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < data.length; i++)
    data[i] = (Math.random() * 2 - 1) * (1 - i / data.length) ** 2;
  const source = new AudioBufferSourceNode(audio, { buffer });
  const filter = new BiquadFilterNode(audio, { type: 'bandpass', frequency: 1300, Q: 0.8 });
  const gain = new GainNode(audio, { gain: 0.3 });
  source.connect(filter).connect(gain).connect(audio.destination);
  source.start(audio.currentTime + start);
}
const SOUNDS = {
  tap: () => tone(520, 340, 0, 0.07, 0.12),
  open: () => tone(190, 520, 0, 0.17, 0.16),
  chew: () => [0, 0.15, 0.3, 0.45].forEach(crunch),
  happy: () => {
    tone(660, 660, 0, 0.14, 0.1, 'triangle');
    tone(990, 990, 0.1, 0.24, 0.1, 'triangle');
  },
  boing: () => {
    tone(230, 560, 0, 0.1, 0.16);
    tone(560, 260, 0.09, 0.2, 0.13);
  },
};
function play(name) {
  if (!soundOn) return;
  audio ??= new AudioContext();
  void audio.resume();
  SOUNDS[name]();
}

const soundButton = document.querySelector('#sound');
const showSound = () => soundButton.setAttribute('aria-pressed', soundOn);
soundButton.hidden = false;
showSound();
soundButton.addEventListener('click', () => {
  soundOn = !soundOn;
  showSound();
  play('happy');
  try {
    localStorage.setItem('sound', soundOn ? 'on' : 'off');
  } catch {
    // See above.
  }
});
addEventListener('click', (event) => {
  if (event.target.closest('summary, nav a, .contact a, [data-choose]')) play('tap');
});

/* The app in the frame has no sounds of its own; it says what happened. */
const frame = document.querySelector('.app iframe');
addEventListener('message', ({ source, data }) => {
  if (source !== frame.contentWindow) return;
  if (data === 'kooshi:tap') play('tap');
  if (data === 'kooshi:eat') play('chew');
});

/* Kooshi: the same face as in the app (src/components/Kooshi.tsx). */

const EYES = [88, 212];
const FACES = {
  idle: { y: 150, w: 0, up: 0, low: 0, top: 57, bottom: 57, pupil: 26 },
  open: { y: 188, w: 84, up: 48, low: 52, top: 60, bottom: 60, pupil: 23 },
  chew: { y: 148, w: 36, up: 9, low: 11, top: 46, bottom: 40, pupil: 26 },
  happy: { y: 142, w: 60, up: -6, low: 42, top: 57, bottom: 26, pupil: 26 },
};
const lens = (x, y, w, up, low, square = 1) => {
  const points = Array.from({ length: 48 }, (_, i) => {
    const angle = (i / 48) * Math.PI * 2;
    const cos = Math.cos(angle);
    const sin = Math.sin(angle);
    const px = x + w * Math.sign(cos) * Math.abs(cos) ** square;
    return `${px.toFixed(1)} ${(y - (sin > 0 ? up : low) * sin).toFixed(1)}`;
  });
  return `M${points.join('L')}Z`;
};

const pointer = { x: 0, y: 0, at: -Infinity };
addEventListener('pointermove', (e) =>
  Object.assign(pointer, { x: e.clientX, y: e.clientY, at: performance.now() }),
);

let count = 0;
class Kooshi {
  constructor(holder) {
    const id = `eye${count++}`;
    const eyesOnly = 'eyes' in holder.dataset;
    holder.innerHTML = `<svg viewBox="-4 -2 308 ${eyesOnly ? 132 : 244}" role="img" aria-label="کوشی"><g>${EYES.map(
      (
        x,
      ) => `<clipPath id="${id}-${x}"><path data-eye="${x}"/></clipPath><path data-eye="${x}" fill="#fff"/>
        <g clip-path="url(#${id}-${x})"><circle data-pupil="${x}" fill="#0f0f0e"/></g>`,
    ).join(
      '',
    )}<g fill="none" stroke="#ffb92e" stroke-width="9" stroke-linecap="round"><circle cx="88" cy="64" r="60"/><circle cx="212" cy="64" r="60"/><path d="M28 54L4 45M272 54L296 45"/></g>
      ${eyesOnly ? '' : '<path data-mouth fill="#fff"/>'}</g></svg>`;
    this.svg = holder.firstChild;
    this.body = this.svg.firstChild;
    this.eyes = [...this.svg.querySelectorAll('[data-eye]')];
    this.pupils = [...this.svg.querySelectorAll('[data-pupil]')];
    this.mouth = this.svg.querySelector('[data-mouth]');
    this.mood = holder.dataset.mood ?? 'idle';
    this.face = { ...FACES[this.mood] };
    this.speed = Object.fromEntries(Object.keys(this.face).map((key) => [key, 0]));
    this.look = { x: -0.6, y: 0.5 };
    this.jump = 0;
    this.jumpSpeed = 0;
    this.visible = true;
    new IntersectionObserver(([entry]) => (this.visible = entry.isIntersecting)).observe(this.svg);
    this.draw(performance.now(), 0.016);
  }
  set(mood) {
    if (mood !== this.mood) this.jumpSpeed = { open: 1.1, chew: -1.7, happy: 2, idle: 0 }[mood];
    this.mood = mood;
  }
  target(now) {
    if (now - pointer.at > 2500) {
      const spots = [
        [-0.75, 0.55],
        [0.8, 0.5],
        [0.7, -0.4],
        [-0.8, -0.1],
      ];
      const [x, y] = calm ? spots[0] : spots[Math.floor(now / 1700) % spots.length];
      return { x, y };
    }
    const box = this.svg.getBoundingClientRect();
    const x = (pointer.x - box.x - box.width / 2) / 220;
    const y = (pointer.y - box.y - box.height * 0.3) / 220;
    const far = Math.max(1, Math.hypot(x, y));
    return { x: x / far, y: y / far };
  }
  draw(now, dt) {
    const { face, speed, look } = this;
    const goal = FACES[this.mood];
    for (const key in face) {
      if (calm) face[key] = goal[key];
      else {
        speed[key] += ((goal[key] - face[key]) * 230 - speed[key] * 20) * dt;
        face[key] += speed[key] * dt;
      }
    }
    const f = { ...face };
    if (this.mood === 'idle' && f.w < 3) f.w = 0;
    if (this.mood === 'chew' && !calm) {
      f.low += 7 * Math.sin(now / 53);
      f.w += 6 * Math.cos(now / 53);
    }
    if (!calm && now % 4200 > 4050) f.top = f.bottom = 4;
    this.eyes.forEach((eye) =>
      eye.setAttribute('d', lens(+eye.dataset.eye, 64, 57, f.top, f.bottom)),
    );
    this.mouth?.setAttribute('d', lens(150, f.y, f.w, f.up, f.low, 0.85));
    const goalLook = this.target(now);
    const ease = calm ? 1 : 1 - Math.exp(-dt * 11);
    look.x += (goalLook.x - look.x) * ease;
    look.y += (goalLook.y - look.y) * ease;
    const reach = 57 - f.pupil - 5;
    const lift = Math.max(0, 57 - f.bottom) * 0.45;
    this.pupils.forEach((p) => {
      p.setAttribute('cx', +p.dataset.pupil + look.x * reach);
      p.setAttribute('cy', 64 - lift + look.y * reach * (lift ? 0.4 : 1));
      p.setAttribute('r', f.pupil);
    });
    this.jumpSpeed += (-this.jump * 170 - this.jumpSpeed * 11) * dt;
    this.jump += this.jumpSpeed * dt;
    this.body.setAttribute(
      'transform',
      `translate(150 120) scale(${1 - this.jump * 0.6} ${1 + this.jump}) translate(-150 -120)`,
    );
  }
  /** Something falls into the mouth; then Kooshi chews and smiles. */
  async eat(from, text) {
    this.set('open');
    play('open');
    await wait(180);
    if (!calm) {
      const start = from.getBoundingClientRect();
      const end = this.mouth.getBoundingClientRect();
      const bite = Object.assign(document.createElement('span'), {
        className: 'bite',
        textContent: text,
      });
      document.body.append(bite);
      const at = (box, dy, scale, turn) =>
        `translate(${box.x + box.width / 2}px, ${box.y + box.height / 2 + dy}px) translate(-50%, -50%) scale(${scale}) rotate(${turn}deg)`;
      const top = {
        ...start.toJSON(),
        x: (start.x + end.x) / 2,
        y: Math.min(start.y, end.y),
        width: (start.width + end.width) / 2,
      };
      await bite.animate(
        [
          { transform: at(start, 0, 1, 0) },
          { transform: at(top, -60, 0.75, -8), offset: 0.6 },
          { transform: at(end, 0, 0.1, 14) },
        ],
        { duration: 540, easing: 'ease-in-out' },
      ).finished;
      bite.remove();
    }
    this.set('chew');
    play('chew');
  }
}

const faces = new Map(
  [...document.querySelectorAll('.kooshi')].map((holder) => [holder, new Kooshi(holder)]),
);
let previous = performance.now();
const loop = (now) => {
  const dt = Math.min(0.033, (now - previous) / 1000);
  previous = now;
  faces.forEach((k) => k.visible && k.draw(now, dt));
  requestAnimationFrame(loop);
};
requestAnimationFrame(loop);

/* The film waits behind one button, and brings it back at the end. */
const film = document.querySelector('.film video');
const start = Object.assign(document.createElement('button'), {
  type: 'button',
  className: 'button',
  innerHTML:
    'پولم کوش؟ <svg viewBox="0 0 17 20" fill="currentColor" aria-hidden="true"><path d="M17 1v18L1 10Z"/></svg>',
});
start.setAttribute('aria-label', 'پخش ویدیو');
film.controls = false;
film.after(start);
start.addEventListener('click', () => {
  film.muted = !soundOn;
  void film.play();
});
film.addEventListener('play', () => {
  film.controls = true;
  start.style.display = 'none';
});
film.addEventListener('ended', () => {
  film.controls = false;
  start.style.display = '';
  film.load();
});

/* Answers slide open and shut. Without this script they still open, just at once. */
document.querySelectorAll('.faq details').forEach((item) => {
  const summary = item.querySelector('summary');
  const answer = item.querySelector('p');
  let sliding;
  summary.addEventListener('click', (event) => {
    if (calm) return;
    event.preventDefault();
    const from = item.offsetHeight;
    const opening = !item.open || item.classList.contains('closing');
    sliding?.cancel();
    item.open = true;
    item.classList.toggle('closing', !opening);
    const line = item.offsetHeight - item.clientHeight;
    const to = summary.offsetHeight + line + (opening ? answer.offsetHeight : 0);
    const timing = { duration: opening ? 380 : 280, easing: 'cubic-bezier(0.2, 0, 0, 1)' };
    sliding = item.animate({ height: [`${from}px`, `${to}px`] }, timing);
    sliding.onfinish = () => {
      if (!opening) item.open = false;
      item.classList.remove('closing');
    };
  });
});

/* Poke a face and it jumps. */
faces.forEach((kooshi, holder) => {
  if ('eyes' in holder.dataset) return;
  holder.addEventListener('click', () => {
    kooshi.jumpSpeed = -2.6;
    play('boing');
  });
});

/* The download button feeds Kooshi. The link itself works as usual. */

const hero = faces.get(document.querySelector('#hero-face'));
document.querySelectorAll('[data-feed]').forEach((button) =>
  button.addEventListener('click', async () => {
    await hero.eat(button, button.dataset.feed);
    await wait(800);
    hero.set('happy');
    play('happy');
  }),
);

/* A taste of the questions the app asks first. */

const QUESTIONS = [
  [
    'شب کجا می‌خوابی؟',
    [
      ['خونه‌ی مامان‌اینا', 'غذای مامان، مفتی!'],
      ['مستأجرم', 'دهن صاحب‌خونه سرویس!'],
      ['خونه‌ی خودم', 'منم راه می‌دی؟'],
      ['هیچ‌کدوم', 'مرموز! خوشم اومد.'],
    ],
  ],
  [
    'قسط هم داری؟',
    [
      ['یکی دو تا', 'همه دارن، غصه نخور.'],
      ['نپرس، زیاد', 'باشه باشه، نپرسیدم!'],
      ['ندارم', 'خوش به حالت!'],
    ],
  ],
  [
    'هر ماه به کی پول می‌زنی؟',
    [
      ['خانواده', 'چه آدم حسابی‌ای!'],
      ['پس‌انداز خودم', 'چه اراده‌ای!'],
      ['هر دو', 'برای من چی می‌مونه؟'],
      ['هیچ‌کدوم', 'حتی به من؟'],
    ],
  ],
];
const game = document.querySelector('#play');
const say = game.querySelector('.say');
const answers = game.querySelector('.answers');
const player = faces.get(game.querySelector('.kooshi'));
function ask(index) {
  const [question, options] = QUESTIONS[index % QUESTIONS.length];
  say.textContent = question;
  answers.replaceChildren(
    ...options.map(([text, reply]) => {
      const button = Object.assign(document.createElement('button'), {
        type: 'button',
        textContent: text,
      });
      button.addEventListener('click', async () => {
        answers.querySelectorAll('button').forEach((b) => (b.disabled = true));
        await player.eat(button, text);
        say.textContent = reply;
        await wait(900);
        player.set('happy');
        play('happy');
        await wait(1000);
        player.set('idle');
        ask(index + 1);
      });
      return button;
    }),
  );
}
ask(0);

/* The story lights up line by line. */

const lines = [...document.querySelectorAll('.story span')];
const light = () =>
  lines.forEach((line) =>
    line.classList.toggle('lit', line.getBoundingClientRect().top < innerHeight * 0.68),
  );
addEventListener('scroll', light, { passive: true });
addEventListener('resize', light);
light();

const seen = new IntersectionObserver(
  (entries) => entries.forEach((e) => e.isIntersecting && e.target.classList.add('seen')),
  { threshold: 0.12 },
);
document.querySelectorAll('.reveal').forEach((element) => seen.observe(element));

const last = faces.get(document.querySelector('#last-face'));
new IntersectionObserver(([entry]) => last.set(entry.isIntersecting ? 'happy' : 'idle'), {
  threshold: 0.6,
}).observe(last.svg);
