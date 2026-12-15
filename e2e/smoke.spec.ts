import { test, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { readFileSync } from 'node:fs';
import { onboard, putRows, tapWord } from './helpers';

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

test('pages layout turns pages and keeps the page after a reload', async ({ page }) => {
  await onboard(page);
  await page.getByRole('button', { name: 'Reading text' }).click();
  await page.getByRole('radio', { name: 'Pages' }).click();
  await page.getByLabel('Text size').fill('30');
  await page.getByRole('switch', { name: /Show translations/ }).click();
  await page.keyboard.press('Escape');
  const bar = page.getByRole('navigation', { name: 'Pages' });
  await expect(bar).toContainText(/Page 1 of [2-9]/);
  await page.getByRole('button', { name: 'Next page' }).click();
  await expect(bar).toContainText('Page 2 of');
  // The second page lines up with the first: its text starts at the same margin.
  const margin = await page.evaluate(() => {
    const wrap = document.querySelector('.reader-wrap')!.getBoundingClientRect();
    const lefts = [...document.querySelectorAll('[data-sid]')]
      .flatMap((el) => [...el.getClientRects()])
      .map((r) => r.left - wrap.left)
      .filter((x) => x >= 0 && x < wrap.width);
    return Math.min(...lefts);
  });
  expect(margin).toBeGreaterThan(18);
  expect(margin).toBeLessThan(26);
  await page.waitForTimeout(300);
  await page.reload();
  await expect(page.getByRole('navigation', { name: 'Pages' })).toContainText('Page 2 of');
  await page.getByRole('button', { name: 'Previous page' }).click();
  await expect(page.getByRole('navigation', { name: 'Pages' })).toContainText('Page 1 of');
  await page.locator('.w', { hasText: /^abita$/ }).first().click();
  await expect(page.getByRole('dialog')).toContainText('to live');
});

test('prepared narration plays from a file and the book is ready for locked listening', async ({ page }) => {
  await onboard(page);
  await page.goto('./#/listen/starter-caffe-di-marco');
  await expect(page.locator('.player-note')).toContainText('Ready for locked listening', { timeout: 15000 });
  await expect(page.getByText('1 / 16')).toBeVisible();
  // Open-source browser builds may lack the AAC decoder that Safari has; the rest still ran.
  const canPlay = await page.evaluate(() => new Audio().canPlayType('audio/mp4; codecs="mp4a.40.2"') !== '');
  test.skip(!canPlay, 'This browser build cannot decode AAC');
  await page.locator('.play-btn').click();
  await expect(page.getByText(/^[2-9] \/ 16$/)).toBeVisible({ timeout: 10000 });
  await page.locator('.play-btn').click();
  await page.goto('./#/read/starter-caffe-di-marco?c=0');
  await page.goto('./#/listen/starter-caffe-di-marco');
  await expect(page.getByText(/^[2-9] \/ 16$/)).toBeVisible();
});

test('the structure view explains each word of a sentence', async ({ page }) => {
  await onboard(page);
  await page.locator('[data-sid]').first().focus();
  await page.keyboard.press('Enter');
  await page.getByRole('dialog').getByRole('button', { name: 'Structure' }).click();
  const rows = page.locator('.structure li');
  await expect(rows).toHaveCount(4);
  await expect(rows.nth(1)).toContainText('abitare');
  await expect(rows.nth(1)).toContainText('to live');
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

test('Voice Studio lists the voices, offers Paola with her size, and keeps taught words', async ({ page }) => {
  await onboard(page);
  await page.goto('./#/settings');
  await page.getByRole('link', { name: 'Voice Studio' }).click();
  await expect(page.getByText('Prepared narration')).toBeVisible();
  await expect(page.getByText('Paola on this phone')).toBeVisible();
  await expect(page.getByText(/about 79 MB/)).toBeVisible();
  await expect(page.getByRole('button', { name: 'Download' })).toBeEnabled();
  await page.getByLabel('Word', { exact: true }).fill('Cremona');
  await page.getByLabel('Say it as').fill('Cremòna');
  await page.getByRole('button', { name: 'Add' }).click();
  await expect(page.getByText('→ Cremòna')).toBeVisible();
  await page.reload();
  await expect(page.getByText('→ Cremòna')).toBeVisible();
  const results = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa']).analyze();
  const serious = results.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical');
  expect(serious.map((v) => `${v.id}: ${v.nodes.length}`)).toEqual([]);
  await page.getByRole('button', { name: 'Remove: Cremona' }).click();
  await expect(page.getByText('No words yet.')).toBeVisible();
});

test('words looked up twice and slowed-down sentences join review by themselves, and a deletion sticks', async ({ page }) => {
  await onboard(page);
  const t = (min: number) => new Date(Date.now() - (60 - min) * 60_000).toISOString();
  await putRows(page, 'encounters', [
    { sentenceId: 'starter-caffe-di-marco:0:0:0', bookId: 'starter-caffe-di-marco', lemmaId: 'caffè', kind: 'lookup', mode: 'read', at: t(0) },
    { sentenceId: 'starter-caffe-di-marco:0:0:0', bookId: 'starter-caffe-di-marco', lemmaId: 'caffè', kind: 'lookup', mode: 'read', at: t(5) },
    { sentenceId: 'starter-caffe-di-marco:0:0:1', bookId: 'starter-caffe-di-marco', kind: 'slowReplay', mode: 'listen', at: t(6) }
  ]);
  await page.goto('./#/words');
  const fresh = page.locator('.deck-row');
  await expect(fresh).toHaveCount(2);
  await expect(page.locator('.review-banner b')).toHaveText('3');
  await page.getByRole('button', { name: 'Delete caffè' }).click();
  await expect(fresh).toHaveCount(1);
  await page.reload();
  await expect(page.locator('.deck-row')).toHaveCount(1);
  await expect(page.getByRole('button', { name: 'Delete caffè' })).toHaveCount(0);
});

test('a review session runs offline', async ({ page, context, browserName }) => {
  test.skip(browserName !== 'chromium', 'Service worker offline emulation is reliable in Chromium only');
  await onboard(page);
  await tapWord(page, 'caffè');
  await page.getByRole('dialog').getByRole('button', { name: /Save$/ }).first().click();
  await page.keyboard.press('Escape');
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.reload();
  await context.setOffline(true);
  await page.goto('./#/review');
  for (let i = 0; i < 2; i++) {
    await page.getByRole('button', { name: 'Show answer' }).click();
    await page.getByRole('button', { name: 'Good' }).click();
  }
  await expect(page.getByText('Done for now. See you tomorrow.')).toBeVisible();
  await context.setOffline(false);
});

test('dictation marks the words you missed, without a score', async ({ page }) => {
  await onboard(page);
  await putRows(page, 'items', [
    { id: 'e2e-s1', type: 'sentence', text: '', sentenceId: 'starter-caffe-di-marco:0:0:0', origin: 'saved', createdAt: new Date().toISOString() }
  ]);
  await page.goto('./#/practise');
  await page.getByLabel('What you hear').fill('Marco');
  await page.getByRole('button', { name: 'Check' }).click();
  await expect(page.locator('.dictation-result .heard').first()).toBeVisible();
  await expect(page.locator('.dictation-result .missed').first()).toBeVisible();
  await expect(page.getByText('%')).toHaveCount(0);
  await page.getByRole('radio', { name: 'Shadowing' }).click();
  await expect(page.getByRole('button', { name: 'Play sentence' })).toBeVisible();
  await expect(page.locator('.practise-text')).toHaveText(/Marco/);
});

test('words export as a file Anki can import', async ({ page }) => {
  await onboard(page);
  await tapWord(page, 'caffè');
  await page.getByRole('dialog').getByRole('button', { name: /Save$/ }).first().click();
  await page.keyboard.press('Escape');
  await page.goto('./#/words');
  const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Export for Anki' }).click()]);
  const csv = readFileSync((await download.path())!, 'utf8');
  expect(csv.split('\n').slice(0, 2)).toEqual(['#separator:Comma', '#html:true']);
  expect(csv).toContain('<b>');
  expect(csv).toContain('caffè');
});
