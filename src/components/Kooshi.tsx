import { useEffect, useId, useRef, type Ref } from 'react';
import type { Persona } from '../domain/types';

export type Mood = 'idle' | 'open' | 'chew' | 'wow' | 'happy';

/** Mouth shape, relative to the body radius: half width, upper lip, lower lip, vertical centre. */
interface Mouth {
  width: number;
  upper: number;
  lower: number;
  y: number;
}
const MOUTHS: Record<Mood, Mouth> = {
  idle: { width: 0.4, upper: -0.05, lower: 0.3, y: -0.16 },
  open: { width: 0.5, upper: 0.46, lower: 0.5, y: -0.14 },
  chew: { width: 0.3, upper: 0.02, lower: 0.11, y: -0.24 },
  wow: { width: 0.16, upper: 0.15, lower: 0.18, y: -0.24 },
  happy: { width: 0.52, upper: -0.03, lower: 0.46, y: -0.1 },
};
const MOUTH_KEYS = ['width', 'upper', 'lower', 'y'] as const;
/** How hard the body bounces when the mood changes. */
const BOUNCE: Record<Mood, number> = { idle: 0, open: 1.1, chew: -1.7, happy: 2.2, wow: 1.4 };
const BODY = { x: 150, y: 146, radius: 104 };
const MOUTH_POINTS = 56;

function mouthPath({ width, upper, lower, y }: Mouth): string {
  const points = Array.from({ length: MOUTH_POINTS }, (_, i) => {
    const angle = (i / MOUTH_POINTS) * Math.PI * 2;
    const cos = Math.cos(angle);
    const sin = Math.sin(angle);
    const px = BODY.x + width * Math.sign(cos) * Math.abs(cos) ** 0.85 * BODY.radius;
    const py = BODY.y - (y + (sin > 0 ? upper : lower) * sin) * BODY.radius;
    return `${px.toFixed(1)} ${py.toFixed(1)}`;
  });
  return `M${points.join('L')}Z`;
}

interface Props {
  mood?: Mood;
  /** Dresses Kooshi up for the onboarding result. */
  costume?: Persona;
  height: number | string;
  mouthRef?: Ref<SVGPathElement>;
}

/** The mascot: a round coin eater whose curl is a question mark. Its eyes follow the pointer. */
export function Kooshi({ mood = 'idle', costume, height, mouthRef }: Props) {
  const svg = useRef<SVGSVGElement>(null);
  const moodRef = useRef(mood);
  const bounce = useRef(0);
  const id = useId().replace(/\W/g, '');

  useEffect(() => {
    if (moodRef.current !== mood) bounce.current = BOUNCE[mood];
    moodRef.current = mood;
  }, [mood]);
  useEffect(() => animate(svg.current!, moodRef, bounce), [costume]);

  const hasHat = costume === 'saver' || costume === 'host';
  const mouth = mouthPath(MOUTHS[mood]);
  return (
    <svg
      ref={svg}
      viewBox="0 -24 300 314"
      role="img"
      aria-label="کوشی"
      style={{ height, width: 'auto', overflow: 'visible' }}
    >
      <defs>
        <clipPath id={`${id}-body`}>
          <circle cx="150" cy="146" r="104" />
        </clipPath>
        <clipPath id={`${id}-mouth`}>
          <path data-part="mouth" d={mouth} />
        </clipPath>
      </defs>
      <ellipse data-part="shadow" cx="150" cy="276" rx="70" ry="9" fill="#23302f" opacity=".14" />
      <g data-part="body">
        <g fill="#f2991c">
          <rect x="103" y="232" width="36" height="42" rx="18" />
          <rect x="161" y="232" width="36" height="42" rx="18" />
        </g>
        {!hasHat && (
          <g data-part="curl">
            <path
              d="M150 48 C150 30 172 27 171 9 C170 -10 141 -13 134 6"
              fill="none"
              stroke="#f2991c"
              strokeWidth="15"
              strokeLinecap="round"
            />
          </g>
        )}
        <circle cx="150" cy="146" r="104" fill="#f2991c" />
        <circle cx="150" cy="132" r="104" fill="#ffbf3f" clipPath={`url(#${id}-body)`} />
        <g fill="#ff9a4a" opacity=".75">
          <ellipse cx="78" cy="152" rx="15" ry="10" />
          <ellipse cx="222" cy="152" rx="15" ry="10" />
        </g>
        <path ref={mouthRef} data-part="mouth" d={mouth} fill="#6b2136" />
        <g clipPath={`url(#${id}-mouth)`}>
          <ellipse data-part="tongue" cx="150" cy="190" rx="33" ry="24" fill="#ff7d92" />
        </g>
        {[112, 188].map((x) => (
          <g key={x} data-part="eye" style={{ transformOrigin: `${x}px 100px` }}>
            <circle cx={x} cy="100" r="31" fill="#fff" />
            <g data-part="pupil">
              <circle cx={x} cy="100" r="17" fill="#2b2238" />
              <circle cx={x + 6} cy="93" r="6" fill="#fff" />
            </g>
          </g>
        ))}
        {costume && <Costume persona={costume} bodyClip={`url(#${id}-body)`} />}
      </g>
    </svg>
  );
}

