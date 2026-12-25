/** Takes the place of platform/storage.ts: every visit starts from the made-up statement. */
import { demoState } from '../domain/demo';
import type * as Real from '../platform/storage';

export const isApp = false;
export const isWindowsApp = false;
export const isPhone = false;
export const updatesItself = false;
export const FILE_TYPES: typeof Real.FILE_TYPES = '';
export const appLock: typeof Real.appLock = undefined;
export const DEVICE = 'مک';
export const loadState: typeof Real.loadState = () => ({
  state: { ...demoState(), demo: false },
  damaged: false,
});
export const saveState: typeof Real.saveState = () => parent.postMessage('kooshi:eat', '*');
export const reportToMenu: typeof Real.reportToMenu = () => undefined;
export const exportBackup: typeof Real.exportBackup = () => {};
