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
  test.setTimeout(240_000);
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

// M7: Today, progress and the differentiators.
test('learning screens', async ({ page, browserName }, info) => {
  test.skip(browserName !== 'webkit', 'screenshots come from WebKit');
  test.setTimeout(180_000);
  const width = info.project.name.replace('webkit-', '');
  const shot = (name: string) => page.screenshot({ path: `preview-screenshots/${MILESTONE}/${width}/${name}.png` });
  const DAY = 86400000;
  const ago = (days: number, extraMin = 0) => new Date(Date.now() - days * DAY - extraMin * 60_000).toISOString();

  await onboard(page);
  const caffe = 'starter-caffe-di-marco';
  const casa = 'starter-una-nuova-casa';
  // Eight weeks of use, so the progress page has something true to show.
  const sessions = [];
  for (let d = 1; d < 56; d += 2) {
    sessions.push({ bookId: caffe, mode: 'read', startedAt: ago(d, 30), endedAt: ago(d), sentencesCovered: 20, seconds: 600 + ((d * 137) % 900) });
    if (d % 3 === 0) sessions.push({ bookId: casa, mode: 'listen', startedAt: ago(d, 20), endedAt: ago(d, 1), sentencesCovered: 15, seconds: 420 + ((d * 71) % 600) });
  }
  await putRows(page, 'sessions', sessions);
  const known = ['caffè', 'bar', 'mattina', 'casa', 'cucina', 'bagno', 'giorno', 'sera', 'treno', 'amico', 'strada', 'finestra', 'pane', 'acqua', 'libro', 'lettera', 'nonna', 'ricetta', 'mercato', 'pesce', 'violino', 'maestro'];
  await putRows(
    page,
    'knowledge',
    known.map((lemmaId, i) => ({ lemmaId, status: 'known', lookups: 3, firstSeenAt: ago(60), lastSeenAt: ago(i % 7), knownSource: 'review', knownAt: ago((i * 5) % 55) }))
  );
  await putRows(page, 'knowledge', ['banco', 'cornetto', 'zucchero'].map((lemmaId) => ({ lemmaId, status: 'learning', lookups: 4, firstSeenAt: ago(10), lastSeenAt: ago(1) })));
  const lookups = [];
  for (const lemmaId of ['banco', 'cornetto', 'zucchero', 'mattina', 'finestra'])
    for (let d = 1; d <= 4; d++) lookups.push({ sentenceId: `${caffe}:0:0:${d}`, bookId: caffe, lemmaId, kind: 'lookup', mode: 'read', at: ago(d * 3) });
  await putRows(page, 'encounters', lookups);
  await putRows(page, 'reviewLogs', Array.from({ length: 64 }, (_, i) => ({ cardId: `c${i % 9}`, rating: i % 6 === 0 ? 1 : 3, at: ago(i % 25), durationMs: 4000 })));
  await putRows(page, 'meta', [
    { key: `firstRead:${caffe}:0`, value: { at: ago(9), ratio: 0.71 } },
    { key: `firstRead:${caffe}:1`, value: { at: ago(6), ratio: 0.78 } }
  ]);
  await putRows(page, 'positions', [{ bookId: casa, mode: 'read', sentenceId: `${casa}:0:0:0`, at: ago(2) }]);

  await page.goto('./#/');
  await page.getByText('Rileggi: read it again').waitFor({ timeout: 8000 }).catch(() => undefined);
  await page.waitForTimeout(400);
  await shot('37-today');
  await page.evaluate(() => window.scrollBy(0, 700));
  await page.waitForTimeout(300);
  await shot('38-today-lower');
  await page.goto('./#/progress');
  await page.waitForTimeout(500);
  await shot('39-progress');
  await page.evaluate(() => window.scrollBy(0, 800));
  await page.waitForTimeout(300);
  await shot('40-progress-lower');
  await page.goto('./#/book/starter-il-violino-di-cremona');
  await page.locator('.weather-strip').waitFor({ timeout: 8000 }).catch(() => undefined);
  await page.locator('.weather-strip').scrollIntoViewIfNeeded();
  await page.waitForTimeout(300);
  await shot('41-book-difficulty-strip');

  await page.goto(`./#/read/${caffe}?c=0`);
  await tapWord(page, 'caffè');
  await page.waitForTimeout(400);
  await shot('42-ponte-from-arabic');
  await page.keyboard.press('Escape');
  await page.goto(`./#/read/${casa}?c=0`);
  await tapWord(page, 'camera');
  await page.waitForTimeout(400);
  await shot('43-ponte-false-friend');
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Reading text' }).click();
  await page.getByRole('switch', { name: 'Ponte marks' }).click();
  await page.waitForTimeout(200);
  await shot('44-reader-text-settings');
  await page.keyboard.press('Escape');
  await page.waitForTimeout(300);
  await shot('45-reader-ponte-marks');
  await page.goto('./#/ponte');
  await page.waitForTimeout(300);
  await shot('46-ponte-list');
  await page.goto('./#/frasario');
  await page.locator('.phrase-card').first().waitFor({ timeout: 8000 }).catch(() => undefined);
  await page.waitForTimeout(300);
  await shot('47-frasario');
  await page.goto('./#/words');
  await page.waitForTimeout(300);
  await shot('48-words-more-ways');

  await page.goto(`./#/session/${caffe}?c=0`);
  await page.waitForTimeout(400);
  await shot('49-session-listen');
  await page.getByRole('button', { name: 'What?' }).click();
  await page.getByRole('button', { name: 'What?' }).click();
  await page.getByRole('button', { name: 'What?' }).click();
  await page.getByRole('button', { name: 'Next step' }).click();
  await page.getByRole('button', { name: 'Next step' }).click();
  await page.getByRole('button', { name: 'What?' }).click();
  await page.getByRole('button', { name: 'Finish' }).click();
  await page.waitForTimeout(300);
  await shot('50-session-result');

  await page.goto('./#/settings');
  await page.getByRole('radiogroup', { name: 'When Leggo opens' }).scrollIntoViewIfNeeded();
  await page.waitForTimeout(200);
  await shot('51-settings-open-to');

  // Nebbia needs the narration playing; open-source WebKit builds may not decode it.
  await page.getByRole('switch', { name: 'Nebbia (fog)' }).click();
  await page.goto(`./#/listen/${caffe}`);
  await page.locator('.player-note.ok').waitFor({ timeout: 15000 }).catch(() => undefined);
  await page.locator('.play-btn').click();
  const playing = await page
    .getByText(/^[2-9] \/ 16$/)
    .waitFor({ timeout: 10000 })
    .then(() => true)
    .catch(() => false);
  if (playing) {
    await page.goto(`./#/read/${caffe}?c=0`);
    await page.locator('.reading.fog').waitFor({ timeout: 5000 }).catch(() => undefined);
    await page.locator('.sent').nth(2).click();
    await page.waitForTimeout(250);
    await shot('52-nebbia');
    await page.goto(`./#/listen/${caffe}`);
    await page.locator('.play-btn').click();
  }

  // The same in Arabic.
  await page.goto('./#/settings');
  await page.getByRole('radio', { name: 'العربيّة' }).click();
  await page.goto('./#/');
  await page.waitForTimeout(500);
  await shot('ar-8-today');
  await page.goto(`./#/read/${caffe}?c=0`);
  await tapWord(page, 'caffè');
  await page.waitForTimeout(400);
  await shot('ar-9-ponte');
  await page.keyboard.press('Escape');
  await page.goto('./#/progress');
  await page.waitForTimeout(400);
  await shot('ar-10-progress');
  await page.goto('./#/frasario');
  await page.waitForTimeout(400);
  await shot('ar-11-frasario');
});

