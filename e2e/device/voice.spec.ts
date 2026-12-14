import { test, expect } from '@playwright/test';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';

/** Stories the check speaks; the rest are covered by the shipped narration's own check. */
const STORIES = (process.env.DEVICE_STORIES ?? '01-caffe-di-marco,02-una-nuova-casa').split(',');

test('Paola runs on the device and speaks the first stories', async ({ page, browserName }) => {
  // Warm up: the dev server may reload the page once while it prepares the voice's modules.
  await page.goto('/');
  await page
    .evaluate(async () => {
      const dvPath = '/src/core/voice/deviceVoice.ts';
      await import(/* @vite-ignore */ dvPath);
    })
    .catch(() => undefined);
  await page.waitForLoadState('networkidle');
  await page.goto('/');
  await page.waitForLoadState('networkidle');
  const result = await page.evaluate(async (stories) => {
    // The dev server serves the source modules; the paths are strings so TypeScript leaves them alone.
    const dvPath = '/src/core/voice/deviceVoice.ts';
    const piperPath = '/src/core/voice/piper.ts';
    const dv = (await import(/* @vite-ignore */ dvPath)) as {
      installVoice: (p: () => void) => Promise<void>;
      speakOnDevice: (text: string) => Promise<{ samples: Float32Array; rate: number; computeMs: number; phonemes: string }>;
    };
    const piper = (await import(/* @vite-ignore */ piperPath)) as {
      trimSilence: (s: Float32Array, rate: number) => Float32Array;
      wavBlob: (s: Float32Array, rate: number) => Blob;
    };
    const t0 = performance.now();
    await dv.installVoice(() => {});
    const installMs = performance.now() - t0;
    const out: { name: string; wav: string; computeMs: number; audioMs: number; phonemes: string; text: string }[] = [];
    for (const name of stories) {
      const story = (await import(/* @vite-ignore */ `/src/content/stories/${name}.json`)).default as {
        id: string;
        chapters: { paragraphs: [string, ...unknown[]][][] }[];
      };
      for (const [ci, chapter] of story.chapters.entries()) {
        for (const [bi, para] of chapter.paragraphs.entries()) {
          for (const [si, [text]] of para.entries()) {
            const s = await dv.speakOnDevice(text);
            const trimmed = piper.trimSilence(s.samples, s.rate);
            const buf = new Uint8Array(await piper.wavBlob(trimmed, s.rate).arrayBuffer());
            let bin = '';
            for (let i = 0; i < buf.length; i += 0x8000) bin += String.fromCharCode(...buf.subarray(i, i + 0x8000));
            out.push({ name: `${story.id}-${ci}-${bi}-${si}`, wav: btoa(bin), computeMs: s.computeMs, audioMs: (trimmed.length / s.rate) * 1000, phonemes: s.phonemes, text });
          }
        }
      }
    }
    return { installMs, out };
  }, STORIES);

  const work = join(tmpdir(), 'leggo-narration');
  mkdirSync(work, { recursive: true });
  const report = join(tmpdir(), 'device-voice');
  mkdirSync(report, { recursive: true });
  for (const s of result.out) writeFileSync(join(work, `${s.name}.wav`), Buffer.from(s.wav, 'base64'));
  const compute = result.out.reduce((n, s) => n + s.computeMs, 0);
  const audio = result.out.reduce((n, s) => n + s.audioMs, 0);
  const summary = {
    browser: browserName,
    sentences: result.out.length,
    installSeconds: Math.round(result.installMs / 1000),
    realTimeFactor: Number((compute / audio).toFixed(3)),
    phonemes: result.out.map((s) => ({ name: s.name, text: s.text, phonemes: s.phonemes }))
  };
  writeFileSync(join(report, `${browserName}.json`), JSON.stringify(summary, null, 1));
  console.log(`${browserName}: ${summary.sentences} sentences, ${(audio / 1000).toFixed(0)} s of audio, real-time factor ${summary.realTimeFactor}`);
  expect(result.out.length).toBeGreaterThan(10);
  expect(audio).toBeGreaterThan(result.out.length * 500);
});
