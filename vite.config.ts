import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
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

/** The live app on the landing page: plain files, so the site's own policy covers them. */
function landingPage(): Plugin {
  const own = (file: string) => fileURLToPath(new URL(`src/site/${file}`, import.meta.url));
  return {
    name: 'kooshi:landing-page',
    enforce: 'pre',
    resolveId: (id) =>
      /\/platform\/(storage|read-file|sounds)$/.exec(id) && own(`${id.split('/').at(-1)}.ts`),
    transformIndexHtml: {
      order: 'pre',
      handler: (html) => html.replace('/main', '/site/main'),
    },
    generateBundle: {
      order: 'post',
      handler(_, bundle) {
        const page = bundle['index.html'];
        if (page?.type !== 'asset') throw new Error('index.html is missing from the bundle');
        // Without modules the page also opens straight from a folder.
        page.source = String(page.source)
          .replace('type="module"', 'defer')
          .replaceAll(' crossorigin', '');
      },
    },
  };
}

export default defineConfig(({ mode }) => ({
  root: 'src',
  define: { __VERSION__: JSON.stringify(process.env.npm_package_version) },
  test: { root: '.', include: ['tests/**/*.test.ts'] },
  ...(mode === 'site'
    ? {
        base: './',
        plugins: [landingPage(), react(), tailwind()],
        build: {
          target: 'safari17.4',
          outDir: '../site/demo',
          emptyOutDir: true,
          assetsInlineLimit: 0,
          modulePreload: false,
          rolldownOptions: {
            output: {
              format: 'iife',
              entryFileNames: 'app.js',
              assetFileNames: '[name][extname]',
            },
          },
        },
      }
    : {
        plugins: [react(), tailwind(), viteSingleFile(), contentSecurityPolicy()],
        build: {
          target: 'safari17.4',
          outDir: '../dist',
          emptyOutDir: true,
          assetsInlineLimit: Infinity,
          chunkSizeWarningLimit: Infinity,
        },
      }),
}));