// M8: grammar notes and the grammar lens.
test('grammar screens', async ({ page, browserName }, info) => {
  test.skip(browserName !== 'webkit', 'screenshots come from WebKit');
  test.setTimeout(120_000);
  const width = info.project.name.replace('webkit-', '');
  const shot = (name: string) => page.screenshot({ path: `preview-screenshots/${MILESTONE}/${width}/${name}.png` });
  const lettera = 'starter-la-lettera-nel-cassetto';
  const openSentence = async (text: string) => {
    const s = page.locator('[data-sid]', { hasText: text }).first();
    await s.scrollIntoViewIfNeeded();
    await s.focus();
    await page.keyboard.press('Enter');
    await page.getByRole('dialog').waitFor();
  };

  await onboard(page);
  await page.goto(`./#/read/${lettera}?c=0`);
  await openSentence('era morta');
  await page.getByRole('dialog').locator('.grammar').scrollIntoViewIfNeeded();
  await page.waitForTimeout(400);
  await shot('53-grammar-notes');
  await page.keyboard.press('Escape');
  await page.goto(`./#/read/starter-una-sera-a-venezia?c=1`);
  await openSentence('meglio che lei');
  await page.getByRole('dialog').locator('.grammar').scrollIntoViewIfNeeded();
  await page.waitForTimeout(400);
  await shot('54-grammar-congiuntivo');
  await page.keyboard.press('Escape');

  await page.goto(`./#/read/${lettera}?c=0`);
  await page.getByRole('button', { name: 'Reading text' }).click();
  await page.getByRole('radio', { name: 'Past tenses' }).click();
  await page.locator('.lens-row').scrollIntoViewIfNeeded();
  await page.waitForTimeout(300);
  await shot('55-grammar-lens-picker');
  await page.keyboard.press('Escape');
  await page.waitForTimeout(300);
  await shot('56-reader-lens-past');
  await page.getByRole('button', { name: 'Reading text' }).click();
  await page.getByRole('radio', { name: 'Pronouns' }).click();
  await page.keyboard.press('Escape');
  await page.goto(`./#/read/starter-la-ricetta-della-nonna?c=0`);
  await page.waitForTimeout(400);
  await shot('57-reader-lens-pronouns');

  await page.goto('./#/settings');
  await page.getByRole('radio', { name: 'العربيّة' }).click();
  await page.goto(`./#/read/${lettera}?c=0`);
  await page.waitForTimeout(400);
  await shot('ar-12-reader-lens');
  await page.getByRole('button', { name: 'Turn off the grammar lens' }).or(page.getByRole('button', { name: 'أوقِف عدسة القواعد' })).click();
  await openSentence('era morta');
  await page.getByRole('dialog').locator('.grammar').scrollIntoViewIfNeeded();
  await page.waitForTimeout(400);
  await shot('ar-13-grammar-notes');
});

