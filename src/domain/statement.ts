/** Reads bank statements. Input is positioned text (PDF) or CSV; output is a list of transactions. */
import type { Transaction } from './types';
import { normalize, parseNumber } from './text';

export interface PositionedText {
  text: string;
  /** Left edge, top edge and width, in page units. */
  x: number;
  y: number;
  width: number;
}
export interface Statement {
  bank: string;
  /** Account number (24 digits, without IR), if found. */
  account: string;
  ownerName: string;
  transactions: Transaction[];
  /** Rows that looked like transactions but could not be read. */
  skippedRows: number;
  /** Whether our totals match the totals the bank printed. */
  totals: 'match' | 'mismatch' | 'not-printed';
}

type Column =
  | 'row'
  | 'time'
  | 'date'
  | 'document'
  | 'cheque'
  | 'reference'
  | 'branch'
  | 'deposit'
  | 'withdrawal'
  | 'balance'
  | 'amount'
  | 'type'
  | 'description'
  | 'note';
type Cells = Partial<Record<Column, string>>;

/** Order matters: the first matching pattern wins. */
const HEADERS: [Column, RegExp][] = [
  ['row', /^(ردیف|#)$/],
  ['time', /^(ساعت|زمان)$/],
  ['date', /^تاریخ/],
  ['document', /^شماره (سند|پیگیری)/],
  ['cheque', /شماره (برگه|چک)/],
  ['reference', /^شماره مرجع|^کد (پیگیری|رهگیری)/],
  ['branch', /^شعبه/],
  ['deposit', /واریز|بستانکار/],
  ['withdrawal', /برداشت|بدهکار/],
  ['balance', /^مانده|^موجودی/],
  ['amount', /^مبلغ/],
  ['type', /^نوع تراکنش/],
  ['description', /^(شرح|عنوان|بابت)/],
  ['note', /^توضیحات/],
];
const JALALI_DATE = /(1[34]\d\d)[/\-.](\d{1,2})[/\-.](\d{1,2})/;
const HEADER_SNIFF_LENGTH = 900;

function headerColumn(cell: string): Column | null {
  const text = normalize(cell);
  if (!text || text.length > 32 || /:$|^جمع/.test(text)) return null;
  return HEADERS.find(([, pattern]) => pattern.test(text))?.[0] ?? null;
}
const hasRequiredColumns = (has: (c: Column) => boolean) =>
  has('date') &&
  (has('description') || has('type')) &&
  ((has('deposit') && has('withdrawal')) || has('amount'));

/* ---------------------------------- PDF ---------------------------------- */

type Placed = PositionedText & { center: number };

export function parsePages(pages: PositionedText[][], fileName: string): Statement {
  let columns: Map<Column, number> | null = null;
  const rows: Cells[] = [];
  for (const page of pages) {
    const items: Placed[] = page
      .filter((i) => i.text.trim())
      .map((i) => ({ ...i, center: i.x + i.width / 2 }));
    const header = findHeader(items);
    if (header) columns = header.columns;
    if (columns)
      rows.push(
        ...readRows(
          items.filter((i) => i.y > (header?.bottom ?? -1)),
          columns,
        ),
      );
  }
  return buildStatement(
    rows,
    normalize(
      pages
        .flat()
        .map((i) => i.text)
        .join(' '),
    ),
    fileName,
    readSummary(pages[0] ?? []),
  );
}

function findHeader(items: Placed[]) {
  for (const anchor of items) {
    if (headerColumn(anchor.text) !== 'date') continue;
    const columns = new Map<Column, number>();
    for (const item of items) {
      const column = Math.abs(item.y - anchor.y) < 6 ? headerColumn(item.text) : null;
      if (column && !columns.has(column)) columns.set(column, item.center);
    }
    if (hasRequiredColumns((c) => columns.has(c))) return { columns, bottom: anchor.y + 4 };
  }
  return null;
}

/** Cells are centred under their header, so each piece of text belongs to the nearest header. */
function columnOf(item: Placed, columns: Map<Column, number>): Column {
  const [nearest] = [...columns].reduce((best, c) =>
    Math.abs(c[1] - item.center) < Math.abs(best[1] - item.center) ? c : best,
  );
  // A short last line of a description can drift under a neighbouring number column.
  const isNumberColumn = nearest === 'document' || nearest === 'reference' || nearest === 'cheque';
  return isNumberColumn && columns.has('description') && /[آ-ی]/.test(normalize(item.text))
    ? 'description'
    : nearest;
}

function readRows(items: Placed[], columns: Map<Column, number>): Cells[] {
  const cells = items.map((item) => ({ ...item, column: columnOf(item, columns) }));
  const numbered = cells.filter((c) => c.column === 'row' && /^\d+$/.test(normalize(c.text)));
  const dated = cells.filter((c) => c.column === 'date' && JALALI_DATE.test(normalize(c.text)));
  const anchors = numbered.length >= dated.length ? numbered : dated;
  if (!anchors.length) return [];

  const tops = anchors.map((a) => a.y).sort((a, b) => a - b);
  const rowHeight = Math.max(30, ...tops.slice(1).map((y, i) => y - tops[i]));
  const rows = anchors.map((a) => ({ y: a.y, cells: [] as typeof cells }));
  for (const cell of cells) {
    const row = rows.reduce((best, r) =>
      Math.abs(r.y - cell.y) < Math.abs(best.y - cell.y) ? r : best,
    );
    if (Math.abs(row.y - cell.y) < rowHeight * 0.6) row.cells.push(cell);
  }
  return rows.map((row) => {
    const result: Cells = {};
    row.cells.sort((a, b) => a.y - b.y || b.x - a.x); // top to bottom, right to left
    for (const { column, text } of row.cells)
      result[column] = result[column] ? `${result[column]} ${text}` : text;
    return result;
  });
}

interface Summary {
  deposits: number | null;
  withdrawals: number | null;
  ownerName: string;
}
/** The totals and the account holder, printed above the table on the first page. */
function readSummary(page: PositionedText[]): Summary {
  const items = page.map((i) => ({ ...i, text: normalize(i.text) }));
  const valuesFor = (label: PositionedText) =>
    items.filter((i) => Math.abs(i.y - label.y) < 4 && i.x < label.x).sort((a, b) => b.x - a.x);
  const total = (name: string) => {
    const label = items.find((i) => i.text.startsWith(`جمع کل ${name}`));
    const value = label && valuesFor(label).find((i) => /\d,\d/.test(i.text));
    return value ? Math.abs(parseNumber(value.text.match(/[\d,]+/)?.[0]) ?? 0) : null;
  };
  const title = /^(جناب آقای|سرکار خانم) /;
  const label = items.find((i) => i.text.startsWith('نام صاحب حساب'));
  const owner = items.find((i) => title.test(i.text)) ?? (label && valuesFor(label)[0]);
  // Banks break long names across lines, so the first two words are the reliable part.
  const ownerName = (owner?.text ?? '').replace(title, '').split(' ').slice(0, 2).join(' ');
  return { deposits: total('واریز'), withdrawals: total('برداشت'), ownerName };
}

/* ---------------------------------- CSV ---------------------------------- */

export function parseCsv(content: string, fileName: string): Statement {
  const table = splitCsv(content);
  const headerIndex = table.findIndex((cells) => {
    const found = new Set(cells.map(headerColumn));
    return hasRequiredColumns((c) => found.has(c));
  });
  const noSummary: Summary = { deposits: null, withdrawals: null, ownerName: '' };
  if (headerIndex < 0)
    return buildStatement([], normalize(content.slice(0, 5000)), fileName, noSummary);
  const header = table[headerIndex].map(headerColumn);
  const rows = table
    .slice(headerIndex + 1)
    .filter((cells) => cells.some((c) => c.trim()))
    .map((cells) => {
      const row: Cells = {};
      cells.forEach((cell, i) => {
        const column = header[i];
        if (column && cell.trim() && !(column in row)) row[column] = cell;
      });
      return row;
    });
  return buildStatement(
    rows,
    normalize(
      table
        .slice(0, headerIndex + 1)
        .flat()
        .join(' '),
    ),
    fileName,
    noSummary,
  );
}

function splitCsv(content: string): string[][] {
  const count = (char: string) => content.split(char).length;
  const separator = count('\t') > count(',') ? '\t' : ',';
  const rows: string[][] = [[]];
  let cell = '';
  let quoted = false;
  const endCell = () => {
    rows[rows.length - 1].push(cell);
    cell = '';
  };
  for (let i = 0; i < content.length; i++) {
    const char = content[i];
    if (quoted) {
      if (char !== '"') cell += char;
      else if (content[i + 1] === '"') cell += content[i++];
      else quoted = false;
    } else if (char === '"') quoted = true;
    else if (char === separator) endCell();
    else if (char === '\n') {
      endCell();
      rows.push([]);
    } else if (char !== '\r') cell += char;
  }
  endCell();
  return rows;
}

/* --------------------------------- Shared -------------------------------- */

function buildStatement(
  rows: Cells[],
  fullText: string,
  fileName: string,
  summary: Summary,
): Statement {
  const rialPerUnit = /تومان/.test(fullText) && !/ریال/.test(fullText) ? 10 : 1;
  const top = fullText.slice(0, HEADER_SNIFF_LENGTH);
  const account = top.match(/(?:^|\D)(\d{24})(?!\d)/)?.[1] ?? '';
  const bank = bankName(account, top) || fileName;
  const transactions = rows
    .map((row) => toTransaction(row, rialPerUnit, bank))
    .filter((t) => t !== null);
  const sum = (sign: 1 | -1) =>
    transactions.reduce((total, t) => total + Math.max(0, t.amount * sign), 0);
  const { deposits, withdrawals, ownerName } = summary;
  const isSame =
    deposits !== null &&
    withdrawals !== null &&
    deposits * rialPerUnit === sum(1) &&
    withdrawals * rialPerUnit === sum(-1);
  const totals = !deposits || !withdrawals ? 'not-printed' : isSame ? 'match' : 'mismatch';
  return {
    bank,
    account,
    ownerName,
    transactions,
    skippedRows: rows.length - transactions.length,
    totals,
  };
}

function bankName(account: string, header: string): string {
  // IBAN digits 3–5 are the bank code: 056 is Saman, and Blu accounts live in Saman's 0611828 range.
  if (/^\d\d0560611828/.test(account) || /سپرده بلو|بلو بانک/.test(header)) return 'بلو';
  return /^\d\d056/.test(account) ? 'سامان' : '';
}

function toTransaction(cells: Cells, rialPerUnit: number, bank: string): Transaction | null {
  const when = normalize(`${cells.date ?? ''} ${cells.time ?? ''}`);
  const date = when.match(JALALI_DATE);
  if (!date) return null;
  const time = when.replace(date[0], ' ').match(/(\d{1,2}):(\d\d)/);
  const text = normalize([cells.description || cells.type, cells.note].filter(Boolean).join(' '));
  const amount = signedAmount(cells, text);
  if (!amount) return null;

  const pad = (n: string) => n.padStart(2, '0');
  const balance = parseNumber(cells.balance);
  const transaction = {
    date: `${date[1]}/${pad(date[2])}/${pad(date[3])}`,
    time: time ? `${pad(time[1])}:${time[2]}` : '',
    amount: Math.round(amount * rialPerUnit),
    text,
    documentNo: normalize(cells.document),
    balance: balance === null ? null : Math.round(balance * rialPerUnit),
    bank,
  };
  const id = [
    transaction.date,
    transaction.time,
    transaction.amount,
    transaction.balance ?? transaction.documentNo,
  ].join('|');
  return { id, ...transaction };
}

function signedAmount(cells: Cells, text: string): number {
  if (cells.deposit !== undefined || cells.withdrawal !== undefined)
    return Math.abs(parseNumber(cells.deposit) ?? 0) - Math.abs(parseNumber(cells.withdrawal) ?? 0);
  const amount = parseNumber(cells.amount) ?? 0;
  const looksLikeSpending = /برداشت|خرید|انتقال به|کارمزد|قبض|شارژ/.test(text);
  const isMarkedPositive = normalize(cells.amount).startsWith('+');
  return amount > 0 && looksLikeSpending && !isMarkedPositive ? -amount : amount;
}

/**
 * Keeps only the transactions we have not seen, so overlapping statements can be imported safely.
 * Ids include the running balance. If the bank reorders rows within a minute the balance changes, so
 * we also compare how many identical rows (same minute, amount and document) each side has.
 */
export function onlyNew(existing: Transaction[], incoming: Transaction[]): Transaction[] {
  const signature = (t: Transaction) => [t.bank, t.date, t.time, t.amount, t.documentNo].join('|');
  const knownIds = new Set(existing.map((t) => t.id));
  const unmatched = new Map<string, number>();
  for (const t of existing) unmatched.set(signature(t), (unmatched.get(signature(t)) ?? 0) + 1);
  const use = (t: Transaction) => {
    const left = unmatched.get(signature(t)) ?? 0;
    if (left > 0) unmatched.set(signature(t), left - 1);
    return left > 0;
  };
  const unique = [...new Map(incoming.map((t) => [t.id, t])).values()];
  const candidates = unique.filter((t) => {
    if (!knownIds.has(t.id)) return true;
    use(t);
    return false;
  });
  return candidates.filter((t) => !use(t));
}
