# Leggo: ultraplan

Status: blueprint draft, 14 December 2026. This is the master plan: the executive summary, the feature matrix and feature cards. The other seven files hold the detail:

- PRODUCT_VISION.md
- ARCHITECTURE.md
- DESIGN_SYSTEM.md
- ROADMAP.md
- VOICE_STRATEGY.md
- DATA_MODEL.md
- TEST_STRATEGY.md

## Executive summary

- **What:** Leggo is a calm Italian reader and audiobook player that explains any sentence on request and remembers what you met. Everything is built on stable sentence IDs.
- **For whom:** adults from A1 to B1, with explanations in English or Arabic (fusha) treated equally.
- **How:**
  - An installable web app for the iPhone (free, no Apple fee) that also runs on desktop and Android.
  - Everything runs on the device, with no servers, accounts or paid services.
  - Explanations come from dictionaries, grammar notes written for Leggo, and translation models that run on the phone. Every answer is labelled with its source.
- **Listening:** web apps can't generate speech while the iPhone is locked, so Leggo prepares chapters as audio files while it is open. Those files then play with the screen locked and respond to lock-screen and headphone controls.
  - The on-device voices come from Hugging Face: Canora Italian, Pocket TTS Italian and Supertonic 3 for the main voice, and Teacher in the Loop, tiny-voca-it and Piper paola for the light voice. A blind listening test on your iPhone picks them.
  - The starter books get studio narration made once with larger open models at no cost.
- **Look:** three switchable themes, Carta (default), Piazza and Notturno, on one component set.
- **Plan:** milestones 0 to 9, each with a gate. M0 proves locked listening and the voices on your iPhone before anything else is built.
- **Biggest risks:**
  - Voice speed in Safari.
  - Chapter changes while the phone is locked.
  - Arabic machine-translation quality.
  - Scope.

  Each has a test and a fallback (ARCHITECTURE.md §13).
- **Needs your yes later:**
  - Where the web app is hosted (a free static host).
  - Publishing it at M9.
  - The iPhone app ($99 a year), which is not in this plan.

## Decisions taken from your answers

- **Web first.** Locked listening uses prepared files. Custom lock-screen buttons are limited to previous and next.
- **Offline only.** "Chiedi" (free questions) is out except as an M8 research spike with a small on-device model. Spiega, Traduci and Semplifica are built from offline sources.
- **Voices delegated to me.** Free open models only, picked by a listening test, never by assumption.
- **A1 to B1 adults, English and Arabic equal, Arabic always fusha.** Arabic glosses for the top 3,000 lemmas are checked by a person.
- **All three looks.** They are themes, not separate designs.
- **PR 1.** It stays open as reference, and the rebuild is on a new branch.
- **Full scope.** Ten milestones, each with a gate.

## Master feature matrix (prioritised)

Priority: P0 means the experience fails without it; P1 means the release is weaker without it; P2 means a strong addition; P3 means a spike. Complexity runs from S to XL.

