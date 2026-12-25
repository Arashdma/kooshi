import { Plus, Share, Smartphone, type LucideIcon } from 'lucide-react';
import { buttonClass } from '../components/Button';
import { Kooshi } from '../components/Kooshi';

/** Other apps show pages in a window of their own, which cannot put anything on the home screen. */
const isInsideAnotherApp =
  !/Safari\//.test(navigator.userAgent) ||
  /FBAN|FBAV|Instagram|Twitter|Telegram|LinkedIn/.test(navigator.userAgent);

const STEPS: { icon: LucideIcon; text: string; detail?: string }[] = [
  {
    icon: Share,
    text: 'سه‌نقطه رو بزن، بعد Share',
    detail: 'سه‌نقطه نداری؟ خود Share پایین صفحه‌ست.',
  },
  { icon: Plus, text: 'Add to Home Screen', detail: 'اگه نیست، یه کم برو پایین‌تر.' },
  {
    icon: Smartphone,
    text: 'از روی صفحه‌ی گوشی بازم کن',
    detail: 'بار اول با اینترنت، بعدش بدون اون.',
  },
];

export function Install({ isApple }: { isApple: boolean }) {
  return (
    <main className="mx-auto flex min-h-dvh max-w-sm flex-col items-center justify-center gap-8 p-6 text-center">
      <Kooshi height={76} eyesOnly />
      {!isApple ? (
        <>
          <h1 className="text-3xl leading-snug font-extrabold">این یکی مال آیفونه.</h1>
          <a href="../#install" className={buttonClass('primary')}>
            نصب روی دستگاه خودم
          </a>
        </>
      ) : isInsideAnotherApp ? (
        <h1 className="text-3xl leading-snug font-extrabold">این صفحه رو توی سافاری باز کن.</h1>
      ) : (
        <>
          <h1 className="text-3xl leading-snug font-extrabold">بذارم روی گوشیت.</h1>
          <ol className="w-full space-y-3 text-start">
            {STEPS.map(({ icon: Icon, text, detail }) => (
              <li key={text} className="panel flex items-center gap-4 p-4">
                <span className="grid size-12 shrink-0 place-items-center rounded-xl bg-amber text-canvas">
                  <Icon className="size-6" />
                </span>
                <span>
                  <b className="block text-base font-bold">{text}</b>
                  <span className="text-sm text-muted">{detail}</span>
                </span>
              </li>
            ))}
          </ol>
          <p className="text-sm text-muted">هرچی بهم بدی، فقط روی همین آیفون می‌مونه.</p>
        </>
      )}
    </main>
  );
}
