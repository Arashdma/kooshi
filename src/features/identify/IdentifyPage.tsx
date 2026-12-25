import { useEffect, useEffectEvent, useState, type ReactNode } from 'react';
import {
  ArrowDownLeft,
  ArrowUpRight,
  Banknote,
  Gift,
  HandCoins,
  Undo2,
  UsersRound,
  WalletCards,
  Split,
  type LucideIcon,
} from 'lucide-react';
import type { PageProps } from '../../app/App';
import { Button } from '../../components/Button';
import { CATEGORY_STYLE } from '../../components/category-style';
import { Checkbox } from '../../components/Checkbox';
import { Field } from '../../components/Field';
import { Kooshi, type Mood } from '../../components/Kooshi';
import { categoryName, MOVEMENTS, SPENDING } from '../../domain/categories';
import { formatDay, formatMonth } from '../../domain/dates';
import { answer, byImportance, identify, isLearnable } from '../../domain/identify';
import { formatMoney, formatNumber, normalize, toPersianDigits } from '../../domain/text';
import type {
  AppState,
  CategoryId,
  Entry,
  Label,
  Month,
  Override,
  UnknownEntry,
} from '../../domain/types';
import { EditDialog } from '../transactions/EditDialog';
import { CategorySelect } from '../transactions/CategorySelect';
import { sourceOf, SOURCES, sourcesFor, type Source } from './deposit';

const SOURCE_ICONS: Record<Source, LucideIcon> = {
  income: Banknote,
  share: UsersRound,
  refund: Undo2,
  own: WalletCards,
  loan: HandCoins,
  gift: Gift,
  brought: Banknote,
};

/** Half a million toman, in rial. */
const SMALL_PURCHASE = 5e6;

