import { DatabaseBackup } from 'lucide-react';
import { Button } from '../components/Button';
import type { AppState } from '../domain/types';
import { DEVICE } from '../platform/storage';

const ENOUGH = 30;
export const dayFromNow = (days: number) =>
  new Date(Date.now() + days * 864e5).toISOString().slice(0, 10);

export const isBackupDue = ({ transactions, backup, demo }: AppState) =>
  !demo &&
  transactions.length - backup.count >= ENOUGH &&
  (!backup.remindFrom || backup.remindFrom <= dayFromNow(0));

/** The data is only on this device, so losing it loses everything. */
export function BackupReminder({
  onBackup,
  onLater,
}: {
  onBackup: () => void;
  onLater: () => void;
}) {
  return (
    <div className="panel mb-6 flex flex-wrap items-center gap-x-4 gap-y-2 py-3 ps-5 pe-3">
      <DatabaseBackup className="size-5 shrink-0 text-attention" />
      <p className="min-w-0 flex-1 basis-52">
        همه‌چی فقط روی همین {DEVICE}ه. یه نسخه‌ی پشتیبان بگیر.
      </p>
      <span className="flex gap-1">
        <Button size="sm" onClick={onBackup}>
          ذخیره کن
        </Button>
        <Button size="sm" variant="ghost" onClick={onLater}>
          بعداً
        </Button>
      </span>
    </div>
  );
}
