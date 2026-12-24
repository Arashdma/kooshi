/**
 * Reads the cells of a spreadsheet as text. Handles what banks call "Excel": .xlsx, the old binary
 * .xls, and web pages or XML saved with an .xls name. Formatting and formulas are ignored.
 */
export type Table = string[][];

export class LockedFile extends Error {}

const MAX_UNPACKED = 200 * 1024 * 1024;

/** Every sheet of the file, or null when it is not a spreadsheet. */
export async function readSpreadsheet(bytes: Uint8Array): Promise<Table[] | null> {
  if (startsWith(bytes, [0x50, 0x4b, 3, 4])) return readXlsx(bytes);
  if (startsWith(bytes, [0xd0, 0xcf, 0x11, 0xe0])) return readXls(bytes);
  const text = decodeText(bytes);
  return /<(?:\w+:)?(?:table|workbook)\b/i.test(text) ? readMarkup(text) : null;
}
const startsWith = (bytes: Uint8Array, start: number[]) => start.every((b, i) => bytes[i] === b);

/** Text files from banks are UTF-8, UTF-16, or the old Windows encoding for Persian and Arabic. */
export function decodeText(bytes: Uint8Array): string {
  if (startsWith(bytes, [0xff, 0xfe])) return new TextDecoder('utf-16le').decode(bytes);
  if (startsWith(bytes, [0xfe, 0xff])) return new TextDecoder('utf-16be').decode(bytes);
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch {
    return new TextDecoder('windows-1256').decode(bytes);
  }
}

/** Excel writes large numbers as 1.25E+9. */
const plainNumber = (value: string) =>
  /^-?\d+(\.\d+)?E[+-]?\d+$/i.test(value) ? String(Number(value)) : value;

function put(table: Table, row: number, column: number, value: string) {
  while (table.length <= row) table.push([]);
  while (table[row].length < column) table[row].push('');
  table[row][column] = value;
}

/* --------------------------------- Markup -------------------------------- */

const ENTITIES: Record<string, string> = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  nbsp: ' ',
  zwnj: '\u200c',
};
const decodeEntities = (text: string) =>
  text.replace(/&(#x?[\da-f]+|\w+);/gi, (whole, name: string) => {
    if (name[0] !== '#') return ENTITIES[name.toLowerCase()] ?? whole;
    const code = /^#x/i.test(name) ? parseInt(name.slice(2), 16) : parseInt(name.slice(1), 10);
    return code <= 0x10ffff ? String.fromCodePoint(code) : '';
  });
const innerText = (markup: string) =>
  decodeEntities(markup.replace(/<br\s*\/?>/gi, ' ').replace(/<[^>]*>/g, '')).trim();

