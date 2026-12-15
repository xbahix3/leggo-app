import { test, expect } from '@playwright/test';
import { onboard, putRows, tapWord } from './helpers';
import { faroEpub } from './importFixtures';

/**
 * Preview screenshots for the milestone report (brief §32): preview-screenshots/<milestone>/<width>/<screen>.png.
 * Runs only with SCREENSHOTS=1, in the WebKit projects.
 */
const MILESTONE = process.env.MILESTONE ?? 'm1';
test.skip(!process.env.SCREENSHOTS, 'screenshots only on request');

test('milestone screens', async ({ page, browserName }, info) => {
  test.skip(browserName !== 'webkit', 'screenshots come from WebKit');
  const width = info.project.name.replace('webkit-', '');
  const shot = (name: string) => page.screenshot({ path: `preview-screenshots/${MILESTONE}/${width}/${name}.png` });

  await page.goto('./');
  await expect(page.getByRole('radiogroup')).toBeVisible();
  await shot('01-welcome');
  await onboard(page);
  await shot('02-reader-carta');
  await tapWord(page, 'abita');
  await page.waitForTimeout(400);
  await shot('03-word-sheet');
  await page.getByRole('dialog').getByRole('button', { name: /Save$/ }).first().click();
  await page.keyboard.press('Escape');
  await page.goto('./#/');
  await page.waitForTimeout(300);
  await shot('04-today');
  await page.goto('./#/library');
  await page.waitForTimeout(300);
  await shot('05-library');
  await page.goto('./#/book/starter-il-violino-di-cremona');
  await page.waitForTimeout(300);
  await shot('06-book');
  await page.goto('./#/words');
  await page.waitForTimeout(300);
  await shot('07-words');
  await page.goto('./#/listen/starter-caffe-di-marco');
  await page.locator('.player-note.ok').waitFor({ timeout: 15000 }).catch(() => undefined);
  await page.locator('.toast').waitFor({ state: 'detached', timeout: 8000 }).catch(() => undefined);
  await shot('08-player');
  await page.locator('.player-note').scrollIntoViewIfNeeded();
  await shot('16-player-ready');
  // Read-along: start the narration, then look at the reader while it plays.
  await page.locator('.play-btn').click();
  const playing = await page
    .getByText(/^[3-9] \/ 16$/)
    .waitFor({ timeout: 12000 })
    .then(() => true)
    .catch(() => false);
  if (playing) {
    await page.goto('./#/read/starter-caffe-di-marco?c=0');
    await page.locator('.sent.listening').waitFor({ timeout: 5000 }).catch(() => undefined);
    await shot('17-read-along');
  }
  await page.goto('./#/listen/starter-caffe-di-marco');
  if (playing) await page.locator('.play-btn').click();
  await page.goto('./#/settings');
  await page.getByRole('radio', { name: 'Piazza' }).click();
  await page.waitForTimeout(200);
  await shot('09-settings-piazza');
  await page.goto('./#/read/starter-al-mercato-di-palermo');
  await page.waitForTimeout(300);
  await shot('10-reader-piazza');
  await page.goto('./#/settings');
  await page.getByRole('radio', { name: 'Notturno' }).click();
  await page.getByRole('radio', { name: 'العربيّة' }).click();
  await page.goto('./#/read/starter-una-sera-a-venezia');
  await page.waitForTimeout(300);
  await shot('11-reader-notturno-arabic');
  await tapWord(page, 'sera');
  await page.waitForTimeout(400);
  await shot('12-word-sheet-arabic');
  await page.keyboard.press('Escape');

  // M2: pages layout
  await page.goto('./#/settings');
  await page.getByRole('radio', { name: 'English' }).click();
  await page.getByRole('radio', { name: 'Carta' }).click();
  await page.getByRole('radio', { name: 'Pages' }).click();
  await page.goto('./#/read/starter-la-lettera-nel-cassetto');
  await page.waitForTimeout(500);
  await shot('13-reader-pages');
  const next = page.getByRole('button', { name: 'Next page' });
  if (await next.isEnabled()) {
    await next.click();
    await page.waitForTimeout(300);
    await shot('14-reader-pages-2');
  }

  // M2: sentence structure
  await page.goto('./#/settings');
  await page.getByRole('radio', { name: 'Scroll' }).click();
  await page.goto('./#/read/starter-caffe-di-marco');
  await page.locator('[data-sid]').first().focus();
  await page.keyboard.press('Enter');
  await page.getByRole('dialog').getByRole('button', { name: 'Structure' }).click();
  await page.locator('.structure').scrollIntoViewIfNeeded();
  await page.waitForTimeout(300);
  await shot('15-structure');
  await page.keyboard.press('Escape');

  // M4: Voice Studio, in Arabic with the night theme, then in English with an entry
  await page.goto('./#/settings');
  await page.getByRole('radio', { name: 'Notturno' }).click();
  await page.getByRole('radio', { name: 'العربيّة' }).click();
  await page.goto('./#/voices');
  await page.waitForTimeout(300);
  await shot('18-voice-studio-arabic');
  await page.goto('./#/settings');
  await page.getByRole('radio', { name: 'English' }).click();
  await page.getByRole('radio', { name: 'Carta' }).click();
  await page.goto('./#/voices');
  await page.getByLabel('Word', { exact: true }).fill('Cremona');
  await page.getByLabel('Say it as').fill('Cremòna');
  await page.getByRole('button', { name: 'Add' }).click();
  await page.waitForTimeout(300);
  await shot('19-voice-studio');

  // M5: the zero-tap deck, a review card, dictation and shadowing
  const ago = (min: number) => new Date(Date.now() - min * 60_000).toISOString();
  const book = 'starter-caffe-di-marco';
  await putRows(page, 'encounters', [
    { sentenceId: `${book}:0:0:2`, bookId: book, lemmaId: 'banco', kind: 'lookup', mode: 'read', at: ago(30) },
    { sentenceId: `${book}:0:0:2`, bookId: book, lemmaId: 'banco', kind: 'lookup', mode: 'read', at: ago(20) },
    { sentenceId: `${book}:0:1:0`, bookId: book, kind: 'slowReplay', mode: 'listen', at: ago(10) }
  ]);
  await page.goto('./#/words');
  await page.locator('.deck-row').first().waitFor({ timeout: 5000 }).catch(() => undefined);
  await page.waitForTimeout(300);
  await shot('20-words-new-from-reading');
  await page.goto('./#/review');
  await page.getByRole('button', { name: 'Show answer' }).click();
  await page.waitForTimeout(200);
  await shot('21-review-card');
  await page.goto('./#/practise');
  await page.getByLabel('What you hear').fill('Marco arriva al bar');
  await page.getByRole('button', { name: 'Check' }).click();
  await page.waitForTimeout(200);
  await shot('22-dictation');
  await page.getByRole('radio', { name: 'Shadowing' }).click();
  await page.waitForTimeout(200);
  await shot('23-shadowing');
  await page.goto('./#/');
  await page.waitForTimeout(400);
  await shot('24-today-familiar');
});

