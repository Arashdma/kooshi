import { motion } from 'motion/react';

export interface Point {
  x: number;
  y: number;
}
export const centerOf = (element: Element): Point => {
  const box = element.getBoundingClientRect();
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
};

/** The chosen answer, falling into Kooshi's mouth. */
export function FlyingAnswer({ text, from, to }: { text: string; from: Point; to: Point }) {
  return (
    <motion.span
      aria-hidden="true"
      className="pointer-events-none fixed top-0 left-0 z-10 rounded-2xl bg-amber px-6 py-3 text-lg font-bold whitespace-nowrap text-canvas"
      style={{ translateX: '-50%', translateY: '-50%' }}
      initial={{ ...from, scale: 1 }}
      animate={{
        x: to.x,
        y: [from.y, Math.min(from.y, to.y) - 70, to.y],
        rotate: [0, -8, 14],
        scale: [1, 0.75, 0.12],
      }}
      transition={{ duration: 0.52, ease: 'easeInOut', times: [0, 0.6, 1] }}
    >
      {text}
    </motion.span>
  );
}

const CRUMBS = Array.from({ length: 7 }, (_, i) => ({
  angle: (i / 7) * Math.PI * 2 + 0.3,
  size: 5 + (i % 3) * 2,
}));
export function Crumbs({ at }: { at: Point }) {
  return CRUMBS.map(({ angle, size }) => (
    <motion.span
      key={angle}
      aria-hidden="true"
      className="pointer-events-none fixed top-0 left-0 z-10 rounded-full bg-amber"
      style={{ width: size, height: size }}
      initial={{ ...at, scale: 1 }}
      animate={{ x: at.x + Math.cos(angle) * 110, y: at.y + Math.sin(angle) * 80 + 26, scale: 0 }}
      transition={{ duration: 0.55, ease: 'easeOut' }}
    />
  ));
}
