import { expect, test, type Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { onboard, tapWord } from './helpers';

/**
 * Milestone 9 accessibility pass: every screen, in each look and in both explanation languages,
 * checked with axe against WCAG 2.2 A and AA (target size included). Automated checks find only
 * part of what matters; VoiceOver on a real iPhone is still on the iPhone checklist.
 */
const SCREENS = [
  '/',
  '/library',
  '/words',
  '/book/starter-caffe-di-marco',
  '/read/starter-caffe-di-marco?c=0',
  '/listen/starter-caffe-di-marco',
  '/review',
  '/practise',
  '/progress',
  '/frasario',
  '/ponte',
  '/session/starter-caffe-di-marco',
  '/settings',
  '/settings/sources',
  '/settings/storage',
  '/import',
  '/voices'
];

async function audit(page: Page, label: string): Promise<string[]> {
  // Let lazy screens, fonts and live queries settle before checking.
  await page.waitForLoadState('networkidle');
  await page.waitForTimeout(300);
  const results = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze();
  return results.violations
    .filter((v) => v.impact === 'serious' || v.impact === 'critical')
    .map((v) => `${label} ${v.id} (${v.nodes.length}): ${v.nodes.slice(0, 2).map((n) => n.target.join(' ')).join(' | ')}`);
}

const LOOKS = [
  { theme: 'Carta', lang: 'English' },
  { theme: 'Piazza', lang: 'English' },
  { theme: 'Notturno', lang: 'English' },
  { theme: 'Carta', lang: 'العربيّة الفصحى' },
  { theme: 'Notturno', lang: 'العربيّة الفصحى' }
] as const;

for (const look of LOOKS) {
  test(`every screen passes the automated accessibility check (${look.theme}, ${look.lang === 'English' ? 'English' : 'Arabic'})`, async ({ page }, info) => {
    test.skip(!['webkit-390', 'chromium-390'].includes(info.project.name), 'One width per engine is enough for this check.');
    test.setTimeout(120_000);
    await onboard(page, { theme: look.theme, lang: look.lang });
    const problems: string[] = [];
    problems.push(...(await audit(page, 'first story')));
    for (const path of SCREENS) {
      await page.goto(`./#${path}`);
      problems.push(...(await audit(page, path)));
    }
    // The sentence sheet, open over the reader.
    await page.goto('./#/read/starter-caffe-di-marco?c=0');
    await tapWord(page, 'caffè');
    problems.push(...(await audit(page, 'word sheet')));
    expect(problems).toEqual([]);
  });
}

test('the reader and its sheet work from the keyboard alone', async ({ page }, info) => {
  test.skip(info.project.name !== 'chromium-390', 'Keyboard focus order is checked once.');
  await onboard(page);
  await page.goto('./#/read/starter-caffe-di-marco?c=0');
  await expect(page.locator('article.reading')).toBeVisible();
  // Tab until a sentence has focus, then open it with Enter.
  let onSentence = false;
  for (let i = 0; i < 40 && !onSentence; i++) {
    await page.keyboard.press('Tab');
    onSentence = await page.evaluate(() => document.activeElement?.hasAttribute('data-sid') ?? false);
  }
  expect(onSentence).toBe(true);
  await page.keyboard.press('Enter');
  const sheet = page.getByRole('dialog');
  await expect(sheet).toBeVisible();
  // Focus moves into the sheet, and Escape closes it and returns focus to the sentence.
  expect(await page.evaluate(() => !!document.activeElement?.closest('[role=dialog]'))).toBe(true);
  await page.keyboard.press('Escape');
  await expect(sheet).toBeHidden();
  expect(await page.evaluate(() => document.activeElement?.hasAttribute('data-sid') ?? false)).toBe(true);
});