function Costume({ persona, bodyClip }: { persona: Persona; bodyClip: string }) {
  switch (persona) {
    case 'blindfold':
      return (
        <>
          <path d="M46 92H254V110H46Z" fill="#5c55c4" clipPath={bodyClip} />
          <path
            d="M112 64H188C216 64 228 80 226 102C224 126 204 136 184 132C168 129 162 118 150 118C138 118 132 129 116 132C96 136 76 126 74 102C72 80 84 64 112 64Z"
            fill="#7a72e6"
          />
          <path
            d="M96 100q15 13 30 0M174 100q15 13 30 0"
            fill="none"
            stroke="#fff"
            strokeWidth="6"
            strokeLinecap="round"
          />
        </>
      );
    case 'host':
      return (
        <g transform="rotate(9 160 50)">
          <path d="M112 54L160 -42L208 54Q160 72 112 54Z" fill="#ff6f8b" />
          <path d="M160 -42L208 54Q190 61 170 63Z" fill="#ea4f70" />
          <path d="M136 8Q160 20 182 4L191 21Q160 40 126 27Z" fill="#fff" opacity=".9" />
          <circle cx="160" cy="-42" r="15" fill="#6fd3c0" />
        </g>
      );
    case 'saver':
      return (
        <>
          <path d="M96 56L86 -8L122 20L150 -26L178 20L214 -8L204 56Q150 74 96 56Z" fill="#ffe27a" />
          <path d="M99 44Q150 62 201 44L204 56Q150 74 96 56Z" fill="#f5c22f" />
          <circle cx="150" cy="32" r="9" fill="#ff6f8b" />
        </>
      );
    case 'shopper':
      return (
        <g transform="translate(222 196)">
          <path
            d="M16 14V4a14 14 0 0 1 28 0V14"
            fill="none"
            stroke="#c93a6b"
            strokeWidth="6"
            strokeLinecap="round"
          />
          <path d="M4 12H56L62 78H-2Z" fill="#ff7fae" />
          <path d="M46 12H56L62 78H46Z" fill="#ee5f95" />
        </g>
      );
  }
}

/** Springs for the mouth and the bouncing body, written straight to the SVG on every frame. */
function animate(
  svg: SVGSVGElement,
  mood: { current: Mood },
  bounce: { current: number },
): () => void {
  const parts = (name: string) => [...svg.querySelectorAll<SVGElement>(`[data-part="${name}"]`)];
  const mouths = parts('mouth');
  const eyes = parts('eye');
  const pupils = parts('pupil');
  const [tongue] = parts('tongue');
  const [body] = parts('body');
  const [shadow] = parts('shadow');
  const curl = parts('curl').at(0);
  const isCalm = matchMedia('(prefers-reduced-motion: reduce)').matches;

  const mouth = { ...MOUTHS[mood.current] };
  const speed: Mouth = { width: 0, upper: 0, lower: 0, y: 0 };
  const pointer = { x: innerWidth / 2, y: innerHeight };
  const look = { x: 0, y: 0 };
  let stretch = 0;
  let stretchSpeed = 0;
  const start = performance.now();
  let previous = start;
  let frame = 0;

  const onPointer = (event: PointerEvent) => {
    pointer.x = event.clientX;
    pointer.y = event.clientY;
  };
  const draw = (now: number) => {
    const dt = Math.min(0.033, (now - previous) / 1000);
    const time = (now - start) / 1000;
    previous = now;

    const target = MOUTHS[mood.current];
    for (const key of MOUTH_KEYS) {
      if (isCalm) mouth[key] = target[key];
      else {
        speed[key] += ((target[key] - mouth[key]) * 230 - speed[key] * 19) * dt;
        mouth[key] += speed[key] * dt;
      }
    }
    const shape = { ...mouth };
    if (mood.current === 'chew' && !isCalm) {
      shape.lower += 0.07 * Math.sin(time * 19);
      shape.width += 0.05 * Math.cos(time * 19);
    }
    const path = mouthPath(shape);
    mouths.forEach((m) => m.setAttribute('d', path));
    tongue.setAttribute('cy', String(149 - (shape.y - shape.lower) * BODY.radius));

    if (bounce.current && !isCalm) stretchSpeed = bounce.current;
    bounce.current = 0;
    stretchSpeed += (-stretch * 170 - stretchSpeed * 11) * dt;
    stretch += stretchSpeed * dt;
    const breath = isCalm ? 0 : Math.sin(time * 2.1);
    const height = stretch + breath * 0.012;
    body.setAttribute(
      'transform',
      `translate(150 270) scale(${1 - height * 0.7} ${1 + height}) translate(-150 -270)`,
    );
    shadow.setAttribute('rx', String(70 * (1 - height)));

    const box = svg.getBoundingClientRect();
    const dx = (pointer.x - box.x - box.width / 2) / 260;
    const dy = (pointer.y - box.y - box.height * 0.4) / 260;
    const distance = Math.max(1, Math.hypot(dx, dy));
    look.x += (dx / distance - look.x) * 0.14;
    look.y += (dy / distance - look.y) * 0.14;
    const isBlinking = !isCalm && time % 4.2 > 4.05;
    eyes.forEach((eye) => (eye.style.transform = `scaleY(${isBlinking ? 0.08 : 1})`));
    pupils.forEach((pupil) =>
      pupil.setAttribute('transform', `translate(${look.x * 11} ${look.y * 11})`),
    );
    curl?.setAttribute('transform', `rotate(${breath * 4 - stretch * 60 + look.x * 7} 150 50)`);

    frame = requestAnimationFrame(draw);
  };

  addEventListener('pointermove', onPointer);
  frame = requestAnimationFrame(draw);
  return () => {
    cancelAnimationFrame(frame);
    removeEventListener('pointermove', onPointer);
  };
}