test('easier version screens', async ({ page, browserName }, info) => {
  test.skip(browserName !== 'webkit', 'screenshots come from WebKit');
  test.setTimeout(90_000);
  const width = info.project.name.replace('webkit-', '');
  const shot = (name: string) => page.screenshot({ path: `preview-screenshots/${MILESTONE}/${width}/${name}.png` });
  const lettera = 'starter-la-lettera-nel-cassetto';

  await onboard(page);
  await page.goto(`./#/book/${lettera}`);
  await page.locator('.version-pick').getByRole('radiogroup').waitFor();
  await page.waitForTimeout(400);
  await shot('58-book-versions');
  await page.goto(`./#/book/${lettera}-easier`);
  await page.locator('.version-pick').getByRole('radiogroup').waitFor();
  await page.waitForTimeout(400);
  await shot('59-book-easier');
  await page.goto(`./#/read/${lettera}-easier?c=0`);
  await page.locator('[data-sid]').first().waitFor();
  await page.waitForTimeout(400);
  await shot('60-reader-easier');
  await page.goto('./#/settings');
  await page.getByRole('heading', { name: 'Translation on this phone' }).scrollIntoViewIfNeeded();
  await page.waitForTimeout(300);
  await shot('61-settings-translation');

  await page.goto('./#/settings');
  await page.getByRole('radio', { name: 'العربيّة' }).click();
  await page.goto(`./#/book/${lettera}-easier`);
  await page.locator('.version-pick').getByRole('radiogroup').waitFor();
  await page.waitForTimeout(400);
  await shot('ar-14-book-versions');
});
