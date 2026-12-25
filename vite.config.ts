import { createHash } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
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

/** The web app for iPhone: plain files, and a service worker that keeps them on the phone. */
function iPhoneApp(): Plugin {
  const file = (path: string) => fileURLToPath(new URL(`src/web/${path}`, import.meta.url));
  return {
    name: 'kooshi:iphone',
    enforce: 'pre',
    resolveId: (id) => (/\/platform\/storage$/.test(id) ? file('storage.ts') : undefined),
    transformIndexHtml: {
      order: 'pre',
      handler: (html) =>
        html
          .replace('/main', '/web/main')
          .replace('initial-scale=1', 'initial-scale=1, viewport-fit=cover')
          .replace(
            '</title>',
            `</title>
    <meta name="apple-mobile-web-app-capable" content="yes" />
    <meta name="apple-mobile-web-app-status-bar-style" content="black" />
    <meta name="apple-mobile-web-app-title" content="کوشی" />
    <meta name="robots" content="noindex" />
    <link rel="manifest" href="/manifest.webmanifest" />
    <link rel="apple-touch-icon" href="/icon-180.png" />`,
          ),
    },
    generateBundle: {
      order: 'post',
      handler(_, bundle) {
        const own = readdirSync(file('public'));
        const built = Object.keys(bundle).filter((name) => name !== 'index.html');
        const version = createHash('sha256');
        for (const part of Object.values(bundle))
          version.update(part.type === 'asset' ? part.source : part.code);
        for (const name of own) version.update(readFileSync(file(`public/${name}`)));
        const source = [
          `const VERSION = '${version.digest('hex').slice(0, 12)}', FILES = ${JSON.stringify(['./', ...built, ...own])};`,
          readFileSync(file('sw.js'), 'utf8'),
        ].join('\n');
        this.emitFile({ type: 'asset', fileName: 'sw.js', source });
      },
    },
  };
}

export default defineConfig(({ mode }) => ({
  root: 'src',
  define: { __VERSION__: JSON.stringify(process.env.npm_package_version) },
  test: { root: '.', include: ['tests/**/*.test.ts'], testTimeout: 20_000 },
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
    : mode === 'iphone'
      ? {
          base: './',
          publicDir: 'web/public',
          plugins: [iPhoneApp(), react(), tailwind()],
          build: {
            target: 'safari17.4',
            outDir: '../site/app',
            emptyOutDir: true,
            assetsInlineLimit: 0,
            modulePreload: false,
            chunkSizeWarningLimit: Infinity,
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
