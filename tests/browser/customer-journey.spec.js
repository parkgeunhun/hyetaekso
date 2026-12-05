import { test, expect } from '@playwright/test';

test('home guide fits narrow screens and starts a general consultation', async ({ page }) => {
  await page.goto('/');
  const guide = page.locator('.consultation-steps');
  const steps = guide.getByRole('listitem');
  await expect(steps).toHaveCount(3);
  for (const width of [1280, 390, 320]) {
    await page.setViewportSize({ width, height: 850 });
    await guide.scrollIntoViewIfNeeded();
    const [first, last] = await Promise.all([
      steps.first().boundingBox(),
      steps.last().boundingBox()
    ]);
    if (width > 800) expect(first.y).toBe(last.y);
    else expect(last.y).toBeGreaterThan(first.y + first.height);
    expect(await guide.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
  }
  await guide.getByRole('link', { name: '무료 상담 신청' }).click();
  const dialog = page.getByRole('dialog', { name: '상담 신청' });
  await expect(dialog.getByRole('combobox', { name: '상담 유형' })).toHaveValue('고객문의');
  await page.keyboard.press('Escape');
  await expect(guide.getByRole('link', { name: '무료 상담 신청' })).toBeFocused();
});
