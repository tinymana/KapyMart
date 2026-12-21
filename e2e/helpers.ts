import { expect, type Page } from '@playwright/test';

/** Greedy bills and coins for an amount in cents. */
export function pieces(cents: number, coins = true): number[] {
  const out: number[] = [];
  let left = cents;
  for (const d of [2000, 1000, 500, 100, 25, 10, 5, 1]) {
    if (!coins && d < 100) continue;
    while (left >= d) {
      out.push(d);
      left -= d;
    }
  }
  return out;
}

/** Plays one checkout perfectly by reading the screen, like a very fast cashier. */
export async function checkout(page: Page, opts: { shots?: (name: string) => Promise<void> } = {}) {
  const shot = opts.shots ?? (async () => {});
  await expect(page.locator('.play[data-stage="scan"] .belt .tile').first()).toBeVisible();
  let first = true;
  let firstProduce = true;
  // Scan the belt.
  for (let guard = 0; guard < 20; guard++) {
    const tile = page.locator('.belt .tile').first();
    if ((await tile.count()) === 0) break;
    if (first) await shot('belt');
    const produce = await tile.evaluate((el) => el.classList.contains('produce'));
    await tile.click();
    if (!produce) {
      first = false;
      continue;
    }
    await expect(page.locator('.scale-panel')).toBeVisible();
    const sticker = page.locator('.scale .sticker');
    let code = (await sticker.count()) ? await sticker.getAttribute('data-plu') : null;
    if (!code) {
      const name = (await page.locator('.scale-name').innerText()).replace('📖 Code book', '').trim();
      await page.locator('.book-btn').click();
      if (firstProduce) await shot('codebook');
      const row = page.locator('.book-row', { hasText: name }).first();
      code = await row.getAttribute('data-plu');
      await row.click();
    } else {
      if (firstProduce) await shot('scale');
      for (const d of code) await page.locator(`.keypad .key[data-d="${d}"]`).click();
    }
    await page.locator('.key.enter').click();
    if (await page.locator('.scale-panel.qty').isVisible().catch(() => false)) {
      const n = await page.locator('.scale-item svg').count();
      if (firstProduce) await shot('qty');
      for (const d of String(n)) await page.locator(`.keypad .key[data-d="${d}"]`).click();
      await page.locator('.key.enter').click();
    }
    first = false;
    firstProduce = false;
  }
  await shot('scanned');
  await page.locator('.total-btn').click();
  await expect(page.locator('.pay-panel')).toBeVisible();
  await shot('tender');
  const cash = (await page.locator('.bubble').innerText()).includes('cash');
  if (cash) {
    await page.locator('[data-kind="cash"]').click();
    await page.locator('.hand-money').click();
    const shown = await page.locator('[data-change]').getAttribute('data-change');
    const due = shown
      ? Number(shown)
      : Number(await page.locator('[data-cash]').getAttribute('data-cash')) - Number(await page.locator('[data-total]').getAttribute('data-total'));
    if (due > 0) {
      for (const c of pieces(due)) await page.locator(`.drawer-slot[data-cents="${c}"]`).click();
      await shot('change');
      await page.locator('.give').click();
    }
  } else {
    await page.locator('[data-kind="card"]').click();
    await page.locator('.hand-card').click();
    await shot('reader');
    const ask = await page.locator('.bubble .ask').innerText();
    const m = ask.match(/\$(\d+)/);
    const cb = m ? Number(m[1]) * 100 : 0;
    await page.locator(`.cb-btn[data-cents="${cb}"]`).click();
    if (cb > 0) {
      await expect(page.locator('.drawer-panel')).toBeVisible({ timeout: 4000 });
      for (const c of pieces(cb)) await page.locator(`.drawer-slot[data-cents="${c}"]`).click();
      await shot('cashback');
      await page.locator('.give').click();
    }
  }
  await expect(page.locator('.hand-receipt')).toBeVisible({ timeout: 4000 });
  await shot('receipt');
  await page.locator('.hand-receipt').click();
}
