// 校舎写真の配信用スプライトを作る。原本や配布元のURLは変更しない。
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { photos } from '../data/photos.js';

if (photos.length > 64) throw new Error('写真が64枚を超える場合はグリッドの拡張が必要です。');
const root = fileURLToPath(new URL('../', import.meta.url));
execFileSync(
  'magick',
  [
    'montage',
    ...photos.map((p) => 'school-images/' + p.file),
    '-tile',
    '8x8',
    '-geometry',
    '192x108+0+0',
    '-background',
    '#111f3b',
    '-strip',
    '-quality',
    '75',
    '-define',
    'webp:method=6',
    'assets/campuses.webp',
  ],
  { cwd: root, stdio: 'inherit' }
);
