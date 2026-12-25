import { useEffect, useRef, useState } from 'react';
import { ArrowDown, ArrowUp, Plus, Share, Smartphone, type LucideIcon } from 'lucide-react';
import { animate, motion, useMotionValue, useReducedMotion } from 'motion/react';
import { buttonClass } from '../components/Button';
import { Kooshi, type Mood } from '../components/Kooshi';
import { playTap } from '../platform/sounds';

/** Other apps show pages in a window of their own, which cannot put anything on the home screen. */
const isInsideAnotherApp =
  !/Safari\//.test(navigator.userAgent) ||
  /FBAN|FBAV|Instagram|Twitter|Telegram|LinkedIn/.test(navigator.userAgent);
const isPad = !navigator.userAgent.includes('iPhone');
/** Since version 26, Safari keeps Share behind three dots. */
const hasDots = !isPad && Number(/Version\/(\d+)/.exec(navigator.userAgent)?.[1]) >= 26;

const STEPS: { icon: LucideIcon; text: string; detail: string }[] = [
  hasDots
    ? {
        icon: Share,
        text: 'سه‌نقطه رو بزن، بعد Share',
        detail: 'سه‌نقطه نداری؟ خود Share همون پایینه.',
      }
    : { icon: Share, text: 'Share رو بزن', detail: `${isPad ? 'بالای' : 'پایین'} صفحه‌ست.` },
  { icon: Plus, text: 'Add to Home Screen', detail: 'اگه نیست، یه کم برو پایین‌تر.' },
  {
    icon: Smartphone,
    text: 'از روی آیکونم بازم کن',
    detail: 'بار اول با اینترنت، بعدش بدون اون.',
  },
];

export function Install({ isApple }: { isApple: boolean }) {
  const [isPlaced, setPlaced] = useState(false);
  if (!isApple)
    return (
      <Page>
        <Kooshi height={76} eyesOnly />
        <h1 className="text-3xl leading-snug font-extrabold">این یکی مال آیفونه.</h1>
        <a href="../#install" className={buttonClass('primary')}>
          نصب روی دستگاه خودم
        </a>
      </Page>
    );
  if (isInsideAnotherApp)
    return (
      <Page>
        <Kooshi height={76} eyesOnly />
        <h1 className="text-3xl leading-snug font-extrabold">این صفحه رو توی سافاری باز کن.</h1>
      </Page>
    );
  return isPlaced ? <ForReal /> : <Game onDone={() => setPlaced(true)} />;
}

const Page = ({ children }: { children: React.ReactNode }) => (
  <main className="mx-auto flex min-h-dvh max-w-sm flex-col items-center justify-center gap-8 p-6 text-center">
    {children}
  </main>
);

const PLACES = 8;
const EMPTY = 5;
/** How far from its place Kooshi may be dropped, in pixels. */
const NEAR = 56;

