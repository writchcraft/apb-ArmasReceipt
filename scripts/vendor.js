// Copies third-party files the page needs into site/vendor, so the site has no
// build step and loads nothing from other servers. Run after updating packages.
import { copyFileSync, mkdirSync } from 'node:fs';

export const VENDORED = {
  'sql.js/dist/sql-wasm-browser.js': 'sql.js/sql-wasm-browser.js',
  'sql.js/dist/sql-wasm-browser.wasm': 'sql.js/sql-wasm-browser.wasm',
  'sql.js/LICENSE': 'sql.js/LICENSE',
  '@fontsource/barlow/files/barlow-latin-400-normal.woff2': 'barlow/barlow-400.woff2',
  '@fontsource/barlow/files/barlow-latin-600-normal.woff2': 'barlow/barlow-600.woff2',
  '@fontsource/barlow-condensed/files/barlow-condensed-latin-600-normal.woff2': 'barlow/barlow-condensed-600.woff2',
  '@fontsource/barlow/LICENSE': 'barlow/LICENSE',
};

export const source = (path) => new URL(`../node_modules/${path}`, import.meta.url);
export const target = (path) => new URL(`../site/vendor/${path}`, import.meta.url);

if (import.meta.main) {
  for (const [from, to] of Object.entries(VENDORED)) {
    mkdirSync(new URL('.', target(to)), { recursive: true });
    copyFileSync(source(from), target(to));
  }
  console.log(`Copied ${Object.keys(VENDORED).length} files to site/vendor.`);
}
