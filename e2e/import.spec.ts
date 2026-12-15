import { test, expect, type Page } from '@playwright/test';
import { onboard } from './helpers';
import { faroEpub, letterePdf, longEpub } from './importFixtures';

async function chooseFile(page: Page, name: string, mimeType: string, buffer: Buffer) {
  await page.goto('./#/import');
  await page.getByTestId('import-file').setInputFiles({ name, mimeType, buffer });
}

const addToLibrary = (page: Page) => page.getByRole('button', { name: 'Add to library' });

// Print the page's own errors into the test log, so a failure in CI says why.
test.beforeEach(({ page }) => {
  page.on('console', (m) => {
    if (m.type() === 'error') console.log(`[page error] ${m.text()}`);
  });
  page.on('pageerror', (e) => console.log(`[page exception] ${e.message}`));
});

test('pasted text becomes a book you can open and read', async ({ page }) => {
  await onboard(page);
  await page.goto('./#/library');
  await page.getByRole('link', { name: 'Import', exact: true }).click();
  await page.getByRole('button', { name: /Paste text/ }).click();
  await page.getByLabel('Title').fill('Una giornata al mare');
  await page.getByLabel('Italian text').fill('Oggi andiamo al mare con gli amici. Il sole è caldo e l’acqua è fresca.\n\nLa sera mangiamo il pesce in un ristorante vicino alla spiaggia.');
  await page.getByRole('button', { name: 'Continue' }).click();
  await expect(page.getByLabel('Chapter 1')).toBeVisible();
  await addToLibrary(page).click();
  await expect(page.getByRole('heading', { name: 'Una giornata al mare' })).toBeVisible();
  await page.getByRole('button', { name: /Start reading/ }).click();
  await expect(page.locator('.w', { hasText: /^spiaggia$/ })).toBeVisible();
});

test('an EPUB keeps its chapters, cover, verse and list, and leaves out notes', async ({ page }) => {
  await onboard(page);
  await chooseFile(page, 'faro.epub', 'application/epub+zip', faroEpub());
  await expect(page.getByLabel('Title')).toHaveValue('Il faro di Capo Nero');
  await expect(page.getByLabel('Author')).toHaveValue('Marta Lanzi');
  await expect(page.getByText(/Notes were left out/)).toBeVisible();
  await expect(page.locator('.import-cover')).toBeVisible();
  await expect(page.getByLabel('Chapter 2')).toBeVisible();
  await addToLibrary(page).click();
  await expect(page.getByRole('heading', { name: 'Il faro di Capo Nero' })).toBeVisible();
  await page.goto(`${page.url().replace('/book/', '/read/')}?c=1`);
  await expect(page.locator('.block-verse').first()).toBeVisible();
  await expect(page.locator('.block-list').first()).toBeVisible();
});

test('a PDF loses its page numbers and keeps its two letters', async ({ page }) => {
  await onboard(page);
  await chooseFile(page, 'lettere.pdf', 'application/pdf', letterePdf());
  await expect(page.getByLabel('Title')).toHaveValue(/Lettere da Trieste/, { timeout: 20_000 });
  await expect(page.getByLabel('Chapter 2')).toBeVisible();
  await expect(page.getByLabel('Chapter 3')).toHaveCount(0);
  await expect(page.getByText('Page numbers and running heads were removed.')).toBeVisible();
  await addToLibrary(page).click();
  await expect(page.getByRole('heading', { name: /Lettere da Trieste/ })).toBeVisible();
});

test('a 300-page EPUB is ready to read in under 10 seconds', async ({ page }, info) => {
  test.skip(!['webkit-390', 'chromium-390'].includes(info.project.name), 'timed at one width per engine');
  const book = longEpub();
  await onboard(page);
  await page.goto('./#/import');
  const started = Date.now();
  await page.getByTestId('import-file').setInputFiles({ name: 'bologna.epub', mimeType: 'application/epub+zip', buffer: book });
  await addToLibrary(page).click({ timeout: 10_000 });
  await page.getByRole('button', { name: /Start reading/ }).click({ timeout: 10_000 });
  await expect(page.locator('article.reading .w').first()).toBeVisible({ timeout: 10_000 });
  const took = Date.now() - started;
  info.annotations.push({ type: 'import-300-pages-ms', description: String(took) });
  console.log(`300-page EPUB ready to read in ${took} ms (${info.project.name})`);
  expect(took).toBeLessThan(10_000);
});