| ID | Feature | Priority | Milestone | Complexity |
|---|---|---|---|---|
| F-FD-01 | First-use flow | P0 | M1 | S |
| F-FD-02 | Three themes on one component set | P0 | M1 | M |
| F-FD-03 | Backup, restore and snapshots | P0 | M1 | M |
| F-FD-04 | Starter library (8 original stories + 2 classics) | P0 | M1 | L |
| F-RD-01 | Immersive reader | P0 | M2 | L |
| F-RD-02 | Word sheet | P0 | M2 | L |
| F-RD-03 | Sentence sheet | P0 | M2 | M |
| F-RD-04 | Highlights, notes, bookmarks | P1 | M2 | M |
| F-RD-05 | Arabic interface and glosses (fusha) | P0 | M2 | M |
| F-RD-06 | Position restore and in-book search | P0 | M2 | S |
| F-LS-01 | Prepared chapter audio (locked listening) | P0 | M3 | XL |
| F-LS-02 | Instant listen | P0 | M3 | M |
| F-LS-03 | Full-screen player and mini-player | P0 | M3 | M |
| F-LS-04 | Cosa? smart rewind | P0 | M3 | S |
| F-LS-05 | Segna capture from headphones | P1 | M3 | S |
| F-LS-06 | Two positions and handoff | P0 | M3 | M |
| F-LS-07 | Read-along highlighting | P0 | M3 | M |
| F-LS-08 | Speed and sleep timer | P1 | M3 | S |
| F-VO-01 | Voice Studio | P1 | M4 | M |
| F-VO-02 | On-device voice engine and lexicon | P0 | M4 | XL |
| F-VO-03 | Studio narration for the starter library | P0 | M4 | L |
| F-ME-01 | Zero-tap deck | P0 | M5 | M |
| F-ME-02 | Review from your own sentences (FSRS) | P0 | M5 | M |
| F-ME-03 | Dictation and shadowing (no score) | P2 | M5 | M |
| F-ME-04 | Anki-compatible export | P2 | M5 | S |
| F-IM-01 | EPUB import | P0 | M6 | L |
| F-IM-02 | PDF, TXT and paste import | P1 | M6 | M |
| F-IM-03 | Photo and scan import (on-device OCR) | P1 | M6 | M |
| F-IM-04 | Import preview and correction | P1 | M6 | M |
| F-IM-05 | Library organisation and storage view | P1 | M6 | M |
| F-TD-01 | Adaptive Today | P0 | M7 | M |
| F-TD-02 | Honest insights | P1 | M7 | S |
| F-DF-01 | Difficulty weather strip | P1 | M7 | M |
| F-DF-02 | Nebbia fog listening | P1 | M7 | M |
| F-DF-03 | Ponte, the Arabic and English bridge | P1 | M7 | M |
| F-DF-04 | Frasario | P2 | M7 | M |
| F-DF-05 | Rileggi | P2 | M7 | S |
| F-DF-06 | Ascolta, leggi, riascolta | P2 | M7 | S |
| F-EX-01 | Spiega: grammar pattern library | P0 | M8 (stub in M2) | L |
| F-EX-02 | On-device sentence translation | P1 | M8 | L |
| F-EX-03 | Grammar lens | P2 | M8 | M |
| F-EX-04 | Small on-device language model for Chiedi (spike) | P3 | M8 | L |

## Feature cards

Each card gives: problem, solution, flow, technical approach, data, dependencies, edge cases, impact, complexity, acceptance criteria and success metric.

### F-FD-01 First-use flow
- **Problem:** learners quit before they meet a good sentence.
- **Solution:** three screens and no sign-up:
  1. Explanation language (English or العربية).
  2. Level, either self-picked or "not sure" (a 10-word check).
  3. A starter story, which opens on its first sentence with a hint to tap a word.
- **Flow:** install, open, two choices, the story, tap "casa", the word sheet.
- **Technical:** settings written to Dexie; level maps to a starter shelf; `persist()` is requested after the first word lookup.
- **Data:** `settings`, `books` (starter).
- **Dependencies:** F-FD-04, F-RD-02.
- **Edge cases:** private browsing (storage refused) shows a warning; Arabic choice flips the interface to right-to-left immediately.
- **Impact:** high. **Complexity:** S.
- **Acceptance:** tapped word within 60 s; works offline after install.
- **Metric:** share of first sessions that reach a second chapter.

### F-FD-02 Three themes
- **Problem:** you want all three looks.
- **Solution:** Carta, Piazza and Notturno as token sets, plus an automatic dark theme.
- **Flow:** Settings › Look › pick a theme (with a live preview of a page and the player).
- **Technical:** CSS custom properties per theme on `:root[data-theme]`; fonts are self-hosted and lazy-loaded per theme.
- **Data:** `settings.theme`, `settings.autoDark`.
- **Dependencies:** none.
- **Edge cases:** cover-derived colours keep contrast; a theme switch keeps the reading position.
- **Impact:** medium. **Complexity:** M.
- **Acceptance:** every screen passes AA in each theme; the switch takes under 100 ms with no layout jump.
- **Metric:** visual snapshot suite green.

### F-FD-03 Backup, restore and snapshots
- **Problem:** browser storage can be evicted, and your notes and history matter.
- **Solution:** a `.leggo` export, automatic weekly local snapshots, and a restore with preview.
- **Flow:** Settings › Your data › Export, or Restore, then pick a file, preview the counts, confirm.
- **Technical:** zip in a worker; JSONL per store; schema version; migrations on import.
- **Data:** all user stores and `sourceFiles`.
- **Dependencies:** DATA_MODEL.md.
- **Edge cases:** a huge library (stream the zip), an older version file, cancelling mid-way.
- **Impact:** high (trust). **Complexity:** M.
- **Acceptance:** the round-trip is lossless in tests; restore takes a snapshot first.
- **Metric:** zero data-loss reports.

