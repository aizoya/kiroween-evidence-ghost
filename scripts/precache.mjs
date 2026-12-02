// Post-build step: lists every file in the app build (dist/app/) and writes the list and a content hash into its sw.js.
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const EXCLUDE_NAMES = [/\.md$/i, /^LICENSE/i, /\.LICENSE\.txt$/, /^\.DS_Store$/];

export function listFiles(dir, root = dir) {
  const out = [];
  for (const name of readdirSync(dir).sort()) {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) out.push(...listFiles(full, root));
    else out.push(relative(root, full).split(sep).join('/'));
  }
  return out;
}

export function precacheList(dist) {
  return listFiles(dist).filter(rel => rel !== 'sw.js' && !EXCLUDE_NAMES.some(rx => rx.test(rel.split('/').pop())));
}

export function buildSw(dist) {
  const files = precacheList(dist);
  const hash = createHash('sha256');
  for (const f of files) {
    hash.update(f);
    hash.update(readFileSync(join(dist, f)));
  }
  const buildId = hash.digest('hex').slice(0, 12);
  const swPath = join(dist, 'sw.js');
  let src = readFileSync(swPath, 'utf8');
  if (!src.includes("'__BUILD_ID__'") || !src.includes('/*__PRECACHE__*/[]')) {
    throw new Error('sw.js does not contain the expected placeholders');
  }
  // "./" is the app shell (index.html served at the scope root).
  const list = ['./', ...files];
  src = src.replace("'__BUILD_ID__'", JSON.stringify(buildId)).replace('/*__PRECACHE__*/[]', JSON.stringify(list));
  writeFileSync(swPath, src);
  return { buildId, count: list.length };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const dist = fileURLToPath(new URL('../dist/app', import.meta.url));
  const { buildId, count } = buildSw(dist);
  console.log(`precache: ${count} files, build ${buildId}`);
}
