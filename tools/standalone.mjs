// ファイルを直接開いて試すための単体版。GitHub Pages には通常の index.html を使う。
import { build, transform } from 'esbuild';
import { readFileSync, mkdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { extname, join } from 'node:path';
import { current, revision } from './cache-version.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));
const read = (path) => readFileSync(join(root, path), 'utf8');
const target = ['safari15.4', 'chrome97', 'firefox98'];
if (current !== revision()) throw new Error('公開ファイルを変更したら npm run cache:update を実行');

const [main] = read('scripts/app.js').split('let installPrompt;');
if (main.includes('serviceWorker.register'))
  throw new Error('単体版にオフライン配信処理を含めないでください。');
const result = await build({
  stdin: { contents: main, resolveDir: join(root, 'scripts'), sourcefile: 'app.js' },
  target,
  bundle: true,
  format: 'iife',
  charset: 'utf8',
  minify: true,
  write: false,
  legalComments: 'none',
});
const js = result.outputFiles[0].text;

const mime = { '.webp': 'image/webp', '.woff2': 'font/woff2', '.png': 'image/png' };
function data(path) {
  const type = mime[extname(path)];
  if (!type || !/^(assets\/|fonts\/|favicon-32\.png$)/.test(path)) throw new Error(path);
  return `data:${type};base64,${readFileSync(join(root, path)).toString('base64')}`;
}
async function styles(path) {
  // 単体版では、全画面サイズで共通のWebPを1テーマにつき1枚ずつ埋め込む。
  const css = read(path).replace(/@supports \(background-image: image-set[\s\S]*?(?=\/\* 沖縄の夕景)/, '');
  const { code } = await transform(css, { loader: 'css', minify: true, charset: 'utf8', target });
  return code.replace(/url\(["']?\.\.\/([^'")]+)["']?\)/g, (_, url) => 'url("' + data(url) + '")');
}
const css = (
  await Promise.all(['base', 'home', 'target', 'time'].map((name) => styles('styles/' + name + '.css')))
).join('\n');
const paper = await styles('styles/print.css');
const licensing = ['OFL-Noto-Sans-JP.txt', 'OFL-Chakra-Petch.txt']
  .map((name) => read('fonts/' + name))
  .join('\n');
const information = `<dialog id="localPrivacy" aria-labelledby="localTitle">
  <div class="dialog-head"><h2 id="localTitle">単体版のプライバシー</h2>
    <button data-close aria-label="閉じる" class="icon-button" autofocus><svg class="ico" aria-hidden="true"><use href="#i-close"/></svg></button>
  </div>
  <div class="explanation">
    <h3>入力した成績と目標</h3>
    <p>このファイルは端末内で計算し、アクセス解析を行いません。入力内容をサーバーへ送りません。</p>
    <p>「保存」で直近の判定1件や目標がこのブラウザに残ります。教科別の評定は保存されません。削除するときはホームの「管理」を開きます。共用端末では保存を控えてください。</p>
    <p>表示モードと効果音の設定もブラウザに記録します。ファイルを直接開く場合の保存可否や保存期間はブラウザによって異なります。公開サイトへの引き継ぎや端末間の同期はできません。</p>
    <h3>共有と外部サイト</h3>
    <p>共有ではプレビューの内容が、選んだ外部サービスや端末の共有機能などに渡ります。印刷やコピーの後は、用紙やコピーした内容の扱いにご注意ください。</p>
    <p>このファイルは自動更新されません。公式情報や関連サービスのリンクを開くと通信が発生します。公開サイトの取り扱いは<a href="https://okinawa-goukaku.jp/privacy.html" target="_blank" rel="noopener noreferrer">プライバシーポリシー</a>をご確認ください。</p>
  </div>
</dialog>`;
const source = read('index.html');
const html = source
  .replace(
    /<link rel="manifest"[\s\S]*?(?=<script>)/,
    () => `<link rel="icon" href="${data('favicon-32.png')}">\n`
  )
  .replace(/\/\/ 選択されているテーマ[\s\S]*?document.head.append\(artwork\);/, '')
  .replace(
    /<link rel="(?:preload|stylesheet)"[\s\S]*?src="scripts\/app\.js"><\/script>/,
    () => `<style>${css}</style>\n<style media="print">${paper}</style>`
  )
  .replace('content="index,follow"', 'content="noindex,nofollow"')
  .replace('<a class="brand" href="/"', '<a class="brand" href="#pageTitle"')
  .replaceAll(
    '<a href="/privacy.html">プライバシーポリシー</a>',
    '<button data-dialog="localPrivacy" style="text-decoration:underline">プライバシーポリシー</button>'
  )
  .replace(
    '</body>',
    () =>
      `${information}\n<script type="text/plain" id="font-licenses">${licensing}</script>\n<script>${js}</script>\n</body>`
  );
if (
  /<script (?:src=|type="module")|<link rel="(?:stylesheet|preload|manifest)"|googletagmanager\.com|(?:url\(['"]?)\.\.\//.test(
    html
  )
)
  throw new Error('単体版に外部依存が残っています。');
mkdirSync(join(root, 'dist'), { recursive: true });
writeFileSync(join(root, 'dist', 'okinawa-goukaku.html'), html);
console.log('dist/okinawa-goukaku.html', Buffer.byteLength(html), 'bytes');
