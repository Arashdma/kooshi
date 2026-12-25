import { useState } from 'react';
import { Check, Copy } from 'lucide-react';
import { Button, buttonClass } from '../../components/Button';
import { Dialog } from '../../components/Dialog';
import { LINKS } from './links';

function copy(text: string) {
  // The clipboard of a page opened from a file is not available everywhere; this always is.
  const area = document.createElement('textarea');
  area.value = text;
  (document.querySelector('dialog[open]') ?? document.body).append(area);
  area.select();
  document.execCommand('copy');
  area.remove();
}

/** The user sees everything that would be sent, and sends it themselves. */
export function ProblemDialog({ layout, onClose }: { layout: string; onClose: () => void }) {
  const [isCopied, setIsCopied] = useState(false);
  return (
    <Dialog
      title="کمک کن یادش بگیرم"
      description="این شکل جدول این بانکه، بدون اسم و عدد. کپیش کن و برام بفرست."
      onClose={onClose}
      footer={
        <>
          <Button
            onClick={() => {
              copy(layout);
              setIsCopied(true);
            }}
          >
            {isCopied ? <Check /> : <Copy />}
            {isCopied ? 'کپی شد' : 'کپی کن'}
          </Button>
          <a
            href={LINKS.telegram}
            target="_blank"
            rel="noreferrer"
            className={buttonClass('outline')}
          >
            بفرست تلگرام
          </a>
        </>
      }
    >
      <pre
        dir="ltr"
        className="selectable max-h-72 overflow-auto rounded-2xl bg-surface p-4 text-xs leading-6 text-muted"
      >
        {layout}
      </pre>
    </Dialog>
  );
}
