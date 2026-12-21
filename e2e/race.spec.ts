import { expect, test, type Browser, type Page } from '@playwright/test';
import { checkout } from './helpers';

const phone = { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 };
const ipad = { viewport: { width: 1133, height: 744 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 };
const SERVER = '?server=ws://localhost:8788';

test('take turns on one device: 2 players, 1 round', async ({ browser }) => {
  const ctx = await browser.newContext(phone);
  const page = await ctx.newPage();
  await page.goto('/play/');
  await page.getByRole('button', { name: 'MULTIPLAYER' }).click();
  await page.screenshot({ path: 'e2e/screenshots/phone-multi.png' });
  await page.locator('[data-go="turns"]').click();
  await page.locator('[data-go="rounds"][data-n="1"]').click();
  await page.locator('[data-go="hotlevel"][data-i="1"][data-id="easy"]').click();
  await page.screenshot({ path: 'e2e/screenshots/phone-turns-setup.png' });
  await page.locator('[data-go="start"]').click();
  for (let p = 0; p < 2; p++) {
    await expect(page.locator('[data-go="ready"]')).toBeVisible();
    if (p === 1) await page.screenshot({ path: 'e2e/screenshots/phone-turns-pass.png' });
    await page.locator('[data-go="ready"]').click();
    await checkout(page);
    await page.locator('[data-go="next"]').click();
  }
  await expect(page.getByText('Champion Cashier')).toBeVisible();
  await page.screenshot({ path: 'e2e/screenshots/phone-turns-champion.png' });
  await ctx.close();
});

async function openRoom(browser: Browser, device: typeof phone) {
  const ctx = await browser.newContext(device);
  const page = await ctx.newPage();
  await page.goto(`/play/${SERVER}`);
  await page.getByRole('button', { name: 'MULTIPLAYER' }).click();
  await page.locator('[data-go="online"]').click();
  return { ctx, page };
}

async function race(page: Page) {
  await checkout(page);
}

test('race at the same time on two devices (best of 3)', async ({ browser }) => {
  const host = await openRoom(browser, ipad);
  const kid = await openRoom(browser, phone);
  await host.page.locator('.av-opt[data-id="capy"]').click();
  await host.page.locator('.lv-opt[data-id="hard"]').click();
  await host.page.locator('[data-go="make"]').click();
  const code = (await host.page.locator('.room-code').innerText()).trim();
  expect(code).toMatch(/^[A-Z]{4}$/);
  await kid.page.locator('.av-opt[data-id="hibi"]').click();
  await kid.page.locator('.lv-opt[data-id="easy"]').click();
  await kid.page.locator('#code').fill(code.toLowerCase());
  await kid.page.locator('[data-go="join"]').click();
  await expect(host.page.locator('.lobby-row')).toHaveCount(2);
  await expect(kid.page.getByText('Waiting for the host')).toBeVisible();
  await host.page.screenshot({ path: 'e2e/screenshots/ipad-lobby.png' });
  await kid.page.screenshot({ path: 'e2e/screenshots/phone-lobby.png' });
  await host.page.locator('[data-go="start"]').click();

  // Round 1: the kid finishes first.
  await expect(kid.page.locator('.countdown')).toBeVisible();
  await kid.page.waitForSelector('.play');
  await host.page.waitForSelector('.play');
  await host.page.screenshot({ path: 'e2e/screenshots/ipad-race-belt.png' });
  await race(kid.page);
  await expect(kid.page.getByText('Waiting for everyone')).toBeVisible();
  await expect(host.page.locator('.racers .racer.done')).toHaveCount(1);
  await host.page.screenshot({ path: 'e2e/screenshots/ipad-race-opponent-done.png' });
  await kid.page.screenshot({ path: 'e2e/screenshots/phone-race-wait.png' });
  await checkout(host.page);
  await expect(kid.page.getByText('You win the round!')).toBeVisible();
  await expect(host.page.getByText('Hibi wins the round!')).toBeVisible();
  await kid.page.screenshot({ path: 'e2e/screenshots/phone-round-result.png' });

  // Round 2: the kid wins again: match over (2 of 3).
  await host.page.locator('[data-go="next"]').click();
  await kid.page.waitForSelector('.play');
  await host.page.waitForSelector('.play');
  await race(kid.page);
  await checkout(host.page);
  await expect(kid.page.getByText('Hibi is the Champion Cashier!')).toBeVisible();
  await kid.page.screenshot({ path: 'e2e/screenshots/phone-champion.png' });
  await host.page.screenshot({ path: 'e2e/screenshots/ipad-champion.png' });
  await host.page.locator('[data-go="again"]').click();
  await expect(kid.page.locator('.room-code')).toHaveText(code);
  await host.ctx.close();
  await kid.ctx.close();
});

test('a wrong room code shows a friendly message', async ({ browser }) => {
  const { ctx, page } = await openRoom(browser, phone);
  await page.locator('#code').fill('ZZZZ');
  await page.locator('[data-go="join"]').click();
  await expect(page.getByText("There's no room ZZZZ")).toBeVisible();
  await ctx.close();
});
