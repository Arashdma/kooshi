import type { ReactNode } from 'react';
import {
  DatabaseBackup,
  Mail,
  MessageCircleQuestionMark,
  Trash2,
  type LucideIcon,
} from 'lucide-react';
import { Button, buttonClass } from '../../components/Button';
import { DEVICE } from '../../platform/storage';
import { Credits } from './Credits';
import { LINKS } from './links';

interface Props {
  onBackup: () => void;
  onRestore: () => void;
  onAskAgain: () => void;
  onClear: () => void;
}
export function SettingsPage({ onBackup, onRestore, onAskAgain, onClear }: Props) {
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

interface SettingProps {
  icon: LucideIcon;
  title: string;
  detail: string;
  children: ReactNode;
}
function Setting({ icon: Icon, title, detail, children }: SettingProps) {
  return (
    <li className="flex flex-wrap items-center gap-4 py-5">
      <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-hover">
        <Icon className="size-[21px]" />
      </span>
      <div className="min-w-0 flex-1">
        <h2 className="font-semibold">{title}</h2>
        <p className="text-sm text-muted">{detail}</p>
      </div>
      <div className="flex gap-2">{children}</div>
    </li>
  );
}
