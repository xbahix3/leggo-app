import { readFileSync } from 'node:fs';
import { test } from '@playwright/test';

/**
 * Side-by-side check of Arabic typefaces in WebKit and Chromium (SCREENSHOTS=1 only). WebKit
 * dropped the dots under a final ي (في read as فى) with the variable Noto Sans Arabic, so this
 * compares candidates on the same words before one ships.
 */
const MILESTONE = process.env.MILESTONE ?? 'm1';
test.skip(!process.env.SCREENSHOTS, 'screenshots only on request');

const FONTS: [string, string][] = [
  ['Noto Sans Arabic Variable', '@fontsource-variable/noto-sans-arabic/files/noto-sans-arabic-arabic-wght-normal.woff2'],
  ['Noto Sans Arabic', '@fontsource/noto-sans-arabic/files/noto-sans-arabic-arabic-400-normal.woff2'],
  ['Noto Sans Arabic (woff 1)', '@fontsource/noto-sans-arabic/files/noto-sans-arabic-arabic-400-normal.woff'],
  ['IBM Plex Sans Arabic', '@fontsource/ibm-plex-sans-arabic/files/ibm-plex-sans-arabic-arabic-400-normal.woff2'],
];
const SAMPLE = 'في هذه الجملة: لم يكن لدى يوسف سوى مساءٍ واحدٍ في البندقيّة. الذي، علي، كي، مستشفى، يمشي.';

test('arabic font comparison', async ({ page }, info) => {
  if (info.project.name !== 'webkit-390' && info.project.name !== 'chromium-390') test.skip();
  await page.route('https://fonts.test/**', (route) => {
    const file = decodeURIComponent(new URL(route.request().url()).pathname.slice(1));
    return route.fulfill({ body: readFileSync(`node_modules/${file}`), contentType: file.endsWith('2') ? 'font/woff2' : 'font/woff' });
  });
  const faces = FONTS.map(
    ([, file], i) => `@font-face{font-family:f${i};src:url('https://fonts.test/${encodeURIComponent(file)}') format('${file.endsWith('2') ? 'woff2' : 'woff'}')}`,
  ).join('');
  const rows = FONTS.map(
    ([name], i) => `<p style="font:13px sans-serif;color:#999;margin:14px 0 2px" dir="ltr">${name}</p><p style="font-family:f${i};font-size:20px;line-height:1.8;margin:0">${SAMPLE}</p>`,
  ).join('') + [
    ['lang ar, locl off', `lang="ar" style="font-feature-settings:'locl' 0`],
    ['no lang', `lang="" style="`],
    ['lang fa', `lang="fa" style="`],
    ['lang ar, ligatures none', `lang="ar" style="font-variant-ligatures:none`],
  ].map(([label, attrs]) => `<p style="font:13px sans-serif;color:#999;margin:14px 0 2px" dir="ltr">Noto Sans Arabic Variable, ${label}</p><p ${attrs};font-family:f0;font-size:20px;line-height:1.8;margin:0">${SAMPLE}</p>`).join('') + `<p style="font:13px sans-serif;color:#999;margin:14px 0 2px" dir="ltr">system font</p><p style="font-family:sans-serif;font-size:20px;line-height:1.8;margin:0">${SAMPLE}</p>`;
  await page.goto('about:blank');
  await page.setContent(`<html lang="ar" dir="rtl"><head><style>${faces}body{background:#16203a;color:#eee;padding:16px;margin:0}</style></head><body>${rows}</body></html>`);
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(300);
  await page.screenshot({ path: `preview-screenshots/${MILESTONE}/${info.project.name}/font-compare.png`, fullPage: true });
});
