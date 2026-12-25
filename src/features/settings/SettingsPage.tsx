import { useEffect, useState, type ReactNode } from 'react';
import {
  CalendarSync,
  DatabaseBackup,
  Fingerprint,
  Mail,
  MessageCircleQuestionMark,
  Trash2,
  type LucideIcon,
} from 'lucide-react';
import { Button, buttonClass } from '../../components/Button';
import { appLock, DEVICE } from '../../platform/storage';
import type { Update } from '../../app/use-app-state';
import type { AppState } from '../../domain/types';
import { Credits } from './Credits';
import { LINKS } from './links';
import { Routine } from './Routine';

interface Props {
  state: AppState;
  update: Update;
  onBackup: () => void;
  onRestore: () => void;
  onAskAgain: () => void;
  onClear: () => void;
}
export function SettingsPage({ state, update, onBackup, onRestore, onAskAgain, onClear }: Props) {
  const [isOpen, setIsOpen] = useState(false);
  return (
    <div className="flex min-h-[calc(100vh-100px)] flex-col">
      <h1 className="mb-6 text-2xl font-extrabold">تنظیمات</h1>
      <ul className="panel divide-y divide-line px-6">
        <Setting
          icon={MessageCircleQuestionMark}
          title="سؤال‌های کوشی"
          detail="چیزی عوض شده؟ دوباره جواب بده تا بهتر حدس بزنم."
        >
          <Button variant="outline" onClick={onAskAgain}>
            دوباره بپرس
          </Button>
        </Setting>
        <Setting
          icon={CalendarSync}
          title="روتین مالیت"
          detail="هرچی بیشتر بدونم، کمتر می‌پرسم."
          more={isOpen && <Routine state={state} update={update} />}
        >
          <Button variant="outline" aria-expanded={isOpen} onClick={() => setIsOpen(!isOpen)}>
            {isOpen ? 'جمعش کن' : 'بذار بگم'}
          </Button>
        </Setting>
        <Setting
          icon={DatabaseBackup}
          title="نسخه‌ی پشتیبان"
          detail={`همه‌چی توی یه فایل، برای روز مبادا یا ${DEVICE} جدید.`}
        >
          <Button variant="outline" onClick={onRestore}>
            برگردون
          </Button>
          <Button variant="outline" onClick={onBackup}>
            ذخیره کن
          </Button>
        </Setting>
        {appLock && <LockSetting lock={appLock} />}
        <Setting icon={Mail} title="تماس با ما" detail="ایرادی دیدی یا ایده‌ای داری؟">
          <a
            href={LINKS.telegram}
            target="_blank"
            rel="noreferrer"
            className={buttonClass('outline')}
          >
            پیام در تلگرام
          </a>
          <a href={LINKS.email} className={buttonClass('outline')}>
            ایمیل بزن
          </a>
        </Setting>
        <Setting icon={Trash2} title="از اول" detail="تراکنش‌ها رو پاک کن، یا کلاً همه‌چی رو.">
          <Button variant="outline" className="text-danger" onClick={onClear}>
            پاک کن…
          </Button>
        </Setting>
      </ul>
      <Credits />
    </div>
  );
}

function LockSetting({ lock }: { lock: NonNullable<typeof appLock> }) {
  const [isOn, setIsOn] = useState(lock.isOn);
  useEffect(() => {
    window.onKooshiLock = setIsOn;
    return () => {
      delete window.onKooshiLock;
    };
  }, []);
  return (
    <Setting icon={Fingerprint} title="قفل" detail="با اثر انگشت یا رمز گوشی باز بشه.">
      <Button variant="outline" aria-pressed={isOn} onClick={() => lock.set(!isOn)}>
        {isOn ? 'خاموشش کن' : 'روشنش کن'}
      </Button>
    </Setting>
  );
}

interface SettingProps {
  icon: LucideIcon;
  title: string;
  detail: string;
  children: ReactNode;
  /** Opens under the row. */
  more?: ReactNode;
}
function Setting({ icon: Icon, title, detail, children, more }: SettingProps) {
  return (
    <li>
      <div className="flex flex-wrap items-center gap-4 py-5">
        <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-hover">
          <Icon className="size-[21px]" />
        </span>
        <div className="min-w-0 flex-1">
          <h2 className="font-semibold">{title}</h2>
          <p className="text-sm text-muted">{detail}</p>
        </div>
        <div className="flex w-full gap-2 ps-15 sm:w-auto sm:ps-0">{children}</div>
      </div>
      {more}
    </li>
  );
}
