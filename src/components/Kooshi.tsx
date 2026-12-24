import { useEffect, useId, useRef, type ReactNode, type Ref } from 'react';
import type { Persona } from '../domain/types';

export type Mood = 'idle' | 'open' | 'chew' | 'wow' | 'happy';

/** Sizes in SVG units. `upper` and `lower` are how far the lips and lids are from their centre line. */
interface Face {
  mouthWidth: number;
  mouthUpper: number;
  mouthLower: number;
  eyeUpper: number;
  eyeLower: number;
  pupil: number;
}
const EYE = { y: 64, left: 88, right: 212, radius: 57 };
const MOUTH_Y = 190;
const FACES: Record<Mood, Face> = {
  // At rest there is no mouth at all: just two eyes looking for the money.
  idle: { mouthWidth: 0, mouthUpper: 0, mouthLower: 0, eyeUpper: 57, eyeLower: 57, pupil: 26 },
  open: { mouthWidth: 84, mouthUpper: 48, mouthLower: 52, eyeUpper: 60, eyeLower: 60, pupil: 23 },
  chew: { mouthWidth: 36, mouthUpper: 9, mouthLower: 11, eyeUpper: 46, eyeLower: 40, pupil: 26 },
  wow: { mouthWidth: 19, mouthUpper: 20, mouthLower: 22, eyeUpper: 61, eyeLower: 61, pupil: 18 },
  happy: { mouthWidth: 60, mouthUpper: -6, mouthLower: 42, eyeUpper: 57, eyeLower: 26, pupil: 26 },
};
const FACE_KEYS = Object.keys(FACES.idle) as (keyof Face)[];
/** How hard the eyes jump when the mood changes. */
const BOUNCE: Record<Mood, number> = { idle: 0, open: 1.1, chew: -1.7, happy: 2, wow: 1.4 };
const POINTS = 48;
/** After this long without the pointer moving, the eyes start searching on their own. */
const WANDER_AFTER = 2500;

/** A closed shape whose upper and lower halves have their own height; negative bends it inwards. */
function lens(x: number, y: number, width: number, upper: number, lower: number, square = 1) {
  const points = Array.from({ length: POINTS }, (_, i) => {
    const angle = (i / POINTS) * Math.PI * 2;
    const cos = Math.cos(angle);
    const sin = Math.sin(angle);
    const px = x + width * Math.sign(cos) * Math.abs(cos) ** square;
    const py = y - (sin > 0 ? upper : lower) * sin;
    return `${px.toFixed(1)} ${py.toFixed(1)}`;
  });
  return `M${points.join('L')}Z`;
}
const mouthPath = (f: Face) => lens(150, MOUTH_Y, f.mouthWidth, f.mouthUpper, f.mouthLower, 0.85);
const eyePath = (x: number, f: Face) => lens(x, EYE.y, EYE.radius, f.eyeUpper, f.eyeLower);

interface Props {
  mood?: Mood;
  /** Changes the pupils for the onboarding result. */
  persona?: Persona;
  height: number | string;
  /** For small sizes: leaves out the room for the mouth. */
  eyesOnly?: boolean;
  mouthRef?: Ref<SVGPathElement>;
}

/** The mascot: two eyes in the dark, and a mouth when there is something to eat. */
export function Kooshi({ mood = 'idle', persona, height, eyesOnly, mouthRef }: Props) {
  const svg = useRef<SVGSVGElement>(null);
  const moodRef = useRef(mood);
  const bounce = useRef(0);
  const id = useId().replace(/\W/g, '');
  const isAsleep = persona === 'blindfold';

  useEffect(() => {
    if (moodRef.current !== mood) bounce.current = BOUNCE[mood];
    moodRef.current = mood;
  }, [mood]);
  useEffect(() => animate(svg.current!, moodRef, bounce, isAsleep), [isAsleep]);

  const face = FACES[mood];
  return (
    <svg
      ref={svg}
      viewBox={eyesOnly ? '28 4 244 120' : '20 0 260 240'}
      role="img"
      aria-label="کوشی"
      style={{ height, width: 'auto', overflow: 'visible' }}
    >
      <g data-part="body">
        {[EYE.left, EYE.right].map((x) => (
          <g key={x}>
            <clipPath id={`${id}-${x}`}>
              <path data-eye={x} d={eyePath(x, face)} />
            </clipPath>
            <path data-eye={x} d={eyePath(x, face)} fill="#fff" />
            <g clipPath={`url(#${id}-${x})`}>
              <g data-part="pupil" data-x={x} transform={`translate(${x - 18} ${EYE.y + 14})`}>
                {persona ? PUPILS[persona] : <circle r="26" fill={INK} />}
              </g>
            </g>
          </g>
        ))}
        {!eyesOnly && <path ref={mouthRef} data-part="mouth" d={mouthPath(face)} fill="#fff" />}
      </g>
    </svg>
  );
}

