import { test, expect } from '@playwright/test';

test('home loads cleanly with no overflow or console errors', async ({ page }, testInfo) => {
  const errors: string[] = [];
  page.on('pageerror', (err) => errors.push(`pageerror: ${err.message}`));
  page.on('console', (msg) => {
    if (msg.type() === 'error') errors.push(`console.error: ${msg.text()}`);
  });

  await page.goto('/', { waitUntil: 'networkidle' });
  await expect(page.locator('body')).not.toBeEmpty();

  const overflow = await page.evaluate(() => {
    const el = document.documentElement;
    return {
      scrollWidth: el.scrollWidth,
      clientWidth: el.clientWidth,
      hasHorizontalOverflow: el.scrollWidth > el.clientWidth,
    };
  });

  await page.screenshot({
    path: `test-results/home-${testInfo.project.name}.png`,
    fullPage: true,
  });

  expect(overflow.hasHorizontalOverflow, JSON.stringify(overflow)).toBe(false);
  expect(errors, errors.join('\n')).toEqual([]);
});
