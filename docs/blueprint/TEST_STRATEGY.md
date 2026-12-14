# Leggo: test strategy

Status: blueprint draft, 14 December 2026.

The things most likely to break are:

- **Audio:** listening with the screen locked.
- **Text segmentation:** where sentences and words split.
- **Data safety:** your data surviving upgrades.

Tests are weighted toward these three.

## 1. Layers

| Layer | Tool | What it covers | Runs |
|---|---|---|---|
| Unit | Vitest | Sentence splitting, tokenizer, clitics and elisions, normaliser (numbers, dates), FSRS wrapper, coverage maths, ID repair | Every commit |
| Property-based | fast-check | Segmentation never loses or duplicates characters; ID repair is stable under random edits; export→import round-trip is lossless | Every commit |
| Golden files | Vitest snapshots | 12 real files (EPUBs with odd structure, PDFs with columns and hyphenation, scanned pages) → expected chapters and sentences | Every commit |
| Component | Testing Library | Word sheet, sentence sheet, player controls, review card; keyboard and screen-reader roles | Every commit |
| End-to-end | Playwright, on WebKit and Chromium with iPhone and desktop viewports | J1 to J6 journeys (PRODUCT_VISION.md); offline mode (service worker); install manifest | Every pull request |
| Visual | Playwright screenshots | 3 themes × light/dark × English/Arabic interface; mixed right-to-left lines | Every pull request |
| Accessibility | axe-core in Playwright, plus a manual VoiceOver pass per milestone | Contrast, labels, focus order | Every pull request, and each gate |
| Performance | Playwright traces, Lighthouse CI, custom marks | Budgets in ARCHITECTURE.md §11 (startup, open book, long tasks, JavaScript size) | Every pull request; fails on regression above 10% |
| Workers and models | Vitest in a browser environment (Playwright component) | Voice worker produces audio of the expected length; translation worker returns within budget on a reference sentence set | Nightly |
| Migrations | Vitest with fixture databases from every past schema version | Upgrade without loss; snapshot before migrating | Every commit |

## 2. Real iPhone checks (cannot be automated)

These run on your iPhone at each gate, from a checklist file in the repository. Results are written down with iOS version, phone model and date.

1. **Locked listening.**
   - Install from Safari to the Home Screen.
   - Prepare 2 chapters.
   - Lock the phone and listen for 30 minutes.
   - Expected: no stall, and the chapter changes on its own.
2. **Interruptions.**
   - A phone call, Siri, an alarm, and unplugging headphones.
   - Expected: a clean pause, and resuming at the sentence start.
3. **Lock-screen and headphone buttons.** Play/pause, previous (Cosa?), next (sentence or Segna), and the AirPods double and triple press.
4. **Coming back from the background** after 1 hour. Expected: audio still works and the position is correct.
5. **Storage.**
   - `persist()` result.
   - Reopen after 10 days of not using the app.
   - Fill storage to the limit and check the warning.
6. **Offline.** In flight mode: open, read, look up a word, translate a sentence, play prepared audio.
7. **Voices.** Render speed, battery drain per rendered hour, and memory (no reloads from memory pressure).
8. **Reading feel.** Scrolling at 60 fps on a long chapter, tap accuracy on small words, sheets not covering the tapped line.
9. **Arabic interface.** Mirrored navigation, the Italian text direction kept, and correct punctuation placement.

## 3. Language quality checks

- **Segmentation corpus.** 500 hand-checked Italian sentences, including abbreviations (*Sig.*, *ecc.*, *p. es.*), dialogue with *«»* and dashes, ellipses, and numbers. Target: 99.5% sentence-boundary accuracy.
- **Lemmatizer corpus.** 2,000 tokens from the starter stories with gold lemmas. Target: 97% accuracy, with the correct lemma among the candidates 99.5% of the time.
- **Arabic glosses.** The top 3,000 lemmas are checked in batches of 250 by a fusha reader. The check records accept, fix or reject, and the fix rate is tracked.
- **Machine translation.** 200 starter-story sentences are rated by a human for adequacy (1–5) for Italian→English and Italian→Arabic. If the average is below 3.5, that direction is shown only on request, with a stronger warning.
- **Narration.** Studio audio is checked by transcribing it back automatically (word error rate below 5% per sentence) and by a listening pass on chapter 1. On-device voices are chosen by the bake-off (VOICE_STRATEGY.md §9).

## 4. Definition of done for a feature

- Acceptance criteria from ULTRAPLAN.md pass as automated tests where possible, and as checklist items otherwise.
- It works offline, in all three themes, and in both interface languages.
- No new accessibility violations, and performance budgets hold.
- The data it writes is included in export and survives a migration test.

## 5. Data safety

- Every schema change ships with a fixture from the previous version and an upgrade test.
- Backup and restore round-trip tests run on every commit with a large fixture (20 books, 5,000 items).
- A crash or failure during import never leaves a half-written book: imports are staged and committed in one transaction.

## 6. What is not tested

- **Pronunciation scoring**, because it does not exist (see the anti-roadmap).
- **Android Chrome** gets automated end-to-end runs and one manual pass in M9 only, since the iPhone comes first.