### F-FD-04 Starter library
- **Problem:** a learner needs good, level-appropriate books from minute one.
- **Solution:** 8 original graded stories (A1 to B1) written for Leggo, each with fusha and English notes, studio narration and simplified versions; plus 2 public-domain classics, with each edition checked.
- **Flow:** Library › Starter shelf by level.
- **Technical:** a content pipeline in the repository (Markdown source, then the document model and packs). Notes are written by me and reviewed.
- **Data:** `books`, `sentences`, `glosses` (source `leggo`), audio.
- **Dependencies:** F-VO-03.
- **Edge cases:** classic editions with modern editorial notes under copyright are not used.
- **Impact:** high. **Complexity:** L.
- **Acceptance:** each story has a level estimate, notes in both languages, and narration that passes the checks.
- **Metric:** completion rate of the first story.

### F-RD-01 Immersive reader
- **Problem:** learning apps feel like dashboards, not books.
- **Solution:** a full-screen page with good typography, scrolling or paged mode, and minimal chrome that hides while reading.
- **Flow:** open a book, the page appears, chrome hides on scroll, a tap on an empty area shows it again.
- **Technical:** semantic HTML per chapter with sentence spans; tap mapped to tokens with `caretPositionFromPoint`/`caretRangeFromPoint`; virtualised chapters; `hyphens:auto`.
- **Data:** `chapters`, `blocks`, `sentences`, `positions`.
- **Dependencies:** document model.
- **Edge cases:** very long paragraphs, verse, dialogue dashes, images in EPUBs.
- **Impact:** very high. **Complexity:** L.
- **Acceptance:** resume in under 1 s; 60 fps scrolling; tap accuracy of at least 98% on a word-target test page.
- **Metric:** reading minutes per session.

### F-RD-02 Word sheet
- **Problem:** looking words up breaks the flow.
- **Solution:** a tap opens a sheet with the lemma, gender and part of speech, the meaning in English or fusha, the form explained ("3rd person, imperfect"), the phrase in context, audio, and Save.
- **Flow:** tap "serranda" and the sheet rises: *la serranda*, noun, f., "roll-down shutter"; Arabic marked Checked or Machine translation; context "alzava la serranda"; Listen, Explain, Save.
- **Technical:** forms → lemma candidates (pick by part-of-speech context heuristics, with alternatives shown); glosses from the pack; Opus-MT fallback for Arabic in a worker; audio via the voice worker or a cached clip.
- **Data:** `forms`, `lemmas`, `glosses`, `encounters`, `knowledge`.
- **Dependencies:** dictionary pack, lemmatizer.
- **Edge cases:** clitic clusters (*glielo*), elisions, proper nouns, words missing from the dictionary (offer sentence translation), multiword expressions (*fare a meno*).
- **Impact:** very high. **Complexity:** L.
- **Acceptance:** under 100 ms from the dictionary; the source label is always shown; the correct lemma is first in 97% of a test set.
- **Metric:** lookups that end in "understood" (no second tap) over 80%.

### F-RD-03 Sentence sheet
- **Problem:** some sentences are hard because of grammar, not vocabulary.
- **Solution:** a long press opens translation, structure (Spiega patterns), audio at 0.8× and 1×, Save, and Note.
- **Flow:** long-press a sentence; the sheet shows the translation, then "Imperfetto: ongoing past action" with the matching words tinted.
- **Technical:** starter stories use authored translations; imports use Opus-MT in a worker; patterns come from F-EX-01.
- **Data:** `sentences`, `patterns`, `items`.
- **Dependencies:** F-EX-01, F-EX-02.
- **Edge cases:** very long sentences (translate by clause), quotes across sentences.
- **Impact:** high. **Complexity:** M.
- **Acceptance:** translation shows its source label; there is a usable result within 1.5 s.
- **Metric:** sentences replayed or saved after opening.