// The Arabic screens on their own, in WebKit at every width and in Chromium at 390 px, so the
// Arabic typeface can be checked in both engines.
test('arabic screens', async ({ page }, info) => {
  const folder = info.project.name.startsWith('webkit-') ? info.project.name.replace('webkit-', '') : info.project.name;
  const shot = (name: string) => page.screenshot({ path: `preview-screenshots/${MILESTONE}/${folder}/${name}.png` });
  await page.goto('./');
  await onboard(page);
  await page.goto('./#/settings');
  await page.getByRole('radio', { name: 'Notturno' }).click();
  await page.getByRole('radio', { name: 'العربيّة' }).click();
  await page.waitForTimeout(300);
  await shot('ar-1-settings');
  await page.goto('./#/');
  await page.waitForTimeout(300);
  await shot('ar-2-today');
  await page.goto('./#/read/starter-una-sera-a-venezia');
  await page.waitForTimeout(300);
  await shot('ar-3-reader');
  await tapWord(page, 'sera');
  await page.waitForTimeout(400);
  await shot('ar-4-word-sheet');
  await page.keyboard.press('Escape');
  await page.goto('./#/voices');
  await page.waitForTimeout(300);
  await shot('ar-5-voice-studio');
  await page.goto('./#/words');
  await page.waitForTimeout(300);
  await shot('ar-6-words');
  await page.goto('./#/practise');
  await page.waitForTimeout(300);
  await shot('ar-7-practise');
});

