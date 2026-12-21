// Retakes the website's screenshots from the real game: SITE_SHOTS=1 npx playwright test site-shots
// then `python3 scripts/site-shots.py` turns them into site/assets/shot-*.webp.
import { expect, test, type Browser } from '@playwright/test';
import { checkout } from './helpers';

test.skip(!process.env.SITE_SHOTS, 'only when retaking website screenshots');

const phone = { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 3 };
const ipad = { viewport: { width: 1133, height: 744 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 };
const dir = 'e2e/screenshots/site';

async function practice(browser: Browser, level: string, seed: number, prefix: string) {
  const ctx = await browser.newContext({ ...phone, reducedMotion: 'reduce' });
  const page = await ctx.newPage();
  await page.goto(`/play/?seed=${seed}`);
  await page.getByRole('button', { name: 'OPEN SHOP' }).click();
  await page.locator(`.lv-opt[data-id="${level}"]`).click();
  await page.locator('[data-go="practice"]').click();
  await checkout(page, {
    shots: async (name) => {
      await page.waitForTimeout(700);
      await page.screenshot({ path: `${dir}/${prefix}-${name}.png` });
    },
  });
  await ctx.close();
}

test('phone screens', async ({ browser }) => {
  const ctx = await browser.newContext({ ...phone, reducedMotion: 'reduce' });
  const page = await ctx.newPage();
  await page.goto('/play/');
  await page.waitForTimeout(800);
  await page.screenshot({ path: `${dir}/title.png` });
  await ctx.close();
  await practice(browser, 'normal', 8, 'normal-cash');
  await practice(browser, 'normal', 11, 'normal-card');
  await practice(browser, 'easy', 2, 'easy');
});

test('ipad race', async ({ browser }) => {
  const host = await browser.newContext(ipad);
  const kid = await browser.newContext(phone);
  const h = await host.newPage();
  const k = await kid.newPage();
  for (const p of [h, k]) {
    await p.goto('/play/?server=ws://localhost:8788');
    await p.getByRole('button', { name: 'MULTIPLAYER' }).click();
    await p.locator('[data-go="online"]').click();
  }
  await h.locator('.av-opt[data-id="capy"]').click();
  await h.locator('[data-go="make"]').click();
  const code = (await h.locator('.room-code').innerText()).trim();
  await k.locator('.av-opt[data-id="hibi"]').click();
  await k.locator('.lv-opt[data-id="easy"]').click();
  await k.locator('#code').fill(code);
  await k.locator('[data-go="join"]').click();
  await expect(h.locator('.lobby-row')).toHaveCount(2);
  await k.screenshot({ path: `${dir}/lobby.png` });
  await h.locator('[data-go="start"]').click();
  await h.waitForSelector('.play[data-stage="scan"]');
  await k.waitForSelector('.play[data-stage="scan"]');
  for (const [p, n] of [[k, 2], [h, 1]] as const) {
    for (let i = 0; i < n; i++) {
      const tile = p.locator('.belt .tile.packaged').first();
      if (await tile.count()) await tile.click();
    }
  }
  await h.waitForTimeout(900);
  await h.screenshot({ path: `${dir}/ipad-race.png` });
  await checkout(k);
  await checkout(h);
  await k.waitForTimeout(400);
  await k.screenshot({ path: `${dir}/round-win.png` });
  await host.close();
  await kid.close();
});
