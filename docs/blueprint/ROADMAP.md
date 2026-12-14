# Leggo: roadmap

Status: blueprint draft, 14 December 2026. The plan is web first, offline only, and everything through milestone 9.

Each milestone ends with a **gate** that I check, partly on your iPhone. A feature that misses its gate moves to Later, so the milestone doesn't stretch. Feature IDs refer to ULTRAPLAN.md.

## M0: Proof on your iPhone

The riskiest assumptions get tested before anything else is built.

- A throwaway test page served over HTTPS. **Where it is hosted waits for your yes.** I'd suggest a free static host such as Cloudflare Pages.
- Locked listening of prepared chapter files.
- Chapter change in the background.
- Media Session previous and next.
- Interruptions.
- `persist()`.
- **Voice bake-off:** Canora Italian, Pocket TTS (Italian), Supertonic 3, Teacher in the Loop, tiny-voca-it and Piper paola, rendered in Safari. Measure speed, size and battery, then you listen blind.
- Encoder check: AAC through WebCodecs, or an MP3 encoder and its licence.

**Gate:**

- 30 minutes of locked listening with the chapter changing on its own.
- A voice picked by your listening.
- A render speed of at least 1.5× real time on your phone.

If the gate fails, I come back to you with options. I won't build on a broken assumption.

## M1: Foundation

- Repository on a new branch (PR 1 stays open as reference).
- Vite, React and TypeScript, with strict linting.
- Service worker, Dexie schema and OPFS, plus migrations and snapshots.
- The three themes as token sets (Carta, Piazza, Notturno) and the core components.
- App shell: Today, Library and Words, with the mini-player slot.
- Settings: explanation and interface language (English or fusha), and theme.
- First-use flow (J1).
- Document model, segmentation and stable IDs.
- Content build pipeline for the starter library.
- Starter library v1: 8 original graded stories (A1 to B1) written for Leggo, each with English and fusha notes; plus 2 public-domain classics (Collodi's *Pinocchio*, and one late-19th-century short story collection), each edition checked.

**Gate:**

- Installs from Safari.
- Opens offline.
- The first-use flow reaches a tapped word in under 60 seconds.
- Backup and restore round-trip.

## M2: The reader

- Page renderer (scrolling and paged) and typography settings.
- Word sheet with dictionary pack v1: Wiktionary EN glosses, and checked fusha glosses for the top 1,000 lemmas.
- Lemmatizer with clitics and elisions.
- Sentence sheet (translation for starter stories; structure stub).
- Highlights, notes, bookmarks and search in a book.
- Reading position restore.
- Arabic interface with full right-to-left support (F-RD-01 to F-RD-06).

**Gate:**

- Open a book and resume in under 1 second on your iPhone.
- Word sheet in under 100 ms.
- Segmentation and lemmatizer accuracy targets met.

## M3: The player

- Prepared chapter files and timing maps.
- Instant mode.
- Full-screen player and mini-player.
- Media Session (artwork, metadata, handlers).
- Speed control and sleep timer.
- Separate reading and listening positions, with handoff.
- Cosa? (F-LS-04) and Segna (F-LS-05).
- Read-along highlighting.
- "Ready for locked listening" status (F-LS-01 to F-LS-08).

**Gate:** the real-iPhone checklist items 1 to 4 (TEST_STRATEGY.md §2) pass.

## M4: Voices

- Voice Studio (F-VO-01).
- The chosen on-device voice or voices, with a WebGPU/WebAssembly benchmark on first download.
- Normaliser and pronunciation lexicon.
- Render queue priorities.
- Cache management.
- Studio narration for the starter library (F-VO-03), rendered for free on your computer or a free cloud notebook, with automatic word-error-rate checks.
- Arabic gloss audio, if Supertonic passes a fusha listening check.

**Gate:**

- Every starter book has studio narration that has passed the checks.
- An imported chapter is ready for locked listening within the time shown to you.

## M5: Words and memory

- Encounters and knowledge tracking.
- Zero-tap deck (F-ME-01).
- FSRS review with cards from your own sentences, weighted to the next chapter (F-ME-02).
- Cloze and listening cards.
- Dictation (type what you hear).
- Shadowing: record yourself and compare by ear, with no score.
- Anki-compatible export.

**Gate:**

- A 5-minute review session works offline.
- Coverage numbers match a hand-computed sample.

## M6: Import

- EPUB, text-based PDF (pdf.js), TXT and paste.
- Photos and scans with on-device OCR (Tesseract.js, Italian).
- Import preview: chapters, split fixes, title and cover.
- Correction against the original.
- Library organisation: collections, search, archive.
- Storage view (F-IM-01 to F-IM-05).

**Gate:** all golden files pass, and a 300-page EPUB is readable in under 10 seconds.

## M7: Today, progress and differentiators

- Adaptive Today (F-TD-01).
- Honest insights, with no streaks.
- Difficulty weather strip (F-DF-01).
- Nebbia fog listening (F-DF-02).
- Ponte, the Arabic and English bridge (F-DF-03).
- Frasario (F-DF-04).
- Rileggi (F-DF-05).
- Ascolta, leggi, riascolta (F-DF-06).

**Gate:** each feature's acceptance criteria pass, and Today loads in under 300 ms.

## M8: Offline explanations, deepened

- Opus-MT on the device, Italian→English and Italian→Arabic, with quality gates (F-EX-02).
- Grammar pattern library: about 150 patterns in English and fusha (F-EX-01).
- Grammar lens (F-EX-03).
- Checked fusha glosses extended to the top 3,000 lemmas.
- Simplified versions of the starter stories.
- **Research spike:** a small language model on the device through WebGPU, for "Chiedi" questions. It ships only if it runs offline on your iPhone within the budgets. Otherwise it is written up and parked.

**Gate:** the machine-translation adequacy ratings meet the thresholds, or that direction is shown on request only.

## M9: Polish and release

- Accessibility audit, with fixes, in all themes and both interface languages.
- Performance pass against all budgets.
- Upgrade and backup tests across versions.
- Android Chrome and desktop pass.
- Install guide.
- Data sources and licences page.
- Final real-iPhone checklist.
- Release tag. **Publishing to a public address waits for your yes.**

**Gate:** every item in TEST_STRATEGY.md §2 passes on your iPhone.

## Later (not in this plan)

- **iPhone app through a native shell (Capacitor).** It brings live narration while the phone is locked, custom lock-screen actions and widgets (Una frase). It needs the Apple Developer Program at $99 a year, so it waits for your decision.
- **Sincro:** bring your own audiobook and align it to the text (needs offline speech recognition; heavy in a browser).
- **Leggo Lens** for signs and menus in real life (the camera works in the web app, but the flow needs care).
- **Diglot ramp** for absolute beginners.
- **Exam map** (CILS, CELI, PLIDA).
- **Cross-device sync**, optional and end-to-end encrypted.
- More formats: DOCX, HTML articles, subtitles.

## Anti-roadmap (deliberately never, or not without a new decision)

- No accounts, servers, analytics or telemetry.
- No paid APIs or paid voices (your answer); no hosted AI.
- No streaks, badges, leaderboards, points or guilt notifications.
- No social features, sharing feeds or public profiles.
- No ebook store and no pirated content. Classics come only from editions checked to be public domain.
- No chatbot persona. Explanations are precise actions with source labels.
- No pronunciation scores without a validated model.
- No cloning of a real person's voice without written consent.
- No dialect Arabic. Arabic is fusha only.
- No Character Mode and no multi-voice dialogue in this plan, because reliable dialogue attribution isn't available.
- No silent uploads of any kind.
