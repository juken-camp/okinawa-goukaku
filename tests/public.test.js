import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { current, paths, optional, revision } from '../tools/cache-version.mjs';
import { photos } from '../data/photos.js';
import { schools } from '../scripts/judgement.js';
import { schoolWebsite } from '../data/courses.js';

const publicFile = (path) => readFileSync(new URL('..' + path, import.meta.url));
const html = publicFile('/index.html').toString();
const privacy = publicFile('/privacy.html').toString();
const site = 'https://okinawa-goukaku.jp';
const sitemap = publicFile('/sitemap.xml').toString();

function sizeOfPng(path) {
  const image = publicFile(path);
  assert.equal(image.toString('ascii', 1, 4), 'PNG');
  return [image.readUInt32BE(16), image.readUInt32BE(20)].join('x');
}

test('検索・共有・サイトマップで既存の正規URLを保持し、拡大を妨げない', () => {
  assert.equal(publicFile('/CNAME').toString().trim(), 'okinawa-goukaku.jp');
  assert.ok(
    publicFile('/robots.txt')
      .toString()
      .includes('Sitemap: ' + site + '/sitemap.xml')
  );
  for (const [page, path] of [
    [html, '/'],
    [privacy, '/privacy.html'],
  ]) {
    assert.ok(page.includes(`rel="canonical" href="${site + path}"`));
    assert.ok(page.includes(`property="og:url" content="${site + path}"`));
    assert.ok(sitemap.includes(`<loc>${site + path}</loc>`));
    assert.equal(page.match(/<h1\b/g)?.length, 1);
    assert.match(page, /name="description" content="[^"]{30,}"/);
    assert.doesNotMatch(page, /noindex|maximum-scale|user-scalable/i);
    const image = page.match(/property="og:image" content="([^"]+)"/)[1];
    assert.equal(new URL(image).origin, site);
    assert.ok(page.includes(`name="twitter:image" content="${image}"`));
    assert.equal(sizeOfPng(new URL(image).pathname), '1200x630');
  }
});

test('検索用の構造化データと利用者に表示する無料サービスの内容が一致する', () => {
  const schema = JSON.parse(html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)[1]);
  const content = schema['@graph'];
  for (const type of ['WebSite', 'WebApplication']) {
    const item = content.find((obj) => obj['@type'] === type);
    assert.equal(item.url, site + '/');
    assert.equal(item.inLanguage, 'ja');
    assert.ok(html.includes(item.name));
    if (type === 'WebApplication') {
      assert.equal(item.offers.price, '0');
      assert.equal(item.offers.priceCurrency, 'JPY');
      assert.match(html, /無料で判定する/);
    }
  }
});

test('公開するスクリプト・スタイル・画像とオフライン用の版が一致する', () => {
  assert.equal(current, revision(), '公開ファイルを変更したら npm run cache:update を実行');
  const all = [...paths, ...optional];
  assert.equal(new Set(all).size, all.length);
  for (const path of all) {
    assert.match(path, /^\/[\w.\/-]+$/);
    assert.ok(publicFile(path).length > 0, path);
  }
  for (const dir of ['data', 'scripts', 'styles', 'assets', 'fonts']) {
    for (const name of readdirSync(new URL('../' + dir, import.meta.url))) {
      if (name.endsWith('.txt')) continue;
      assert.ok(all.includes('/' + dir + '/' + name), name);
    }
  }
  for (const page of [html, privacy]) {
    for (const match of page.matchAll(/<(?:script|link)\b[^>]*(?:href|src)="([^"]+)"/g)) {
      if (match[1].startsWith('https:')) continue;
      assert.ok(all.includes(new URL(match[1], site).pathname), match[1]);
    }
  }
  const app = JSON.parse(publicFile('/manifest.webmanifest'));
  assert.equal(app.start_url, '/');
  assert.equal(app.scope, '/');
  assert.equal(app.display, 'standalone');
  assert.ok(app.icons.some((i) => i.purpose === 'maskable'));
  for (const icon of app.icons) {
    assert.equal(sizeOfPng(icon.src), icon.sizes);
    assert.ok(optional.includes(icon.src));
  }
});

test('校舎写真は1枚にまとめ、全写真に出典・著作者・ライセンスがある', () => {
  assert.equal(photos.length, 57);
  assert.equal(new Set(photos.map((p) => p.name)).size, photos.length);
  assert.ok(publicFile('/assets/campuses.webp').length < 260_000);
  assert.ok(!paths.includes('/assets/campuses.webp'));
  assert.ok(paths.every((path) => !path.includes('/school-images/')));
  for (const photo of photos) {
    assert.ok(
      schools.some((s) => s.name === photo.name),
      photo.name
    );
    assert.ok(publicFile('/school-images/' + photo.file).length > 0);
    assert.equal(new URL(photo.source).hostname, 'commons.wikimedia.org');
    assert.ok(photo.author);
    assert.ok(
      ['Public domain', 'CC BY-SA 3.0', 'CC BY-SA 4.0', 'CC BY 4.0', 'CC0'].includes(photo.license),
      photo.license
    );
  }
});

test('解析タグは本番HTTPSだけで有効にし、URLのパラメーターと参照元の個別ページを送らない', () => {
  const code = publicFile('/scripts/analytics.js').toString();
  const visit = (url) => {
    const scripts = [];
    const document = {
      referrer: 'https://classroom.google.com/c/class/something?token=test',
      head: { append: (s) => scripts.push(s.src) },
      createElement: () => ({}),
    };
    const window = {};
    runInNewContext(code, { URL, window, document, location: new URL(url) });
    return { window, scripts };
  };
  for (const testUrl of [
    'file:///tmp/demo.html',
    'http://localhost:4413/',
    'https://preview.example/',
    'http://okinawa-goukaku.jp/',
  ]) {
    const { window, scripts } = visit(testUrl);
    assert.equal(window.gtag, undefined);
    assert.equal(scripts.length, 0);
  }
  const { window, scripts } = visit(site + '/?q=private#demo');
  assert.equal(scripts.length, 1);
  const [name, id, options] = Array.from(window.dataLayer[1]);
  assert.equal(name, 'config');
  assert.ok(scripts[0].endsWith(id));
  assert.equal(options.page_location, site + '/');
  assert.equal(options.page_referrer, 'https://classroom.google.com/');
  assert.equal(options.allow_ad_personalization_signals, false);
  assert.equal(options.allow_google_signals, false);
});

test('公式サイトのリンク先は学校・課程ごとに選び、入力情報や追跡用パラメーターを含めない', () => {
  const byId = (id) => schoolWebsite(schools.find((s) => s.id === id));
  for (const s of schools) {
    const url = new URL(schoolWebsite(s));
    assert.match(url.origin, /^https:\/\/[\w.-]+\.(?:open\.ed\.jp|note\.jp)$/);
    assert.equal(url.href, url.origin + '/');
  }
  assert.equal(new Set(schools.map((s) => schoolWebsite(s))).size, 64);
  assert.notEqual(byId('tomari-am'), byId('tomari-night'));
  assert.equal(byId('chubuno-night-agri'), 'https://teiji-chubu-ah-hs.note.jp/');
  assert.equal(byId('koza-night-commerce'), 'https://teiji-koza-h-hs.note.jp/');
  assert.notEqual(byId('koza-f'), byId('koza-night-commerce'));
});
