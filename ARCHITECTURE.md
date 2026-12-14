# Leggo — Architecture

Leggo is a mobile-first Progressive Web App that teaches Italian through graded-reader
books, for a learner who already speaks **English** and **Arabic**. It is designed for
iPhone Safari at a `390×844` viewport, needs no installation ("Add to Home Screen" is
optional), and runs fully locally: every book, dictionary entry, grammar note and quiz
lives in a local SQLite database. There are no external APIs and no API keys.

---

## 1. Stack and pinned versions

Versions were checked against npm and the official docs on 2026-12-14 and are pinned
exactly in `package.json` (no `^`/`~`), with `package-lock.json` committed.

| Concern | Choice | Version | Why this version |
| --- | --- | --- | --- |
| Runtime | Node.js | ≥ 20.9 (CI uses 22) | Next.js 16 minimum |
| Framework | Next.js App Router (Turbopack) | 16.5.1 | `latest` dist-tag |
| UI | React / React DOM | 19.3.1 | `latest`, satisfies Next peer range |
| Language | TypeScript | 6.0.3 | `eslint-config-next@16.5.1` requires `<6.1`; TS 7 (native) is excluded |
| Styling | Tailwind CSS + `@tailwindcss/postcss` | 4.3.5 | v4 CSS-first config (`@import "tailwindcss"`) |
| ORM | Prisma CLI + `@prisma/client` | 7.10.1 | Latest **stable** 7.x. npm `latest` for the CLI points at `8.0.0-rc.*`, a release candidate, so it is avoided |
| SQLite driver | `@prisma/adapter-better-sqlite3` | 7.10.1 | Prisma 7 requires a driver adapter |
| Validation | Zod | 4.x (pinned) | Request validation in route handlers |
| Unit / integration tests | Vitest + `@vitest/coverage-v8` | 5.x (pinned) | Fast TS-native runner with coverage |
| E2E | Playwright | 1.66.0 | iPhone-sized projects in Chromium and WebKit |
| Lint | ESLint 9 + `eslint-config-next` | 9.39.x / 16.5.1 | The Next plugin set peers on ESLint `^9` |

Prisma 7 conventions used (from the official v7 SQLite quickstart):

- `prisma/schema.prisma` uses the ESM `prisma-client` generator with `output = "../src/generated/prisma"`.
- The datasource URL lives in `prisma7.config.ts` (`defineConfig({ datasource: { url } })`), not in the schema.
- `PrismaClient` is constructed with `new PrismaBetterSqlite3({ url })`.

---

## 2. Folder structure

```
leggo-app/
├── ARCHITECTURE.md            ← this file
├── README.md                  ← setup, local + iPhone testing
├── prisma7.config.ts          ← Prisma 7 config (schema path, migrations, datasource url)
├── prisma/
│   ├── schema.prisma
│   ├── migrations/            ← committed SQL migrations
│   ├── seed.ts                ← deterministic seed entry point
│   └── content/               ← the self-contained course content
│       ├── dictionary.ts      ← word annotations (EN, AR, cognates, grammar, pronunciation)
│       ├── books/*.ts         ← the two graded readers (chapters, sentences, quizzes)
│       └── types.ts
├── public/
│   ├── manifest.json          ← PWA manifest
│   ├── sw.js                  ← service worker
│   └── icons/                 ← 192, 512, maskable, apple-touch-icon
├── src/
│   ├── app/                   ← App Router
│   │   ├── layout.tsx         ← html/body, viewport + safe areas, SW registration
│   │   ├── page.tsx           ← Library + progress dashboard
│   │   ├── loading.tsx / error.tsx / not-found.tsx / global-error.tsx
│   │   ├── books/[slug]/      ← book detail + chapter list
│   │   ├── read/[chapterId]/  ← interactive reader (+ quiz/ subroute)
│   │   ├── vocab/             ← saved-word deck overview
│   │   ├── review/            ← flashcard trainer
│   │   └── api/               ← route handlers (see §4)
│   ├── components/            ← UI (client components marked "use client")
│   ├── lib/
│   │   ├── db.ts              ← PrismaClient singleton (adapter-based)
│   │   ├── tokenize.ts        ← Italian tokenizer + normaliser (pure)
│   │   ├── syllables.ts       ← syllabifier + stress guide (pure)
│   │   ├── srs.ts             ← spaced-repetition scheduler (pure)
│   │   ├── streak.ts          ← streak calculation (pure)
│   │   ├── validation.ts      ← Zod schemas for every API input
│   │   ├── api.ts             ← JSON response + error helpers
│   │   └── services/          ← data access used by both pages and routes
│   └── generated/prisma/      ← Prisma client output (git-ignored, built by `prisma generate`)
├── tests/
│   ├── unit/                  ← tokenizer, syllables, SRS, streak, validation
│   ├── integration/           ← route handlers against a real seeded SQLite file
│   └── e2e/                   ← Playwright journeys at 390×844
└── .github/workflows/ci.yml   ← lint, typecheck, unit + integration, build, e2e
```

