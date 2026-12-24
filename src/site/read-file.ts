/** Takes the place of platform/read-file.ts: a real statement does not belong on a web page. */
import type * as Real from '../platform/read-file';

export class FileError extends Error {}
export const readStatement: typeof Real.readStatement = async () => {
  throw new FileError('اینجا فقط نمونه‌ست. فایل واقعی رو به خود برنامه بده.');
};
