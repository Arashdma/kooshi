import {
  CalendarDays,
  ChartPie,
  CircleQuestionMark,
  HandCoins,
  List,
  Plus,
  Settings,
  type LucideIcon,
} from 'lucide-react';
import { Button } from '../components/Button';
import { Logo } from '../components/Logo';
import { formatNumber } from '../domain/text';
import { isPhone } from '../platform/storage';

export type View = 'report' | 'ahead' | 'income' | 'identify' | 'transactions' | 'settings';
/** `short` is for the bar at the bottom of a phone. */
const VIEWS: { id: View; label: string; short: string; icon: LucideIcon }[] = [
  { id: 'report', label: 'پولم کجا رفت؟', short: 'کجا رفت؟', icon: ChartPie },
  { id: 'ahead', label: 'ماه بعد چی؟', short: 'ماه بعد', icon: CalendarDays },
  { id: 'income', label: 'از کجا اومد؟', short: 'از کجا؟', icon: HandCoins },
  { id: 'identify', label: 'این چی بود؟', short: 'چی بود؟', icon: CircleQuestionMark },
  { id: 'transactions', label: 'تراکنش‌ها', short: 'تراکنش‌ها', icon: List },
  { id: 'settings', label: 'تنظیمات', short: 'تنظیمات', icon: Settings },
];

/** On a phone these open from the header and from the report. */
const isElsewhere = (id: View) => id === 'settings' || id === 'ahead';

interface Props {
  view: View;
  unknownCount: number;
  isReading: boolean;
  onView: (view: View) => void;
  onAddFile: () => void;
}
export function Sidebar({ view, unknownCount, isReading, onView, onAddFile }: Props) {
  const tab = ({ id, label, short, icon: Icon }: (typeof VIEWS)[number]) => (
    <button
      key={id}
      type="button"
      aria-current={view === id ? 'page' : undefined}
      onClick={() => onView(id)}
      className={`relative min-h-13 flex-1 flex-col items-center justify-center gap-0.5 rounded-xl text-xs whitespace-nowrap transition-colors md:flex md:min-h-11 md:flex-none md:flex-row md:justify-start md:gap-2.5 md:px-3 md:text-[15px] ${isElsewhere(id) ? 'hidden' : 'flex'} ${view === id ? 'font-semibold md:bg-hover' : `text-muted hover:text-ink md:hover:bg-hover ${id === 'report' && view === 'ahead' ? 'max-md:font-semibold max-md:text-ink' : ''}`}`}
    >
      <Icon className="size-[21px] md:size-[19px]" />
      <span className="md:hidden">{short}</span>
      <span className="hidden md:inline">{label}</span>
      {id === 'identify' && unknownCount > 0 && (
        <span className="absolute start-1/2 top-0.5 ms-1.5 rounded-full bg-amber px-1.5 text-[11px] leading-[18px] font-bold text-canvas md:static md:ms-auto md:px-2 md:text-xs md:leading-5">
          {formatNumber(unknownCount)}
        </span>
      )}
    </button>
  );
  return (
    <aside
      className={`flex shrink-0 items-center justify-between gap-4 border-line p-4 md:sticky md:top-0 md:h-screen md:w-60 md:flex-col md:items-stretch md:justify-start md:border-e md:pt-9 md:pb-5 ${isPhone ? '' : 'pt-9'}`}
    >
      <h1 className="md:px-3">
        <Logo />
      </h1>
      <nav className="bottom-bar fixed inset-x-3 bottom-[calc(12px+var(--safe-bottom))] z-30 flex items-center rounded-[26px] px-1.5 py-1 md:static md:flex-col md:items-stretch md:gap-1 md:rounded-none md:p-0">
        {VIEWS.slice(0, 3).map(tab)}
        <button
          type="button"
          data-add
          aria-label="صورت‌حساب جدید"
          disabled={isReading}
          onClick={onAddFile}
          className="mx-1.5 -mt-8 grid size-17 shrink-0 place-items-center rounded-full bg-amber text-canvas shadow-[0_10px_30px_-8px_#ffb92e80] ring-6 ring-canvas transition active:scale-95 md:hidden"
        >
          <Plus className={`size-8 ${isReading ? 'animate-pulse' : ''}`} strokeWidth={2.6} />
        </button>
        {VIEWS.slice(3).map(tab)}
      </nav>
      <button
        type="button"
        aria-label="تنظیمات"
        aria-current={view === 'settings' ? 'page' : undefined}
        onClick={() => onView('settings')}
        className={`grid size-12 place-items-center rounded-full transition-colors md:hidden ${view === 'settings' ? 'bg-hover' : 'text-muted'}`}
      >
        <Settings className="size-6" />
      </button>
      <Button
        variant="plain"
        className="max-md:hidden md:mt-auto"
        onClick={onAddFile}
        disabled={isReading}
      >
        <Plus />
        {isReading ? 'دارم می‌خونم…' : 'صورت‌حساب جدید'}
      </Button>
    </aside>
  );
}
