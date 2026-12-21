import { expect, test } from '@playwright/test';

test('music files are served and each screen asks for its track', async ({ page, request }) => {
  for (const t of ['theme', 'lobby', 'checkout']) {
    const res = await request.get(`/play/music/${t}.mp3`);
    expect(res.ok()).toBe(true);
    expect((await res.body()).length).toBeGreaterThan(500_000);
  }
  const asked: string[] = [];
  page.on('request', (r) => {
    const m = r.url().match(/music\/(\w+)\.mp3/);
    if (m) asked.push(m[1]);
  });
  await page.goto('/play/');
  await page.getByRole('button', { name: 'OPEN SHOP' }).click(); // first tap unlocks audio
  await page.locator('[data-go="back"]').click();
  await expect.poll(() => asked.includes('theme') || asked.includes('lobby')).toBe(true);
  await page.getByRole('button', { name: 'OPEN SHOP' }).click();
  await page.locator('[data-go="clock"]').click();
  await expect.poll(() => asked.includes('checkout'), { timeout: 10_000 }).toBe(true);
  await page.getByRole('button', { name: 'Music on or off' }).click();
  await expect(page.getByRole('button', { name: 'Music on or off' })).toHaveClass(/off/);
});
