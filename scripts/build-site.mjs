// Post-build step: copies the static landing page (site/) to the root of dist/.
// The app itself is built by Vite into dist/app/ and is served under /app/.
// site/sw.js is a small cleanup worker that removes the old root service worker from browsers
// that installed the app when it still lived at "/".
import { cpSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

export function buildSite(siteDir, distDir) {
  if (!existsSync(siteDir)) throw new Error(`site folder not found: ${siteDir}`);
  if (!existsSync(distDir)) throw new Error(`dist folder not found: ${distDir}. Run the app build first.`);
  cpSync(siteDir, distDir, { recursive: true });
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const site = fileURLToPath(new URL('../site', import.meta.url));
  const dist = fileURLToPath(new URL('../dist', import.meta.url));
  buildSite(site, dist);
  console.log('site: copied site/ to dist/');
}