### F-RD-05 Arabic interface and glosses
- **Problem:** Arabic speakers are explained to in English.
- **Solution:** a full fusha interface and glosses, with correct right-to-left and mixed-direction layout.
- **Flow:** choose العربية; navigation mirrors; Italian stays left to right; glosses are in fusha with source labels.
- **Technical:** `dir`/`lang` attributes, `<bdi>`, logical CSS properties, Noto Naskh Arabic, and a separate fusha string catalogue reviewed by a fusha reader.
- **Data:** `settings.uiLang`, `glosses(ar)`.
- **Dependencies:** F-RD-02.
- **Edge cases:** punctuation placement, numbers (Western or Arabic-Indic digits as a setting), Italian inside Arabic sentences.
- **Impact:** high (differentiator). **Complexity:** M.
- **Acceptance:** visual snapshots correct; no dialect wording (style-guide check); top 1,000 glosses checked by M2 and top 3,000 by M8.
- **Metric:** Arabic-interface sessions reach the same lookup rate as English.

### F-LS-01 Prepared chapter audio
- **Problem:** a web app cannot generate speech while the iPhone is locked.
- **Solution:** render chapters ahead into audio files with timing maps, played by one audio element that keeps going when locked.
- **Flow:** tap Listen; Leggo shows "Preparing chapter 3: 40%" and plays the sentences it has already generated; when the file is ready, the lock screen keeps playing; Today shows "Ready for locked listening: chapters 3 to 5".
- **Technical:** voice worker, then PCM, then pauses, then the encoder, then OPFS; timing maps in IndexedDB; priority queue; pause and resume with app visibility.
- **Data:** `audioAssets`, `timings`, `voices`.
- **Dependencies:** F-VO-02, M0 results.
- **Edge cases:** storage full, model download interrupted, a chapter edited after rendering (invalidate by sentence hash), a background chapter change failing (use multi-chapter session files).
- **Impact:** critical. **Complexity:** XL.
- **Acceptance:** 30 minutes locked with an automatic chapter change on your iPhone; the render-time estimate is accurate within 20%.
- **Metric:** locked-listening minutes per week.

### F-LS-04 Cosa? smart rewind
- **Problem:** in audio, a missed sentence is gone.
- **Solution:** the previous button (lock screen, headphones, app) replays the last sentence at 0.8×, then continues at normal speed.
- **Flow:** press previous on the AirPods; the sentence repeats slower and playback resumes.
- **Technical:** a Media Session `previoustrack` handler seeks to the sentence start from the timing map and sets `playbackRate` 0.8 until the sentence ends. The in-app button is always available.
- **Data:** `timings`, `encounters(slowReplay)`.
- **Dependencies:** F-LS-01.
- **Edge cases:** pressed twice (go one more sentence back), the handler not running while locked (M0 decides; falls back to −10 s).
- **Impact:** high. **Complexity:** S.
- **Acceptance:** it works from the lock screen on your iPhone in M3.
- **Metric:** slow-replays per listening hour, falling over time.

### F-LS-05 Segna
- **Problem:** you hear a phrase you want to keep while walking.
- **Solution:** "next" (if set in Settings) or the in-app Mark button saves the current sentence to the "Saved while listening" inbox.
- **Flow:** press next twice on the headphones; you hear a soft chime; later, Words shows the sentence with audio and translation.
- **Technical:** a Media Session `nexttrack` handler (opt-in) creates an item with origin `segna`; the chime is a short clip mixed into the stream at render time, or played in the app.
- **Data:** `items`, `encounters(mark)`.
- **Dependencies:** F-LS-01.
- **Edge cases:** an accidental press (undo in the inbox); the handler not running while locked (fall back to the in-app button only).
- **Impact:** high. **Complexity:** S.
- **Acceptance:** a mark from the lock screen arrives in the inbox with the correct sentence.
- **Metric:** marks per listening hour that end up reviewed.

### F-LS-06 Two positions and handoff
- **Problem:** sync in other apps silently overwrites your place.
- **Solution:** keep separate reading and listening positions, and offer a handoff at the sentence level.
- **Flow:** open the book after a walk; a banner says "You listened up to 'Sotto casa il fornaio…'. Continue there?" with the options Continue there or Stay here.
- **Technical:** `positions[bookId+mode]`; compare timestamps; no automatic write.
- **Data:** `positions`.
- **Dependencies:** F-RD-01, F-LS-03.
- **Edge cases:** both positions moved since the last open, a book re-imported (ID repair).
- **Impact:** high. **Complexity:** M.
- **Acceptance:** never loses either position in the end-to-end tests.
- **Metric:** handoffs accepted.

