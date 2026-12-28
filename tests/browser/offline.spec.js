import { test, expect } from '@playwright/test';

test.use({ serviceWorkers: 'allow' });
test('公開ファイルだけを保持し、オフラインでも判定・保存・別ページの表示ができる', async ({
  context,
  page,
}) => {
  await page.goto('/?source=classroom');
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
    if (!navigator.serviceWorker.controller)
      await new Promise((resolve) =>
        navigator.serviceWorker.addEventListener('controllerchange', resolve, { once: true })
      );
  });
  const { keys, files } = await page.evaluate(async () => {
    const keys = await caches.keys();
    const cache = await caches.open(keys.find((k) => k.startsWith('okinawa-goukaku-pwa-')));
    return { keys, files: (await cache.keys()).map((r) => r.url) };
  });
  expect(keys).toHaveLength(1);
  expect(files.some((url) => url.includes('?'))).toBeFalsy();
  expect(files.some((url) => url.includes('campuses.webp'))).toBeFalsy();
  expect(files.length).toBeGreaterThan(20);
  await page.goto('/privacy.html');
  await expect(page.locator('h1')).toHaveText('プライバシーポリシー');
  await context.setOffline(true);
  try {
    await page.goto('/?from=offline');
    await expect(page.locator('#startJudge')).toBeVisible();
    await page.locator('#startJudge').click();
    await page.locator('#schoolSearch').fill('那覇高校');
    await page.locator('[data-id=naha-f]').click();
    await page.locator('#naishinInput').fill('131');
    await page.locator('#nextDev').click();
    await page.locator('#devInput').fill('55');
    await page.locator('#dockBtn').click();
    await expect(page.locator('#rLetter')).toHaveText('C');
    await page.locator('#targetSavePrimary').click();
    await expect(page.locator('#savedMissionList')).toContainText('那覇高校');
    await page.goto('/privacy.html');
    await expect(page.locator('h1')).toHaveText('プライバシーポリシー');
    await page.goto('/index.html');
    await expect(page.locator('#savedMissionList')).toContainText('那覇高校');
    await page.locator('#themeToggle').click();
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
  } finally {
    await context.setOffline(false);
  }
});

test('旧キャッシュだけを更新し、別のキャッシュと旧版の保存内容を残す', async ({ page, context }) => {
  // 同じオリジンの別タブを開いたままにして WebKit の一時キャッシュの破棄と区別する。
  const otherTab = await context.newPage();
  await otherTab.goto('/privacy.html');
  await otherTab.evaluate(async () => {
    const old = await caches.open('okinawa-goukaku-pwa-v2');
    await old.put('/index.html', new Response('old'));
    const other = (window.otherCache = await caches.open('different-application'));
    await other.put('/sample', new Response('keep'));
    localStorage.setItem(
      'targetScanSavedResultV1',
      JSON.stringify({
        schoolId: 'naha-f',
        inputMode: 'score',
        rawScore: 175,
        nai: 131,
        label: 'C判定',
        dataYear: 2026,
      })
    );
    localStorage.setItem(
      'timeScanMissionsV1',
      JSON.stringify([
        {
          id: 'custom1',
          type: 'custom',
          targetDate: '2028-03-03',
          goalName: '検定',
          subjectWeights: { 英語: 100 },
        },
      ])
    );
  });
  await page.bringToFront();
  await page.goto('/');
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
    if (!navigator.serviceWorker.controller)
      await new Promise((resolve) =>
        navigator.serviceWorker.addEventListener('controllerchange', resolve, { once: true })
      );
  });
  const keys = await page.evaluate(() => caches.keys());
  expect(keys).toContain('different-application');
  expect(keys).not.toContain('okinawa-goukaku-pwa-v2');
  expect(keys.some((key) => key.startsWith('okinawa-goukaku-pwa-v3-'))).toBeTruthy();
  await page.reload();
  await expect(page.locator('#savedMissionList')).toContainText('那覇高校');
  await expect(page.locator('#savedMissionList')).toContainText('検定');
  await page.locator('.update-target').click();
  await page.locator('#naishinInput').fill('128.5');
  // 通知が届いても入力画面を強制再読み込みしない。
  await page.evaluate(() => navigator.serviceWorker.dispatchEvent(new Event('controllerchange')));
  await expect(page.locator('#versionNotice')).toBeHidden();
  await expect(page.locator('#naishinInput')).toHaveValue('128.5');
  await page.locator('#nextDev').click();
  await expect(page.locator('#scoreInput')).toHaveValue('175');
  await page.locator('#dockBtn').click();
  await page.locator('#targetSaveSkip').click();
  await expect(page.locator('#versionNotice')).toBeVisible();
  await page.locator('#applyVersion').click();
  await expect(page.locator('#versionNotice')).toBeHidden();
  await expect(page.locator('.saved-metrics')).toContainText('内申 B −5点');
  const retained = await page.evaluate(async () => {
    const cache = await caches.open('different-application');
    return (await cache.match('/sample'))?.text();
  });
  expect(retained).toBe('keep');
  await otherTab.close();
});