const INK = '#0f0f0e';
/** Drawn around 0,0 and as large as the usual pupil. */
const PUPILS: Record<Persona, ReactNode> = {
  // A keyhole: this one is a safe.
  saver: <path d="M0-28a17 17 0 0 1 9 31.4L16 28H-16L-9 3.4A17 17 0 0 1 0-28Z" fill={INK} />,
  host: (
    <path
      d="M0 27C-12 17-30 5-30-10-30-20-22-27-14-27-7-27-2-23 0-18 2-23 7-27 14-27 22-27 30-20 30-10 30 5 12 17 0 27Z"
      fill={INK}
    />
  ),
  shopper: (
    <g fill="none" stroke={INK} strokeWidth="9" strokeLinecap="round">
      <path d="M17-23L-17 23" />
      <circle cx="-17" cy="-15" r="8.5" />
      <circle cx="17" cy="15" r="8.5" />
    </g>
  ),
  blindfold: null,
};

/** Springs for the face, written straight to the SVG on every frame. */
function animate(
  svg: SVGSVGElement,
  mood: { current: Mood },
  bounce: { current: number },
  isAsleep: boolean,
): () => void {
  const eyes = [...svg.querySelectorAll<SVGPathElement>('[data-eye]')];
  const pupils = [...svg.querySelectorAll<SVGGElement>('[data-part="pupil"]')];
  const body = svg.querySelector('[data-part="body"]')!;
  const mouth = svg.querySelector('[data-part="mouth"]');
  const hasShapes = !pupils[0].querySelector('circle:only-child');
  const isCalm = matchMedia('(prefers-reduced-motion: reduce)').matches;

  const face = { ...FACES[mood.current] };
  const speed = Object.fromEntries(FACE_KEYS.map((key) => [key, 0])) as unknown as Face;
  const pointer = { x: 0, y: 0, movedAt: -Infinity };
  const look = { x: -0.7, y: 0.6 };
  let stretch = 0;
  let stretchSpeed = 0;
  const start = performance.now();
  let previous = start;
  let frame = 0;

  const onPointer = (event: PointerEvent) => {
    pointer.x = event.clientX;
    pointer.y = event.clientY;
    pointer.movedAt = performance.now();
  };
  /** Where to look, at most 1 away from the centre. */
  const target = (now: number) => {
    if (now - pointer.movedAt > WANDER_AFTER) {
      const spots = [
        [-0.75, 0.55],
        [0.8, 0.5],
        [0.7, -0.4],
        [-0.8, -0.1],
      ];
      const [x, y] = isCalm
        ? spots[0]
        : spots[Math.floor(Math.max(0, now - start) / 1700) % spots.length];
      return { x, y };
    }
    const box = svg.getBoundingClientRect();
    const x = (pointer.x - box.x - box.width / 2) / 220;
    const y = (pointer.y - box.y - box.height * 0.3) / 220;
    const distance = Math.max(1, Math.hypot(x, y));
    return { x: x / distance, y: y / distance };
  };
  const draw = (now: number) => {
    const dt = Math.min(0.033, (now - previous) / 1000);
    const time = (now - start) / 1000;
    previous = now;

    const goal = FACES[mood.current];
    for (const key of FACE_KEYS) {
      if (isCalm) face[key] = goal[key];
      else {
        speed[key] += ((goal[key] - face[key]) * 230 - speed[key] * 20) * dt;
        face[key] += speed[key] * dt;
      }
    }
    const shape = { ...face };
    // The spring overshoots, and a mouth of less than nothing would show as a sliver.
    if (mood.current === 'idle' && face.mouthWidth < 3) shape.mouthWidth = 0;
    if (mood.current === 'chew' && !isCalm) {
      shape.mouthLower += 7 * Math.sin(time * 19);
      shape.mouthWidth += 6 * Math.cos(time * 19);
    }
    if (hasShapes) shape.eyeLower = Math.max(shape.eyeLower, 44);
    if (isAsleep) {
      shape.eyeUpper = -8;
      shape.eyeLower = 19;
    } else if (!isCalm && time % 4.2 > 4.05) {
      shape.eyeUpper = 4;
      shape.eyeLower = 4;
    }
    eyes.forEach((eye) => eye.setAttribute('d', eyePath(Number(eye.dataset.eye), shape)));
    mouth?.setAttribute('d', mouthPath(shape));

    if (bounce.current && !isCalm) stretchSpeed = bounce.current;
    bounce.current = 0;
    stretchSpeed += (-stretch * 170 - stretchSpeed * 11) * dt;
    stretch += stretchSpeed * dt;
    body.setAttribute(
      'transform',
      `translate(150 120) scale(${1 - stretch * 0.6} ${1 + stretch}) translate(-150 -120)`,
    );

    const { x, y } = target(now);
    const ease = isCalm ? 1 : 1 - Math.exp(-dt * 11);
    look.x += (x - look.x) * ease;
    look.y += (y - look.y) * ease;
    const reach = (EYE.radius - shape.pupil - 5) * (hasShapes ? 0.35 : 1);
    // Squinting from below pushes the pupils up so they stay visible.
    const lift = Math.max(0, EYE.radius - shape.eyeLower) * 0.45;
    pupils.forEach((pupil) =>
      pupil.setAttribute(
        'transform',
        `translate(${Number(pupil.dataset.x) + look.x * reach} ${EYE.y - lift + look.y * reach * (lift ? 0.4 : 1)}) scale(${(shape.pupil / 26) * (hasShapes ? 0.82 : 1)})`,
      ),
    );
    frame = requestAnimationFrame(draw);
  };

  addEventListener('pointermove', onPointer);
  frame = requestAnimationFrame(draw);
  return () => {
    cancelAnimationFrame(frame);
    removeEventListener('pointermove', onPointer);
  };
}