### F-LS-07 Read-along highlighting
- **Problem:** learners need to see what they hear.
- **Solution:** while audio plays, the current sentence is highlighted in the reader, the page follows, and the player shows the sentence.
- **Technical:** `timeupdate` plus a `requestAnimationFrame` loop mapped through the timing map; auto-scroll pauses when you scroll.
- **Data:** `timings`.
- **Dependencies:** F-LS-01.
- **Edge cases:** speed changes, seeking, timing drift (resync on each sentence).
- **Impact:** high. **Complexity:** M.
- **Acceptance:** highlight stays within 100 ms of the audio.
- **Metric:** sessions using read-along.

### F-VO-02 On-device voice engine and lexicon
- **Problem:** imported books need a decent Italian voice with no paid service.
- **Solution:** the voice picked in M0's blind test, plus a fast fallback, run in a worker with WebGPU or WebAssembly, with text normalisation and a pronunciation lexicon.
- **Technical:** ONNX Runtime Web; models downloaded on request and cached in OPFS; benchmark on first run; per-device choice of WebGPU or WebAssembly.
- **Data:** `voices`, `lexicon`.
- **Dependencies:** M0 bake-off.
- **Edge cases:** low memory (smaller model), WebGPU missing, phonemizer licences (keep GPL parts separate and unmodified, or avoid them).
- **Impact:** critical. **Complexity:** XL.
- **Acceptance:** at least 1.5× real time on your iPhone; you rated it 3.5 or above in the blind test.
- **Metric:** share of listening on imported books.

