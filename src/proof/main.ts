import './proof.css';
import { encodeWav, renderTestChapter } from './wav';
import { clearDir, readFile, writeFile } from './opfs';

/**
 * M0 proof page. It answers, on your iPhone, the questions the plan rests on:
 * does prepared audio keep playing with the screen locked, does it move to the next chapter
 * on its own, do the lock-screen buttons work, does it survive interruptions, and does
 * storage stay. Everything here runs on the device; nothing is uploaded.
 */

const LOG_KEY = 'leggo-proof-log';
const CHAPTERS = 3;
const $ = <T extends HTMLElement>(sel: string) => document.querySelector<T>(sel)!;

function log(msg: string) {
  const line = `${new Date().toLocaleTimeString()}  ${msg}`;
  const all = JSON.parse(localStorage.getItem(LOG_KEY) ?? '[]') as string[];
  all.push(line);
  localStorage.setItem(LOG_KEY, JSON.stringify(all.slice(-400)));
  renderLog();
}
function renderLog() {
  const all = JSON.parse(localStorage.getItem(LOG_KEY) ?? '[]') as string[];
  $('#log').textContent = all.slice().reverse().join('\n');
}

document.querySelector('#proof')!.innerHTML = `
  <main>
    <h1>Leggo proof</h1>
    <p class="muted">Milestone 0. These checks run only on this phone. Nothing is uploaded.</p>

    <section>
      <h2>1. This device</h2>
      <dl id="device"></dl>
      <button id="persist">Ask to keep storage</button>
    </section>

    <section>
      <h2>2. Listening with the screen locked</h2>
      <p>Three test chapters are made on this phone. Each plays a soft beep pattern every 5 seconds:
      one beep for chapter 1, two for chapter 2, three for chapter 3. Start, lock the phone, and listen.
      The chapter should change on its own.</p>
      <label>Chapter length
        <select id="len">
          <option value="60">1 minute</option>
          <option value="300" selected>5 minutes</option>
          <option value="600">10 minutes</option>
        </select>
      </label>
      <div class="row">
        <button id="prepare">Prepare chapters</button>
        <button id="play" disabled>Play</button>
        <button id="pause" disabled>Pause</button>
      </div>
      <p id="now" class="now">Not playing</p>
      <audio id="audio" preload="auto" playsinline></audio>
      <p class="muted">Then try: lock-screen previous and next, a phone call or Siri, headphones out and back in.</p>
    </section>

    <section>
      <h2>3. Results</h2>
      <div class="row">
        <button id="copy">Copy results</button>
        <button id="clear">Clear</button>
      </div>
      <pre id="log" aria-live="polite"></pre>
    </section>
  </main>`;

async function deviceInfo() {
  const dl = $('#device');
  const add = (k: string, v: string) => {
    const dt = document.createElement('dt');
    dt.textContent = k;
    const dd = document.createElement('dd');
    dd.textContent = v;
    dl.append(dt, dd);
  };
  const standalone = matchMedia('(display-mode: standalone)').matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;
  add('Opened from Home Screen', standalone ? 'yes' : 'no (Safari tab)');
  add('Storage kept', String(await navigator.storage?.persisted?.() ?? 'unknown'));
  const est = await navigator.storage?.estimate?.();
  if (est) add('Storage used / allowed', `${((est.usage ?? 0) / 1e6).toFixed(1)} MB / ${((est.quota ?? 0) / 1e9).toFixed(1)} GB`);
  add('Private file storage (OPFS)', 'getDirectory' in (navigator.storage ?? {}) ? 'yes' : 'no');
  add('WebGPU', 'gpu' in navigator ? 'yes' : 'no');
  add('Lock-screen controls (Media Session)', 'mediaSession' in navigator ? 'yes' : 'no');
  const enc = typeof AudioEncoder !== 'undefined';
  if (enc) {
    for (const [name, codec] of [['AAC encoder', 'mp4a.40.2'], ['Opus encoder', 'opus']] as const) {
      try {
        const r = await AudioEncoder.isConfigSupported({ codec, sampleRate: 24000, numberOfChannels: 1, bitrate: 48000 });
        add(name, r.supported ? 'yes' : 'no');
      } catch {
        add(name, 'no');
      }
    }
  } else add('Audio encoder (WebCodecs)', 'no');
  add('System Italian voices', String(speechSynthesis.getVoices().filter((v) => v.lang.startsWith('it')).length));
  add('Browser', navigator.userAgent);
}

