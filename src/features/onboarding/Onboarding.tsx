import { useEffect, useRef, useState, type ComponentProps, type MouseEvent } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { Kooshi, type Mood } from '../../components/Kooshi';
import type { Persona, Profile } from '../../domain/types';
import { centerOf, Crumbs, FlyingCoin, Wave, type Point } from './effects';
import {
  BACKGROUNDS,
  personaFor,
  PERSONAS,
  profileFor,
  questionsFor,
  type Answer,
  type Background,
} from './questions';

type Step = 'hello' | 'questions' | 'result' | 'file';

interface Props {
  /** The questions were answered before; only a statement is missing. */
  startAtFile: boolean;
  /** Asked again from inside the app, so there is a report to go back to. */
  hasStatements: boolean;
  isReading: boolean;
  error?: string;
  onAnswers: (profile: Profile, persona?: Persona) => void;
  onDone: () => void;
  onPickFile: () => void;
  onDemo: () => void;
}
export function Onboarding({
  startAtFile,
  hasStatements,
  isReading,
  error,
  onAnswers,
  onDone,
  onPickFile,
  onDemo,
}: Props) {
  const [step, setStep] = useState<Step>(startAtFile ? 'file' : 'hello');
  const [answers, setAnswers] = useState<Answer[]>([]);
  const [reply, setReply] = useState<string | null>(null);
  const [mood, setMood] = useState<Mood>('idle');
  const [coin, setCoin] = useState<{ from: Point; to: Point } | null>(null);
  const [crumbs, setCrumbs] = useState<Point | null>(null);
  const mouth = useRef<SVGPathElement>(null);
  const isMounted = useRef(true);
  const isCalm = useReducedMotion() ?? false;
  useEffect(() => {
    isMounted.current = true;
    return () => {
      isMounted.current = false;
    };
  }, []);

  // A file can be dropped at any moment; then the questions are over.
  const isOnFile = step === 'file' || isReading || error !== undefined;
  useEffect(() => {
    if (!isReading && error === undefined) return;
    setStep('file');
    setReply(null);
    setMood('idle');
  }, [isReading, error]);

  const questions = questionsFor(profileFor(answers));
  const question = !isOnFile && step === 'questions' ? questions[answers.length] : undefined;
  const persona = personaFor(answers);
  const result = !isOnFile && step === 'result' && persona ? PERSONAS[persona] : undefined;
  const isEating = reply !== null;

  const finishQuestions = () => {
    setReply(null);
    setMood('idle');
    onAnswers(profileFor(answers), persona);
    if (hasStatements) onDone();
    else setStep('file');
  };
  const answer = (given: Answer) => {
    const next = [...answers, given];
    setAnswers(next);
    if (next.length < questionsFor(profileFor(next)).length) return;
    onAnswers(profileFor(next), personaFor(next));
    setStep('result');
  };

  /** Kooshi eats the pressed button's coin, says something, and then the next step starts. */
  async function eat(event: MouseEvent<HTMLButtonElement>, says: string, then: () => void) {
    if (isEating) return;
    const wait = (ms: number) =>
      new Promise((resolve) => setTimeout(resolve, isCalm ? ms / 2 : ms));
    const from = centerOf(event.currentTarget);
    setReply('');
    setMood('open');
    await wait(130);
    if (!isCalm && mouth.current) {
      const to = centerOf(mouth.current);
      setCoin({ from, to });
      await wait(500);
      setCoin(null);
      setCrumbs(to);
    }
    setMood('chew');
    setReply(says);
    await wait(900);
    setMood('happy');
    await wait(650);
    if (!isMounted.current) return;
    setMood('idle');
    setReply(null);
    setCrumbs(null);
    then();
  }

  const speech = (): string => {
    if (isEating) return reply;
    if (isOnFile)
      return isReading ? 'هام هام هام…' : error ? 'اینو نتونستم بخورم.' : 'گشنمه! صورت‌حساب بده.';
    return question?.text ?? result?.title ?? 'دنبال پولت می‌گردی؟';
  };
  const face = (): Mood => {
    if (isEating || mood !== 'idle') return mood;
    if (isOnFile) return isReading ? 'chew' : error ? 'wow' : 'open';
    return result ? 'happy' : 'idle';
  };
  const background: Background = question?.background ?? result?.background ?? 'sky';
  const line = speech();
  const hasHat = result && (persona === 'saver' || persona === 'host');

  return (
    <main className="fixed inset-0 overflow-y-auto text-[#23302f] scheme-light">
      <Backdrop background={background} mouth={mouth} isCalm={isCalm} />
      <div className="relative flex min-h-full flex-col items-center px-5 py-7">
        <div className="flex h-9 w-full max-w-md shrink-0 items-center gap-5">
          {question && (
            <>
              <Progress value={answers.length + 1} max={questions.length} />
              <button
                type="button"
                disabled={isEating}
                className="min-h-9 font-semibold opacity-65 hover:opacity-100"
                onClick={finishQuestions}
              >
                رد کن
              </button>
            </>
          )}
          {isOnFile && hasStatements && (
            <button
              type="button"
              className="ms-auto min-h-9 font-semibold opacity-65 hover:opacity-100"
              onClick={onDone}
            >
              برگرد
            </button>
          )}
        </div>
        <div className="my-auto flex w-full max-w-md flex-col items-center">
          <div className="flex min-h-[78px] items-end">
            <AnimatePresence mode="popLayout">
              {line && (
                <motion.h1
                  key={line}
                  aria-live="polite"
                  className="speech"
                  style={{ transformOrigin: '50% 100%' }}
                  initial={isCalm ? false : { scale: 0.6, opacity: 0, y: 16 }}
                  animate={{ scale: 1, opacity: 1, y: 0 }}
                  exit={{ opacity: 0, scale: 0.85, transition: { duration: 0.1 } }}
                  transition={{ type: 'spring', stiffness: 460, damping: 24 }}
                >
                  {line}
                </motion.h1>
              )}
            </AnimatePresence>
          </div>
          <div className={hasHat ? 'mt-14' : 'mt-6'}>
            <Kooshi
              mood={face()}
              costume={result && persona}
              height="clamp(150px, calc(100vh - 480px), 330px)"
              mouthRef={mouth}
            />
          </div>
          <motion.div
            key={isOnFile ? 'file' : step + answers.length}
            className="mt-7 w-full space-y-3"
            initial={isCalm ? false : { opacity: 0, y: 24 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.15, type: 'spring', stiffness: 260, damping: 26 }}
          >
            {!isOnFile && step === 'hello' && (
              <ToyButton
                primary
                disabled={isEating}
                onClick={(e) => eat(e, 'من نخوردم! بیا با هم بگردیم.', () => setStep('questions'))}
              >
                آره، کوش؟
              </ToyButton>
            )}
            {question?.answers.map((a) => (
              <ToyButton
                key={a.text}
                disabled={isEating}
                onClick={(e) => eat(e, a.reply, () => answer(a))}
              >
                {a.text}
              </ToyButton>
            ))}
            {result && (
              <>
                <p className="pb-3 text-center text-xl font-medium">{result.description}</p>
                <ToyButton primary onClick={() => (hasStatements ? onDone() : setStep('file'))}>
                  خودمم!
                </ToyButton>
                <QuietButton
                  onClick={() => {
                    setAnswers([]);
                    setStep('questions');
                  }}
                >
                  نه، من این نیستم
                </QuietButton>
              </>
            )}
            {isOnFile && (
              <>
                {error && <p className="text-center font-medium">{error}</p>}
                <ToyButton primary disabled={isReading} onClick={onPickFile}>
                  PDF سامان یا بلو
                </ToyButton>
                {!hasStatements && (
                  <QuietButton disabled={isReading} onClick={onDemo}>
                    فعلاً با نمونه
                  </QuietButton>
                )}
                <p className="text-center text-sm opacity-65">از همین مک بیرون نمی‌ره.</p>
              </>
            )}
          </motion.div>
        </div>
      </div>
      {coin && <FlyingCoin {...coin} />}
      {crumbs && <Crumbs at={crumbs} />}
    </main>
  );
}

