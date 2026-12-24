import {
  ChartPie,
  CircleQuestionMark,
  FilePlus2,
  HandCoins,
  List,
  Settings,
  type LucideIcon,
} from 'lucide-react';
import { Button } from '../components/Button';
import { Logo } from '../components/Logo';
import { formatNumber } from '../domain/text';

export type View = 'report' | 'income' | 'identify' | 'transactions' | 'settings';
const VIEWS: { id: View; label: string; icon: LucideIcon }[] = [
  { id: 'report', label: 'پولم کجا رفت؟', icon: ChartPie },
  { id: 'income', label: 'از کجا اومد؟', icon: HandCoins },
  { id: 'identify', label: 'این چی بود؟', icon: CircleQuestionMark },
  { id: 'transactions', label: 'تراکنش‌ها', icon: List },
  { id: 'settings', label: 'تنظیمات', icon: Settings },
];

interface Props {
  view: View;
  unknownCount: number;
  isReading: boolean;
  onView: (view: View) => void;
  onAddFile: () => void;
}
export function Sidebar({ view, unknownCount, isReading, onView, onAddFile }: Props) {
  return (
    <aside className="flex shrink-0 flex-col gap-4 border-line p-4 pt-9 md:sticky md:top-0 md:h-screen md:w-60 md:border-e md:pb-5">
      <h1 className="px-3">
        <Logo />
      </h1>
      <nav className="flex gap-1 md:flex-col">
        {VIEWS.map(({ id, label, icon: Icon }) => (
          <button
            key={id}
            type="button"
            aria-current={view === id ? 'page' : undefined}
            onClick={() => onView(id)}
            className={`flex min-h-11 flex-1 items-center justify-center gap-1.5 rounded-xl px-2 whitespace-nowrap transition-colors md:flex-none md:justify-start md:gap-2.5 md:px-3 ${view === id ? 'bg-hover font-semibold' : 'text-muted hover:bg-hover hover:text-ink'}`}
          >
            <Icon className="hidden size-[19px] sm:block" />
            {label}
            {id === 'identify' && unknownCount > 0 && (
              <span className="rounded-full bg-amber px-2 text-xs leading-5 font-bold text-canvas md:ms-auto">
                {formatNumber(unknownCount)}
              </span>
            )}
          </button>
        ))}
      </nav>
      <Button variant="plain" className="md:mt-auto" onClick={onAddFile} disabled={isReading}>
        <FilePlus2 />
        {isReading ? 'دارم می‌خونم…' : 'صورت‌حساب جدید'}
      </Button>
    </aside>
  );
}