const audio = $<HTMLAudioElement>('#audio');
let chapter = 0;
let currentUrl: string | null = null;

async function loadChapter(i: number, autoplay: boolean) {
  const file = await readFile(`chapter-${i + 1}.wav`);
  if (!file) {
    log(`Chapter ${i + 1} file missing`);
    return;
  }
  chapter = i;
  if (currentUrl) URL.revokeObjectURL(currentUrl);
  currentUrl = URL.createObjectURL(file);
  audio.src = currentUrl;
  if ('mediaSession' in navigator) {
    navigator.mediaSession.metadata = new MediaMetadata({
      title: `Test chapter ${i + 1}`,
      artist: 'Leggo proof',
      album: 'Milestone 0',
      artwork: [{ src: '../icons/icon-512.png', sizes: '512x512', type: 'image/png' }]
    });
  }
  $('#now').textContent = `Chapter ${i + 1} of ${CHAPTERS}`;
  if (autoplay) {
    try {
      await audio.play();
    } catch (e) {
      log(`Could not start chapter ${i + 1}: ${(e as Error).name}`);
    }
  }
}

$('#prepare').addEventListener('click', async () => {
  const seconds = Number($<HTMLSelectElement>('#len').value);
  $('#prepare').setAttribute('disabled', '');
  const t0 = performance.now();
  await clearDir();
  for (let i = 0; i < CHAPTERS; i++) {
    await writeFile(`chapter-${i + 1}.wav`, encodeWav(renderTestChapter(i + 1, seconds), 16000));
  }
  log(`Prepared ${CHAPTERS} chapters of ${seconds / 60} min in ${Math.round(performance.now() - t0)} ms`);
  $('#prepare').removeAttribute('disabled');
  $('#play').removeAttribute('disabled');
  $('#pause').removeAttribute('disabled');
  await loadChapter(0, false);
});
$('#play').addEventListener('click', () => void audio.play());
$('#pause').addEventListener('click', () => audio.pause());

audio.addEventListener('play', () => log(`Play (chapter ${chapter + 1})`));
audio.addEventListener('pause', () => log(`Pause (chapter ${chapter + 1}) at ${Math.round(audio.currentTime)} s`));
audio.addEventListener('ended', () => {
  log(`Chapter ${chapter + 1} ended; screen ${document.visibilityState === 'hidden' ? 'locked or hidden' : 'visible'}`);
  if (chapter + 1 < CHAPTERS) void loadChapter(chapter + 1, true).then(() => log(`Moved to chapter ${chapter + 1} on its own`));
  else log('All chapters finished');
});
audio.addEventListener('stalled', () => log('Audio stalled'));
audio.addEventListener('error', () => log(`Audio error ${audio.error?.code ?? ''}`));
document.addEventListener('visibilitychange', () => log(`Screen ${document.visibilityState === 'hidden' ? 'locked or app hidden' : 'visible again'}`));

if ('mediaSession' in navigator) {
  const ms = navigator.mediaSession;
  ms.setActionHandler('play', () => {
    log('Lock screen: play');
    void audio.play();
  });
  ms.setActionHandler('pause', () => {
    log('Lock screen: pause');
    audio.pause();
  });
  ms.setActionHandler('previoustrack', () => {
    log('Lock screen: previous');
    void loadChapter(Math.max(0, chapter - 1), true);
  });
  ms.setActionHandler('nexttrack', () => {
    log('Lock screen: next');
    void loadChapter(Math.min(CHAPTERS - 1, chapter + 1), true);
  });
}

$('#persist').addEventListener('click', async () => {
  const ok = await navigator.storage?.persist?.();
  log(`Storage kept: ${String(ok)}`);
});
$('#copy').addEventListener('click', async () => {
  const device = [...document.querySelectorAll('#device dt')].map((dt) => `${dt.textContent}: ${dt.nextElementSibling?.textContent ?? ''}`).join('\n');
  await navigator.clipboard.writeText(`${device}\n\n${$('#log').textContent ?? ''}`);
  log('Results copied');
});
$('#clear').addEventListener('click', () => {
  localStorage.removeItem(LOG_KEY);
  renderLog();
});

void (async () => {
  await deviceInfo();
  renderLog();
  if (await readFile('chapter-1.wav')) {
    $('#play').removeAttribute('disabled');
    $('#pause').removeAttribute('disabled');
    await loadChapter(0, false);
  }
})();
