/**
 * Takes the place of platform/storage.ts in the web app for iPhone. The state is one record in the
 * browser's own database, on the phone. It is read once, before the page starts.
 */
import { emptyState, parseState } from '../domain/state';
import type * as Real from '../platform/storage';

const NOW = 'now';
/** What could not be read is kept, because the next change would write over it. */
const DAMAGED = 'damaged';

export const isApp = true;
export const isWindowsApp = false;
export const isPhone = true;
export const updatesItself = true;
export const DEVICE = 'آیفون';
export const appLock: typeof Real.appLock = undefined;
export const reportToMenu: typeof Real.reportToMenu = () => undefined;
/** An iPhone does not know what a `.kooshi` file is, and offers only files of a kind that is listed. */
export const FILE_TYPES: typeof Real.FILE_TYPES =
  '.pdf,.xlsx,.xls,.csv,.tsv,.txt,.html,.xml,.kooshi,.json,application/octet-stream';

let database: IDBDatabase;
let saved: string | undefined;

const finished = <T>(request: IDBRequest<T>) =>
  new Promise<T>((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });

export async function openStorage(): Promise<void> {
  const request = indexedDB.open('kooshi', 1);
  request.onupgradeneeded = () => request.result.createObjectStore('state');
  database = await finished(request);
  saved = await finished<string | undefined>(
    database.transaction('state').objectStore('state').get(NOW),
  );
  // Asks the phone not to clear it when space runs out.
  void navigator.storage?.persist?.().catch(() => false);
}

export const loadState: typeof Real.loadState = () => {
  try {
    return { state: saved ? parseState(JSON.parse(saved)) : emptyState(), damaged: false };
  } catch {
    write(DAMAGED, saved!);
    return { state: emptyState(), damaged: true };
  }
};

function write(key: string, data: string) {
  const change = database.transaction('state', 'readwrite', { durability: 'strict' });
  change.objectStore('state').put(data, key);
  change.onabort = () => window.onKooshiSaveFailed?.();
}
export const saveState: typeof Real.saveState = (state) => write(NOW, JSON.stringify(state));

export const exportBackup: typeof Real.exportBackup = async (state) => {
  const name = `kooshi-backup-${new Date().toISOString().slice(0, 10)}.kooshi`;
  const file = new File([JSON.stringify(state, null, 1)], name, {
    type: 'application/octet-stream',
  });
  if (navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file] });
      window.onKooshiBackup?.();
    } catch {
      // Closed without saving it anywhere.
    }
    return;
  }
  const link = document.createElement('a');
  link.href = URL.createObjectURL(file);
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 60_000);
  window.onKooshiBackup?.();
};
