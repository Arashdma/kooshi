import type { TextItem } from 'pdfjs-dist/types/src/display/api';
import { describePage, describeTable } from '../domain/problem';
import { decodeText, LockedFile, readSpreadsheet, type Table } from '../domain/spreadsheet';
import {
  parseCsv,
  parsePages,
  parseSheets,
  type PositionedText,
  type Statement,
} from '../domain/statement';

const MAX_FILE_SIZE = 50 * 1024 * 1024;

/** An error whose message can be shown to the user as is. */
export class FileError extends Error {
  /** What the file looks like, without its contents. For a bank that Kooshi does not know yet. */
  layout?: string;
}

export async function readStatement(file: File): Promise<Statement & { layout?: string }> {
  if (file.size > MAX_FILE_SIZE) throw new FileError('این فایل زیادی بزرگه.');
  const seen: Seen = {};
  const statement = /\.pdf$/i.test(file.name)
    ? parsePages((seen.pages = await readPdf(file)), file.name)
    : /\.(xlsx?|xlsm|html?|xml|csv|tsv|txt)$/i.test(file.name)
      ? await readTable(file, seen)
      : null;
  if (!statement) throw new FileError('فقط PDF، اکسل یا CSV رو می‌تونم بخونم.');
  if (!statement.transactions.length) {
    const error = new FileError('جدول تراکنش‌ها رو توش پیدا نکردم.');
    error.layout = describe(seen);
    throw error;
  }
  const isDoubtful = statement.totals === 'mismatch' || statement.skippedRows > 0;
  return isDoubtful ? { ...statement, layout: describe(seen) } : statement;
}

/** What was read, before it was understood. */
interface Seen {
  pages?: PositionedText[][];
  tables?: Table[];
}
const describe = ({ pages, tables }: Seen) =>
  pages ? describePage(pages[0] ?? []) : (tables ?? []).map(describeTable).join('\n\n');

/** Banks give text or web pages an Excel name, so the content decides and not the name. */
async function readTable(file: File, seen: Seen): Promise<Statement> {
  const bytes = new Uint8Array(await file.arrayBuffer());
  try {
    const sheets = await readSpreadsheet(bytes);
    if (sheets) return parseSheets((seen.tables = sheets), file.name);
  } catch (error) {
    throw new FileError(error instanceof LockedFile ? 'این اکسل رمز داره.' : 'این اکسل خرابه.');
  }
  const text = decodeText(bytes);
  seen.tables = [text.split('\n').map((line) => line.split(/[,;\t]/))];
  return parseCsv(text, file.name);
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
    if (!pages.some((page) => page.some((i) => i.text.trim())))
      throw new FileError('این PDF عکسه، نوشته نداره. نسخه‌ی اکسلش رو بگیر.');
    return pages;
  } catch (error) {
    if (error instanceof FileError) throw error;
    const isLocked = error instanceof Error && error.name === 'PasswordException';
    throw new FileError(isLocked ? 'این PDF رمز داره.' : 'این فایل خرابه یا PDF نیست.');
  } finally {
    await task.destroy();
  }
}
