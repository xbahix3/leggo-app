import { test, expect } from '@playwright/test';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';

/**
 * M8: translation on the device. Downloads Opus-MT in the browser, translates every starter sentence
 * with the app's own code and scores it against the stories' checked English (chrF). Then checks the
 * sentence sheet of an imported book end to end. Run by the `translation-eval` workflow.
 */

const out = join(tmpdir(), 'device-translate');

test('Opus-MT runs in the browser and comes close to the checked English', async ({ page, browserName }) => {
  test.setTimeout(40 * 60_000);
  await page.goto('/');
  await page.evaluate(async () => {
    const p = '/src/core/translate/translator.ts';
    await import(/* @vite-ignore */ p);
  }).catch(() => undefined);
  await page.waitForLoadState('networkidle');
  await page.goto('/');
  await page.waitForLoadState('networkidle');
  const result = await page.evaluate(async () => {
    // The dev server serves the source modules; the path is a string so TypeScript leaves it alone.
    const trPath = '/src/core/translate/translator.ts';
    const tr = (await import(/* @vite-ignore */ trPath)) as {
      installTranslator: (p: () => void) => Promise<void>;
      translateOnDevice: (text: string) => Promise<{ text: string; computeMs: number }>;
    };
    const t0 = performance.now();
    await tr.installTranslator(() => {});
    const installMs = performance.now() - t0;
    const names = ['01-caffe-di-marco', '02-una-nuova-casa', '03-il-treno-per-napoli', '04-la-ricetta-della-nonna', '05-al-mercato-di-palermo', '06-la-lettera-nel-cassetto', '07-una-sera-a-venezia', '08-il-violino-di-cremona'];
    const rows: { story: string; level: string; version: string; it: string; ref: string; mt: string; ms: number }[] = [];
    for (const name of names) {
      const story = (await import(/* @vite-ignore */ `/src/content/stories/${name}.json`)).default as {
        id: string;
        level: string;
        chapters: { paragraphs: [string, string, string][][] }[];
        easier?: { level: string; chapters: { paragraphs: [string, string, string][][] }[] };
      };
      const versions: [string, string, typeof story.chapters][] = [['original', story.level, story.chapters]];
      if (story.easier) versions.push(['easier', story.easier.level, story.easier.chapters]);
      for (const [version, level, chapters] of versions)
        for (const ch of chapters)
          for (const para of ch.paragraphs)
            for (const [it, en] of para) {
              const r = await tr.translateOnDevice(it);
              rows.push({ story: story.id, level, version, it, ref: en, mt: r.text, ms: r.computeMs });
            }
    }
    return { installMs, rows };
  });
  const { corpusChrF } = await import('../../src/core/translate/chrf');
  const score = (rs: typeof result.rows) => Math.round(corpusChrF(rs.map((r) => r.mt), rs.map((r) => r.ref)) * 10) / 10;
  const byLevel = Object.fromEntries(['A1', 'A2', 'B1'].map((l) => [l, score(result.rows.filter((r) => r.level === l))]));
  const ms = result.rows.map((r) => r.ms).sort((a, b) => a - b);
  const summary = {
    browser: browserName,
    sentences: result.rows.length,
    chrF: score(result.rows),
    chrFOriginal: score(result.rows.filter((r) => r.version === 'original')),
    byLevel,
    installSeconds: Math.round(result.installMs / 1000),
    medianMs: ms[Math.floor(ms.length / 2)],
    worstMs: ms[ms.length - 1],
    musicNotes: result.rows.filter((r) => /♪/.test(r.mt)).length
  };
  mkdirSync(out, { recursive: true });
  writeFileSync(join(out, `${browserName}.json`), JSON.stringify({ summary, rows: result.rows }, null, 1));
  console.log(JSON.stringify(summary));
  for (const r of result.rows.filter((_, i) => i % 12 === 0)) console.log(`IT ${r.it}\nEN*${r.ref}\nMT ${r.mt}\n`);
  expect(summary.musicNotes).toBe(0);
  // The CI check of the same model in full precision scored 72.7 (without the quotation-mark fix).
  expect(summary.chrF).toBeGreaterThan(60);
});

test('the sentence sheet of your own book translates a sentence on request, and says it is a machine', async ({ page }) => {
  test.setTimeout(20 * 60_000);
  await page.goto('/');
  await expect(page.getByRole('radiogroup')).toBeVisible();
  await page.getByRole('button').last().click();
  await page.getByRole('radio').nth(1).click();
  await page.getByRole('button').last().click();
  await page.getByRole('button').last().click();
  await expect(page.locator('article.reading')).toBeVisible();

  await page.goto('/#/settings');
  const section = page.locator('section', { has: page.getByRole('heading', { name: 'Translation on this phone' }) });
  await expect(section.getByText(/about \d+ MB/)).toBeVisible();
  await section.getByRole('button', { name: 'Download' }).click();
  await expect(section.getByText(/On this phone ·/)).toBeVisible({ timeout: 15 * 60_000 });
  await page.waitForTimeout(4000); // let the "ready" notice fade before the picture
  await section.scrollIntoViewIfNeeded();
  await page.screenshot({ path: join(out, 'mt-settings.png') });

  await page.goto('/#/import');
  await page.getByRole('button', { name: /Paste text/ }).click();
  await page.getByLabel('Title').fill('Una giornata al mare');
  await page.getByLabel('Italian text').fill('Oggi andiamo al mare con gli amici. Il sole è caldo e l’acqua è fresca.');
  await page.getByRole('button', { name: 'Continue' }).click();
  await page.getByRole('button', { name: 'Add to library' }).click();
  await page.getByRole('button', { name: /Start reading/ }).click();
  const s = page.locator('[data-sid]', { hasText: 'Oggi andiamo al mare' }).first();
  await s.focus();
  await page.keyboard.press('Enter');
  const sheet = page.getByRole('dialog');
  await sheet.getByRole('button', { name: 'Translate on this phone' }).click();
  await expect(sheet.locator('.lk-mt p[lang="en"]')).toHaveText(/sea|beach/i, { timeout: 120_000 });
  await expect(sheet.getByText('Machine translation', { exact: true })).toBeVisible();
  await expect(sheet.getByText(/It can be wrong/)).toBeVisible();
  await sheet.locator('.lk-mt').scrollIntoViewIfNeeded();
  await page.waitForTimeout(300);
  await page.screenshot({ path: join(out, 'mt-sheet.png') });
});
