/** Reads bank statements. Input is positioned text (PDF) or a table; output is a list of transactions. */
import { bankName, cardBank, isBankName } from './banks';
import { readDate, readTime } from './dates';
import { payingCard } from './payee';
import type { Table } from './spreadsheet';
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
  /** The IBAN without IR (24 digits), or the bank's own account number, if found. */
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
  | 'gregorian'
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
  | 'party'
  | 'note';
type Cells = Partial<Record<Column, string>>;

/**
 * What banks call their columns. There is no common standard, but the words are few.
 * Order matters: the first matching pattern wins.
 */
const HEADERS: [Column, RegExp][] = [
  ['row', /^(ردیف|#|row)$/i],
  ['time', /^(ساعت|زمان)|^time/i],
  ['gregorian', /^تاریخ.*میلادی/],
  ['date', /^تاریخ|^(transaction )?date/i],
  ['type', /^(نوع|ماهیت)|^بد ?\/ ?بس|^type/i],
  ['document', /^(شماره )?(سند|پیگیری|سریال)|^شماره فیش|^شناسه (سند|تراکنش)/],
  ['cheque', /شماره (برگه|چک)|^چک/],
  ['reference', /^شناسه|^شماره (مرجع|ارجاع)|^کد (پیگیری|رهگیری|مرجع|ارجاع)/],
  ['party', /واریز ?کننده|ذی ?نفع|^(نام )?(طرف|گیرنده|فرستنده)/],
  ['branch', /^((کد|نام) )?شعبه/],
  ['deposit', /واریز|بستانکار|^(credit|deposit)/i],
  ['withdrawal', /برداشت|بدهکار|^(debit|withdrawal)/i],
  ['balance', /^(مبلغ )?(مانده|موجودی)|^balance/i],
  ['amount', /^مبلغ|^amount/i],
  ['description', /^(شرح|عنوان|بابت)|^description/i],
  ['note', /^(توضیحات|اطلاعات تکمیلی|یادداشت)/],
];
/** Columns whose text belongs together when a bank has several of them. */
const WORDS: ReadonlySet<Column> = new Set(['description', 'note', 'party']);

function headerColumn(cell: string): Column | null {
  const text = normalize(cell);
  if (!text || text.length > 32 || /:$|^جمع/.test(text)) return null;
  return HEADERS.find(([, pattern]) => pattern.test(text))?.[0] ?? null;
}
/** The columns of one heading row. «موجودی» next to «مانده» is the balance before the transaction. */
function headerColumns(cells: string[]): (Column | null)[] {
  const columns = cells.map(headerColumn);
  const isAfter = cells.map((cell) => /مانده/.test(normalize(cell)));
  const hasAfter = columns.some((column, i) => column === 'balance' && isAfter[i]);
  // Middle East Bank writes the date and the time in one column named after the time.
  const hasDate = columns.includes('date') || columns.includes('gregorian');
  return columns.map((column, i) => {
    if (column === 'balance' && hasAfter && !isAfter[i]) return null;
    return column === 'time' && !hasDate ? 'date' : column;
  });
}
const hasRequiredColumns = (has: (c: Column) => boolean) =>
  (has('date') || has('gregorian')) &&
  (has('description') || has('type') || has('note')) &&
  ((has('deposit') && has('withdrawal')) || has('amount'));

/* ---------------------------------- PDF ---------------------------------- */

type Placed = PositionedText & { center: number };

type PageReader = (item: Placed, columns: HeaderCell[]) => HeaderCell;
/** `column` is null for a heading we do not use; its cells must not leak into the neighbours. */
interface HeaderCell extends Placed {
  column: Column | null;
}

/**
 * Banks make PDFs in many ways: some store every letter on its own, some store Persian back to front,
 * and cells can be centred or lined up at an edge. Running balances show which reading is right.
 */
export function parsePages(pages: PositionedText[][], fileName: string): Statement {
  const joined = pages.map(joinPieces);
  const unreversed = pages.map((page) =>
    joinPieces(page.map((i) => ({ ...i, text: unreverse(i.text) }))),
  );
  let best: (Statement & { fits: number }) | null = null;
  for (const version of [pages, joined, unreversed])
    for (const [reach, read] of LAYOUTS) {
      const statement = readPages(version, fileName, reach, read);
      if (statement.transactions.length && statement.totals === 'match') return statement;
      const isBetter =
        !best ||
        statement.fits > best.fits ||
        (statement.fits === best.fits && !best.transactions.length);
      if (isBetter) best = statement;
    }
  return best!;
}

/** Half the height of the heading, for headings of one line and more. */
const ONE_LINE = 6;
const TWO_LINES = 11;
const THREE_LINES = 16;
const LAYOUTS: [number, PageReader][] = [
  [ONE_LINE, (item, columns) => nearestCentre(item, columns)],
  [TWO_LINES, (item, columns) => nearestCentre(item, columns)],
  [THREE_LINES, (item, columns) => nearestCentre(item, columns)],
  [ONE_LINE, (item, columns) => nearestEdge(item, columns)],
  [TWO_LINES, (item, columns) => nearestEdge(item, columns)],
  [THREE_LINES, (item, columns) => nearestEdge(item, columns)],
];

/** Turns «خیرات» back into «تاریخ». Numbers and Latin words inside are already in order. */
const unreverse = (text: string) =>
  hasPersian(text)
    ? [...text.normalize('NFKC')]
        .reverse()
        .join('')
        .replace(/[\d۰-۹٠-٩A-Za-z][\d۰-۹٠-٩A-Za-z,.:/-]*/g, (run) => [...run].reverse().join(''))
    : text;
const hasPersian = (text: string) => /[آ-ی]/.test(normalize(text));

const LETTER_GAP = 0.9;
const WORD_GAP = 4.5;
/** Puts letters and words that stand side by side on a line back together. */
function joinPieces(page: PositionedText[]): PositionedText[] {
  const lines: PositionedText[][] = [];
  for (const piece of page.filter((i) => i.text.trim()).sort((a, b) => a.y - b.y)) {
    const line = lines.at(-1);
    if (line && piece.y - line[0].y < 2.5) line.push(piece);
    else lines.push([piece]);
  }
  return lines.flatMap((line) => {
    const cells: PositionedText[][] = [];
    for (const piece of line.sort((a, b) => b.x + b.width - (a.x + a.width))) {
      const previous = cells.at(-1)?.at(-1);
      if (previous && previous.x - (piece.x + piece.width) < WORD_GAP) cells.at(-1)!.push(piece);
      else cells.push([piece]);
    }
    return cells.map(joinCell);
  });
}

/** Persian runs from right to left, but numbers and Latin words inside it from left to right. */
function joinCell(pieces: PositionedText[]): PositionedText {
  const runs: PositionedText[][] = [];
  for (const piece of pieces) {
    const run = runs.at(-1);
    if (run && !hasPersian(piece.text) && !hasPersian(run[0].text)) run.unshift(piece);
    else runs.push([piece]);
  }
  const right = (i: PositionedText) => i.x + i.width;
  let text = '';
  let last: PositionedText | undefined;
  for (const piece of runs.flat()) {
    const gap = last && Math.max(last.x - right(piece), piece.x - right(last));
    text += (gap !== undefined && gap > LETTER_GAP ? ' ' : '') + piece.text;
    last = piece;
  }
  const x = Math.min(...pieces.map((i) => i.x));
  return { text, x, y: pieces[0].y, width: Math.max(...pieces.map(right)) - x };
}

function readPages(pages: PositionedText[][], fileName: string, reach: number, read: PageReader) {
  let columns: HeaderCell[] | null = null;
  const rows: Cells[] = [];
  let preface = '';
  for (const page of pages) {
    const items: Placed[] = page
      .filter((i) => i.text.trim())
      .map((i) => ({ ...i, center: i.x + i.width / 2 }));
    const header = findHeader(items, reach);
    if (header && !columns)
      preface = items
        .filter((i) => i.y < header.bottom)
        .map((i) => i.text)
        .join(' ');
    if (header) columns = header.columns;
    if (columns)
      rows.push(
        ...readRows(
          items.filter((i) => i.y > (header?.bottom ?? -1)),
          columns,
          read,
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
    normalize(preface),
  );
}

function findHeader(items: Placed[], reach: number) {
  for (const anchor of items.filter(isDateHeading)) {
    const line = items.filter(
      (i) => Math.abs(i.y - anchor.y) < reach && /^[^\d]*[^\d\s]\d?$/.test(normalize(i.text)),
    );
    const cells = stackLines(line);
    const names = headerColumns(cells.map((cell) => cell.text));
    const columns = cells.map((cell, i) => ({ ...cell, column: names[i] }));
    const seen = new Set<Column>();
    for (const cell of columns) {
      if (!cell.column) continue;
      if (seen.has(cell.column) && !WORDS.has(cell.column)) cell.column = null;
      else seen.add(cell.column);
    }
    if (!hasRequiredColumns((c) => seen.has(c))) continue;
    // «مبلغ» can be a second line of the heading above separate columns for in and out.
    if (seen.has('deposit') && seen.has('withdrawal'))
      for (const cell of columns) if (cell.column === 'amount') cell.column = null;
    return {
      columns,
      top: anchor.y - reach,
      bottom: Math.max(...line.map((i) => i.y)) + 3,
    };
  }
  return null;
}

/** Joins the two lines of one heading, which stand above each other. */
function stackLines(items: Placed[]): Placed[] {
  const cells: Placed[] = [];
  for (const item of items.toSorted((a, b) => a.y - b.y)) {
    const above = cells.find(
      (c) => item.y - c.y > 2 && item.x < c.x + c.width && c.x < item.x + item.width,
    );
    if (!above) {
      cells.push({ ...item });
      continue;
    }
    const x = Math.min(above.x, item.x);
    const width = Math.max(above.x + above.width, item.x + item.width) - x;
    Object.assign(above, { text: `${above.text} ${item.text}`, x, width, center: x + width / 2 });
  }
  return cells;
}
const isDateHeading = (item: Placed) =>
  ['date', 'gregorian', 'time'].includes(headerColumn(item.text) ?? '');
/** Cells are centred under their heading. */
const nearestCentre: PageReader = (item, columns) =>
  nearest(columns, (c) => Math.abs(c.center - item.center));
/** Cells line up with their heading at the centre, the right or the left. */
const nearestEdge: PageReader = (item, columns) =>
  nearest(columns, (c) =>
    Math.min(
      Math.abs(c.center - item.center),
      Math.abs(c.x - item.x),
      Math.abs(c.x + c.width - item.x - item.width),
    ),
  );
const nearest = (columns: HeaderCell[], distance: (c: HeaderCell) => number) =>
  columns.reduce((best, c) => (distance(c) < distance(best) ? c : best));

function columnOf(item: Placed, columns: HeaderCell[], read: PageReader): Column | null {
  const { column } = read(item, columns);
  // A short last line of a description can drift under a neighbouring number column.
  const isNumberColumn = ['row', 'document', 'reference', 'cheque'].includes(column ?? '');
  return isNumberColumn && columns.some((c) => c.column === 'description') && hasPersian(item.text)
    ? 'description'
    : column;
}

function readRows(items: Placed[], columns: HeaderCell[], read: PageReader): Cells[] {
  // Two text columns side by side are read one after the other, not line by line across both.
  const cells = items.map((item) => ({
    ...item,
    column: columnOf(item, columns, read),
    heading: columns.filter((c) => c.column && WORDS.has(c.column)).indexOf(read(item, columns)),
  }));
  const numbered = cells.filter((c) => c.column === 'row' && /^\d+$/.test(normalize(c.text)));
  const dated = cells.filter(
    (c) => (c.column === 'date' || c.column === 'gregorian') && readDate(normalize(c.text)),
  );
  const anchors = numbered.length >= dated.length ? numbered : dated;
  if (!anchors.length) return [];

  const tops = anchors.map((a) => a.y).sort((a, b) => a - b);
  const rowHeight = Math.max(30, ...tops.slice(1).map((y, i) => y - tops[i]));
  const rows = anchors.map((a) => ({ y: a.y, cells: [] as typeof cells }));
  // The line with the totals, under the last row.
  const end = Math.min(
    ...cells
      .filter((c) => c.y > tops.at(-1)! + 2 && /^(جمع|مجموع)/.test(normalize(c.text)))
      .map((c) => c.y - 3),
  );
  for (const cell of cells) {
    if (cell.y > end) continue;
    const row = rows.reduce((best, r) =>
      Math.abs(r.y - cell.y) < Math.abs(best.y - cell.y) ? r : best,
    );
    if (Math.abs(row.y - cell.y) < rowHeight * 0.6) row.cells.push(cell);
  }
  return rows.map((row) => {
    const result: Cells = {};
    // By text column, then top to bottom, then right to left.
    row.cells.sort((a, b) => a.heading - b.heading || a.y - b.y || b.x - a.x);
    for (const { column, text } of leftToRight(row.cells))
      if (column) result[column] = result[column] ? `${result[column]} ${text}` : text;
    return result;
  });
}

/** Pieces of a number or an IBAN on one line run from left to right, also between Persian words. */
function leftToRight<T extends Placed & { column: Column | null }>(cells: T[]): T[] {
  const runs: T[][] = [];
  for (const cell of cells) {
    const run = runs.at(-1);
    const isSameRun =
      run &&
      run[0].column === cell.column &&
      Math.abs(run[0].y - cell.y) < 1 &&
      !hasPersian(run[0].text) &&
      !hasPersian(cell.text);
    if (isSameRun) run.unshift(cell);
    else runs.push([cell]);
  }
  return runs.flat();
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
  // Banks break long names across lines, so the first two words are the reliable part.
  const ownerName = (findOwner(page) || findOwner(joinPieces(page)))
    .split(' ')
    .slice(0, 2)
    .join(' ');
  return { deposits: total('واریز'), withdrawals: total('برداشت'), ownerName };
}

const OWNER_TITLE = /^(جناب آقای|سرکار خانم) /;
function findOwner(page: PositionedText[]): string {
  const items = page.map((i) => ({ ...i, text: normalize(i.text) }));
  const titled = items.find((i) => OWNER_TITLE.test(i.text));
  if (titled) return titled.text.replace(OWNER_TITLE, '');
  const isLabel = /^نام (صاحب حساب|و نام خانوادگی|مشتری) ?:? ?/;
  const label = items.find((i) => isLabel.test(i.text));
  const rest = label?.text.replace(isLabel, '');
  if (rest) return rest;
  const [value] = items
    .filter((i) => label && Math.abs(i.y - label.y) < 4 && i.x < label.x)
    .sort((a, b) => b.x - a.x);
  return value?.text ?? '';
}

/* ------------------------------ CSV and Excel ---------------------------- */

const NO_SUMMARY: Summary = { deposits: null, withdrawals: null, ownerName: '' };

export const parseCsv = (content: string, fileName: string) =>
  parseTable(splitCsv(content), fileName);

/** A workbook can have cover sheets; the statement is the one with the most transactions. */
export const parseSheets = (sheets: Table[], fileName: string): Statement =>
  sheets
    .map((sheet) => parseTable(sheet, fileName))
    .reduce(
      (best, s) => (s.transactions.length > best.transactions.length ? s : best),
      buildStatement([], '', fileName, NO_SUMMARY, ''),
    );

function parseTable(table: Table, fileName: string): Statement {
  const isHeader = (cells: string[]) => {
    const found = new Set(headerColumns(cells));
    return hasRequiredColumns((c) => found.has(c));
  };
  const headerIndex = table.findIndex(isHeader);
  const above = table.slice(0, Math.max(0, headerIndex));
  const textOf = (rows: Table) => normalize(rows.flat().join(' '));
  if (headerIndex < 0) return buildStatement(withoutHeadings(table), '', fileName, NO_SUMMARY, '');

  let header = headerColumns(table[headerIndex]);
  const isTotal = (cells: string[]) => cells.some((c) => /^(جمع|مجموع|کل )/.test(normalize(c)));
  const rows: Cells[] = [];
  let isPastTotals = false;
  for (const cells of table.slice(headerIndex + 1)) {
    if (!cells.some((c) => c?.trim())) continue;
    if (isHeader(cells)) {
      // Each page of a web page can be a table of its own, with other widths.
      header = headerColumns(cells);
      continue;
    }
    const row = toCells(cells, header);
    // Totals and statistics under the table are not transactions that we failed to read.
    if (readDate(normalize(row.date ?? row.gregorian))) isPastTotals = false;
    else isPastTotals ||= isTotal(cells);
    if (!isPastTotals) rows.push(row);
  }
  return buildStatement(
    rows,
    textOf(table.slice(0, headerIndex + 1)),
    fileName,
    { ...NO_SUMMARY, ownerName: ownerAbove(above) },
    textOf(table.slice(0, headerIndex + 1)),
  );
}

/**
 * Some files have no headings at all. Then a column is what it contains: dates, times, words, and three
 * columns of numbers where the balance moves by what came in and went out. Every row must agree.
 */
function withoutHeadings(table: Table): Cells[] {
  const rows = table.filter((cells) => cells.some((c) => c?.trim()));
  if (rows.length < 3) return [];
  const width = Math.max(...rows.map((r) => r.length));
  const columns = Array.from({ length: width }, (_, i) => rows.map((r) => r[i] ?? ''));
  const all = (test: (cell: string) => boolean) =>
    columns.flatMap((cells, i) => (cells.every((c) => test(normalize(c))) ? [i] : []));
  const [date] = all((c) => c.length <= 10 && readDate(c) !== null);
  const [time] = all((c) => /^\d\d:\d\d(:\d\d)?$/.test(c));
  const numbers = all((c) => /^-?[\d,]+(\.\d+)?$/.test(c));
  const letters = (i: number) => columns[i].join('').replace(/[^آ-ی]/g, '').length;
  const description = columns.map((_, i) => i).reduce((a, b) => (letters(b) > letters(a) ? b : a));
  if (date === undefined || !letters(description)) return [];
  const value = (i: number) => columns[i].map((c) => parseNumber(c) ?? 0);
  for (const deposit of numbers)
    for (const withdrawal of numbers)
      for (const balance of numbers) {
        if (new Set([deposit, withdrawal, balance]).size < 3) continue;
        const [ins, outs, left] = [deposit, withdrawal, balance].map(value);
        const agrees = (step: 1 | -1) =>
          left.every((now, i) => {
            const before = left[i + step];
            return before === undefined || Math.abs(now - before - ins[i] + outs[i]) < 0.01;
          });
        if (!ins.some(Boolean) && !outs.some(Boolean)) continue;
        if (!agrees(1) && !agrees(-1)) continue;
        const [document] = numbers.filter(
          (i) =>
            ![deposit, withdrawal, balance].includes(i) && new Set(columns[i]).size === rows.length,
        );
        return rows.map((r) => ({
          date: r[date],
          time: r[time],
          description: r[description],
          deposit: r[deposit],
          withdrawal: r[withdrawal],
          balance: r[balance],
          document: r[document],
        }));
      }
  return [];
}

function toCells(cells: string[], header: (Column | null)[]): Cells {
  const row: Cells = {};
  cells.forEach((cell, i) => {
    const column = header[i];
    if (!column || !cell?.trim()) return;
    if (!(column in row)) row[column] = cell;
    else if (WORDS.has(column)) row[column] += ` ${cell}`;
  });
  return row;
}

/** «نام صاحب حساب» with the name in the same cell or in the next one. */
function ownerAbove(table: Table): string {
  for (const cells of table)
    for (const [i, cell] of cells.entries()) {
      const label = normalize(cell).match(/^نام (?:صاحب حساب|و نام خانوادگی|مشتری) ?:? ?(.*)$/);
      // Melli puts a joiner between all letters, which would read as spaces.
      // Sheets that run from right to left can have the name before its label.
      const next =
        cells.slice(i + 1).find((c) => c?.trim()) ?? cells.slice(0, i).findLast((c) => c?.trim());
      const name = label && (label[1] || normalize(next?.replaceAll('\u200c', '')));
      if (name) return name.split(' ').slice(0, 2).join(' ');
    }
  return '';
}

function splitCsv(content: string): string[][] {
  const count = (char: string) => content.split(char).length;
  const separator = ['\t', ';', '|'].reduce((best, c) => (count(c) > count(best) ? c : best), ',');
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
  /** The text above the table, with its headings: where a bank gives itself away. */
  preface: string,
): Statement & { fits: number } {
  const rialPerUnit = /تومان/.test(fullText) && !/ریال/.test(fullText) ? 10 : 1;
  const account = ownAccount(preface);
  const drafts = rows.map(toDraft).filter((d) => d !== null);
  const bank = bankName(account, preface) || bankOfOwnCard(drafts) || fileName;
  const fits = checkBalances(drafts);
  const transactions = drafts.map((draft) => toTransaction(draft, rialPerUnit, bank));
  const sum = (sign: 1 | -1) =>
    transactions.reduce((total, t) => total + Math.max(0, t.amount * sign), 0);
  const { deposits, withdrawals, ownerName } = summary;
  const isSame =
    deposits !== null &&
    withdrawals !== null &&
    deposits * rialPerUnit === sum(1) &&
    withdrawals * rialPerUnit === sum(-1);
  const hasTotals = deposits && withdrawals;
  // Without printed totals, the running balance is the check.
  const links = drafts.filter((d) => d.balance !== null).length - 1;
  const isChecked = hasTotals ? isSame : links >= 2 && fits === links;
  const isWrong = hasTotals ? !isSame : links >= 2 && fits < links / 2;
  const totals = isChecked ? 'match' : isWrong ? 'mismatch' : 'not-printed';
  return {
    bank,
    account,
    ownerName,
    transactions,
    skippedRows: rows.filter(isTransaction).length - transactions.length,
    totals,
    fits,
  };
}

/** Only from above the table: the rows are full of other people's account numbers. */
function ownAccount(preface: string): string {
  const iban =
    preface.match(/(?:^|\D)(\d{24})(?!\d)/)?.[1] ??
    preface.match(/IR ?((?:\d ?){24})(?!\d)/i)?.[1].replaceAll(' ', '');
  const number =
    preface.match(/شماره حساب ?:? ?(\d{13,20})(?!\d)/) ??
    preface.match(/(?<!\d)(\d{13,20}) شماره حساب/);
  return iban ?? number?.[1] ?? '';
}

/** Page numbers and signatures under a table have no date and no money. */
const isTransaction = (cells: Cells) =>
  /\d/.test(normalize(cells.date ?? cells.gregorian)) ||
  [cells.deposit, cells.withdrawal, cells.amount, cells.balance].filter(
    (cell) => parseNumber(cell) !== null,
  ).length > 1;

/** The last clue: the card that paid is the account holder's own. */
function bankOfOwnCard(drafts: Draft[]): string {
  const banks = drafts.map((d) => cardBank(payingCard(d) ?? '')).filter(Boolean);
  return new Set(banks).size === 1 ? banks[0] : '';
}

/** A row that was read, in the units of the statement. */
interface Draft extends Pick<Transaction, 'date' | 'time' | 'text' | 'documentNo'> {
  amount: number;
  /** False when the statement does not say whether money came in or went out. */
  isSignKnown: boolean;
  balance: number | null;
}

function toDraft(cells: Cells): Draft | null {
  // A narrow column breaks a date after its separator.
  const when = normalize(cells.date ?? cells.gregorian)
    .replace(/(?<=\d[/-]) (?=\d)/g, '')
    .replace(/(?<=\d[/-]\d) (?=\d(?:\D|$))(?!\d:)/g, '');
  const date = readDate(when);
  if (!date) return null;
  const [title, note] = [normalize(cells.description || cells.type), normalize(cells.note)];
  // Some banks repeat the title at the start of the details.
  const words = note.startsWith(title) ? note : `${title} ${note}`;
  const party = joinNumber(normalize(cells.party));
  const text = joinIban(
    party && !normalize(words).includes(party) ? `${words} بنام: ${party}` : words,
  );
  const { amount, isSignKnown } = signedAmount(cells, text);
  if (!amount) return null;
  return {
    date,
    time: readTime(normalize(cells.time)) || readTime(when),
    text,
    documentNo: normalize(cells.document),
    amount,
    isSignKnown,
    balance: parseNumber(cells.balance),
  };
}

const joinIban = (text: string) =>
  normalize(text).replace(/IR ?(?:\d ?){23}\d(?!\d)/g, (iban) => iban.replaceAll(' ', ''));

/** A narrow column breaks a card number or an IBAN in two. */
const joinNumber = (text: string) => (/^(IR)?[\d ]+$/.test(text) ? text.replaceAll(' ', '') : text);

function toTransaction(draft: Draft, rialPerUnit: number, bank: string): Transaction {
  const { date, time, text, documentNo } = draft;
  const amount = Math.round(draft.amount * rialPerUnit);
  const balance = draft.balance === null ? null : Math.round(draft.balance * rialPerUnit);
  const id = [date, time, amount, balance ?? documentNo].join('|');
  return { id, date, time, amount, text, documentNo, balance, bank };
}

function signedAmount(cells: Cells, text: string): Pick<Draft, 'amount' | 'isSignKnown'> {
  if (cells.deposit !== undefined || cells.withdrawal !== undefined) {
    const size = (cell?: string) => Math.abs(parseNumber(cell) ?? 0);
    return { amount: size(cells.deposit) - size(cells.withdrawal), isSignKnown: true };
  }
  const amount = parseNumber(cells.amount) ?? 0;
  const type = normalize(cells.type);
  if (/برداشت|بدهکار|^بد$|debit/i.test(type))
    return { amount: -Math.abs(amount), isSignKnown: true };
  if (/واریز|بستانکار|^بس$|credit/i.test(type))
    return { amount: Math.abs(amount), isSignKnown: true };
  if (amount < 0 || normalize(cells.amount).startsWith('+')) return { amount, isSignKnown: true };
  const looksLikeSpending = /برداشت|خرید|انتقال به|کارمزد|قبض|شارژ/.test(text);
  return { amount: looksLikeSpending ? -amount : amount, isSignKnown: false };
}

/**
 * The balance after each row tells how much moved and which way, in either order of dates. Fills in
 * unknown signs and returns how many rows agree with their neighbour.
 */
function checkBalances(drafts: Draft[]): number {
  const change = (i: number, before: number) => {
    const [now, then] = [drafts[i].balance, drafts[before]?.balance ?? null];
    if (now === null || then === null) return 0;
    const moved = now - then;
    const isSameSize = Math.abs(Math.abs(moved) - Math.abs(drafts[i].amount)) < 0.01;
    const isSameWay = !drafts[i].isSignKnown || moved > 0 === drafts[i].amount > 0;
    return isSameSize && isSameWay ? moved : 0;
  };
  const fits = (step: 1 | -1) => drafts.filter((_, i) => change(i, i + step)).length;
  const step = fits(1) > fits(-1) ? 1 : -1;
  const count = fits(step);
  drafts.forEach((draft, i) => {
    if (!draft.isSignKnown) draft.amount = change(i, i + step) || draft.amount;
  });
  return count;
}

/**
 * Keeps only the transactions we have not seen, so overlapping statements can be imported safely.
 * Ids include the running balance. If the bank reorders rows within a minute the balance changes, so
 * we also compare how many identical rows (same minute, amount and document) each side has.
 * Two banks can print the same row, so the second one gets an id of its own.
 */
export function onlyNew(existing: Transaction[], incoming: Transaction[]): Transaction[] {
  const signature = (t: Transaction) => [t.bank, t.date, t.time, t.amount, t.documentNo].join('|');
  const isOtherBank = (a: Transaction, b: Transaction) =>
    a.bank !== b.bank && isBankName(a.bank) && isBankName(b.bank);
  const byId = new Map(existing.map((t) => [t.id, t]));
  const withOwnId = (t: Transaction) => {
    const twin = byId.get(t.id);
    return twin && isOtherBank(twin, t) ? { ...t, id: `${t.id}|${t.bank}` } : t;
  };
  const unmatched = new Map<string, number>();
  for (const t of existing) unmatched.set(signature(t), (unmatched.get(signature(t)) ?? 0) + 1);
  const use = (t: Transaction) => {
    const left = unmatched.get(signature(t)) ?? 0;
    if (left > 0) unmatched.set(signature(t), left - 1);
    return left > 0;
  };
  const unique = [...new Map(incoming.map(withOwnId).map((t) => [t.id, t])).values()];
  const candidates = unique.filter((t) => {
    if (!byId.has(t.id)) return true;
    use(t);
    return false;
  });
  return candidates.filter((t) => !use(t));
}