### F-VO-03 Studio narration for the starter library
- **Problem:** the first impression of listening needs to be good.
- **Solution:** narrate the starter books once with larger open models (Qwen3-TTS, Chatterbox, or Pocket TTS's 24-layer Italian model), run for free on your computer or a free notebook, with automatic word-error-rate checks.
- **Technical:** a Python script in `content/`, with Whisper used to verify; output is audio and timing maps in packs.
- **Data:** `audioAssets`, `timings`.
- **Dependencies:** F-FD-04.
- **Edge cases:** names and numbers mispronounced (lexicon), the free GPU quota running out (render in batches).
- **Impact:** high. **Complexity:** L.
- **Acceptance:** under 5% word error per sentence; you approve chapter 1 of each story.
- **Metric:** completion rate of listened starter stories.

### F-ME-01 Zero-tap deck
- **Problem:** building flashcards is chores.
- **Solution:** words looked up twice, sentences slow-replayed and Segna marks become items automatically. You only delete.
- **Flow:** Words › "New from your reading (12)"; swipe to remove what you don't want.
- **Technical:** rules over `encounters`; deduplicated by lemma; capped at 20 new a day.
- **Data:** `encounters`, `items`, `cards`.
- **Dependencies:** F-RD-02, F-LS-04, F-LS-05.
- **Edge cases:** proper nouns (exclude), words already known.
- **Impact:** high. **Complexity:** M.
- **Acceptance:** rules unit-tested; a deletion is respected permanently.
- **Metric:** share of review items created automatically and kept.

### F-ME-02 Review from your own sentences
- **Problem:** cards out of context don't transfer to reading.
- **Solution:** FSRS-scheduled cards that show your own sentence (cloze, meaning or listening), weighted toward lemmas in your next two chapters.
- **Flow:** Today › Review (8 to 15 cards); each card shows the sentence with audio, and you grade it Again, Hard, Good or Easy.
- **Technical:** ts-fsrs; a weighting step before the queue is built.
- **Data:** `cards`, `reviewLogs`.
- **Dependencies:** F-ME-01.
- **Edge cases:** a long absence (cap the backlog at 50 a day, oldest first).
- **Impact:** high. **Complexity:** M.
- **Acceptance:** schedule matches the ts-fsrs reference; works offline.
- **Metric:** 30-day retention of at least 85%.

### F-IM-01 EPUB import
- **Problem:** your own books must work as well as the starter ones.
- **Solution:** import an EPUB (no DRM) into the document model with chapters, a cover and metadata.
- **Flow:** Library › Import › file picker › preview (chapters, title) › Add.
- **Technical:** fflate unzip, OPF and spine parsing, XHTML to blocks, then segmentation; all staged in the import worker; committed in one transaction.
- **Data:** `books`, `chapters`, `blocks`, `sentences`, `sourceFiles`, `importJobs`.
- **Dependencies:** document model.
- **Edge cases:** DRM (refuse with an explanation), broken markup, footnotes, poetry, huge files.
- **Impact:** high. **Complexity:** L.
- **Acceptance:** golden files pass; a 300-page book is readable in under 10 s.
- **Metric:** imports kept after 7 days.

### F-TD-01 Adaptive Today
- **Problem:** opening the app should take you straight to what matters.
- **Solution:** Today shows Continue (reading or listening, whichever is newer), the review count, "Ready for locked listening" status, and one honest line ("The next chapter is 91% familiar, up from 84%").
- **Technical:** derived values from DATA_MODEL.md §3; computed in under 300 ms.
- **Data:** `positions`, `cards`, `audioAssets`, `knowledge`.
- **Dependencies:** M3 and M5.
- **Edge cases:** first day (story suggestion), nothing due.
- **Impact:** high. **Complexity:** M.
- **Acceptance:** Today loads in under 300 ms with no streak or guilt wording.
- **Metric:** taps from launch to reading or listening (target 1).

### F-DF-01 Difficulty weather strip
- **Problem:** hard chapters ambush you.
- **Solution:** the book's progress bar shows the predicted difficulty per page, from your own vocabulary.
- **Technical:** per-chapter coverage from `knowledge`; recomputed incrementally; drawn as a thin canvas strip with a pattern option for colour-blind users.
- **Dependencies:** F-ME-01.
- **Edge cases:** a new user (use frequency rank).
- **Impact:** medium. **Complexity:** M.
- **Acceptance:** prediction correlates with your lookup rate per chapter (ρ ≥ 0.5 on your own history).

### F-DF-02 Nebbia fog listening
- **Problem:** read-along hides whether you understand by ear.
- **Solution:** the text is blurred during playback, and only words you don't know yet stay readable. You can tap to clear a sentence.
- **Dependencies:** F-LS-07, `knowledge`.
- **Acceptance:** blur state follows audio within 100 ms.
- **Metric:** clears per sentence, falling over time.
- **Complexity:** M.

### F-DF-03 Ponte, the Arabic and English bridge
- **Problem:** learners miss the words they already almost know, and trip on false friends.
- **Solution:** an optional layer marks cognates, false friends, and Italian words of Arabic origin (*zucchero*, *magazzino*), each with a one-line etymology.
- **Technical:** flags compiled from Wiktionary etymologies at build time and checked by a person for the top 3,000.
- **Data:** `lemmas.etymology` flags (Wiktionary, CC BY-SA).
- **Edge cases:** uncertain etymologies are labelled "possibly".
- **Acceptance:** every flag shows its source.
- **Complexity:** M.

### F-EX-01 Spiega: grammar pattern library
- **Problem:** offline explanations need more than glosses.
- **Solution:** about 150 hand-written patterns, each with a detector over token features and a short explanation in English and fusha, shown in the sentence sheet.
- **Flow:** long-press a sentence; "Congiuntivo after *voleva che*" appears, with the words tinted and a two-line explanation.
- **Technical:** detectors run on lemmatized tokens; precision is tested on a tagged corpus.
- **Data:** `patterns`.
- **Dependencies:** lemmatizer.
- **Edge cases:** ambiguous forms (show only patterns with high confidence).
- **Impact:** high. **Complexity:** L.
- **Acceptance:** pattern precision of at least 90% on the test corpus.
- **Metric:** sentence sheets opened that show a pattern.

### F-EX-02 On-device sentence translation
- **Problem:** imported books have no hand-written translations.
- **Solution:** Opus-MT models (Apache-2.0) run in a worker, from Italian to English and from Italian to Arabic, with a source label and quality gates.
- **Technical:** ONNX Runtime Web with quantised models (download size measured in M8); cached per sentence.
- **Edge cases:** literary language; a quality below the threshold shows translation only on request, with a warning.
- **Acceptance:** adequacy average ≥ 3.5 on 200 rated sentences, or the gated fallback.
- **Complexity:** L.

## Original proposals carried from discovery

In this plan:

- Segna and Cosa? (with web limits, tested in M0).
- Zero-tap deck.
- Weather strip.
- Nebbia.
- Ponte.
- Frasario.
- Rileggi.
- Ascolta, leggi, riascolta.
- Grammar lens.

Later:

- Leggo Lens.
- Diglot ramp.
- Una frase widget (needs the native app).
- Exam map.

## Technical risks and anti-roadmap

See ARCHITECTURE.md §13 for the risks and ROADMAP.md for the anti-roadmap.

---

Reply GO to approve the product direction and begin implementation, or tell me what to adjust.
