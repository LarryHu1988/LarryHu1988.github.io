import { test, expect, type Locator } from '@playwright/test';

async function visibleImages(images: Locator, count: number, size: number) {
  await expect(images).toHaveCount(count);
  await images.evaluateAll(nodes => nodes.forEach(node => (node as HTMLImageElement).loading = 'eager'));
  await expect.poll(() => images.evaluateAll((nodes, width) => nodes.filter(node =>
    node instanceof HTMLImageElement && node.complete && node.naturalWidth === width && node.clientWidth > 0
  ).length, size)).toBe(count);
}

test('initial gallery remains visible without JS or external icons', async ({ page }) => {
  await page.route(/\/(?:_next\/.*\.js|images\/icons\/|icon-gallery\/)/, route => route.abort());
  await page.goto('/icons/');
  await visibleImages(page.locator('.icon-exhibit img'), 36, 48);
});

test('all series load, including comparison and the native detail images', async ({ page }) => {
  await page.goto('/icons/');
  await visibleImages(page.locator('.icon-exhibit img'), 36, 192);
  for (const button of await page.locator('.icon-views button').all()) {
    await button.click();
    await visibleImages(page.locator('.icon-grid img'), 30, 192);
  }
  await page.locator('.icon-card').nth(1).click();
  await visibleImages(page.locator('dialog img'), 6, 288);
  await page.locator('dialog button').click();
  await page.locator('.icon-compare-button').click();
  await visibleImages(page.locator('.icon-comparison img'), 180, 192);
  await page.getByRole('searchbox').fill('weather');
  await visibleImages(page.locator('.icon-comparison img'), 6, 192);
});

test('failed previews fall back to originals and double failures retain embedded images', async ({ page }) => {
  await page.route('**/images/icons/**', route => route.abort());
  await page.route('**/icon-gallery/glosspop/camera.webp', route => route.abort());
  await page.goto('/icons/');
  await visibleImages(page.locator('.icon-grid img').nth(1), 1, 288);
  await visibleImages(page.locator('.icon-grid img').first(), 1, 48);
  await page.locator('.icon-views button').nth(1).click();
  await visibleImages(page.locator('.icon-grid img'), 30, 288);
});
