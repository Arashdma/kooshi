/** Saves the state on this computer. Inside the apps that is a file; in a browser it is localStorage. */
import type { MenuCommand } from '../app/menu-commands';
import type { AppState } from '../domain/types';
import { emptyState, parseState } from '../domain/state';

interface NativeBridge {
  postMessage(message: { type: 'save' | 'export' | 'menu'; data: string; name?: string }): void;
}
/** Android can only pass text between the page and the app, so messages go as JSON. */
interface AndroidBridge {
  load(): string;
  postMessage(json: string): void;
  /** Whether Kooshi asks for the finger or the code of the phone. */
  isLocked(): boolean;
  /** Asks for it once before anything changes, and then calls `onKooshiLock`. */
  setLocked(isLocked: boolean): void;
}
declare global {
  interface Window {
    /** Set by the page. The Mac app calls it when a menu item is chosen. */
    runKooshiCommand?: (command: MenuCommand) => void;
    /** Set by the page. The apps call it when a backup is opened from the file manager. */
    openKooshiFile?: (name: string, content: string) => void;
    webkit?: { messageHandlers?: { koosh?: NativeBridge } };
    chrome?: { webview?: NativeBridge };
    KooshiAndroid?: AndroidBridge;
    /** Set by the page. The Android app calls it with a file that was shared with Kooshi. */
    openKooshiBytes?: (name: string, base64: string) => void;
    /** Set by the page. The apps call it when a backup was really written. */
    onKooshiBackup?: () => void;
    onKooshiLock?: (isLocked: boolean) => void;
    /** Set by the page. For storage that finds out later that it could not save. */
    onKooshiSaveFailed?: () => void;
    /** Set by the page. False when there is nothing to go back to. */
    goBackInKooshi?: () => boolean;
    /** Saved state, injected by the apps before the page loads. */
    __KOOSH__?: unknown;
  }
}

/** What the user may choose from. */
export const FILE_TYPES: string = '.pdf,.xlsx,.xls,.csv,.tsv,.txt,.html,.xml,.kooshi,.json';

const STORAGE_KEY = 'koosh';
const windowsBridge = window.chrome?.webview;
const android = window.KooshiAndroid;
const androidBridge: NativeBridge | undefined = android && {
  postMessage: (message) => android.postMessage(JSON.stringify(message)),
};
/** The same on the Mac and Linux, because both show the page in WebKit. */
const webKitBridge = window.webkit?.messageHandlers?.koosh;
const bridge = webKitBridge ?? windowsBridge ?? androidBridge;
export const isApp = bridge !== undefined;
/** Windows and Linux: there the page listens for the shortcuts that the Mac has in its menu bar. */
export const isPC =
  windowsBridge !== undefined ||
  (webKitBridge !== undefined && navigator.userAgent.includes('Linux'));
export const isPhone = android !== undefined;
/** The apps are never online, so only the web app for iPhone can. */
export const updatesItself: boolean = false;
/** What to call the machine in a sentence. */
export const DEVICE = isPhone ? 'گوشی' : isPC ? 'کامپیوتر' : 'مک';

export function loadState(): { state: AppState; damaged: boolean } {
  try {
    const saved = android
      ? JSON.parse(android.load() || 'null')
      : isApp
        ? window.__KOOSH__
        : JSON.parse(localStorage.getItem(STORAGE_KEY) ?? 'null');
    return { state: saved ? parseState(saved) : emptyState(), damaged: false };
  } catch {
    return { state: emptyState(), damaged: true };
  }
}

/** Lets the Mac app grey out menu items that have nothing to act on. */
export const reportToMenu = (hasData: boolean) =>
  bridge?.postMessage({ type: 'menu', data: JSON.stringify({ hasData }) });

export function saveState(state: AppState): void {
  const data = JSON.stringify(state);
  if (bridge) bridge.postMessage({ type: 'save', data });
  else localStorage.setItem(STORAGE_KEY, data);
}

export function exportBackup(state: AppState): void | Promise<void> {
  const name = `kooshi-backup-${new Date().toISOString().slice(0, 10)}.kooshi`;
  const data = JSON.stringify(state, null, 1);
  if (bridge) return bridge.postMessage({ type: 'export', name, data });
  const link = document.createElement('a');
  link.href = URL.createObjectURL(new Blob([data], { type: 'application/json' }));
  link.download = name;
  link.click();
  URL.revokeObjectURL(link.href);
  window.onKooshiBackup?.();
}

/** Only phones have it: a computer is locked by its own password. */
export const appLock = android && {
  isOn: () => android.isLocked(),
  set: (isOn: boolean) => android.setLocked(isOn),
};
