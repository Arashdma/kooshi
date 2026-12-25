import { useEffect, useState } from 'react';
import { Heart } from 'lucide-react';
import { motion } from 'motion/react';
import { Kooshi } from '../../components/Kooshi';
import { toPersianDigits } from '../../domain/text';
import { updatesItself } from '../../platform/storage';
import { LINKS } from './links';

const THANKS = [
  {
    what: 'با کمک',
    links: [
      { name: 'وایب‌فارسی', url: LINKS.vibefarsi },
      { name: 'فارسیفای', url: LINKS.farsify },
    ],
  },
  { what: 'با مشاوره‌ی مالی', links: [{ name: 'محمد ثانوی', url: LINKS.sanavi }] },
  { what: 'با فونت', links: [{ name: 'استعداد', url: LINKS.estedad }] },
];
const LOVE = 'var(--amber)';
const HEARTS = [-64, -34, 0, 34, 64];

/** The people and projects behind the app. Pressing the heart sends Kooshi some love. */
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
      <Kooshi mood={isLoved ? 'happy' : 'idle'} height={96} />
      <h2 className="-mt-2 flex items-center text-xl font-bold">
        ساخته‌شده با
        <button
          type="button"
          aria-label="دوستش دارم"
          onClick={() => setLikes(likes + 1)}
          className="relative -ms-1 grid size-11 place-items-center rounded-full transition-transform hover:scale-110 active:scale-90"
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
        {THANKS.map(({ what, links }) => (
          <div key={what} className="flex items-center gap-2">
            <dt className="text-sm text-muted">{what}</dt>
            {links.map(({ name, url }) => (
              <dd key={name}>
                <a
                  href={url}
                  target="_blank"
                  rel="noreferrer"
                  className="block rounded-full border border-line px-3 py-0.5 text-sm font-medium transition-colors hover:border-ink"
                >
                  {name}
                </a>
              </dd>
            ))}
          </div>
        ))}
      </dl>
      <p className="mt-5 text-sm text-muted">
        ساخته‌شده توسط{' '}
        <a
          href={LINKS.author}
          target="_blank"
          rel="noreferrer"
          className="font-semibold text-ink underline decoration-line-strong underline-offset-4 hover:decoration-ink"
        >
          آرش دامن‌افشان
        </a>
      </p>
      <p className="mt-2 text-sm text-muted">
        نسخه‌ی {toPersianDigits(__VERSION__)}،{' '}
        {updatesItself ? (
          'خودش تازه می‌شه.'
        ) : (
          <a
            href={LINKS.releases}
            target="_blank"
            rel="noreferrer"
            className="underline decoration-line-strong underline-offset-4 hover:text-ink"
          >
            تازه‌ترش اومده؟
          </a>
        )}{' '}
        <a
          href={LINKS.guide}
          target="_blank"
          rel="noreferrer"
          className="ms-3 underline decoration-line-strong underline-offset-4 hover:text-ink"
        >
          راهنما
        </a>
      </p>
    </section>
  );
}
