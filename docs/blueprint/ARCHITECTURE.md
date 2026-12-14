# Leggo: architecture

Status: blueprint draft, 14 December 2026. Leggo is a web app first, explanations are offline only, and it has no backend.

## 1. Summary

Leggo is a local-first **progressive web app**: TypeScript, React and Vite.

- It is installed from Safari to the iPhone Home Screen, and it also runs in Chrome, Edge and Firefox on desktop and Android.
- Everything runs on the device. Heavy work (voices, translation, import, OCR, search) runs in Web Workers.
- Data lives in IndexedDB. Large files (audio, models, original books) live in the Origin Private File System (OPFS).
- The only network traffic is downloading the app itself, plus voice, dictionary and translation model files from the same host when you ask for them.

The core is written so that a native shell (Capacitor) can wrap it later without rewriting the reader or the screens (see section 12).

## 2. The iPhone constraint, and how the design answers it

| Fact (sources in VOICE_STRATEGY.md and the discovery doc) | Consequence | Design answer |
|---|---|---|
| A Home Screen web app keeps an `<audio>` element playing with the screen locked, with lock-screen controls (WebKit bug 198277, fixed in iOS 15.4) | Playing **files** in the background works | All locked listening plays prepared audio files through one `HTMLAudioElement` |
| iOS suspends a web app's JavaScript in the background | Voices cannot generate new audio while locked | **Prepare before you lock:** chapters are rendered to audio files while the app is open (automatically ahead of your position, or on request) |
| Web Audio can go silent after returning from the background in iOS 26 Home Screen apps (WebKit bug 291892, open) | Web Audio is unsafe for playback | Web Audio is used only for in-app previews; real playback never depends on it |
| The Media Session API supports play, pause, seek, and previous and next track; custom buttons are not possible | Headphone and lock-screen buttons are limited to those actions | "Previous" replays the last sentence slower (Cosa?). "Next" can be set to "Mark this sentence" (Segna). Both are tested in milestone 0 |
| WebGPU is available in Safari on iOS 26 (web.dev, Nov 2025) | On-device models can use the GPU | Voices and translation use WebGPU where available and WebAssembly otherwise |
| WebKit gives Home Screen web apps the same quota as Safari, and grants persistent storage by heuristics that favour Home Screen apps (WebKit storage policy, Aug 2023) | Storage can be evicted if not persistent | Leggo requests `navigator.storage.persist()` on first use, shows the result, and has backup to a file from day one |

## 3. Stack

| Layer | Choice | Why |
|---|---|---|
| Language | TypeScript (strict) | One language across the UI and workers |
| UI | React 19 + Vite | Mature, fast to build, good worker support. The reader's critical paths are hand-tuned and don't rely on heavy component libraries |
| Routing | TanStack Router (or React Router 7); decided at the M1 spike | Typed routes |
| State | Zustand for UI state; IndexedDB is the source of truth for data | Small, no boilerplate |
| Storage | IndexedDB via Dexie; OPFS for blobs | Dexie is reliable in Safari. SQLite compiled to WebAssembly was considered but adds Safari-specific risk with no gain at this scale |
| Offline | Service worker (Workbox) precaches the app shell; models are cached on demand | Opens offline after the first visit |
| Workers | Dedicated workers: `voice`, `translate`, `import`, `ocr`, `index` | Keeps the UI at 60 fps |
| Model runtime | ONNX Runtime Web (WebGPU with WebAssembly fallback) | Runs the voice models (VOICE_STRATEGY.md §2) and Opus-MT |
| Text segmentation | `Intl.Segmenter('it')` for sentences and words, plus an Italian abbreviation list and elision rules | Built into Safari; no dependency |
| Spaced repetition | `ts-fsrs` (FSRS-6) | Current best open scheduler. Licence to confirm in M1 |
| Search | MiniSearch in the `index` worker, persisted per book | Fast full-text search on the device |
| EPUB | Custom unzip (fflate) + XHTML parse into the document model | Full control of sentence IDs |
| PDF | pdf.js text layer, with OCR fallback for scanned pages | Apache-2.0 |
| OCR | Tesseract.js with Italian trained data, in a worker | Apache-2.0, offline |
| Testing | Vitest, Testing Library, Playwright (WebKit + Chromium), axe-core | See TEST_STRATEGY.md |
| Hosting | Any free static host with HTTPS and custom headers (e.g. Cloudflare Pages) | Needed to install on the iPhone. **Choosing and publishing a host waits for your yes** |

## 4. Module map

