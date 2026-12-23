import { test, expect, type Page } from '@playwright/test';
import apps from '../content/icon-gallery.json';
import series from '../content/icon-series.json';
import thumbnails from '../content/icon-initial.json';

const initial: Record<string, string> = thumbnails;
const imagesBlocked = /\/(?:images\/icons|icon-gallery)\//;

async function verifySeries(page: Page, id: string, embedded = false) {
  await expect(page.locator('input[name="icon-view"]:checked')).toHaveValue(id);
  const images = page.locator('.icon-board tbody img:visible');
  const expected = apps.flatMap(app => series
    .filter(collection => id === 'compare' || collection.id === id)
    .map(collection => collection.id + '/' + app.id));
  await expect(images).toHaveCount(expected.length);
  const valid = await images.evaluateAll(async nodes => Promise.all(nodes.map(async node => {
    const img = node as HTMLImageElement;
    const cell = img.closest('td')!;
    const key = cell.dataset.series + '/' + cell.closest('tr')!.dataset.app;
    if (!img.complete) await img.decode().catch(() => {});
    return { key, src: img.getAttribute('src'), width: img.naturalWidth };
  })));
  expect(valid.map(i => i.key)).toEqual(expected);
  expect(valid.filter(i => {
    if (i.src === initial[i.key]) return i.width !== 48;
    if (embedded || !i.src) return true;
    const path = new URL(i.src, page.url()).pathname;
    return !(path === '/images/icons/' + i.key + '.webp' && i.width === 192)
        && !(path === '/icon-gallery/' + i.key + '.webp' && i.width === 288);
  }).map(i => i.key)).toEqual([]);
}

test('every label switches all 30 previews even without JavaScript or an image network', async ({ page }) => {
  await page.route(/\/_next\/.*\.js/, r => r.abort());
  await page.route(imagesBlocked, r => r.abort());
  await page.goto('/icons/');
  for (const view of [...series, series[0]]) {
    await page.locator('.icon-views label[data-series="' + view.id + '"]').click();
    await verifySeries(page, view.id, true);
  }
  await page.locator('.icon-compare-button').click();
  await verifySeries(page, 'compare', true);
  await page.locator('.icon-board thead label').nth(4).click();
  await verifySeries(page, series[4].id, true);
});

test.describe('native switching', () => {
  test.use({ javaScriptEnabled: false });
  test('works with scripting disabled in the browser', async ({ page }) => {
    await page.goto('/icons/');
    for (const [index, view] of series.entries()) {
      await page.locator('.icon-views label').nth(index).click();
      await verifySeries(page, view.id, true);
    }
  });
});

test('early selections survive delayed scripts, failed images and fast repeated switches', async ({ page }) => {
  let release!: () => void;
  const gate = new Promise<void>(resolve => { release = resolve; });
  await page.route(/\/_next\/.*\.js/, async r => { await gate; await r.continue(); });
  await page.route(imagesBlocked, r => r.abort());
  await page.goto('/icons/', { waitUntil: 'commit' });
  await page.locator('.icon-sample-names label').nth(3).click();
  await verifySeries(page, series[3].id, true);
  release();
  await page.waitForLoadState('networkidle');
  await verifySeries(page, series[3].id, true);
  for (const i of [5, 2, 1, 0, 4, 0, 5, 1]) {
    await page.locator('.icon-views label').nth(i).click();
    await verifySeries(page, series[i].id, true);
  }
  await page.locator('.icon-sample-cell').nth(2).click();
  await verifySeries(page, series[2].id, true);
  await page.locator('.icon-card:visible').nth(1).click();
  await expect(page.locator('dialog[open] img')).toHaveCount(6);
  await expect(page.locator('dialog img').nth(4)).toHaveAttribute('src', initial['iceglass/weather']);
});

test('all six series upgrade correctly, including search, comparison and native details', async ({ page }) => {
  await page.goto('/icons/');
  for (const view of series) {
    await page.locator('.icon-views label[data-series="' + view.id + '"]').click();
    await verifySeries(page, view.id);
    const weather = page.locator('.icon-board tr[data-app="weather"] img:visible');
    await expect(weather).toHaveJSProperty('naturalWidth', 192);
    await expect(weather).toHaveJSProperty('src', new URL('/images/icons/' + view.id + '/weather.webp', page.url()).href);
  }
  await page.getByRole('searchbox').fill('weather');
  await page.locator('.icon-compare-button').click();
  await expect(page.locator('.icon-board img:visible')).toHaveCount(6);
  await page.locator('.icon-card:visible').first().click();
  for (const [index, view] of series.entries()) {
    await expect(page.locator('dialog img').nth(index)).toHaveJSProperty('src', new URL('/icon-gallery/' + view.id + '/weather.webp', page.url()).href);
  }
  await page.locator('dialog button').click();
  await page.locator('.icon-search button').click();
  await verifySeries(page, 'compare');
  await page.locator('.icon-views label').first().click();
  await verifySeries(page, series[0].id);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});

test('failed sharp previews retry with originals', async ({ page }) => {
  await page.route('**/images/icons/**', r => r.abort());
  await page.goto('/icons/');
  await page.locator('.icon-views label').nth(1).click();
  await expect(page.locator('.icon-board img:visible').nth(1)).toHaveJSProperty('naturalWidth', 288);
});
