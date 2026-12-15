import { test, expect, type Page } from '@playwright/test';
import { onboard, putRows, tapWord } from './helpers';

/** M7: Today, progress and the differentiators (Ponte, Nebbia, Frasario, Rileggi, the difficulty strip, the three-pass session). */

const daysAgo = (d: number) => new Date(Date.now() - d * 86400000).toISOString();

async function rows(page: Page, store: string): Promise<Record<string, unknown>[]> {
  return page.evaluate(async (name) => {
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const r = indexedDB.open('leggo');
      r.onsuccess = () => resolve(r.result);
      r.onerror = () => reject(r.error);
    });
    const out = await new Promise<Record<string, unknown>[]>((resolve, reject) => {
      const req = db.transaction(name).objectStore(name).getAll();
      req.onsuccess = () => resolve(req.result as Record<string, unknown>[]);
      req.onerror = () => reject(req.error);
    });
    db.close();
    return out;
  }, store);
}

test('Today opens in under 300 ms and suggests what to do next from your own reading', async ({ page }) => {
  await onboard(page);
  await page.locator('[data-sid]').nth(3).scrollIntoViewIfNeeded();
  await page.evaluate(() => window.scrollBy(0, 200));
  await page.waitForTimeout(800);
  await putRows(page, 'meta', [{ key: 'firstRead:starter-caffe-di-marco:0', value: { at: daysAgo(5), ratio: 0.2 } }]);
  await page.goto('./#/library');
  await expect(page.getByRole('heading', { name: 'Library' })).toBeVisible();
  const ms = await page.evaluate(
    () =>
      new Promise<number>((resolve) => {
        const t0 = performance.now();
        window.location.hash = '#/';
        const check = () => (document.querySelector('#rev-h') && document.querySelector('#resume-h') ? resolve(performance.now() - t0) : requestAnimationFrame(check));
        check();
      })
  );
  console.log(`Today shown in ${Math.round(ms)} ms`);
  expect(ms).toBeLessThan(300);
  await expect(page.getByText('Pick up where you left off')).toBeVisible();
  await expect(page.getByText('Rileggi: read it again')).toBeVisible();
  await expect(page.getByText(/First read: 20% familiar\. Now: \d+%\./)).toBeVisible();
  await expect(page.getByText(/streak/i)).toHaveCount(0);
  // Reading time was counted while you scrolled.
  const sessions = await rows(page, 'sessions');
  expect(sessions.some((s) => s.mode === 'read' && Number(s.seconds) > 0)).toBe(true);
  await page.getByRole('link', { name: 'See your progress' }).click();
  await expect(page.getByRole('heading', { name: 'The last 8 weeks' })).toBeVisible();
  await expect(page.getByText('After a few reviews, you’ll see here how much you remember.')).toBeVisible();
});

test('the book page shows how familiar each chapter is, as text as well as pattern', async ({ page }) => {
  await onboard(page);
  await page.goto('./#/book/starter-il-violino-di-cremona');
  const cells = page.locator('.weather-strip .wx');
  await expect(cells.first()).toBeVisible();
  expect(await cells.count()).toBeGreaterThan(1);
  await expect(cells.first()).toHaveAttribute('aria-label', /^Chapter 1: \d+% familiar$/);
  await cells.nth(1).click();
  await expect(page.locator('.chapter-head .eyebrow')).toContainText('Chapter 2');
});

test('Ponte explains a word from Arabic, says where the note comes from, and marks it in the text', async ({ page }) => {
  await onboard(page);
  await page.goto('./#/read/starter-caffe-di-marco?c=0');
  await tapWord(page, 'caffè');
  const sheet = page.getByRole('dialog');
  await expect(sheet.locator('.ponte-badge').first()).toHaveText('From Arabic');
  await expect(sheet).toContainText('qahwa');
  await expect(sheet).toContainText('Leggo’s list, to be checked');
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Reading text' }).click();
  await page.getByRole('switch', { name: 'Ponte marks' }).click();
  await page.keyboard.press('Escape');
  await expect(page.locator('.w.p-arabic', { hasText: /^caffè$/ }).first()).toBeVisible();
  await page.goto('./#/ponte');
  await page.getByRole('button', { name: 'False friend' }).click();
  await expect(page.getByText('A room, not a camera')).toBeVisible();
});