// M6: importing your own books, the library's shelves and the storage page.
test('import screens', async ({ page, browser, browserName }, info) => {
  test.skip(browserName !== 'webkit', 'screenshots come from WebKit');
  test.setTimeout(150_000);
  const width = info.project.name.replace('webkit-', '');
  const shot = (name: string) => page.screenshot({ path: `preview-screenshots/${MILESTONE}/${width}/${name}.png` });
  await onboard(page);
  await page.goto('./#/library');
  await page.waitForTimeout(300);
  await shot('25-library-import');
  await page.goto('./#/import');
  await page.waitForTimeout(200);
  await shot('26-import-choose');
  await page.getByTestId('import-file').setInputFiles({ name: 'faro.epub', mimeType: 'application/epub+zip', buffer: faroEpub() });
  await page.getByLabel('Chapter 1').waitFor();
  await page.waitForTimeout(300);
  await shot('27-import-preview');
  await page.locator('.import-chapters').scrollIntoViewIfNeeded();
  await shot('28-import-chapters');
  await page.getByRole('button', { name: 'Edit text' }).first().click();
  await page.waitForTimeout(400);
  await shot('29-import-edit-text');
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Add to library' }).click();
  await page.getByRole('button', { name: 'Collections' }).waitFor();
  await page.locator('.toast').waitFor({ state: 'detached', timeout: 8000 }).catch(() => undefined);
  await shot('30-book-imported');
  await page.getByRole('button', { name: 'Collections' }).click();
  await page.getByLabel('Collection name').fill('Mare');
  await page.getByRole('dialog').getByRole('button', { name: 'Add' }).click();
  await page.getByLabel('Collection name').fill('Da rileggere');
  await page.getByRole('dialog').getByRole('button', { name: 'Add' }).click();
  await page.waitForTimeout(300);
  await shot('31-collections');
  await page.keyboard.press('Escape');
  const bookUrl = page.url();
  await page.goto(`${bookUrl.replace('/book/', '/read/')}?c=1`);
  await page.locator('.block-verse').first().scrollIntoViewIfNeeded();
  await page.waitForTimeout(300);
  await shot('32-reader-verse');
  await page.goto('./#/library');
  await page.waitForTimeout(300);
  await shot('33-library-shelves');
  await page.goto('./#/settings/storage');
  await page.waitForTimeout(400);
  await shot('34-storage');

  if (width === '390') {
    const printer = await browser.newPage({ viewport: { width: 900, height: 600 } });
    await printer.setContent('<body style="margin:60px;background:#fbfaf6;font:32px/1.5 Georgia,serif;color:#222"><p>La mattina Giulia prende il treno per Bologna.</p><p>Legge un libro e guarda la campagna dal finestrino.</p></body>');
    const photo = await printer.screenshot({ type: 'jpeg', quality: 90 });
    await printer.close();
    await page.goto('./#/import');
    await page.getByTestId('import-photos').setInputFiles({ name: 'pagina.jpg', mimeType: 'image/jpeg', buffer: photo });
    await page.getByRole('heading', { name: 'Text recognition' }).waitFor();
    await shot('35-photo-download');
    await page.getByRole('button', { name: /Download and continue/ }).click();
    await page.getByLabel('Photo 1').waitFor({ timeout: 90_000 });
    await page.waitForTimeout(300);
    await shot('36-photo-check');
  }
});
