import { useEffect, useRef, useState, type ComponentProps, type MouseEvent } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { Kooshi, type Mood } from '../../components/Kooshi';
import type { Persona, Profile } from '../../domain/types';
import { centerOf, Crumbs, FlyingAnswer, type Point } from './effects';
import { personaFor, PERSONAS, profileFor, questionsFor, type Answer } from './questions';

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
  const [bite, setBite] = useState<{ text: string; from: Point; to: Point } | null>(null);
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

  /** The pressed answer falls into Kooshi's mouth; Kooshi replies, and then the next step starts. */
  async function eat(event: MouseEvent<HTMLButtonElement>, says: string, then: () => void) {
    if (isEating) return;
    const wait = (ms: number) =>
      new Promise((resolve) => setTimeout(resolve, isCalm ? ms / 2 : ms));
    const from = centerOf(event.currentTarget);
    const text = event.currentTarget.textContent ?? '';
    setReply('');
    setMood('open');
    await wait(180);
    if (!isCalm && mouth.current) {
      const to = centerOf(mouth.current);
      setBite({ text, from, to });
      await wait(520);
      setBite(null);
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
  const line = speech();

  return (
    <main className="fixed inset-0 overflow-y-auto bg-canvas">
      <div className="relative flex min-h-full flex-col items-center px-5 py-7">
        <div className="flex h-9 w-full max-w-md shrink-0 items-center gap-5">
          {question && (
            <>
              <Progress value={answers.length + 1} max={questions.length} />
              <button
                type="button"
                disabled={isEating}
                className="min-h-9 text-muted hover:text-ink"
                onClick={finishQuestions}
              >
                رد کن
              </button>
            </>
          )}
          {isOnFile && hasStatements && (
            <button
              type="button"
              className="ms-auto min-h-9 text-muted hover:text-ink"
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
                  className="text-center text-[32px] leading-snug font-bold text-balance"
                  initial={isCalm ? false : { opacity: 0, y: 14 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, transition: { duration: 0.1 } }}
                  transition={{ duration: 0.28, ease: [0.2, 0, 0, 1] }}
                >
                  {line}
                </motion.h1>
              )}
            </AnimatePresence>
          </div>
          <div className="mt-10">
            <Kooshi
              mood={face()}
              persona={result && persona}
              height="clamp(140px, calc(100vh - 500px), 250px)"
              mouthRef={mouth}
            />
          </div>
          <motion.div
            key={isOnFile ? 'file' : step + answers.length}
            className="mt-8 w-full space-y-2.5"
            initial={isCalm ? false : { opacity: 0, y: 24 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.15, type: 'spring', stiffness: 260, damping: 26 }}
          >
            {!isOnFile && step === 'hello' && (
              <AnswerButton
                primary
                disabled={isEating}
                onClick={(e) => eat(e, 'من نخوردم! بیا با هم بگردیم.', () => setStep('questions'))}
              >
                آره، کوش؟
              </AnswerButton>
            )}
            {question?.answers.map((a) => (
              <AnswerButton
                key={a.text}
                disabled={isEating}
                onClick={(e) => eat(e, a.reply, () => answer(a))}
              >
                {a.text}
              </AnswerButton>
            ))}
            {result && (
              <>
                <p className="pb-3 text-center text-lg text-muted">{result.description}</p>
                <AnswerButton primary onClick={() => (hasStatements ? onDone() : setStep('file'))}>
                  خودمم!
                </AnswerButton>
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
                <AnswerButton primary disabled={isReading} onClick={onPickFile}>
                  PDF سامان یا بلو
                </AnswerButton>
                {!hasStatements && (
                  <QuietButton disabled={isReading} onClick={onDemo}>
                    فعلاً با نمونه
                  </QuietButton>
                )}
                <p className="text-center text-sm text-muted">از همین مک بیرون نمی‌ره.</p>
              </>
            )}
          </motion.div>
        </div>
      </div>
      {bite && <FlyingAnswer {...bite} />}
      {crumbs && <Crumbs at={crumbs} />}
    </main>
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
      className="h-[3px] flex-1 overflow-hidden rounded-full bg-line"
    >
      <motion.div
        className="h-full rounded-full bg-amber"
        initial={false}
        animate={{ width: `${(value / max) * 100}%` }}
        transition={{ type: 'spring', stiffness: 180, damping: 22 }}
      />
    </div>
  );
}

const AnswerButton = ({ primary, ...props }: ComponentProps<'button'> & { primary?: boolean }) => (
  <button type="button" className="answer" data-primary={primary || undefined} {...props} />
);
const QuietButton = (props: ComponentProps<'button'>) => (
  <button
    type="button"
    className="min-h-11 w-full rounded-xl text-muted hover:text-ink disabled:opacity-40"
    {...props}
  />
);
