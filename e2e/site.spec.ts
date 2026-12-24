import { expect, test } from '@playwright/test';
import { readFileSync } from 'node:fs';

const notes = JSON.parse(readFileSync('site/devnotes.json', 'utf8')).notes as { version: string }[];

test('website: sections, codes, crew and dev notes load; Play opens the game', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('.hero-logo')).toBeVisible();
  await expect(page.locator('#code-list .code')).toHaveCount(16);
  await expect(page.locator('#code-list')).toContainText('4011');
  await expect(page.locator('#crew-list figure')).toHaveCount(8);
  await expect(page.locator("#notes .note")).toHaveCount(notes.length);
  // Lazy images (screenshots, produce drawings, art) all load once scrolled to.
  for (const sel of ['.step img', '.race-main', '.solo img', '#crew-list img', '#code-list img', '.phone-row img', '.final-bg img']) {
    const img = page.locator(sel).first();
    await img.scrollIntoViewIfNeeded();
    await expect.poll(() => img.evaluate((i: HTMLImageElement) => i.complete && i.naturalWidth > 0)).toBe(true);
  }
  await page.screenshot({ path: 'e2e/screenshots/site-desktop.png', fullPage: true });
  await page.locator('#play-here').click();
  await expect(page.frameLocator('.game-frame iframe').getByRole('button', { name: 'OPEN SHOP' })).toBeVisible();
  await page.locator('.nav .btn').click();
  await expect(page).toHaveURL(/\/play\/$/);
});

test('website on a phone', async ({ browser }) => {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 1 });
  const page = await ctx.newPage();
  await page.goto('/');
  await expect(page.locator('#code-list .code').first()).toBeVisible();
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
  expect(overflow).toBeLessThanOrEqual(0);
  await page.screenshot({ path: 'e2e/screenshots/site-phone.png', fullPage: true });
  await ctx.close();
});
