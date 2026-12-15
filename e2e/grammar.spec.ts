import { test, expect, type Page } from '@playwright/test';
import { onboard } from './helpers';

/** M8: grammar notes in the sentence sheet, and the reader's grammar lens. */

const LETTERA = 'starter-la-lettera-nel-cassetto';

async function openSentence(page: Page, text: string) {
  const s = page.locator('[data-sid]', { hasText: text }).first();
  await s.scrollIntoViewIfNeeded();
  await s.focus();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('dialog')).toBeVisible();
}

test('the sentence sheet explains the grammar it finds, and says the notes are Leggo’s', async ({ page }) => {
  await onboard(page);
  await page.goto(`./#/read/${LETTERA}?c=0`);
  await openSentence(page, 'era morta');
  const notes = page.getByRole('dialog').locator('.grammar');
  await expect(notes).toBeVisible();
  await expect(notes.getByText("Leggo's grammar notes")).toBeVisible();
  await expect(notes.getByText('trapassato prossimo', { exact: false })).toBeVisible();
  await expect(notes.locator('.g-words', { hasText: /^era morta$/ })).toBeVisible();
});

test('the grammar notes follow the interface language', async ({ page }) => {
  await onboard(page, { lang: 'العربيّة الفصحى' });
  await page.goto(`./#/read/${LETTERA}?c=0`);
  await openSentence(page, 'era morta');
  const notes = page.getByRole('dialog').locator('.grammar');
  await expect(notes.locator('.eyebrow')).toHaveText('القواعد');
  await expect(notes.locator('.g-body').first()).toHaveAttribute('lang', 'ar');
});

test('the grammar lens tints one kind of grammar, counts it, and turns off', async ({ page }) => {
  await onboard(page);
  await page.goto(`./#/read/${LETTERA}?c=0`);
  await page.getByRole('button', { name: 'Reading text' }).click();
  await page.getByRole('radio', { name: 'Past tenses' }).click();
  await page.keyboard.press('Escape');
  const note = page.locator('.lens-note');
  await expect(note).toContainText('Past tenses');
  const tinted = page.locator('.w.g-lens');
  await expect(tinted.first()).toBeVisible();
  const n = await tinted.count();
  expect(n).toBeGreaterThan(5);
  await expect(note).toContainText(`${n} in this chapter`);
  // A word that is not a past tense stays plain.
  await expect(page.locator('.w.g-lens', { hasText: /^lettera$/ })).toHaveCount(0);
  // The setting survives a reload.
  await page.reload();
  await expect(page.locator('.w.g-lens').first()).toBeVisible();
  await page.getByRole('button', { name: 'Turn off the grammar lens' }).click();
  await expect(page.locator('.w.g-lens')).toHaveCount(0);
  await expect(note).toHaveCount(0);
});
