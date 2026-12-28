import { test as base, expect } from '@playwright/test';

export const test = base.extend({
  app: async ({ page }, use) => {
    const errors = [];
    const requests = [];
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('request', (r) => {
      if (r.url().startsWith('http')) requests.push(r.url());
    });
    // 学年の切り替わりや試験当日でも同じ日数で検証する。
    await page.clock.setFixedTime(new Date('2026-12-28T10:00:00+09:00'));
    await page.goto('/');
    const loc = (s) => page.locator(s);
    const click = async (s) => loc(s).first().click();
    const fill = async (s, value) => loc(s).fill(String(value));
    const scene = async (view) => expect(page.locator('body')).toHaveAttribute('data-view', view);
    const choose = async (id = 'naha-f', query = 'なは') => {
      await click('#startJudge');
      await scene('school');
      await fill('#schoolSearch', query);
      await click(`.school-row[data-id="${id}"]`);
      await scene('nai');
    };
    const judge = async (nai = '131', dev = '55') => {
      await choose();
      await fill('#naishinInput', nai);
      await click('#nextDev');
      await fill('#devInput', dev);
      await click('#dockBtn');
      await scene('result');
    };
    const read = (key) => page.evaluate((k) => JSON.parse(localStorage.getItem(k)), key);
    const storage = async (entries) =>
      page.evaluate((e) => {
        for (const [k, v] of Object.entries(e)) localStorage.setItem(k, JSON.stringify(v));
      }, entries);
    await use({ loc, click, fill, scene, choose, judge, read, storage, requests });
    expect(errors).toEqual([]);
    expect(requests.filter((s) => !s.startsWith('http://127.0.0.1:4413/'))).toEqual([]);
  },
});

export const targetKey = 'targetScanSavedResultV1';
export const timeKey = 'timeScanMissionsV1';
export { expect };
