import type { TextItem } from 'pdfjs-dist/types/src/display/api';
import { parseCsv, parsePages, type PositionedText, type Statement } from '../domain/statement';

const MAX_FILE_SIZE = 50 * 1024 * 1024;

/** An error whose message can be shown to the user as is. */
export class FileError extends Error {}

export async function readStatement(file: File): Promise<Statement> {
  if (file.size > MAX_FILE_SIZE) throw new FileError('این فایل زیادی بزرگه.');
  const statement = /\.(csv|tsv|txt)$/i.test(file.name)
    ? parseCsv(await file.text(), file.name)
    : /\.pdf$/i.test(file.name)
      ? parsePages(await readPdf(file), file.name)
      : null;
  if (!statement) throw new FileError('فقط PDF یا CSV رو می‌تونم بخونم.');
  if (!statement.transactions.length) throw new FileError('جدول تراکنش‌ها رو توش پیدا نکردم.');
  return statement;
}

let pdfEngine: Promise<typeof import('pdfjs-dist')> | undefined;
/** The engine runs on the main thread on purpose: its worker hangs inside WKWebView. */
function loadPdfEngine() {
  pdfEngine ??= Promise.all([
    import('pdfjs-dist/legacy/build/pdf.min.mjs'),
    import('pdfjs-dist/legacy/build/pdf.worker.min.mjs'),
  ]).then(([engine, worker]) => {
    Object.assign(globalThis, { pdfjsWorker: worker });
    return engine;
  });
  return pdfEngine;
}

async function readPdf(file: File): Promise<PositionedText[][]> {
  const engine = await loadPdfEngine();
  const task = engine.getDocument({ data: new Uint8Array(await file.arrayBuffer()), verbosity: 0 });
  try {
    const document = await task.promise;
    const pages: PositionedText[][] = [];
    for (let number = 1; number <= document.numPages; number++) {
      const page = await document.getPage(number);
      const viewport = page.getViewport({ scale: 1 });
      const items: TextItem[] = [];
      // getTextContent() needs async iteration over streams, which WebKit does not have.
      const reader = page.streamTextContent().getReader();
      for (let chunk = await reader.read(); !chunk.done; chunk = await reader.read())
        items.push(...chunk.value.items);
      pages.push(
        items
          .filter((item) => item.str)
          .map((item) => {
            const [x, y] = viewport.convertToViewportPoint(item.transform[4], item.transform[5]);
            return { text: item.str, x, y, width: item.width };
          }),
      );
    }
    return pages;
  } catch (error) {
    const isLocked = error instanceof Error && error.name === 'PasswordException';
    throw new FileError(isLocked ? 'این PDF رمز داره.' : 'این فایل خرابه یا PDF نیست.');
  } finally {
    await task.destroy();
  }
}