```
app/            shell, routes, themes, first-use, settings
features/
  library/      shelves, book detail, import preview
  reader/       page renderer, word sheet, sentence sheet, highlights, notes
  player/       audio element controller, media session, sleep timer, mini-player
  words/        saved items, review, Frasario, progress
  today/        daily plan, honest insights
  voice-studio/ audition, downloads, defaults
core/
  doc/          document model, segmentation, stable IDs, tokenizer, lemmatizer
  lang/         dictionary lookup, morphology, grammar patterns, Ponte data
  audio/        render queue, encoder, timing maps, chapter files
  memory/       encounters, FSRS scheduling, card builder
  store/        Dexie schema, OPFS, migrations, snapshots, export/import
workers/        voice.worker, translate.worker, import.worker, ocr.worker, index.worker
content/        starter library sources and build scripts (run on the developer's machine)
```

## 5. Reading architecture

**Document model.** Every book becomes chapters, then blocks, then sentences, then tokens. The full schema is in DATA_MODEL.md.

- Each sentence ID is `bookId:chapterIdx:blockIdx:sentenceIdx`, plus a content hash for repair.
- Edits keep IDs. When the text changes, a repair pass re-anchors notes and audio by hash and position.

**Rendering.**

- Chapters render as semantic HTML with sentence `<span>`s.
- Tokens are not wrapped one by one. A tap is resolved through `caretPositionFromPoint`/`caretRangeFromPoint` and mapped to a token offset, so a 10,000-word chapter stays light.
- Modes: scrolling (default) and paged (CSS columns). Hyphenation is `hyphens: auto` with `lang="it"`.

**Interaction.**

- A tap on a word opens the word sheet.
- A long press on a sentence opens the sentence sheet.
- A drag makes a highlight.
- Double-tapping a sentence plays it.
- The sheets are bottom sheets that never cover the tapped line. The page scrolls the line above the sheet.

**Arabic.**

- Explanation blocks use `dir="rtl" lang="ar"` with Noto Naskh Arabic.
- Mixed lines (an Italian word inside an Arabic gloss) use `<bdi>`.
- Visual tests cover mixed-direction layouts.

**Positions.** Reading and listening positions are stored separately, per book, at sentence level. See section 6, Handoff.

## 6. Audio architecture

**Two playback paths.**

1. **Prepared (the default for listening).**
   - Each chapter is rendered once per voice into one compressed audio file plus a timing map (sentence ID, start ms, end ms).
   - A single `HTMLAudioElement` plays it, so it continues with the screen locked.
   - The Media Session API supplies metadata, artwork and handlers.
2. **Instant (in the app, while preparing).**
   - When you tap Listen on a chapter that isn't prepared yet, sentences are generated a few ahead and played as short clips.
   - The UI says "Preparing for locked listening: 40%".
   - It switches to the prepared file at the next sentence boundary once that file is ready.

**Render queue (voice worker).**

- The text is normalised first (numbers, dates, abbreviations, roman numerals) and the pronunciation lexicon is applied.
- The voice model produces PCM per sentence, with a pause by punctuation (comma 180 ms, full stop 380 ms, paragraph 700 ms; tuned in M4).
- The encoder writes AAC (WebCodecs `AudioEncoder` where Safari supports it) or MP3 (a WebAssembly encoder) into an OPFS file. The encoder choice and its licence are settled in M0.
- The timing map is written to IndexedDB.
- Priority: the current chapter, then the next two chapters, then the rest on request.
- Rendering pauses while the app is backgrounded and resumes when it is opened again.
- Storage estimate: about 22 MB per hour at 48 kbps mono.

**Controls.**

- Play and pause.
- ±10 s seek.
- Previous: Cosa?, which replays the last sentence at 0.8× and then continues.
- Next: next sentence by default, or Segna (mark the sentence) in settings.
- Speed from 0.6× to 1.5×, with pitch preserved by `preservesPitch`.
- Sleep timer, including "end of chapter".
- Chapter list.

**Handoff.**

- Positions are stored as `{mode, sentenceId, offsetMs, at}`.
- When you open the reader after listening (or the reverse), a quiet banner offers "Continue at the sentence you were listening to". Positions are never overwritten automatically.

**Interruptions.**

- On a pause event that you didn't trigger (a call or Siri), Leggo records the position.
- When you play again, it rewinds 2 seconds to the sentence start.
- Route changes (headphones unplugged) pause, which the browser does by default, and are handled the same way.

## 7. Voice strategy (summary)

The details and sources are in VOICE_STRATEGY.md.

- Voices run in the browser through ONNX Runtime Web.
- The main-voice candidates are Canora Italian, Pocket TTS (Italian) and Supertonic 3; the light-voice candidates are Teacher in the Loop, tiny-voca-it and Piper paola. A listening test on your iPhone in M0 picks the default and the fallback.
- Starter books get studio narration rendered once with larger open models, on your own computer or a free cloud notebook. There is no paid service.