test('a photo of a page is read on the phone, checked and corrected', async ({ page, browser }, info) => {
  test.skip(!['webkit-390', 'chromium-390'].includes(info.project.name), 'text recognition at one width per engine');
  test.setTimeout(120_000);
  // Make the "photo": a page of printed Italian, rendered and captured as an image.
  const printer = await browser.newPage({ viewport: { width: 900, height: 600 } });
  await printer.setContent(
    `<body style="margin:60px;background:#fbfaf6;font:32px/1.5 Georgia,serif;color:#222">
       <p>La mattina Giulia prende il treno per Bologna.</p>
       <p>Legge un libro e guarda la campagna dal finestrino.</p>
     </body>`
  );
  const photo = await printer.screenshot({ type: 'jpeg', quality: 90 });
  await printer.close();

  await onboard(page);
  await page.goto('./#/import');
  await page.getByTestId('import-photos').setInputFiles({ name: 'pagina.jpg', mimeType: 'image/jpeg', buffer: photo });
  await expect(page.getByRole('heading', { name: 'Text recognition' })).toBeVisible();
  await page.getByRole('button', { name: /Download and continue/ }).click();
  const box = page.getByLabel('Photo 1');
  await expect(box).toBeVisible({ timeout: 90_000 });
  await expect(box).toHaveValue(/Bologna/);
  await page.getByRole('button', { name: 'Continue' }).click();
  await page.getByLabel('Title').fill('Giulia in treno');
  await addToLibrary(page).click();
  await page.getByRole('button', { name: /Start reading/ }).click();
  await page.locator('[data-sid]').first().focus();
  await page.keyboard.press('Enter');
  await page.getByRole('dialog').getByRole('button', { name: 'Correct the text' }).click();
  await page.getByRole('dialog').locator('#correct-input').fill('Ogni mattina Giulia prende il treno per Bologna.');
  await page.getByRole('dialog').getByRole('button', { name: 'Show the original' }).click();
  await expect(page.getByRole('dialog').getByRole('img', { name: 'Photo 1' })).toBeVisible();
  await page.getByRole('dialog').getByRole('button', { name: 'Save', exact: true }).click();
  await expect(page.getByText('Text corrected')).toBeVisible();
});

test('library search, collections, archive and delete', async ({ page }) => {
  await onboard(page);
  await chooseFile(page, 'faro.epub', 'application/epub+zip', faroEpub());
  await addToLibrary(page).click();
  await expect(page.getByRole('heading', { name: 'Il faro di Capo Nero' })).toBeVisible();

  // Put it in a new collection.
  await page.getByRole('button', { name: 'Collections' }).click();
  await page.getByLabel('Collection name').fill('Mare');
  await page.getByRole('dialog').getByRole('button', { name: 'Add' }).click();
  await expect(page.getByRole('checkbox', { name: 'Mare' })).toHaveAttribute('aria-checked', 'true');
  await page.keyboard.press('Escape');

  // Search ignores accents and case; the collection shelf shows only its book.
  await page.goto('./#/library');
  await page.getByLabel('Search titles and authors').fill('CAFFE');
  await expect(page.getByRole('link', { name: /Il caffè di Marco/ })).toBeVisible();
  await expect(page.getByRole('link', { name: /Il faro di Capo Nero/ })).toHaveCount(0);
  await page.getByLabel('Search titles and authors').fill('');
  await page.getByRole('button', { name: 'Mare', exact: true }).click();
  await expect(page.getByRole('link', { name: /Il faro di Capo Nero/ })).toBeVisible();
  await expect(page.getByRole('link', { name: /Il caffè di Marco/ })).toHaveCount(0);

  // Archive moves it to the Archived shelf.
  await page.getByRole('link', { name: /Il faro di Capo Nero/ }).click();
  await page.getByRole('button', { name: 'Archive', exact: true }).click();
  await page.goto('./#/library');
  await page.getByRole('button', { name: 'All', exact: true }).click();
  await expect(page.getByRole('link', { name: /Il faro di Capo Nero/ })).toHaveCount(0);
  await page.getByRole('button', { name: 'Archived', exact: true }).click();
  await page.getByRole('link', { name: /Il faro di Capo Nero/ }).click();

  // Storage lists it, with its original file.
  await page.goto('./#/settings/storage');
  await expect(page.getByText('Il faro di Capo Nero')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Remove original' })).toBeVisible();

  // Delete removes it everywhere.
  await page.goBack();
  await page.getByRole('button', { name: 'Delete book' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Delete', exact: true }).click();
  await expect(page).toHaveURL(/#\/library$/);
  await page.getByRole('button', { name: 'Archived', exact: true }).click();
  await expect(page.getByText('Nothing archived.')).toBeVisible();
});