/** Kooshi is dragged to the empty place between the icons, as practice for the real home screen. */
function Game({ onDone }: { onDone: () => void }) {
  const [mood, setMood] = useState<Mood>('idle');
  const [line, setLine] = useState('منو بگیر، بذار سر جام.');
  const [isHome, setHome] = useState(false);
  const isCalm = useReducedMotion() ?? false;
  const kooshi = useRef<HTMLButtonElement>(null);
  const place = useRef<HTMLDivElement>(null);
  const wasDragged = useRef(false);
  const x = useMotionValue(0);
  const y = useMotionValue(0);
  const scale = useMotionValue(1);

  /** From the middle of Kooshi to the middle of its place. */
  const way = () => {
    const from = kooshi.current!.getBoundingClientRect();
    const to = place.current!.getBoundingClientRect();
    return {
      x: to.x + to.width / 2 - from.x - from.width / 2,
      y: to.y + to.height / 2 - from.y - from.height / 2,
      scale: (to.width * 0.72) / from.width,
    };
  };
  const goHome = () => {
    if (isHome) return;
    const to = way();
    const spring = isCalm
      ? { duration: 0 }
      : { type: 'spring' as const, stiffness: 260, damping: 24 };
    setHome(true);
    setMood('happy');
    setLine('آخیش. جام همین‌جاست.');
    playTap();
    animate(x, x.get() + to.x, spring);
    animate(y, y.get() + to.y, spring);
    animate(scale, to.scale, spring);
    setTimeout(onDone, 1900);
  };
  const drop = () => {
    const { x: right, y: down } = way();
    if (Math.hypot(right, down) < place.current!.offsetWidth / 2 + NEAR) return goHome();
    const isUntouched = Math.hypot(x.get(), y.get()) < 24;
    setMood('idle');
    if (!isUntouched) setLine('اون‌جا نه! اون خونه‌ی خالیه.');
    const back = { type: 'spring' as const, stiffness: 300, damping: 20 };
    animate(x, 0, back);
    animate(y, 0, back);
  };

  return (
    <main className="mx-auto flex h-svh max-w-sm flex-col items-center justify-evenly gap-4 overflow-hidden p-6 text-center select-none">
      <div>
        <h1 className="text-[min(2.25rem,9.4vw)] leading-snug font-extrabold">سلام، من کوشی‌ام.</h1>
        <p aria-live="polite" className="mt-2 text-lg text-muted">
          {line}
        </p>
      </div>
      <motion.button
        ref={kooshi}
        type="button"
        data-kooshi
        aria-label="کوشی رو بذار سر جاش"
        className="relative z-10 cursor-grab touch-none active:cursor-grabbing"
        style={{ x, y, scale }}
        drag={!isHome}
        dragMomentum={false}
        dragElastic={0}
        onPointerDown={() => {
          wasDragged.current = false;
        }}
        onDragStart={() => {
          wasDragged.current = true;
          setMood('wow');
        }}
        onDragEnd={drop}
        // A tap is enough for who cannot drag.
        onClick={() => !wasDragged.current && goHome()}
      >
        <Kooshi mood={mood} height="clamp(120px, 26svh, 200px)" />
      </motion.button>
      <div className="grid w-full grid-cols-4 gap-x-5 gap-y-6" dir="ltr" aria-hidden="true">
        {Array.from({ length: PLACES }, (_, i) => (
          <motion.div
            key={i}
            ref={i === EMPTY ? place : undefined}
            className={`aspect-square rounded-[24%] ${i !== EMPTY ? 'bg-raised' : isHome ? 'bg-black ring-2 ring-amber' : 'border-2 border-dashed border-amber'}`}
            // The icons of a phone shake while they are being moved.
            animate={
              isCalm || isHome
                ? { rotate: 0, scale: 1 }
                : i === EMPTY
                  ? { scale: [1, 1.08, 1] }
                  : { rotate: [-1.6, 1.6, -1.6] }
            }
            transition={
              isHome
                ? { duration: 0.2 }
                : { repeat: Infinity, duration: i === EMPTY ? 1.4 : 0.26 + (i % 3) * 0.03 }
            }
          />
        ))}
      </div>
    </main>
  );
}

/** The same on the real home screen. Only a person can do it, Safari does not let a page ask. */
function ForReal() {
  const [cameBack, setCameBack] = useState(false);
  useEffect(() => {
    const onChange = () => document.visibilityState === 'visible' && setCameBack(true);
    document.addEventListener('visibilitychange', onChange);
    return () => document.removeEventListener('visibilitychange', onChange);
  }, []);
  const Arrow = isPad ? ArrowUp : ArrowDown;
  return (
    <main className="mx-auto flex min-h-svh max-w-sm flex-col items-center justify-center gap-7 p-6 pb-24 text-center">
      <Kooshi height={76} eyesOnly />
      <h1 className="text-3xl leading-snug font-extrabold">
        {cameBack ? 'گذاشتی؟ از روی آیکونم بازم کن.' : 'حالا راستکی بذارم.'}
      </h1>
      <ol className="w-full space-y-3 text-start">
        {STEPS.map(({ icon: Icon, text, detail }, i) => (
          <motion.li
            key={text}
            className="panel flex items-center gap-4 p-4"
            initial={{ opacity: 0, y: 18 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.15 + i * 0.12 }}
          >
            <span className="grid size-12 shrink-0 place-items-center rounded-xl bg-amber text-canvas">
              <Icon className="size-6" />
            </span>
            <span>
              <b className="block text-base font-bold">{text}</b>
              <span className="text-sm text-muted">{detail}</span>
            </span>
          </motion.li>
        ))}
      </ol>
      <p className="text-sm text-muted">هرچی بهم بدی، فقط روی همین دستگاه می‌مونه.</p>
      <motion.span
        aria-hidden="true"
        className={`fixed text-amber [@media(max-height:600px)]:hidden ${isPad ? 'top-3 right-24' : hasDots ? 'right-9 bottom-3' : 'bottom-3 left-1/2 -ml-4'}`}
        animate={{ y: [0, isPad ? -9 : 9, 0] }}
        transition={{ repeat: Infinity, duration: 1.1 }}
      >
        <Arrow className="size-8" strokeWidth={3} />
      </motion.span>
    </main>
  );
}
