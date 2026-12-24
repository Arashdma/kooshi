import { Download, MessageCircleQuestionMark, Trash2, Upload, type LucideIcon } from 'lucide-react';
import { Button } from '../../components/Button';
import { Credits } from './Credits';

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
          title="سؤال‌های اول"
          detail="کوشی دوباره ازت می‌پرسه."
          action="بپرس"
          onRun={onAskAgain}
        />
        <Setting
          icon={Download}
          title="پشتیبان"
          detail="یه نسخه از همه‌چی، هر جا که بخوای."
          action="ذخیره کن"
          onRun={onBackup}
        />
        <Setting
          icon={Upload}
          title="بازیابی"
          detail="از روی نسخه‌ی پشتیبان."
          action="انتخاب فایل"
          onRun={onRestore}
        />
        <Setting
          icon={Trash2}
          title="پاک کردن تراکنش‌ها"
          detail="اسم‌هایی که یادم دادی می‌مونن."
          action="پاک کن"
          onRun={onClear}
          isDangerous
        />
      </ul>
      <Credits />
    </div>
  );
}

interface SettingProps {
  icon: LucideIcon;
  title: string;
  detail: string;
  action: string;
  onRun: () => void;
  isDangerous?: boolean;
}
function Setting({ icon: Icon, title, detail, action, onRun, isDangerous }: SettingProps) {
  return (
    <li className="flex items-center gap-4 py-5">
      <span
        className={`grid size-11 shrink-0 place-items-center rounded-xl ${isDangerous ? 'bg-danger/10 text-danger' : 'bg-amber-soft'}`}
      >
        <Icon className="size-[21px]" />
      </span>
      <div className="min-w-0 flex-1">
        <h2 className="font-semibold">{title}</h2>
        <p className="text-sm text-muted">{detail}</p>
      </div>
      <Button
        variant="outline"
        aria-label={`${title}: ${action}`}
        className={`min-w-32 ${isDangerous ? 'text-danger' : ''}`}
        onClick={onRun}
      >
        {action}
      </Button>
    </li>
  );
}
