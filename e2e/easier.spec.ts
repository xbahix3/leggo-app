import { test, expect } from '@playwright/test';
import { onboard } from './helpers';

/** M8: easier retellings of the A2 and B1 stories, picked on the book page. */

const LETTERA = 'starter-la-lettera-nel-cassetto';

test('a B1 story offers an easier A2 retelling that reads on its own and stays off the shelves', async ({ page }) => {
  await onboard(page);
  await page.goto('./#/library');
  await expect(page.locator(`a[href$="/book/${LETTERA}"]`).first()).toBeVisible();
  await expect(page.locator('a[href$="-easier"]')).toHaveCount(0);

  await page.goto(`./#/book/${LETTERA}`);
  const pick = page.getByRole('radiogroup', { name: 'Story version' });
  await expect(pick.getByRole('radio', { name: 'Original · B1' })).toHaveAttribute('aria-checked', 'true');
  await pick.getByRole('radio', { name: 'Easier · A2' }).click();
  await expect(page).toHaveURL(new RegExp(`/book/${LETTERA}-easier$`));
  await expect(page.locator('.level-pill')).toHaveText('A2');
  await expect(pick.getByRole('radio', { name: 'Easier · A2' })).toHaveAttribute('aria-checked', 'true');

  await page.getByRole('button', { name: 'Start reading' }).click();
  await expect(page.locator('[data-sid]', { hasText: 'La zia Ada è morta in primavera, a novantun anni.' })).toBeVisible();

  // Back to the original: its own place is untouched.
  await page.goto(`./#/book/${LETTERA}-easier`);
  await page.getByRole('radiogroup', { name: 'Story version' }).getByRole('radio', { name: 'Original · B1' }).click();
  await expect(page).toHaveURL(new RegExp(`/book/${LETTERA}$`));
  await expect(page.getByRole('button', { name: 'Start reading' })).toBeVisible();
});

test('an A1 story has no version picker', async ({ page }) => {
  await onboard(page);
  await page.goto('./#/book/starter-caffe-di-marco');
  await expect(page.getByRole('button', { name: 'Start reading' })).toBeVisible();
  await expect(page.getByRole('radiogroup', { name: 'Story version' })).toHaveCount(0);
});
