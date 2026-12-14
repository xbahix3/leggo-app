# Leggo: data model

Status: blueprint draft, 14 December 2026. All data lives on the device.

- IndexedDB (via Dexie) holds structured data.
- OPFS (the browser's private file storage) holds blobs such as audio files.
- Every record has `createdAt` and `updatedAt` (ISO time) and a `schemaVersion` for migrations.

## 1. Identity and the sentence key

- `bookId`: a random UUID v4, fixed at import.
- `sentenceId`: `${bookId}:${chapter}:${block}:${sentence}` (zero-based), plus a `hash`. The hash is a cyrb53 hash (53-bit, base-36) of the normalised sentence text: small, dependency-free and stable across browsers. It is only used to re-anchor notes and cards after text changes, so it does not need to be cryptographic.
- When text is corrected, IDs are kept. When structure changes (for example a sentence is split), a repair pass maps old IDs to new ones by hash and neighbours, and writes a `RepairLog`. Notes, audio timings and cards follow that map.

## 2. Stores

### Content

| Store | Key | Fields | Indexes |
|---|---|---|---|
| `books` | `id` | title, author, language `it`, level (A1–C2, estimated or authored), source (`starter` / `import`), format (`epub` / `pdf` / `txt` / `paste` / `photo`), coverSpec, wordCount, chapterCount, collectionIds[], archived | title, level, source, updatedAt |
| `chapters` | `[bookId+idx]` | title, sentenceCount, wordCount, difficulty (0–1, per your vocabulary; recomputed) | bookId |
| `blocks` | `[bookId+chapter+idx]` | kind (`p` / `h` / `quote` / `verse` / `list`), sentenceIds[] | bookId+chapter |
| `sentences` | `id` | bookId, chapter, block, idx, text, hash, tokens: `[start, end, lemmaId?, flags][]`, speaker? | bookId+chapter, hash |
| `sourceFiles` | `bookId` | OPFS path to the original file, mime, size, sha256 | — |
| `importJobs` | `id` | bookId, stage, progress, warnings[] | status |

Tokens are stored compactly inside each sentence, not as separate rows. A chapter of 5,000 words therefore costs about 300 sentence rows.

### Language data (read-only packs, versioned)

| Store | Key | Fields |
|---|---|---|
| `lemmas` | `id` | lemma, pos, gender, frequencyRank, cefrGuess, etymology? (Ponte flags: `fromArabic`, `cognateEn`, `falseFriendEn`, `falseFriendAr`) |
| `forms` | `form` | candidates `[lemmaId, features]` (e.g. `{tense: 'pres', mood: 'subj', person: 3}`) |
| `glosses` | `[lemmaId+lang+senseIdx]` | text, lang (`en` / `ar`), source (`wiktionary` / `mt` / `checked` / `leggo`), sourceRef |
| `patterns` | `id` | name, detector (a rule over token features), explanation `{en, ar}`, examples[] |
| `packs` | `id` | name, version, size, licence, attribution, installedAt |

### Your activity

| Store | Key | Fields | Notes |
|---|---|---|---|
| `encounters` | auto | sentenceId, lemmaId?, kind (`seen` / `lookup` / `replay` / `slowReplay` / `mark` / `translate`), at, mode (`read` / `listen`) | Feeds the zero-tap deck and difficulty. Seen events are aggregated per chapter, not stored per word |
| `knowledge` | `lemmaId` | status (`new` / `learning` / `known` / `ignored`), firstSeenAt, lookups, lastSeenAt, knownSource (`review` / `marked` / `inferred`) | Drives coverage and the weather strip |
| `items` | `id` | type (`word` / `phrase` / `sentence`), lemmaId?, text, sentenceId (context), audioRef?, origin (`saved` / `auto` / `segna`), note?, deletedAt? | You only ever delete; items are never built by hand |
| `cards` | `id` | itemId, kind (`meaning` / `cloze` / `listen`), FSRS state (due, stability, difficulty, elapsedDays, scheduledDays, reps, lapses, state, lastReview) | One item can have several card kinds |
| `reviewLogs` | auto | cardId, rating, at, durationMs | Kept for FSRS optimisation and honest progress |
| `highlights` | `id` | sentenceId (start/end with char offsets), colour, createdAt | — |
| `notes` | `id` | anchor (sentenceId and offset), text | — |
| `bookmarks` | `id` | sentenceId, label? | — |
| `positions` | `[bookId+mode]` | sentenceId, offsetMs (listen), scrollRatio (read), at | Two per book, never merged automatically |
| `sessions` | auto | bookId, mode, startedAt, endedAt, sentencesCovered, lockedMs | Honest time stats |

### Audio

| Store | Key | Fields |
|---|---|---|
| `voices` | `id` | name, engine (`supertonic` / `pocket` / `tinyvoca` / `piper` / `studio`), language, tier (`device` / `studio`), size, licence, installed, rtfMeasured |
| `audioAssets` | `[bookId+chapter+voiceId]` | OPFS path, codec, bitrate, durationMs, bytes, status (`partial` / `ready`), renderedSentences |
| `timings` | `[bookId+chapter+voiceId]` | `[sentenceId, startMs, endMs][]` |
| `lexicon` | `[scope+term]` | scope (`global` or bookId), spoken form, stress hint |

### System

| Store | Key | Fields |
|---|---|---|
| `settings` | `key` | value. Examples: explanationLang, uiLang, theme, autoDark, readerFont, readerSize, defaultVoice, speed, nextButtonAction, cacheLimit |
| `snapshots` | `id` | at, OPFS path, sizes |
| `repairLogs` | auto | bookId, oldId, newId, method |

## 3. Derived values (computed, cached, never the source of truth)

- **Coverage per chapter:** the share of tokens whose lemma is `known` or `learning`. This drives the weather strip and Today's "next chapter is 91% familiar".
- **Due counts and the review queue:** computed from `cards.due`, with a weight for lemmas in the next 2 chapters you'll read.
- **Auto items (zero-tap deck):** a lemma looked up 2 or more times, a sentence slow-replayed, or a Segna mark creates an item with origin `auto`. You can delete it, and a delete is permanent for that lemma unless you save it again.

## 4. Export format (`.leggo`)

A zip containing:

- `manifest.json`: app version, schema version, date.
- `data/*.jsonl`: one file per user store; language packs are excluded.
- `originals/`: your imported files.
- `audio/`: optional.

Import validates the schema version and runs migrations. Restore is all or nothing, and it takes a snapshot first.

A secondary export produces Anki-compatible CSV for items and cards.

## 5. Migrations

- Each Dexie version has an upgrade function with a test (TEST_STRATEGY.md §5).
- There are no destructive migrations without a snapshot taken just before.