## 8. Explanations without AI services

Each answer carries a provenance label.

| Need | Source | Provenance label |
|---|---|---|
| Word meaning (English) | Italian Wiktionary data via kaikki.org (wiktextract), compiled into a compact per-lemma file | Dictionary (Wiktionary, CC BY-SA) |
| Word meaning (Arabic, fusha) | For the 3,000 most frequent lemmas: Arabic glosses machine-translated at build time, then checked and corrected. For the rest: Opus-MT on the device | Checked or Machine translation |
| Form → lemma and grammar | Wiktionary inflection tables, plus rules for clitics (*dammelo* = *da* + *mi* + *lo*) and elision (*dell'*, *l'*) | Rule |
| Sentence translation | Opus-MT models (Apache-2.0) run on the device: Italian → English and Italian → Arabic; quality is checked in M8 | Machine translation |
| Sentence structure (Spiega) | Pattern library: about 150 hand-written grammar patterns (congiuntivo, passato remoto, *ci*/*ne*, reflexives…) in English and fusha, matched against morphology | Leggo note |
| Starter library | Hand-written translations and notes per story | Leggo note |
| Simplify (Semplifica) | Starter stories only, written at two levels | Leggo note |

Free-form questions to a model ("Chiedi") are **not** in this plan, because there is no AI service. A small language model running on the device is a research spike in M8, and it ships only if it works offline and runs well on your iPhone.

## 9. Offline strategy

- The app shell is precached. After the first visit Leggo opens in flight mode.
- Downloads are explicit, with sizes shown (voices, translation models, dictionary packs) and each one can be removed.
- `navigator.storage.persist()` is requested and its status is shown in Settings.
- Backup: one `.leggo` file (zip with JSON plus your imported originals; audio is optional because it can be regenerated). An automatic local snapshot is kept every 7 days, with the last 3 retained. There is a reminder to export a backup monthly.
- No feature needs the network once its data is downloaded.

## 10. Privacy

- There is no account, analytics, crash reporting or third-party script.
- Model files are served from Leggo's own host, so nothing calls a third party at runtime.
- Imported books, notes and audio never leave the device. The export file is the only way data leaves, and only when you trigger it.
- Settings has a page listing every data source and licence.

## 11. Performance targets (measured on your iPhone in M0 and M9)

| Moment | Target |
|---|---|
| Cold start to last sentence on screen | < 1.5 s |
| Open a book from the Library | < 1.0 s |
| Word sheet after a tap | < 100 ms (dictionary); < 800 ms with machine-translated Arabic |
| Sentence translation on the device | < 1.5 s per sentence on WebGPU |
| Scrolling | 60 fps, with no long tasks over 50 ms |
| Instant listen: first audio | < 1.5 s |
| Chapter rendering speed | ≥ 3× real time with the chosen voice (to verify in M0) |
| Initial JavaScript | < 250 KB gzip; models and workers load lazily |
| Import of a 300-page EPUB | Readable < 10 s |

## 12. Path to the iPhone app (later, separate decision)

The same core can be wrapped with Capacitor, replacing two adapters:

1. **`AudioAdapter`:** native playback, live generation while locked, custom lock-screen actions.
2. **`StorageAdapter`:** SQLite / app files.

The reader, screens and workers stay. This path needs the Apple Developer Program ($99 a year) and a Mac or a cloud build service, which is why it waits for you.

## 13. Technical risks

| Risk | Likelihood | Mitigation | Decided by |
|---|---|---|---|
| The chosen voice renders slower than real time on your iPhone in Safari | Medium | Pick a smaller model (tiny-voca-it renders 22× real time on one CPU thread per its authors); render overnight while charging with the app open | M0 test |
| Safari stops a chapter change in the background (`ended` → next `src`) | Medium | Render a "listening session" file that spans several chapters | M0 test |
| Media Session previous/next handlers don't run while locked | Medium | Fall back to standard skip; keep Cosa? and Segna as in-app buttons | M0 test |
| Storage eviction | Low with persist granted | Backup file, snapshots, warning when persistence isn't granted | M0, M1 |
| Arabic machine translation is poor for literary text | High | Arabic glosses for frequent words are checked; MT is labelled; the starter library has hand-written Arabic | M8 |
| Licence surprises (Supertonic's OpenRAIL terms, Pocket TTS's licence on Kyutai's own card, eSpeak GPL in phonemizers) | Medium | Read every licence before shipping a model; keep GPL components as separate unmodified files, or avoid them | M0, M4 |
| WebGPU differences across devices | Medium | WebAssembly fallback, and per-device benchmark on first download | M4 |
| Scope (everything through M9) | High | Gates per milestone; anything that misses a gate moves to Later instead of stretching the milestone | Every gate |
