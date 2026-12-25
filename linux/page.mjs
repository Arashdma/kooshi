// Writes the built page with the font for Linux in it; linux/font.py tells why.
// Usage: node linux/page.mjs path/to/index.html
import { chmodSync, readFileSync, writeFileSync } from 'node:fs';

const usual = readFileSync(
  'node_modules/@fontsource-variable/estedad/files/estedad-arabic-wght-normal.woff2',
  'base64',
);
const parts = readFileSync('dist/index.html', 'utf8').split(usual);
if (parts.length !== 2) throw new Error('The Persian font is not once in the page');
writeFileSync(process.argv[2], parts.join(readFileSync('linux/estedad-arabic.woff2', 'base64')));
chmodSync(process.argv[2], 0o644);