---

## 3. Data model (SQLite via Prisma)

The app is single-learner and local, so there are no accounts. Progress rows are global.

```
Book 1─* Chapter 1─* Sentence
                 1─* QuizQuestion
                 1─1 UserProgress
WordAnnotation 1─* SavedVocabulary *─1 Sentence
ActivityDay (one row per calendar day with activity → streak)
```

| Model | Key fields | Notes |
| --- | --- | --- |
| `Book` | `slug` (unique), `title`, `titleEn`, `titleAr`, `level` (`A1`/`A2`/`B1`), `description`, `coverEmoji`, `coverColor`, `order` | CEFR level drives the library grouping |
| `Chapter` | `bookId`, `number` (unique per book), `title`, `titleEn`, `summaryEn` | Ordered by `number` |
| `Sentence` | `chapterId`, `index`, `it`, `en`, `ar`, `note?` | The unit of reading. Tokens are derived at read time by `tokenize()` so the text has one source of truth |
| `WordAnnotation` | `form` (unique, normalised surface form), `lemma`, `pos`, `en`, `ar`, `gender?`, `number?`, `cognate?`, `grammarNote`, `falseFriend?`, `syllables?` (override), `stress?` (override) | The local dictionary. Lookup key is the normalised token (`tokenize.normalise`) |
| `SavedVocabulary` | `annotationId` (unique), `sentenceId`, SRS fields `ease`, `intervalDays`, `repetitions`, `lapses`, `dueAt`, `lastReviewedAt?`, `status` (`new`/`learning`/`review`/`mastered`) | A word is saved once, tied to the exact sentence where the learner saved it |
| `QuizQuestion` | `chapterId`, `index`, `kind` (`choice`/`cloze`/`translate`), `prompt`, `promptEn?`, `options` (JSON string array), `answer`, `explanation`, `explanationAr?` | SQLite stores options as JSON text; parsed and validated by Zod on read |
| `UserProgress` | `chapterId` (unique), `readAt?`, `quizScore?`, `quizTotal?`, `completedAt?` | A chapter is complete when its quiz is passed (≥ 60 %) |
| `ActivityDay` | `day` (`YYYY-MM-DD`, primary key), `wordsSaved`, `reviews`, `chaptersRead` | Daily streak = consecutive days ending today or yesterday |

Deletion cascades from `Book → Chapter → Sentence/QuizQuestion/UserProgress` so the seed
can rebuild content idempotently. The seed is deterministic: fixed ids are not needed
because every lookup uses natural keys (`slug`, `number`, `index`, `form`), and the seed
clears and recreates content in one transaction while leaving learner data intact unless
`--reset` is passed.

---

## 4. API routes (Route Handlers under `src/app/api`)

All handlers validate input with Zod (`src/lib/validation.ts`), return JSON, and never
leak stack traces. Errors use one envelope:

```json
{ "error": { "code": "VALIDATION_ERROR", "message": "…", "issues": [ … ] } }
```

