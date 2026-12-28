// GitHub Pages には静的ファイルをそのまま配信する。リリース識別子の更新だけを手元で行う。
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';

const root = fileURLToPath(new URL('../', import.meta.url));
const workerPath = join(root, 'service-worker.js');
export const source = readFileSync(workerPath, 'utf8');
const pattern = /const RELEASE\s*=\s*['"]([^'"]+)['"]/;
export const current = source.match(pattern)[1];
function resources(pattern) {
  const list = source.match(pattern)[1];
  return [...list.matchAll(/['"](\/[^'"]+)['"]/g)].map((m) => m[1]);
}
export const paths = resources(/const CORE\s*=\s*\[([\s\S]*?)\];/);
export const optional = resources(/const OPTIONAL\s*=\s*\[([\s\S]*?)\];/);

export function revision() {
  const hash = createHash('sha256');
  hash.update(source.replace(pattern, 'const RELEASE'));
  for (const path of [...paths, ...optional]) {
    hash.update(path);
    hash.update(readFileSync(join(root, path)));
  }
  return 'v3-' + hash.digest('hex').slice(0, 16);
}

if (process.argv.includes('--write')) {
  const next = revision();
  if (current !== next) writeFileSync(workerPath, source.replace(pattern, `const RELEASE = '${next}'`));
  console.log('キャッシュ', next);
}