interface Props extends PageProps {
  picker: ReactNode;
  onMonth: (month: Month) => void;
  onReport: () => void;
  /** Opened from the income page, so ask about deposits before payments. */
  depositsFirst: boolean;
}
export function IdentifyPage({
  state,
  entries,
  month,
  update,
  picker,
  onMonth,
  onReport,
  depositsFirst,
}: Props) {
  const [postponed, setPostponed] = useState<string[]>([]);
  const [isSplitting, setIsSplitting] = useState(false);
  const [mood, setMood] = useState<Mood>('idle');
  useEffect(() => {
    if (mood === 'idle') return;
    const timer = setTimeout(() => setMood(mood === 'chew' ? 'happy' : 'idle'), 700);
    return () => clearTimeout(timer);
  }, [mood]);

  const unknown = entries.filter((e): e is UnknownEntry => !e.known);
  const compare = byImportance(unknown);
  const queue = unknown
    .filter((e) => e.month === month)
    // Payments and deposits are kept apart, so the kind of question does not keep changing.
    .sort(
      (a, b) =>
        (Number(a.amount > 0) - Number(b.amount > 0)) * (depositsFirst ? -1 : 1) || compare(a, b),
    );
  const deposits = queue.filter((e) => e.amount > 0).length;
  const current = queue.find((e) => !postponed.includes(e.id)) ?? queue[0];

  const save = (change: (s: AppState) => AppState) => {
    setMood('chew');
    update(change, (next) => {
      const answered = unknown.length - identify(next).filter((e) => !e.known).length;
      return answered > 1 ? `${formatNumber(answered)} تا با هم شناخته شد` : 'یادم موند';
    });
  };
  const answerAll = (list: UnknownEntry[], label: (e: UnknownEntry) => Override) =>
    save((s) => ({
      ...s,
      overrides: { ...s.overrides, ...Object.fromEntries(list.map((e) => [e.id, label(e)])) },
    }));

  const header = (
    <header className="mb-6 flex flex-wrap items-start justify-between gap-4">
      <div>
        <h1 className="text-2xl font-extrabold">
          {current && current.amount > 0 ? 'این از کجا اومد؟' : 'این چی بود؟'}
        </h1>
        {queue.length > 0 && (
          <p className="text-muted">
            {[
              queue.length > deposits && `${formatNumber(queue.length - deposits)} پرداخت`,
              deposits > 0 && `${formatNumber(deposits)} واریز`,
            ]
              .filter(Boolean)
              .join(' و ')}{' '}
            مونده
          </p>
        )}
      </div>
      {picker}
    </header>
  );

  if (!current) {
    const others = [...new Set(unknown.map((e) => e.month))].sort();
    return (
      <>
        {header}
        <section className="panel flex flex-col items-center px-6 py-12 text-center">
          <Kooshi mood="happy" height={170} />
          <h2 className="mt-3 text-2xl font-bold">همه رو شناختم!</h2>
          <div className="mt-6 flex flex-wrap justify-center gap-2">
            <Button onClick={onReport}>پولم کجا رفت؟</Button>
            {others.map((m) => (
              <Button key={m} variant="outline" onClick={() => onMonth(m)}>
                {formatMonth(m)}، {formatNumber(unknown.filter((e) => e.month === m).length)} تا
              </Button>
            ))}
          </div>
        </section>
      </>
    );
  }

  const suggested = queue.filter((e) => e.suggestion?.category);
  const small = queue.filter(
    (e) => e.amount < 0 && -e.amount < SMALL_PURCHASE && !e.suggestion?.category,
  );
  return (
    <>
      {header}
      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_240px]">
        <Question
          key={current.id}
          entry={current}
          state={state}
          onAnswer={(label, remember) => save((s) => answer(s, current, label, remember))}
          onSplit={() => setIsSplitting(true)}
          onLater={() =>
            setPostponed(postponed.length + 1 >= queue.length ? [] : [...postponed, current.id])
          }
        />
        <aside className="space-y-6">
          <div className="flex justify-center max-lg:hidden">
            <Kooshi mood={mood} height={130} />
          </div>
          <SamePlace entries={entries} current={current} />
          {suggested.length > 1 && (
            <Button
              variant="outline"
              className="w-full"
              onClick={() =>
                answerAll(suggested, (e) => ({
                  category: e.suggestion!.category!,
                  name: e.suggestion!.name ?? '',
                }))
              }
            >
              قبول {formatNumber(suggested.length)} پیشنهاد
            </Button>
          )}
          {small.length > 1 && (
            <Button
              variant="outline"
              className="w-full"
              onClick={() =>
                answerAll(small, () => ({
                  category: 'groceries',
                  name: 'خرید روزمره',
                  onlyThis: true,
                }))
              }
            >
              {formatNumber(small.length)} خرید ریز، روزمره
            </Button>
          )}
        </aside>
      </div>
      {isSplitting && (
        <EditDialog
          key={current.id}
          entry={current}
          hasSiblings={false}
          isSplitting
          state={state}
          update={update}
          onClose={() => setIsSplitting(false)}
        />
      )}
    </>
  );
}