| Method & path | Input | Output | Errors |
| --- | --- | --- | --- |
| `GET /api/books` | `?level=A1\|A2\|B1` (optional) | books grouped with chapter counts + progress | 400 bad level |
| `GET /api/books/[slug]` | slug: `^[a-z0-9-]{1,64}$` | book + chapters + progress | 400, 404 |
| `GET /api/chapters/[id]` | id: positive int | chapter, sentences with tokens, annotations used, saved forms, next/prev | 400, 404 |
| `POST /api/chapters/[id]/read` | — | marks chapter read, logs activity | 400, 404 |
| `GET /api/chapters/[id]/quiz` | — | questions **without answers** | 400, 404 |
| `POST /api/chapters/[id]/quiz` | `{ answers: [{ questionId, answer }] }` (1–50) | score, per-question correctness + explanations, completion | 400, 404, 422 unknown question |
| `GET /api/words/[form]` | form: 1–40 letters | annotation + syllables/stress + saved state | 400, 404 |
| `GET /api/vocabulary` | `?status=` optional | saved words with context sentence + SRS state | 400 |
| `POST /api/vocabulary` | `{ form, sentenceId }` | saved word (201) or existing (200) | 400, 404 unknown word/sentence, 422 word not in that sentence |
| `DELETE /api/vocabulary/[id]` | id | `{ ok: true }` | 400, 404 |
| `GET /api/review` | `?limit=1..50` | due cards (front/back data) + counts | 400 |
| `POST /api/review/[id]` | `{ grade: "again"\|"hard"\|"good"\|"easy" }` | updated SRS state | 400, 404 |
| `GET /api/stats` | — | streak, saved words, mastered, due, chapters completed | — |

Pages are React Server Components that call the same `src/lib/services/*` functions the
route handlers call, so there is one data path and no internal HTTP hop. Mutations from
the client go through the API routes with `fetch`.

---

## 5. Core logic

### Tokenizer (`src/lib/tokenize.ts`)
- Splits a sentence into `word`, `punct` and `space` tokens, preserving the original text
  exactly (joining all tokens rebuilds the sentence).
- Handles Italian elision: `l'amico` → `l'` + `amico`, `dell'acqua` → `dell'` + `acqua`,
  `c'è` → `c'` + `è`; typographic apostrophes (`’`) are treated like `'`.
- Keeps accented letters (`è`, `perché`, `città`) and NFC-normalises.
- `normalise(form)` lowercases, NFC-normalises and maps `’` → `'`; this is the dictionary key.

### Pronunciation guide (`src/lib/syllables.ts`)
- Rule-based Italian syllabifier (vowel nuclei, digraphs `ch gh gn gl sc qu`, double
  consonants split, `s`+consonant onset, liquid clusters, common diphthongs).
- Stress: a written accent wins; otherwise the penultimate syllable. Dictionary entries
  may override `syllables`/`stress` for exceptions (e.g. `piccolo` → `PIC-co-lo`).
- Output: `{ syllables: ["gat","to"], stress: 0, guide: "GAT-to" }`.

### Spaced repetition (`src/lib/srs.ts`)
- SM-2 variant with four grades: `again` (0), `hard` (1), `good` (2), `easy` (3).
- `again` resets repetitions, counts a lapse, lowers ease by 0.2 and makes the card due in
  10 minutes. Ease never falls below 1.3.
- Intervals: first success 1 day, second 3 days (4 for `easy`), then `interval × ease`
  (×1.2 for `hard`, ×1.3 bonus for `easy`).
- Status: `new` (never reviewed) → `learning` (interval < 7 days) → `review` → `mastered`
  (interval ≥ 21 days). The scheduler is pure (takes `now`), so it is fully unit-tested.

### Streak (`src/lib/streak.ts`)
Counts consecutive `ActivityDay` rows ending today, or ending yesterday if today has no
activity yet (so the streak does not look broken in the morning). Days use the device's
local date, sent by the client as `YYYY-MM-DD` where relevant, defaulting to the server date.

---

## 6. Bi-directional typography (LTR Italian/English + RTL Arabic)

- The document is `lang="it" dir="ltr"`. Arabic never flips the page; it is isolated.
- Every Arabic string is rendered through `<ArabicText>`, which outputs an element with
  `lang="ar" dir="rtl"`, `unicode-bidi: isolate`, `text-align: start` (which resolves to
  right inside RTL), an Arabic-capable system font stack
  (`"Geeza Pro", "SF Arabic", "Noto Naskh Arabic", "Arial", sans-serif` — Geeza Pro ships on iOS),
  and a larger `line-height` (1.9) so diacritics are not clipped.
