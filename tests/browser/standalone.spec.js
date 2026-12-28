import { test, expect } from '@playwright/test';
import { readFileSync } from 'node:fs';
const url = new URL('../../dist/okinawa-goukaku.html', import.meta.url);
test('単体版はネット接続なしで起動、判定、比較、時間計算、保存ができる', async ({
  page,
  context,
  browserName,
}) => {
  // ファイルURLを禁止する管理下のChromiumでは、同じHTMLだけをテスト側から受け渡す。
  // WebKitと通常のPlaywrightではオフラインのままファイルを直接開く。
  const injected = browserName === 'chromium' && !!process.env.CHROMIUM_PATH;
  const documentUrl = injected ? 'http://127.0.0.1:4413/standalone.html' : url.href;
  if (injected) {
    const html = readFileSync(url, 'utf8');
    await page.route(documentUrl, (route) =>
      route.fulfill({ contentType: 'text/html; charset=utf-8', body: html })
    );
  }
  const external = [],
    errors = [];
  page.on('request', (r) => {
    if (r.url().startsWith('http') && r.url() !== documentUrl) external.push(r.url());
  });
  page.on('pageerror', (e) => errors.push(e.message));
  await context.setOffline(true);
  await page.clock.setFixedTime(new Date('2026-12-28T10:00:00+09:00'));
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(documentUrl);
  await expect(page.locator('#countValue')).toContainText('65');
  await expect(page.locator('#homeInstall')).toBeHidden();
  const tap = (s) => page.locator(s).first().click();
  await tap('#themeToggle');
  await tap('.legal [data-dialog=localPrivacy]');
  await expect(page.locator('#localPrivacy')).toContainText('アクセス解析を行いません');
  await tap('#localPrivacy [data-close]');
  await tap('#startJudge');
  await page.locator('#schoolSearch').fill('なはふつうか');
  await tap('[data-id=naha-f]');
  await page.locator('#naishinInput').fill('131');
  await tap('#nextDev');
  await page.locator('#devInput').fill('55');
  await tap('#dockBtn');
  await expect(page.locator('#rLetter')).toHaveText('C');
  await expect(page.locator('#rPctNum')).toHaveText('58');
  await tap('#compareButton');
  await expect(page.locator('#nearbyList button')).toHaveCount(146);
  await tap('#compare [data-close]');
  await tap('#targetSavePrimary');
  await expect(page.locator('#saved')).toContainText('那覇高校');
  await tap('#startTime');
  await tap('#timeDockBtn');
  await expect(page.locator('#trTotalHours')).toHaveText('130');
  await tap('#saveTime');
  await expect(page.locator('.mission-open')).toHaveCount(2);
  await page.reload();
  await expect(page.locator('.mission-open')).toHaveCount(2);
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
  expect(await page.evaluate(() => typeof window.gtag)).toBe('undefined');
  expect(errors).toEqual([]);
  expect(external).toEqual([]);
});
