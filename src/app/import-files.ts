import type { AppState } from '../domain/types';
import { emptyState, parseState } from '../domain/state';
import { onlyNew, type Statement } from '../domain/statement';
import { formatNumber } from '../domain/text';
import { FileError, readStatement } from '../platform/read-file';

export interface Notice {
  tone: 'good' | 'warning' | 'error';
  title: string;
  detail: string;
  /** The shape of a file that was not understood, ready to be sent to us. */
  layout?: string;
}

/** A backup is JSON inside. Older ones were also named that way. */
export const isBackup = (file: File) => /\.(kooshi|json)$/i.test(file.name);

/** Reads statements and backups in order and returns the new state with one notice per file. */
export async function importFiles(
  files: File[],
  initial: AppState,
): Promise<{ state: AppState; notices: Notice[] }> {
  let state = initial;
  const notices: Notice[] = [];
  const read: Read[] = [];
  for (const file of files) {
    try {
      if (isBackup(file)) {
        state = await readBackup(file);
        notices.push({
          tone: 'good',
          title: 'نسخه‌ی پشتیبان برگشت',
          detail: `${formatNumber(state.transactions.length)} تراکنش`,
        });
      } else {
        const statement = await readStatement(file);
        const base = state.demo
          ? { ...emptyState(), profile: state.profile, muted: state.muted }
          : state;
        const added = onlyNew(base.transactions, statement.transactions);
        state = addStatement(base, statement, added);
        read.push({
          ...statement,
          files: 1,
          count: statement.transactions.length,
          added: added.length,
        });
      }
    } catch (error) {
      const detail = error instanceof FileError ? error.message : 'این فایل رو نتونستم بخونم.';
      const layout = error instanceof FileError ? error.layout : undefined;
      notices.push({ tone: 'error', title: file.name, detail, layout });
    }
  }
  // Somebody new may bring a year of five banks. One line for each bank is enough then.
  const banks = [...Map.groupBy(read, (r) => r.bank).values()].map((list) => list.reduce(join));
  return {
    state,
    notices: [...(read.length > MANY_FILES ? banks : read).map(describe), ...notices],
  };
}

const MANY_FILES = 4;
/** What was read from one statement, or from all statements of a bank. */
interface Read extends Pick<Statement, 'bank' | 'totals' | 'skippedRows'> {
  layout?: string;
  files: number;
  count: number;
  added: number;
}
const join = (a: Read, b: Read): Read => ({
  bank: a.bank,
  files: a.files + b.files,
  count: a.count + b.count,
  added: a.added + b.added,
  layout: a.layout ?? b.layout,
  skippedRows: a.skippedRows + b.skippedRows,
  totals: [a.totals, b.totals].includes('mismatch')
    ? 'mismatch'
    : a.totals === b.totals
      ? a.totals
      : 'not-printed',
});

async function readBackup(file: File): Promise<AppState> {
  try {
    const state = parseState(JSON.parse(await file.text()));
    return { ...state, backup: { ...state.backup, count: state.transactions.length } };
  } catch {
    throw new FileError('این فایل نسخه‌ی پشتیبان کوشی نیست.');
  }
}

function addStatement(
  state: AppState,
  statement: Statement,
  added: Statement['transactions'],
): AppState {
  const { account, ownerName } = statement;
  return {
    ...state,
    onboarded: true,
    // Somebody new is not asked for a backup on the first day.
    backup: state.transactions.length
      ? state.backup
      : { count: 0, remindFrom: new Date(Date.now() + 3 * 864e5).toISOString().slice(0, 10) },
    transactions: [...state.transactions, ...added],
    ownAccounts:
      account && !state.ownAccounts.includes(account)
        ? [...state.ownAccounts, account]
        : state.ownAccounts,
    ownerName: state.ownerName || ownerName,
  };
}

function describe({ bank, files, count, added, totals, skippedRows, layout }: Read): Notice {
  const repeated = count - added;
  const totalsText = {
    match: 'جمعش با بانک می‌خونه.',
    mismatch: 'جمعش با بانک نمی‌خونه؛ شاید سطری جا افتاده.',
    'not-printed': files > 1 ? 'بانک جمع بعضی‌ها رو ننوشته بود.' : 'بانک جمع رو ننوشته بود.',
  }[totals];
  const from = files > 1 ? ` از ${formatNumber(files)} فایل` : '';
  return {
    tone: totals === 'mismatch' || skippedRows ? 'warning' : 'good',
    title: `${bank}: ${formatNumber(added)} تراکنش جدید${from}${repeated ? `، ${formatNumber(repeated)} تکراری` : ''}`,
    detail: totalsText + (skippedRows ? ` ${formatNumber(skippedRows)} سطر خونده نشد.` : ''),
    layout,
  };
}