/** Keeps the previous background underneath while the next one spreads from Kooshi's mouth. */
function Backdrop({
  background,
  mouth,
  isCalm,
}: {
  background: Background;
  mouth: { current: Element | null };
  isCalm: boolean;
}) {
  const [layers, setLayers] = useState<{
    below: Background;
    above: Background;
    from: Point | null;
  }>({ below: background, above: background, from: null });
  useEffect(() => {
    setLayers((l) =>
      l.above === background
        ? l
        : {
            below: l.above,
            above: background,
            from: !isCalm && mouth.current ? centerOf(mouth.current) : null,
          },
    );
  }, [background, isCalm, mouth]);
  return (
    <>
      <div
        className="pointer-events-none fixed inset-0"
        style={{ background: BACKGROUNDS[layers.below] }}
      />
      <Wave
        key={layers.below + layers.above}
        background={BACKGROUNDS[layers.above]}
        from={layers.from}
      />
    </>
  );
}

function Progress({ value, max }: { value: number; max: number }) {
  return (
    <div
      role="progressbar"
      aria-label="پیشرفت"
      aria-valuemin={1}
      aria-valuemax={max}
      aria-valuenow={value}
      className="h-2.5 flex-1 overflow-hidden rounded-full bg-white/70"
    >
      <motion.div
        className="h-full rounded-full bg-[#ffb52e]"
        initial={false}
        animate={{ width: `${(value / max) * 100}%` }}
        transition={{ type: 'spring', stiffness: 180, damping: 22 }}
      />
    </div>
  );
}

const ToyButton = ({ primary, ...props }: ComponentProps<'button'> & { primary?: boolean }) => (
  <button type="button" className="toy-button" data-primary={primary || undefined} {...props} />
);
const QuietButton = (props: ComponentProps<'button'>) => (
  <button
    type="button"
    className="min-h-11 w-full rounded-xl font-semibold opacity-70 hover:opacity-100 disabled:opacity-40"
    {...props}
  />
);
