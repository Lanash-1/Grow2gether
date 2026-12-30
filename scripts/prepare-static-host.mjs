// Gets an exported web app (npx expo export --platform web) ready for a host
// that only serves files, such as GitHub Pages:
//
//   node scripts/prepare-static-host.mjs <exported folder> [base path]
//
// - points the page's own links at the base path the app is served under;
// - writes 404.html, so that every address the host has no file for still
//   opens the app, which then shows the right screen;
// - gives the pages a store checks (privacy, account deletion) and the
//   sign-in page files of their own, so the host answers "found" for them;
// - writes .nojekyll, so folders starting with an underscore are served.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { OWN_FILE_PAGES, normalizeBasePath, withBasePath } from '../src/lib/static-host.ts';

const [folder, basePath] = process.argv.slice(2);
if (!folder || !existsSync(join(folder, 'index.html'))) {
  console.error('Usage: node scripts/prepare-static-host.mjs <exported folder> [base path]');
  process.exit(1);
}

const base = normalizeBasePath(basePath);
const page = withBasePath(readFileSync(join(folder, 'index.html'), 'utf8'), base);

writeFileSync(join(folder, 'index.html'), page);
writeFileSync(join(folder, '404.html'), page);
for (const name of OWN_FILE_PAGES) {
  // Both spellings a host may look for: /name and /name/.
  writeFileSync(join(folder, `${name}.html`), page);
  mkdirSync(join(folder, name), { recursive: true });
  writeFileSync(join(folder, name, 'index.html'), page);
}
writeFileSync(join(folder, '.nojekyll'), '');

console.log(`Prepared ${folder} for ${base || 'the root of its site'}.`);