- Mixed inline fragments (an Italian word quoted inside an Arabic note) are wrapped in
  `<bdi>` so punctuation does not migrate to the wrong side.
- No fixed heights on text containers; `overflow-wrap: anywhere` on long words; bottom
  sheet content scrolls (`overscroll-behavior: contain`), and the sheet has a max height of
  `min(85dvh, 100dvh - safe-area-top - 24px)`.
- Italian reading text: serif stack (`"New York", "Iowan Old Style", Georgia, serif`),
  19px, line-height 1.8, max line length ~36em.
- E2E tests assert no horizontal overflow (`scrollWidth <= clientWidth`) on every main
  screen and inside the open word sheet, and that Arabic nodes carry `dir="rtl"`.

---

## 7. State management

- **Server state** comes from Server Components (initial render) and route handlers.
  There is no global client store.
- **Reader**: a client component holds the selected token / sentence and the open sheet;
  saved forms are a `Set` seeded from the server and updated optimistically, then
  reconciled with the `POST /api/vocabulary` response (rolled back with a toast on error).
- **Flashcards**: local queue state (`cards`, `index`, `flipped`); each grade is posted,
  and the card is re-queued in-session when graded `again`.
- **Quiz**: local answers map, submitted once; results come back from the server, which
  owns correctness so answers never ship to the client before submission.
- After mutations, `router.refresh()` revalidates server-rendered counts.

---

## 8. PWA and iPhone polish

- `public/manifest.json`: `name`, `short_name`, `start_url: "/"`, `scope: "/"`,
  `display: "standalone"`, theme/background colours, 192/512 PNG icons plus a maskable icon.
- iOS meta: `apple-mobile-web-app-capable`, status-bar style, `apple-touch-icon` (180px).
- `viewport`: `width=device-width, initial-scale=1, viewport-fit=cover`; layout pads with
  `env(safe-area-inset-*)`; bottom navigation sits above the home indicator.
- `public/sw.js`: precaches the app shell and icons; navigations are network-first with an
  offline fallback to the cached page; `/api/*` GETs are network-first with a cached
  fallback; `_next/static` assets are cache-first. Registered only in production builds.
- Touch targets: every interactive element is at least 44×44 CSS px (Tailwind `min-h-11
  min-w-11`), verified in E2E.

---

## 9. UX states

Every route has a `loading.tsx` skeleton, an `error.tsx` boundary with a retry button and
`not-found.tsx`. Empty states: no saved words ("Tap a word while reading to save it"),
nothing due for review, B1 shelf with no books yet.

---

## 10. Testing strategy

| Layer | Tool | What |
| --- | --- | --- |
| Unit | Vitest | tokenizer (elision, punctuation, round-trip), syllabifier + stress, SRS scheduler (all grades, ease floor, status transitions), streak, Zod schemas |
| Integration | Vitest + real SQLite | each route handler called with a `Request` against a freshly migrated + seeded `test.db` |
| E2E | Playwright | 390×844 iPhone projects (Chromium + WebKit): read a chapter, tap a word, check EN + AR (`dir=rtl`), save the word, review flashcards, complete a quiz; overflow + touch-target + console/network-error checks |
| Static | ESLint, `tsc --noEmit` | zero errors, zero warnings |

---

## 11. Build plan (ordered milestones)

1. **Architecture** — this document, task breakdown.
2. **Scaffold** — branch `duet/mvp-scaffold`, pinned dependencies, Next + Tailwind + Prisma + Playwright config.
3. **Database** — schema, first migration, deterministic seed with two annotated multi-chapter books and quizzes.
4. **Backend** — validation layer, services, all route handlers.
5. **Frontend** — library dashboard, book page, reader with bottom-sheet inspector, vocabulary deck, flashcards, quiz; skeletons, empty states, error boundaries.
6. **PWA** — manifest, icons, service worker, safe areas, touch targets.
7. **Testing** — unit, integration, E2E; lint + typecheck clean; visual check at 390×844.
8. **Delivery** — push the branch, open the PR for review. No merge, no paid services, no production deploy.
