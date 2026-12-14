import { test, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { onboard, tapWord } from './helpers';

test('first use reaches a tapped word, with a meaning in English and Arabic', async ({ page }) => {
  const started = Date.now();
  await onboard(page);
  await tapWord(page, 'abita');
  const sheet = page.getByRole('dialog');
  await expect(sheet.getByText('abitare').first()).toBeVisible();
  await expect(sheet.getByText('to live').first()).toBeVisible();
  await expect(sheet.getByText('سكن').first()).toBeVisible();
  expect(Date.now() - started).toBeLessThan(60_000);
});

test('saving a word puts it in Words and makes review cards', async ({ page }) => {
  await onboard(page);
  await tapWord(page, 'caffè');
  await page.getByRole('dialog').getByRole('button', { name: /Save$/ }).first().click();
  await page.keyboard.press('Escape');
  await page.goto('./#/words');
  await expect(page.locator('.word-row')).toHaveCount(1);
  await expect(page.locator('.review-banner b')).toHaveText('2');
});

test('reading position is restored after a reload', async ({ page }) => {
  await onboard(page);
  await page.goto('./#/read/starter-la-lettera-nel-cassetto?c=1');
  await page.evaluate(() => window.scrollTo(0, 900));
  await page.waitForTimeout(800);
  await page.goto('./#/');
  await expect(page.getByText('Pick up where you left off')).toBeVisible();
  await expect(page.getByRole('link', { name: /La lettera nel cassetto/ }).first()).toBeVisible();
});

test('Arabic interface is right to left', async ({ page }) => {
  await onboard(page, { lang: 'العربيّة الفصحى' });
  await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
  await expect(page.locator('article.reading')).toHaveCSS('direction', 'ltr');
  await tapWord(page, 'Roma');
});

test('works offline after the first visit', async ({ page, context, browserName }) => {
  test.skip(browserName !== 'chromium', 'Service worker offline emulation is reliable in Chromium only');
  await onboard(page);
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.reload();
  await context.setOffline(true);
  await page.reload();
  await expect(page.locator('article.reading')).toBeVisible();
  await context.setOffline(false);
});

for (const theme of ['Carta', 'Piazza', 'Notturno'] as const) {
  test(`no serious accessibility problems in the reader (${theme})`, async ({ page }) => {
    await onboard(page, { theme });
    const results = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa']).analyze();
    const serious = results.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical');
    expect(serious.map((v) => `${v.id}: ${v.nodes.length}`)).toEqual([]);
  });
}
