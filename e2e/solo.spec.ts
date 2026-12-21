import { expect, test } from '@playwright/test';
import { checkout } from './helpers';

const phone = { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 };
test.use(phone);

for (const level of ['easy', 'normal', 'hard'] as const) {
  test(`practice checkout on ${level}`, async ({ page }) => {
    await page.goto('/play/');
    await page.getByRole('button', { name: 'OPEN SHOP' }).click();
    await page.locator(`.lv-opt[data-id="${level}"]`).click();
    await page.locator('[data-go="practice"]').click();
    const shots = async (name: string) => {
      await page.screenshot({ path: `e2e/screenshots/phone-${level}-${name}.png` });
    };
    await checkout(page, { shots: level === 'normal' || level === 'hard' || level === 'easy' ? shots : undefined });
    await expect(page.getByText('Checked out!')).toBeVisible();
  });
}

test('title screen on a phone', async ({ page }) => {
  await page.goto('/play/');
  await expect(page.getByRole('button', { name: 'MULTIPLAYER' })).toBeVisible();
  await page.screenshot({ path: 'e2e/screenshots/phone-title.png' });
});

test('beat the clock: 3 customers and a best time', async ({ page }) => {
  await page.goto('/play/');
  await page.getByRole('button', { name: 'OPEN SHOP' }).click();
  await page.locator('.lv-opt[data-id="easy"]').click();
  await page.locator('[data-go="clock"]').click();
  for (let i = 0; i < 3; i++) await checkout(page);
  await expect(page.getByText('New best time!')).toBeVisible();
  await page.screenshot({ path: 'e2e/screenshots/phone-clock-result.png' });
});

test('leaving mid-run asks first, and Keep playing carries on', async ({ page }) => {
  await page.goto('/play/');
  await page.getByRole('button', { name: 'OPEN SHOP' }).click();
  await page.locator('[data-go="clock"]').click();
  await page.waitForSelector('.play');
  await page.getByRole('button', { name: 'Leave this checkout' }).click();
  await expect(page.getByText('Stop the clock?')).toBeVisible();
  await page.getByRole('button', { name: 'Keep playing ▶' }).click();
  await expect(page.getByText('Stop the clock?')).toBeHidden();
  await checkout(page);
  await expect(page.getByText('Customer 2 of 3')).toBeVisible();
  await page.getByRole('button', { name: 'Leave this checkout' }).click();
  await page.getByRole('button', { name: 'Leave', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Open Shop' })).toBeVisible();
});