/** HTML tables and the XML that Excel 2003 wrote. All tables become one, in reading order. */
function readMarkup(text: string): Table[] {
  const markup = text
    .replace(/<!--[\s\S]*?-->|<(script|style)\b[\s\S]*?<\/\1>/gi, '')
    .replace(/<(\/?)\w+:/g, '<$1');
  const rows = [...markup.matchAll(/<(tr|row)\b[^>]*>([\s\S]*?)(?=<\/?\1\b)/gi)];
  return [
    rows.map(([, , row]) =>
      [...row.matchAll(/<(t[dh]|cell)\b([^>]*?)(?:\/>|>([\s\S]*?)(?=<\/?\1\b|$))/gi)].flatMap(
        ([, , attributes, cell]) => {
          const span = Number(attributes.match(/colspan\s*=\s*["']?(\d+)/i)?.[1] ?? 1);
          return [innerText(cell ?? ''), ...Array<string>(Math.min(span, 50) - 1).fill('')];
        },
      ),
    ),
  ];
}

/* ---------------------------------- xlsx --------------------------------- */

async function readXlsx(bytes: Uint8Array): Promise<Table[]> {
  const files = await unzip(bytes, /^xl\/(sharedStrings|worksheets\/[^/]+)\.xml$/i);
  const xml = (content: Uint8Array) =>
    new TextDecoder().decode(content).replace(/<(\/?)\w+:/g, '<$1');
  const strings: string[] = [];
  const sheets: [string, string][] = [];
  for (const [name, content] of files) {
    if (/sharedStrings/i.test(name))
      for (const [, item] of xml(content).matchAll(/<si\b[^>]*?(?:\/>|>([\s\S]*?)<\/si>)/g))
        strings.push(textRuns(item ?? ''));
    else sheets.push([name, xml(content)]);
  }
  return sheets
    .sort(([a], [b]) => a.localeCompare(b, 'en', { numeric: true }))
    .map(([, sheet]) => readSheet(sheet, strings));
}

/** Rich text is split into runs; phonetic hints are not part of the text. */
const textRuns = (item: string) =>
  [...item.replace(/<rPh\b[\s\S]*?<\/rPh>/g, '').matchAll(/<t\b[^>]*?(?:\/>|>([\s\S]*?)<\/t>)/g)]
    .map(([, text]) => decodeEntities(text ?? ''))
    .join('');

function readSheet(sheet: string, strings: string[]): Table {
  const table: Table = [];
  let row = -1;
  let column = -1;
  for (const match of sheet.matchAll(/<row\b([^>]*)>|<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
    const [, rowAttributes, attributes = '', content] = match;
    if (rowAttributes !== undefined) {
      row = Number(rowAttributes.match(/\br="(\d+)"/)?.[1] ?? row + 2) - 1;
      column = -1;
      continue;
    }
    const place = attributes.match(/\br="([A-Z]+)(\d+)"/);
    column = place
      ? [...place[1]].reduce((n, letter) => n * 26 + letter.charCodeAt(0) - 64, 0) - 1
      : column + 1;
    if (content === undefined || row < 0) continue;
    const type = attributes.match(/\bt="(\w+)"/)?.[1];
    const raw = decodeEntities(content.match(/<v\b[^>]*>([\s\S]*?)<\/v>/)?.[1] ?? '');
    const value =
      type === 's'
        ? (strings[Number(raw)] ?? '')
        : type === 'inlineStr'
          ? textRuns(content)
          : type === 'str'
            ? raw
            : plainNumber(raw);
    if (value) put(table, row, column, value);
  }
  return table;
}

async function unzip(bytes: Uint8Array, wanted: RegExp): Promise<Map<string, Uint8Array>> {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let end = bytes.length - 22;
  while (end >= 0 && view.getUint32(end, true) !== 0x06054b50) end--;
  if (end < 0) throw new Error('not a zip file');
  const files = new Map<string, Uint8Array>();
  let room = MAX_UNPACKED;
  let at = view.getUint32(end + 16, true);
  for (let i = view.getUint16(end + 10, true); i > 0; i--) {
    const [nameLength, extraLength, commentLength] = [28, 30, 32].map((o) =>
      view.getUint16(at + o, true),
    );
    const name = new TextDecoder().decode(bytes.subarray(at + 46, at + 46 + nameLength));
    if (wanted.test(name)) {
      const local = view.getUint32(at + 42, true);
      const start =
        local + 30 + view.getUint16(local + 26, true) + view.getUint16(local + 28, true);
      const packed = bytes.subarray(start, start + view.getUint32(at + 20, true));
      const content = view.getUint16(at + 10, true) === 0 ? packed : await inflate(packed, room);
      room -= content.length;
      files.set(name, content);
    }
    at += 46 + nameLength + extraLength + commentLength;
  }
  return files;
}

async function inflate(packed: Uint8Array, room: number): Promise<Uint8Array> {
  const stream = new Blob([packed.slice()])
    .stream()
    .pipeThrough(new DecompressionStream('deflate-raw'));
  const reader = stream.getReader();
  const parts: Uint8Array[] = [];
  let size = 0;
  for (let part = await reader.read(); !part.done; part = await reader.read()) {
    size += part.value.length;
    if (size > room) throw new Error('the file unpacks to too much data');
    parts.push(part.value);
  }
  return concat(parts);
}

function concat(parts: Uint8Array[]): Uint8Array {
  const whole = new Uint8Array(parts.reduce((sum, p) => sum + p.length, 0));
  let at = 0;
  for (const part of parts) {
    whole.set(part, at);
    at += part.length;
  }
  return whole;
}

/* ----------------------------- The old .xls ------------------------------ */

const viewOf = (b: Uint8Array) => new DataView(b.buffer, b.byteOffset, b.byteLength);

/** An .xls is a small file system. Returns the stream that holds the workbook. */
function workbookStream(bytes: Uint8Array): Uint8Array {
  const view = viewOf(bytes);
  const sectorSize = 1 << view.getUint16(30, true);
  const miniSize = 1 << view.getUint16(32, true);
  const sector = (n: number) => bytes.subarray((n + 1) * sectorSize, (n + 2) * sectorSize);
  const isSector = (n: number) => n < 0xfffffffa && (n + 1) * sectorSize < bytes.length;

  const fatSectors: number[] = [];
  for (let i = 0; i < 109; i++) fatSectors.push(view.getUint32(76 + i * 4, true));
  const seen = new Set<number>();
  for (let next = view.getUint32(68, true); isSector(next) && !seen.has(next);) {
    seen.add(next);
    const more = viewOf(sector(next));
    for (let i = 0; i < sectorSize - 4; i += 4) fatSectors.push(more.getUint32(i, true));
    next = more.getUint32(sectorSize - 4, true);
  }
  const numbers = (part: Uint8Array) =>
    Array.from({ length: part.length >> 2 }, (_, i) => viewOf(part).getUint32(i * 4, true));
  const fat = fatSectors.filter(isSector).flatMap((n) => numbers(sector(n)));
  const chain = (start: number, table: number[], read: (n: number) => Uint8Array) => {
    const parts: Uint8Array[] = [];
    const used = new Set<number>();
    for (let n = start; n < 0xfffffffa && n < table.length && !used.has(n); n = table[n]) {
      used.add(n);
      parts.push(read(n));
    }
    return concat(parts);
  };

  const directory = chain(view.getUint32(48, true), fat, sector);
  const entries = Array.from({ length: directory.length >> 7 }, (_, i) => {
    const entry = viewOf(directory.subarray(i * 128, i * 128 + 128));
    const length = Math.max(0, Math.min(64, entry.getUint16(64, true)) - 2);
    const name = new TextDecoder('utf-16le').decode(directory.subarray(i * 128, i * 128 + length));
    return { name, start: entry.getUint32(116, true), size: entry.getUint32(120, true) };
  });
  if (entries.some((e) => e.name === 'EncryptedPackage')) throw new LockedFile();
  const book = entries.find((e) => e.name === 'Workbook') ?? entries.find((e) => e.name === 'Book');
  if (!book) throw new Error('no workbook inside');
  if (book.size >= view.getUint32(56, true))
    return chain(book.start, fat, sector).subarray(0, book.size);
  // Small streams share sectors.
  const shared = chain(entries[0].start, fat, sector);
  const miniFat = numbers(chain(view.getUint32(60, true), fat, sector));
  return chain(book.start, miniFat, (n) =>
    shared.subarray(n * miniSize, (n + 1) * miniSize),
  ).subarray(0, book.size);
}

const RECORD = {
  formula: 0x06,
  password: 0x2f,
  more: 0x3c,
  rkRow: 0xbd,
  richText: 0xd6,
  strings: 0xfc,
  stringRef: 0xfd,
  number: 0x203,
  text: 0x204,
  formulaText: 0x207,
  rk: 0x27e,
  begin: 0x809,
};
const SHEET = 0x10;
const EXCEL_97 = 0x600;

function readXls(bytes: Uint8Array): Table[] {
  const stream = workbookStream(bytes);
  const view = viewOf(stream);
  const sheets: Table[] = [];
  let sheet: Table | null = null;
  let strings: string[] = [];
  let isExcel97 = true;
  let formulaCell: [number, number] | null = null;

  for (let at = 0; at + 4 <= stream.length;) {
    const type = view.getUint16(at, true);
    const length = view.getUint16(at + 2, true);
    const body = stream.subarray(at + 4, at + 4 + length);
    const data = viewOf(body);
    at += 4 + length;
    if (type === RECORD.password) throw new LockedFile();
    if (type === RECORD.begin) {
      isExcel97 = data.getUint16(0, true) === EXCEL_97;
      sheet = data.getUint16(2, true) === SHEET ? [] : null;
      if (sheet) sheets.push(sheet);
      continue;
    }
    if (type === RECORD.strings) {
      const parts = [body];
      while (at + 4 <= stream.length && view.getUint16(at, true) === RECORD.more) {
        const size = view.getUint16(at + 2, true);
        parts.push(stream.subarray(at + 4, at + 4 + size));
        at += 4 + size;
      }
      strings = sharedStrings(parts);
      continue;
    }
    if (!sheet || body.length < 6) {
      if (sheet && type === RECORD.formulaText && formulaCell)
        put(sheet, ...formulaCell, shortText(body, 0, isExcel97));
      continue;
    }
    const row = data.getUint16(0, true);
    const column = data.getUint16(2, true);
    if (type === RECORD.stringRef) put(sheet, row, column, strings[data.getUint32(6, true)] ?? '');
    else if (type === RECORD.text || type === RECORD.richText)
      put(sheet, row, column, shortText(body, 6, isExcel97));
    else if (type === RECORD.number)
      put(sheet, row, column, plainNumber(String(data.getFloat64(6, true))));
    else if (type === RECORD.rk) put(sheet, row, column, String(rk(data.getUint32(6, true))));
    else if (type === RECORD.rkRow)
      for (let i = 0; 4 + i * 6 + 6 <= length - 2; i++)
        put(sheet, row, column + i, String(rk(data.getUint32(6 + i * 6, true))));
    else if (type === RECORD.formula) {
      const isNumber = data.getUint16(12, true) !== 0xffff;
      formulaCell = isNumber ? null : [row, column];
      if (isNumber) put(sheet, row, column, plainNumber(String(data.getFloat64(6, true))));
    } else if (type === RECORD.formulaText && formulaCell)
      put(sheet, ...formulaCell, shortText(body, 0, isExcel97));
  }
  return sheets;
}

/** A number squeezed into 30 bits. */
function rk(value: number): number {
  const view = new DataView(new ArrayBuffer(8));
  view.setUint32(0, (value & 0xfffffffc) >>> 0);
  const number = value & 2 ? (value | 0) >> 2 : view.getFloat64(0);
  return value & 1 ? number / 100 : number;
}

function shortText(body: Uint8Array, at: number, isExcel97: boolean): string {
  const length = viewOf(body).getUint16(at, true);
  if (!isExcel97)
    return new TextDecoder('windows-1256').decode(body.subarray(at + 2, at + 2 + length));
  const isWide = (body[at + 2] & 1) === 1;
  return characters(body.subarray(at + 3, at + 3 + length * (isWide ? 2 : 1)), isWide);
}
const characters = (part: Uint8Array, isWide: boolean) =>
  new TextDecoder(isWide ? 'utf-16le' : 'latin1').decode(part);

/** The text of all cells. It spans several records, and a string may be cut between two of them. */
function sharedStrings(parts: Uint8Array[]): string[] {
  let part = 0;
  let at = 0;
  const byte = () => {
    while (part < parts.length && at >= parts[part].length) {
      part++;
      at = 0;
    }
    return parts[part]?.[at++] ?? 0;
  };
  const number = (size: number) => {
    let value = 0;
    for (let i = 0; i < size; i++) value += byte() * 256 ** i;
    return value;
  };
  const skip = (count: number) => {
    for (let i = 0; i < count; i++) byte();
  };
  number(4);
  const count = number(4);
  const strings: string[] = [];
  while (strings.length < count && part < parts.length) {
    let left = number(2);
    const flags = byte();
    let isWide = (flags & 1) === 1;
    const runs = flags & 8 ? number(2) : 0;
    const extra = flags & 4 ? number(4) : 0;
    let text = '';
    while (left > 0 && part < parts.length) {
      if (at >= parts[part].length) {
        part++;
        at = 0;
        // The rest of a cut string says again how wide its characters are.
        isWide = ((parts[part]?.[at++] ?? 0) & 1) === 1;
        continue;
      }
      const size = isWide ? 2 : 1;
      const take = Math.min(left, Math.floor((parts[part].length - at) / size));
      if (take === 0) break;
      text += characters(parts[part].subarray(at, at + take * size), isWide);
      at += take * size;
      left -= take;
    }
    strings.push(text);
    skip(runs * 4 + extra);
  }
  return strings;
}
