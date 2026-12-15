import { expect, test } from '@playwright/test';
import { onboard, tapWord } from './helpers';

/**
 * Milestone 9: the main paths on desktop browsers (Chrome, Firefox and Safari's engine at laptop
 * size). Android Chrome is covered by every other spec through the chromium-390 project.
 * With SCREENSHOTS=1, also saves desktop pictures into preview-screenshots/<milestone>/desktop.
 */
const MILESTONE = process.env.MILESTONE ?? 'm9';

test('first use, a tapped word, saving it, and the reading place after a reload', async ({ page, browserName }) => {
  await onboard(page);
  await tapWord(page, 'abita');
  const sheet = page.getByRole('dialog');
  await expect(sheet.getByText('to live').first()).toBeVisible();
  await sheet.getByRole('button', { name: /Save$/ }).first().click();
  await page.keyboard.press('Escape');
  await expect(sheet).toBeHidden();
  if (process.env.SCREENSHOTS && browserName === 'chromium') await page.screenshot({ path: `preview-screenshots/${MILESTONE}/desktop/01-reader.png` });

  await page.goto('./#/words');
  await expect(page.locator('.word-row')).toHaveCount(1);
  if (process.env.SCREENSHOTS && browserName === 'chromium') await page.screenshot({ path: `preview-screenshots/${MILESTONE}/desktop/02-words.png` });

  await page.goto('./#/read/starter-la-lettera-nel-cassetto?c=1');
  await page.evaluate(() => window.scrollTo(0, 900));
  await page.waitForTimeout(800);
  await page.goto('./#/');
  await expect(page.getByText('Pick up where you left off')).toBeVisible();
  if (process.env.SCREENSHOTS && browserName === 'chromium') await page.screenshot({ path: `preview-screenshots/${MILESTONE}/desktop/03-today.png` });
});

test('the reading column stays a comfortable width on a wide screen', async ({ page }) => {
  await onboard(page);
  const width = await page.locator('article.reading').evaluate((el) => el.getBoundingClientRect().width);
  const fontSize = await page.locator('article.reading').evaluate((el) => parseFloat(getComputedStyle(el).fontSize));
  // About 75 characters a line at most.
  expect(width / fontSize).toBeLessThan(40);
});

test('the book page offers the easier version, and the player opens', async ({ page }) => {
  await onboard(page);
  await page.goto('./#/book/starter-la-lettera-nel-cassetto');
  await expect(page.getByRole('radio', { name: /Easier/ })).toBeVisible();
  await page.goto('./#/listen/starter-caffe-di-marco');
  await expect(page.getByRole('button', { name: 'Listen', exact: true }).first()).toBeVisible();
});