test('Frasario gathers set phrases from chapters you reached and saves one for review', async ({ page }) => {
  await onboard(page);
  await putRows(page, 'positions', [{ bookId: 'starter-una-nuova-casa', mode: 'read', sentenceId: 'starter-una-nuova-casa:0:0:0', at: new Date().toISOString() }]);
  await page.goto('./#/words');
  await page.getByRole('link', { name: 'Frasario' }).click();
  const card = page.getByRole('article', { name: 'mi dispiace' });
  await expect(card).toContainText("I'm sorry");
  await expect(card.locator('blockquote')).toContainText('mi dispiace');
  await card.getByRole('button', { name: 'Save' }).click();
  await expect(card.getByRole('button', { name: 'Saved' })).toBeDisabled();
  const items = await rows(page, 'items');
  expect(items.some((i) => i.type === 'phrase' && i.text === 'mi dispiace')).toBe(true);
});

test('Ascolta-leggi-riascolta compares the "What?" taps of the two listens', async ({ page }) => {
  await onboard(page);
  await page.goto('./#/book/starter-caffe-di-marco');
  await page.getByRole('button', { name: 'Listen, read, listen again' }).click();
  await expect(page.locator('[aria-current="step"]')).toHaveText('1. Listen');
  await page.getByRole('button', { name: 'What?' }).click();
  await page.getByRole('button', { name: 'What?' }).click();
  await page.getByRole('button', { name: 'Next step' }).click();
  await expect(page.locator('[aria-current="step"]')).toHaveText('2. Read');
  await page.getByRole('button', { name: 'Read', exact: true }).click();
  await expect(page.locator('article.reading')).toBeVisible();
  await page.goBack();
  await expect(page.locator('[aria-current="step"]')).toHaveText('2. Read');
  await page.getByRole('button', { name: 'Next step' }).click();
  await page.getByRole('button', { name: 'What?' }).click();
  await page.getByRole('button', { name: 'Finish' }).click();
  await expect(page.getByText('First listen: 2. Second listen: 1.')).toBeVisible();
  await expect(page.getByText('You needed less help the second time.')).toBeVisible();
});

test('Leggo can open straight to the last book', async ({ page }) => {
  await onboard(page);
  await page.goto('./#/settings');
  await page.getByRole('radio', { name: 'Last book' }).click();
  await putRows(page, 'positions', [{ bookId: 'starter-caffe-di-marco', mode: 'read', sentenceId: 'starter-caffe-di-marco:0:0:0', at: new Date().toISOString() }]);
  await page.goto('./');
  await page.reload();
  await expect(page.locator('article.reading')).toBeVisible();
  await page.goBack();
  await expect(page.getByText('Pick up where you left off')).toBeVisible();
});

test('Nebbia blurs known words while Leggo reads aloud, and a tap clears a sentence', async ({ page }) => {
  await onboard(page);
  await page.goto('./#/settings');
  await page.getByRole('switch', { name: 'Nebbia (fog)' }).click();
  await page.goto('./#/listen/starter-caffe-di-marco');
  await expect(page.locator('.player-note')).toContainText('Ready for locked listening', { timeout: 15000 });
  const canPlay = await page.evaluate(() => new Audio().canPlayType('audio/mp4; codecs="mp4a.40.2"') !== '');
  test.skip(!canPlay, 'This browser build cannot decode AAC');
  await page.locator('.play-btn').click();
  await expect(page.getByText(/^[2-9] \/ 16$/)).toBeVisible({ timeout: 10000 });
  await page.goto('./#/read/starter-caffe-di-marco?c=0');
  await expect(page.locator('article.reading.fog')).toBeVisible();
  expect(await page.locator('.sent .w.k').count()).toBeGreaterThan(3);
  const first = page.locator('.sent').first();
  await first.click();
  await expect(first).toHaveClass(/clear/);
  await expect(page.getByRole('dialog')).toHaveCount(0);
  const enc = await rows(page, 'encounters');
  expect(enc.some((e) => e.kind === 'fogClear')).toBe(true);
});
