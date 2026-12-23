import { test, expect, type Page } from '@playwright/test';
import apps from '../content/icon-gallery.json';
import series from '../content/icon-series.json';
import sheets from '../content/icon-sheets.json';

const atlas: Record<string, string> = sheets.atlas;
const imagesBlocked = /\/(?:images\/icons|icon-gallery)\//;

async function verifySeries(page: Page, id: string, embedded = false) {
  await expect(page.locator('input[name="icon-view"]:checked')).toHaveValue(id);
  const images = page.locator('.icon-board .icon-tile:visible');
  const expected = apps.flatMap(app => series
    .filter(collection => id === 'compare' || collection.id === id)
    .map(collection => collection.id + '/' + app.id));
  await expect(images).toHaveCount(expected.length);
  if (!embedded) {
    for (const [name, path] of Object.entries(atlas)) {
      if (name === id || id === 'compare') {
        await expect(page.locator('.icon-board [data-sheet="' + name + '"]').first()).toHaveCSS('background-image', new RegExp(path));
      }
    }
  }
  const result = await images.evaluateAll(async nodes => {
    const sources = new Map<string, string>();
    const keys = nodes.map(n => {
      const el = n as HTMLElement;
      const url = getComputedStyle(n).backgroundImage;
      const group = el.dataset.sheet!;
      if (sources.has(group) && sources.get(group) !== url) throw new Error('Mixed sheet in ' + group);
      sources.set(group, url);
      return group + '/' + el.dataset.icon;
    });
    const sizes = await Promise.all([...sources].map(async ([name, url]) => {
      if (!url.startsWith('url(')) throw new Error('Missing sheet ' + name);
      const img = new Image();
      img.src = url.slice(5, -2);
      await img.decode();
      return { name, width: img.naturalWidth, height: img.naturalHeight, inline: img.src.startsWith('data:') };
    }));
    const distinct = new Set(nodes.map(n => (n as HTMLElement).dataset.sheet + getComputedStyle(n).backgroundPosition));
    return { keys, sizes, count: distinct.size };
  });
  expect(result.keys).toEqual(expected);
  expect(result.count).toEqual(expected.length);
  for (const source of result.sizes) {
    const first = source.name === series[0].id;
    const size = first || !embedded ? 224 : 96;
    expect(source.inline).toBe(first || embedded);
    expect(source.width).toBe(6 * size);
    expect(source.height).toBe((first ? 6 : 5) * size);
  }
}

test('first paint uses one embedded high resolution sheet even with scripts and backup CSS stalled', async ({ page }) => {
  const requests: string[] = [];
  page.on('request', r => { if (imagesBlocked.test(r.url())) requests.push(r.url()); });
  await page.route('**/icon-fallback-*.css', r => r.abort());
  await page.route(/\/_next\/.*\.js/, r => r.abort());
  await page.goto('/icons/');
  await verifySeries(page, series[0].id, true);
  const backgrounds = await page.locator('.icon-sample .icon-tile, .icon-board .icon-tile:visible')
    .evaluateAll(els => new Set(els.map(e => getComputedStyle(e).backgroundImage)).size);
  expect(backgrounds).toBe(1);
  expect(requests).toEqual([]);
});

test('an immediate switch can fetch its own sharp sheet before any other scripts or backup CSS', async ({ page }) => {
  await page.route('**/icon-fallback-*.css', r => r.abort());
  await page.route(/\/_next\/.*\.js/, r => r.abort());
  await page.goto('/icons/');
  await page.locator('.icon-views label').nth(4).click();
  await verifySeries(page, series[4].id);
});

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
  await expect(page.locator('dialog[open] .icon-tile')).toHaveCount(6);
  await expect(page.locator('dialog .icon-tile').nth(4)).toHaveAttribute('data-icon', 'weather');
  await expect(page.locator('dialog .icon-tile').nth(4)).toHaveAttribute('data-sheet', 'iceglass');
});

test('all six series upgrade correctly, including search, comparison and native details', async ({ page }) => {
  await page.goto('/icons/');
  for (const view of series) {
    await page.locator('.icon-views label[data-series="' + view.id + '"]').click();
    await verifySeries(page, view.id);
  }
  await page.getByRole('searchbox').fill('weather');
  await page.locator('.icon-compare-button').click();
  await expect(page.locator('.icon-board .icon-tile:visible')).toHaveCount(6);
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

test('failed secondary sheets keep a complete embedded group', async ({ page }) => {
  await page.route('**/images/icons/**', r => r.abort());
  await page.goto('/icons/');
  await page.locator('.icon-views label').nth(1).click();
  await verifySeries(page, series[1].id, true);
});

test('switching needs at most one file per extra series and no individual grid images', async ({ page }) => {
  const requests: string[] = [];
  page.on('request', r => { if (imagesBlocked.test(r.url())) requests.push(new URL(r.url()).pathname); });
  await page.goto('/icons/');
  await page.locator('.icon-compare-button').click();
  await verifySeries(page, 'compare');
  await page.locator('.icon-views label').nth(2).click();
  await verifySeries(page, series[2].id);
  expect(requests.sort()).toEqual(Object.values(atlas).sort());
});
