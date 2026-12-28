import { test, expect } from './helpers.js';

test.use({ hasTouch: true, isMobile: true, viewport: { width: 390, height: 844 } });

test('タップで入力直後のボタンが反応し、共有・比較を狭い幅で操作できる', async ({ page, app }) => {
  const { loc, scene, fill } = app;
  const tap = (selector) => loc(selector).first().tap();
  await tap('#startJudge');
  await fill('#schoolSearch', 'なは');
  await tap('.school-row');
  await fill('#naishinInput', '131');
  await tap('#nextDev');
  await scene('dev');
  await fill('#devInput', '55');
  await tap('#dockBtn');
  await scene('result');
  await expect(loc('#rPctNum')).toHaveText('58');
  await tap('#compareButton');
  await expect(loc('#nearbyList button').first()).toBeInViewport();
  await fill('#compareSearch', '那覇国際');
  await tap('#nearbyList button');
  await expect(loc('#rSchoolTag')).toHaveText('那覇国際高校');
  await tap('#undoResult');
  await expect(loc('#rSchoolTag')).toHaveText('那覇高校');
  await tap('[data-dialog=share]');
  await expect(loc('#copyBtn')).toBeInViewport();
  await tap('#share [data-close]');
  await tap('#targetSaveSkip');
  await scene('home');
  await tap('#startTime');
  await expect(loc('#timeDockBtn')).toBeInViewport();
  await tap('#timeDockBtn');
  await expect(loc('#trTotalHours')).toHaveText('130');
});

test('狭い画面・横向き・教室のPCで横はみ出しや重なる操作がない', async ({ page, app }) => {
  test.setTimeout(100000);
  const { loc, click, scene, fill } = app;
  const sizes = [
    [320, 568],
    [360, 640],
    [375, 667],
    [390, 844],
    [393, 852],
    [430, 932],
    [540, 720],
    [568, 320],
    [768, 1024],
    [820, 1180],
    [844, 390],
    [1024, 768],
    [1366, 768],
    [1920, 1080],
  ];
  const warnings = [];
  const verify = async (name) => {
    for (const [width, height] of sizes) {
      await page.setViewportSize({ width, height });
      await page.evaluate(async () => {
        window.scrollTo(0, 0);
        await document.fonts.ready;
        await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
      });
      const notice = await page.evaluate(() => {
        const errors = [];
        const w = window.innerWidth;
        if (document.documentElement.scrollWidth > w + 1 || document.body.scrollWidth > w + 1)
          errors.push('document');
        for (const el of document.querySelectorAll(
          'button, summary, h1, h2, .choice-content, .school-group, dialog[open],.field-error,.panel,#trTotalHours, .mission-open'
        )) {
          const r = el.getBoundingClientRect();
          if (!r.width || !r.height) continue;
          if (
            r.left < -1 ||
            r.right > w + 1 ||
            (el.scrollWidth - el.clientWidth > 2 &&
              el.clientWidth > 0 &&
              !el.matches('.choice-btn, .single button'))
          ) {
            errors.push(
              (el.id || el.className || el.tagName) + ':' + Math.round(r.width) + '/' + el.scrollWidth
            );
          }
        }
        return [...new Set(errors)];
      });
      if (notice.length) warnings.push([name, width, notice]);
    }
    await page.setViewportSize({ width: 390, height: 844 });
  };
  await verify('ホーム');
  await click('#startJudge');
  await verify('学校検索');
  await fill('#schoolSearch', '宮古総合実業');
  await click('[data-id=miyasou-kc]');
  await fill('#naishinInput', '134.5');
  await verify('内申点');
  await click('#toggleCalc');
  await click('#bulkButtons [data-grade="5"]');
  await verify('評定');
  await click('#nextDev');
  await click('#toggleScore');
  await fill('#scoreInput', 300);
  await verify('学力');
  await click('#dockBtn');
  await scene('result');
  await expect(loc('#rLetter')).toHaveText('AAA');
  await click('#tryPanel summary');
  await verify('試算');
  await click('#compareButton');
  await verify('比較');
  await click('#compare [data-close]');
  await click('#targetSavePrimary');
  await scene('home');
  await verify('再訪');
  await click('#startTime');
  await click('#timeAllocationSection summary');
  await verify('時間');
  await loc('#timeGrade').selectOption('0');
  await click('#scopes [data-scope=all]');
  await click('#timeDockBtn');
  await scene('timeResult');
  await verify('時間結果');
  expect(warnings).toEqual([]);
});

test('専用フォントが届かない間もホームの文字が収まり、登録なしで判定に進める', async ({ page, app }) => {
  const { loc, click, scene } = app;
  const blocked = [];
  await page.route('**/*.woff2', (route) => {
    blocked.push(route.request().url());
    return route.abort();
  });
  await page.reload();
  for (const [width, height] of [
    [320, 568],
    [390, 844],
    [1366, 768],
  ]) {
    await page.setViewportSize({ width, height });
    await page.evaluate(() => document.fonts.ready);
    await expect(loc('#startJudge')).toBeInViewport();
    const clipped = await page.evaluate(() =>
      Array.from(document.querySelectorAll('h1, .scan-choice h2, .choice-btn, #countValue'))
        .filter((node) => node.clientWidth > 0 && node.scrollWidth > node.clientWidth + 1)
        .map((node) => node.innerText)
    );
    expect(clipped, '端末のフォントに切り替えたときの表示幅 ' + width).toEqual([]);
  }
  expect(blocked.some((url) => url.endsWith('/fonts/heading.woff2'))).toBe(true);
  await click('#startJudge');
  await scene('school');
  await expect(loc('#schoolSearch')).toBeVisible();
});
