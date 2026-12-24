import { createHash } from 'node:crypto';
import tailwind from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import type { Plugin } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';
import { defineConfig } from 'vitest/config';

/** Locks the built page down: only our own script may run, and nothing may use the network. */
function contentSecurityPolicy(): Plugin {
  return {
    name: 'koosh:csp',
    apply: 'build',
    enforce: 'post',
    generateBundle: {
      order: 'post',
      handler(_, bundle) {
        const page = bundle['index.html'];
        if (page?.type !== 'asset') throw new Error('index.html is missing from the bundle');
        const html = String(page.source);
        const hashes = [...html.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/g)].map(
          ([, code]) => `'sha256-${createHash('sha256').update(code).digest('base64')}'`,
        );
        const policy = [
          "default-src 'none'",
          `script-src ${hashes.join(' ')}`,
          "style-src 'unsafe-inline'",
          'img-src data: blob:',
          'font-src data:',
          "connect-src 'none'",
          "form-action 'none'",
          "base-uri 'none'",
        ].join('; ');
        page.source = html.replace(
          '<meta charset="utf-8" />',
          () =>
            `<meta charset="utf-8" />\n    <meta http-equiv="Content-Security-Policy" content="${policy}" />`,
        );
      },
    },
  };
}

export default defineConfig({
  define: { __VERSION__: JSON.stringify(process.env.npm_package_version) },
  plugins: [react(), tailwind(), viteSingleFile(), contentSecurityPolicy()],
  build: { target: 'safari17.4', assetsInlineLimit: Infinity, chunkSizeWarningLimit: Infinity },
  test: { include: ['tests/**/*.test.ts'] },
});
