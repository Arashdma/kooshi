import { motion } from 'motion/react';

export interface Point {
  x: number;
  y: number;
}
export const centerOf = (element: Element): Point => {
  const box = element.getBoundingClientRect();
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
};

const COIN = 44;

/** A coin that flies from the pressed button into Kooshi's mouth. */
export function FlyingCoin({ from, to }: { from: Point; to: Point }) {
  const start = { x: from.x - COIN / 2, y: from.y - COIN / 2 };
  const end = { x: to.x - COIN / 2, y: to.y - COIN / 3 };
  return (
    <motion.svg
      aria-hidden="true"
      viewBox="0 0 44 44"
      className="pointer-events-none fixed top-0 left-0 z-10 size-11"
      initial={{ ...start, scale: 0.5 }}
      animate={{
        x: end.x,
        y: [start.y, Math.min(start.y, end.y) - 110, end.y],
        rotate: 400,
        scale: [0.5, 1.2, 0.55],
      }}
      transition={{ duration: 0.48, ease: 'easeInOut' }}
    >
      <circle cx="22" cy="22" r="21" fill="#f0a51e" />
      <circle cx="22" cy="20" r="20" fill="#ffd95e" />
      <circle cx="22" cy="20" r="12" fill="none" stroke="#f0a51e" strokeWidth="4" />
    </motion.svg>
  );
}

const CRUMBS = Array.from({ length: 8 }, (_, i) => ({
  angle: (i / 8) * Math.PI * 2 + 0.3,
  size: 8 + (i % 3) * 3,
  color: ['#ffd95e', '#ff7d92', '#ffffff'][i % 3],
}));
export function Crumbs({ at }: { at: Point }) {
  return CRUMBS.map(({ angle, size, color }) => (
    <motion.span
      key={angle}
      aria-hidden="true"
      className="pointer-events-none fixed top-0 left-0 z-10 rounded-full"
      style={{ width: size, height: size, background: color }}
      initial={{ ...at, scale: 1 }}
      animate={{ x: at.x + Math.cos(angle) * 120, y: at.y + Math.sin(angle) * 90 + 26, scale: 0 }}
      transition={{ duration: 0.6, ease: 'easeOut' }}
    />
  ));
}

/** The next background, spreading from a point like a wave. */
export function Wave({ background, from }: { background: string; from: Point | null }) {
  const at = from && `${from.x}px ${from.y}px`;
  const reach = Math.hypot(innerWidth, innerHeight) + 40;
  return (
    <motion.div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0"
      style={{ background }}
      initial={at ? { clipPath: `circle(0px at ${at})` } : false}
      animate={at ? { clipPath: `circle(${reach}px at ${at})` } : undefined}
      transition={{ duration: 0.75, ease: [0.3, 0, 0.2, 1] }}
    />
  );
}
