import { useEffect, useState } from 'react';
import { Heart } from 'lucide-react';
import { motion } from 'motion/react';
import { Kooshi } from '../../components/Kooshi';

const THANKS = [
  { what: 'با الهام از', names: ['وایب‌فارسی', 'فارسیفای'] },
  { what: 'با فونت‌های', names: ['استعداد', 'لاله‌زار'] },
  { what: 'با کمک', names: ['React', 'Motion', 'Lucide', 'PDF.js'] },
];
const LOVE = '#ff5c7a';
const HEARTS = [-64, -34, 0, 34, 64];

/** The projects behind the app. Pressing the heart sends Kooshi some love. */
export function Credits() {
  const [likes, setLikes] = useState(0);
  const [isLoved, setIsLoved] = useState(false);
  useEffect(() => {
    if (!likes) return;
    setIsLoved(true);
    const timer = setTimeout(() => setIsLoved(false), 1400);
    return () => clearTimeout(timer);
  }, [likes]);

  return (
    <section className="mt-auto flex flex-col items-center pt-12 text-center">
      <Kooshi mood={isLoved ? 'happy' : 'idle'} height={104} />
      <h2 className="mt-3 flex items-center gap-1 font-playful text-2xl">
        ساخته‌شده با
        <button
          type="button"
          aria-label="دوستش دارم"
          onClick={() => setLikes(likes + 1)}
          className="relative grid size-11 place-items-center rounded-full transition-transform hover:scale-110 active:scale-90"
        >
          <Heart className="size-7" fill={LOVE} color={LOVE} />
          {likes > 0 &&
            HEARTS.map((x, i) => (
              <motion.span
                key={`${likes}-${x}`}
                aria-hidden="true"
                className="pointer-events-none absolute"
                initial={{ x: 0, y: 0, scale: 0.4, opacity: 1 }}
                animate={{ x, y: -90 - (i % 2) * 36, scale: 1, opacity: 0 }}
                transition={{ duration: 1.1, ease: 'easeOut', delay: i * 0.04 }}
              >
                <Heart className="size-5" fill={LOVE} color={LOVE} />
              </motion.span>
            ))}
        </button>
      </h2>
      <dl className="mt-2 flex flex-wrap justify-center gap-x-8 gap-y-3">
        {THANKS.map(({ what, names }) => (
          <div key={what} className="flex items-center gap-2">
            <dt className="text-sm text-muted">{what}</dt>
            {names.map((name) => (
              <dd
                key={name}
                className="rounded-full border border-line bg-surface px-3 py-0.5 text-sm font-medium"
              >
                {name}
              </dd>
            ))}
          </div>
        ))}
      </dl>
    </section>
  );
}
