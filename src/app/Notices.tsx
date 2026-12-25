import { useState } from 'react';
import { CircleAlert, CircleCheck, X } from 'lucide-react';
import { ProblemDialog } from '../features/settings/ProblemDialog';
import type { Notice } from './import-files';

const TONES = { good: 'text-positive', warning: 'text-attention', error: 'text-danger' };

export function Notices({ notices, onClose }: { notices: Notice[]; onClose: () => void }) {
  const [layout, setLayout] = useState<string | null>(null);
  if (!notices.length) return null;
  return (
    <div role="status" className="panel mb-6 flex animate-rise items-start gap-2 p-3 ps-5">
      <ul className="flex-1 space-y-2 py-1.5">
        {notices.map((notice, i) => {
          const Icon = notice.tone === 'good' ? CircleCheck : CircleAlert;
          return (
            <li key={i} className="flex gap-3">
              <Icon className={`mt-1 size-5 shrink-0 ${TONES[notice.tone]}`} />
              <span>
                <b className="font-semibold">{notice.title}</b>{' '}
                <span className="text-muted">{notice.detail}</span>
                {notice.layout && (
                  <button
                    type="button"
                    onClick={() => setLayout(notice.layout!)}
                    className="block text-sm font-medium text-attention hover:underline"
                  >
                    کمک کن یادش بگیرم
                  </button>
                )}
              </span>
            </li>
          );
        })}
      </ul>
      <button
        type="button"
        aria-label="بستن"
        onClick={onClose}
        className="grid size-10 place-items-center rounded-xl text-muted hover:bg-hover"
      >
        <X className="size-[18px]" />
      </button>
      {layout && <ProblemDialog layout={layout} onClose={() => setLayout(null)} />}
    </div>
  );
}
