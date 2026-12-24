import { useEffect, useId, useRef, type Ref } from 'react';

export type Mood = 'idle' | 'open' | 'chew' | 'wow' | 'happy';

/** Sizes in SVG units. `upper` and `lower` are how far the lips and lids are from their centre line. */
interface Face {
  /** Close to the eyes, but clear of them in every mood. */
  mouthY: number;
  mouthWidth: number;
  mouthUpper: number;
  mouthLower: number;
  eyeUpper: number;
  eyeLower: number;
  pupil: number;
}
const EYE = { y: 64, left: 88, right: 212, radius: 57 };
const FACES: Record<Mood, Face> = {
  // At rest there is no mouth at all: just two eyes looking for the money.
  idle: {
    mouthY: 150,
    mouthWidth: 0,
    mouthUpper: 0,
    mouthLower: 0,
    eyeUpper: 57,
    eyeLower: 57,
    pupil: 26,
  },
  open: {
    mouthY: 188,
    mouthWidth: 84,
    mouthUpper: 48,
    mouthLower: 52,
    eyeUpper: 60,
    eyeLower: 60,
    pupil: 23,
  },
  chew: {
    mouthY: 148,
    mouthWidth: 36,
    mouthUpper: 9,
    mouthLower: 11,
    eyeUpper: 46,
    eyeLower: 40,
    pupil: 26,
  },
  wow: {
    mouthY: 158,
    mouthWidth: 19,
    mouthUpper: 20,
    mouthLower: 22,
    eyeUpper: 61,
    eyeLower: 61,
    pupil: 18,
  },
  happy: {
    mouthY: 142,
    mouthWidth: 60,
    mouthUpper: -6,
    mouthLower: 42,
    eyeUpper: 57,
    eyeLower: 26,
    pupil: 26,
  },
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
const mouthPath = (f: Face) => lens(150, f.mouthY, f.mouthWidth, f.mouthUpper, f.mouthLower, 0.85);
const eyePath = (x: number, f: Face) => lens(x, EYE.y, EYE.radius, f.eyeUpper, f.eyeLower);

interface Props {
  mood?: Mood;
  height: number | string;
  /** For small sizes: leaves out the room for the mouth. */
  eyesOnly?: boolean;
  mouthRef?: Ref<SVGPathElement>;
}

/** The mascot: two eyes behind round glasses, and a mouth when there is something to eat. */
export function Kooshi({ mood = 'idle', height, eyesOnly, mouthRef }: Props) {
  const svg = useRef<SVGSVGElement>(null);
  const moodRef = useRef(mood);
  const bounce = useRef(0);
  const id = useId().replace(/\W/g, '');

  useEffect(() => {
    if (moodRef.current !== mood) bounce.current = BOUNCE[mood];
    moodRef.current = mood;
  }, [mood]);
  useEffect(() => animate(svg.current!, moodRef, bounce), []);

  const face = FACES[mood];
  return (
    <svg
      ref={svg}
      viewBox={eyesOnly ? '-4 -2 308 132' : '-4 -2 308 244'}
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
                <circle r="26" fill="#0f0f0e" />
              </g>
            </g>
          </g>
        ))}
        <Glasses />
        {!eyesOnly && <path ref={mouthRef} data-part="mouth" d={mouthPath(face)} fill="#fff" />}
      </g>
    </svg>
  );
}

/** Fixed to the face, so they bounce with it while the eyes move behind them. */
const Glasses = () => (
  <g fill="none" stroke="var(--amber)" strokeWidth="9" strokeLinecap="round">
    <circle cx={EYE.left} cy={EYE.y} r="60" />
    <circle cx={EYE.right} cy={EYE.y} r="60" />
    <path d="M28 54L4 45M272 54L296 45" />
  </g>
);

/** Springs for the face, written straight to the SVG on every frame. */
function animate(
  svg: SVGSVGElement,
  mood: { current: Mood },
  bounce: { current: number },
): () => void {
  const eyes = [...svg.querySelectorAll<SVGPathElement>('[data-eye]')];
  const pupils = [...svg.querySelectorAll<SVGGElement>('[data-part="pupil"]')];
  const body = svg.querySelector('[data-part="body"]')!;
  const mouth = svg.querySelector('[data-part="mouth"]');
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
    if (!isCalm && time % 4.2 > 4.05) {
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
    const reach = EYE.radius - shape.pupil - 5;
    // Squinting from below pushes the pupils up so they stay visible.
    const lift = Math.max(0, EYE.radius - shape.eyeLower) * 0.45;
    pupils.forEach((pupil) =>
      pupil.setAttribute(
        'transform',
        `translate(${Number(pupil.dataset.x) + look.x * reach} ${EYE.y - lift + look.y * reach * (lift ? 0.4 : 1)}) scale(${shape.pupil / 26})`,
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
