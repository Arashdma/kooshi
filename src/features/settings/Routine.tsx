import { useState } from 'react';
import { X } from 'lucide-react';
import { Button } from '../../components/Button';
import { NumberField } from '../../components/NumberField';
import { toPersianDigits } from '../../domain/text';
import { readDigits, showCard } from '../../domain/typed-number';
import type { AppState, Profile } from '../../domain/types';
import type { Update } from '../../app/use-app-state';
import { MORE_QUESTIONS, QUESTIONS, type Answer } from '../onboarding/questions';

const CARD_LENGTH = 16;
type Key = keyof Profile;
const keyOf = (answer: Answer) => Object.keys(answer.profile)[0] as Key;

/** Everything Kooshi asks about how the user's money goes, to change one answer at a time. */
export function Routine({ state, update }: { state: AppState; update: Update }) {
  const { profile } = state;
  const questions = [...QUESTIONS, ...MORE_QUESTIONS].filter(
    ({ onlyIf }) => !onlyIf || onlyIf(profile),
  );
  return (
    <ul className="divide-y divide-line border-t border-line sm:ps-15">
      {questions.map(({ text, answers }) => {
        const key = keyOf(answers[0]);
        // Two answers can mean the same; the first one stands for both.
        const isChosen = answers.findIndex((a) => a.profile[key] === profile[key]);
        return (
          <li key={text} className="py-4">
            <h3 className="font-medium">{text}</h3>
            <div role="group" aria-label={text} className="mt-2 flex flex-wrap gap-2">
              {answers.map((answer, i) => (
                <Chip
                  key={answer.text}
                  isOn={i === isChosen}
                  onClick={() =>
                    update((s) => ({
                      ...s,
                      // Pressing the chosen one takes the answer back.
                      profile: {
                        ...s.profile,
                        [key]: i === isChosen ? undefined : answer.profile[key],
                      },
                    }))
                  }
                >
                  {answer.text}
                </Chip>
              ))}
            </div>
          </li>
        );
      })}
      <OwnCards state={state} update={update} />
    </ul>
  );
}

function Chip({
  isOn,
  onClick,
  children,
}: {
  isOn: boolean;
  onClick: () => void;
  children: string;
}) {
  return (
    <button
      type="button"
      aria-pressed={isOn}
      onClick={onClick}
      className={`min-h-10 rounded-full border px-4 text-sm transition-colors ${
        isOn
          ? 'border-ink bg-ink font-semibold text-canvas'
          : 'border-line-strong text-muted hover:border-ink hover:text-ink'
      }`}
    >
      {children}
    </button>
  );
}

/** Cards of accounts whose statements the user does not bring, so money from them is not income. */
function OwnCards({ state, update }: { state: AppState; update: Update }) {
  const [text, setText] = useState('');
  const card = readDigits(text);
  const isReady = card.length === CARD_LENGTH && !state.ownCards.includes(card);
  return (
    <li className="py-4">
      <h3 className="font-medium">کارت دیگه‌ای هم داری؟</h3>
      <p className="text-sm text-muted">
        شماره‌ی کارت‌هایی که صورت‌حسابشون رو بهم نمی‌دی، تا پولی که ازشون میاد رو درآمد حساب نکنم.
      </p>
      <form
        className="mt-3 flex max-w-md gap-2"
        onSubmit={(event) => {
          event.preventDefault();
          if (!isReady) return;
          update((s) => ({ ...s, ownCards: [...s.ownCards, card] }), 'یادم موند');
          setText('');
        }}
      >
        <NumberField
          dir="ltr"
          show={showCard}
          aria-label="شماره‌ی کارت خودم"
          placeholder="شماره‌ی کارت"
          value={text}
          onChange={setText}
          className="min-w-0 flex-1 text-center"
        />
        <Button type="submit" variant="outline" disabled={!isReady}>
          اضافه کن
        </Button>
      </form>
      {state.ownCards.length > 0 && (
        <ul className="mt-3 flex flex-wrap gap-2">
          {state.ownCards.map((own) => (
            <li
              key={own}
              className="flex items-center rounded-full border border-line-strong ps-4 text-sm"
            >
              <bdi dir="ltr">{toPersianDigits(own.replace(/(\d{4})(?=\d)/g, '$1 '))}</bdi>
              <button
                type="button"
                aria-label={`حذف کارت ${toPersianDigits(own.slice(-4))}`}
                onClick={() =>
                  update((s) => ({ ...s, ownCards: s.ownCards.filter((c) => c !== own) }), 'حذف شد')
                }
                className="grid size-10 place-items-center text-muted hover:text-ink"
              >
                <X className="size-4" />
              </button>
            </li>
          ))}
        </ul>
      )}
    </li>
  );
}
