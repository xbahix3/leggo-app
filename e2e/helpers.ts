import { expect, type Page } from '@playwright/test';

/** Goes through first use with the given choices and lands in the first story. */
export async function onboard(page: Page, opts: { lang?: 'English' | 'العربيّة الفصحى'; theme?: 'Carta' | 'Piazza' | 'Notturno' } = {}) {
  await page.goto('./');
  await expect(page.getByRole('radiogroup')).toBeVisible();
  if (opts.lang) await page.getByRole('radio', { name: opts.lang }).click();
  await page.getByRole('button').last().click();
  await page.getByRole('radio').nth(1).click(); // A2
  await page.getByRole('button').last().click();
  if (opts.theme) await page.getByRole('radio', { name: opts.theme }).click();
  await page.getByRole('button').last().click();
  await expect(page.locator('article.reading')).toBeVisible();
}

export async function tapWord(page: Page, text: string) {
  await page.locator('.w', { hasText: new RegExp(`^${text}$`) }).first().click();
  await expect(page.getByRole('dialog')).toBeVisible();
}