interface QuestionProps {
  entry: UnknownEntry;
  state: AppState;
  onAnswer: (label: Label, remember: boolean) => void;
  onLater: () => void;
  onSplit: () => void;
}
function Question({ entry, state, onAnswer, onLater, onSplit }: QuestionProps) {
  const { payee, suggestion, amount, unusual } = entry;
  const [category, setCategory] = useState<CategoryId | undefined>(suggestion?.category);
  const [name, setName] = useState(suggestion?.name ?? payee.person ?? '');
  const isDeposit = amount > 0;
  const sources = sourcesFor(entry);
  const [source, setSource] = useState<Source | undefined>(sourceOf(suggestion, entry.brought));
  const [remember, setRemember] = useState(isLearnable(payee) && !unusual);

  const submit = () => {
    const fallback = isDeposit && source ? SOURCES[source].name : '';
    // Not everything that comes from the user's own account is a salary, so that is never learned.
    if (category)
      onAnswer({ category, name: name.trim() || fallback }, remember && source !== 'brought');
  };
  const choose = (id: CategoryId) => {
    setCategory(id);
    // A suggested name only fits the suggested category.
    if (!isDeposit && suggestion?.name && name === suggestion.name && id !== suggestion.category)
      setName('');
  };
  const chooseSource = (id: Source) => {
    setSource(id);
    setCategory(SOURCES[id].category ?? (id === 'share' ? 'eatingOut' : undefined));
    if (name === suggestion?.name) setName('');
  };
  const onKey = useEffectEvent((event: KeyboardEvent) => {
    const target = event.target as HTMLElement;
    if (event.metaKey || event.ctrlKey || event.altKey || document.querySelector('dialog[open]'))
      return;
    if (event.key === 'Enter' && !target.closest('button, summary')) {
      event.preventDefault();
      submit();
    } else if (!target.closest('input')) {
      const digit = '1234567890'.indexOf(normalize(event.key));
      if (event.key.length !== 1 || digit < 0) return;
      if (!isDeposit) choose(SPENDING[digit]);
      else if (sources[digit]) chooseSource(sources[digit]);
    }
  });
  useEffect(() => {
    const listener = (event: KeyboardEvent) => onKey(event);
    addEventListener('keydown', listener);
    return () => removeEventListener('keydown', listener);
  }, []);

  const chip = (id: CategoryId) => {
    const { icon: Icon, color } = CATEGORY_STYLE[id];
    const isChosen = category === id;
    return (
      <button
        key={id}
        type="button"
        aria-pressed={isChosen}
        onClick={() => choose(id)}
        className={`flex min-h-12 items-center gap-2.5 rounded-xl border px-3 text-start transition-colors max-md:min-h-19 max-md:flex-col max-md:justify-center max-md:gap-1 max-md:px-1 max-md:text-center max-md:text-xs ${isChosen ? 'border-ink bg-ink font-bold text-canvas' : 'border-line hover:bg-hover'}`}
      >
        <Icon className="size-[19px] shrink-0" style={{ color }} />
        <span className="min-w-0 md:flex-1 md:truncate">{categoryName(id, state)}</span>
      </button>
    );
  };

  return (
    <section className="panel animate-rise p-5 md:p-7">
      <p className="text-muted">
        {formatDay(entry.date)}
        {entry.time && `، ساعت ${toPersianDigits(entry.time)}`}
      </p>
      <p
        className={`text-[28px] leading-normal md:text-4xl font-extrabold ${isDeposit ? 'text-positive' : 'text-negative'}`}
      >
        {isDeposit ? (
          <ArrowDownLeft className="me-2 inline size-8" aria-label="واریز" />
        ) : (
          <ArrowUpRight className="me-2 inline size-8" aria-label="پرداخت" />
        )}
        {formatMoney(amount)}
      </p>
      <p className="text-sm text-muted">
        {[entry.bank, payee.kind].filter(Boolean).join('، ')}
        {payee.person && ` به اسم ${payee.person}`}{' '}
        {payee.code && (
          <bdi dir="ltr" className="selectable">
            {toPersianDigits(payee.code)}
          </bdi>
        )}
      </p>
      {suggestion?.reason && (
        <p className={`mt-3 ${unusual ? 'font-medium text-attention' : ''}`}>
          {suggestion.category && (
            <b className="font-bold">
              {suggestion.name || categoryName(suggestion.category, state)}؟{' '}
            </b>
          )}
          <span className={unusual ? '' : 'text-muted'}>{suggestion.reason}</span>
        </p>
      )}
      {isDeposit ? (
        <>
          <div className="mt-6 grid auto-rows-fr grid-cols-2 gap-2 lg:grid-cols-3">
            {sources.map((id) => {
              const Icon = SOURCE_ICONS[id];
              const isChosen = source === id;
              return (
                <button
                  key={id}
                  type="button"
                  aria-pressed={isChosen}
                  onClick={() => chooseSource(id)}
                  className={`flex min-h-16 items-center gap-3.5 rounded-xl border px-4 text-start transition-colors max-md:min-h-24 max-md:flex-col max-md:justify-center max-md:gap-1.5 max-md:px-1.5 max-md:py-2.5 max-md:text-center ${isChosen ? 'border-ink bg-ink text-canvas' : 'border-line hover:bg-hover'}`}
                >
                  <Icon className="size-[22px] shrink-0" />
                  <span className="leading-snug">
                    <span className="block font-semibold max-md:text-[15px]">
                      {SOURCES[id].label}
                    </span>
                    <span className="block text-sm opacity-60 max-md:text-xs">
                      {SOURCES[id].effect}
                    </span>
                  </span>
                </button>
              );
            })}
          </div>
          {(source === 'share' || source === 'refund') && (
            <div className="mt-5 animate-rise">
              <CategorySelect
                label="از کدوم خرج کم بشه؟"
                state={state}
                value={category}
                spendingOnly
                onChange={choose}
              />
            </div>
          )}
        </>
      ) : (
        <>
          <div className="mt-6 grid grid-cols-3 gap-2">{SPENDING.map(chip)}</div>
          <div className="mt-3 grid grid-cols-2 gap-2 border-t border-line pt-3">
            {MOVEMENTS.filter((id) => id !== 'income').map(chip)}
          </div>
        </>
      )}
      <div className="mt-5">
        <Field label="اسمش">
          <input
            className="field"
            value={name}
            onChange={(event) => setName(event.target.value)}
            placeholder={isDeposit ? 'اسم طرف، شرکت، …' : 'نونوایی، کافه، …'}
          />
        </Field>
      </div>
      {!isDeposit && (
        <Button size="sm" variant="ghost" className="-ms-3 mt-2" onClick={onSplit}>
          <Split />
          چند تا چیز بود، تقسیمش کن
        </Button>
      )}
      {payee.key && source !== 'brought' && (
        <div className="mt-3">
          <Checkbox label="دفعه‌ی بعد خودت بشناس" checked={remember} onChange={setRemember} />
        </div>
      )}
      {/* On a phone the answer is long, so the button comes along once something is chosen. It reaches
          behind the bottom bar, or the rest of the answer shows between the two. */}
      <div
        className={`mt-5 flex gap-2 ${category ? 'max-md:sticky max-md:bottom-[calc(56px+var(--safe-bottom))] max-md:z-10 max-md:-mx-5 max-md:bg-linear-to-t max-md:from-surface max-md:from-70% max-md:to-transparent max-md:px-5 max-md:pt-8 max-md:pb-16' : ''}`}
      >
        <Button size="lg" className="max-md:flex-1" disabled={!category} onClick={submit}>
          همینه
        </Button>
        <Button size="lg" variant="ghost" className="max-md:bg-raised" onClick={onLater}>
          بعداً
        </Button>
      </div>
      {entry.text && (
        <details className="mt-5 text-sm text-muted">
          <summary className="cursor-pointer">متن بانک</summary>
          <p className="selectable mt-1 break-words">{toPersianDigits(entry.text)}</p>
        </details>
      )}
    </section>
  );
}

function SamePlace({ entries, current }: { entries: Entry[]; current: UnknownEntry }) {
  const same = current.payee.key
    ? entries.filter((e) => e.payee.key === current.payee.key && e.id !== current.id)
    : [];
  if (!same.length) return null;
  const total = same.reduce((sum, e) => sum + e.amount, current.amount);
  return (
    <section>
      <h2 className="mb-1 font-bold">{current.amount > 0 ? 'قبلاً از همین‌جا' : 'قبلاً همین‌جا'}</h2>
      <p className="text-sm text-muted">
        {formatNumber(same.length + 1)} بار، جمعاً {formatMoney(total)}
      </p>
      <ul className="divide-y divide-line">
        {same.slice(0, 5).map((e) => (
          <li key={e.id} className="flex justify-between gap-3 py-1.5 text-sm">
            <span className="text-muted">{formatDay(e.date)}</span>
            <span>{formatMoney(e.amount)}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}
