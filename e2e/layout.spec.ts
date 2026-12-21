import { expect, test } from '@playwright/test';

// Every checkout screen fits without sideways scrolling on common phones and tablets.
const sizes = [
  { name: 'iphone-se', width: 375, height: 667 },
  { name: 'iphone-15', width: 393, height: 852 },
  { name: 'ipad-mini-portrait', width: 744, height: 1133 },
  { name: 'phone-landscape', width: 844, height: 390 },
  { name: 'desktop', width: 1280, height: 800 },
];

for (const s of sizes) {
  test(`checkout fits on ${s.name}`, async ({ browser }) => {
    const ctx = await browser.newContext({ viewport: { width: s.width, height: s.height }, isMobile: s.name !== 'desktop', hasTouch: s.name !== 'desktop' });
    const page = await ctx.newPage();
    await page.goto('/play/?seed=8');
    await page.screenshot({ path: `e2e/screenshots/layout-${s.name}-title.png` });
    await page.getByRole('button', { name: 'OPEN SHOP' }).click();
    await page.locator('.lv-opt[data-id="normal"]').click();
    await page.locator('[data-go="practice"]').click();
    await page.waitForTimeout(400);
    const fits = () => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth);
    expect(await fits()).toBe(true);
    await page.screenshot({ path: `e2e/screenshots/layout-${s.name}-belt.png` });
    await page.locator('.belt .tile.produce').first().click();
    await expect(page.locator('.key.enter')).toBeInViewport();
    expect(await fits()).toBe(true);
    await page.screenshot({ path: `e2e/screenshots/layout-${s.name}-scale.png` });
    await ctx.close();
  });
}
