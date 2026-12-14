# Leggo

Learn Italian by reading. Leggo is a mobile-first web app (installable on iPhone) built around short graded-reader stories for learners who know English and Arabic. Tap any word for its English meaning, cognate hint, Arabic translation (right-to-left), a grammar note that bridges the three languages, and a syllable-and-stress guide. Save words with the sentence you found them in, review them as spaced-repetition flashcards, and take a short quiz after each chapter.

See **[ARCHITECTURE.md](./ARCHITECTURE.md)** for the data model, API, bidirectional text rules and build plan.

## Stack

Next.js 16 (App Router) · React 19 · TypeScript · Tailwind CSS 4 · Prisma 7 with SQLite (better-sqlite3 driver adapter) · Zod · Vitest · Playwright. Everything runs locally; no cloud services are needed.

## Run it locally

Requires Node.js 20.9 or newer.

```bash
cp .env.example .env
npm install          # also generates the Prisma client
npm run setup        # creates prisma/dev.db, applies migrations, seeds 2 books
npm run dev          # http://localhost:3000
```

Useful scripts:

| Script | What it does |
| --- | --- |
| `npm run db:seed` | Re-seed course content; keeps your saved words and progress |
| `npm run db:reset` | Re-seed and wipe saved words, progress and streak |
| `npm run lint` / `npm run typecheck` | ESLint (zero warnings) and `tsc --noEmit` |
| `npm test` / `npm run test:coverage` | Unit + API integration tests (Vitest, real SQLite file) |
| `npm run test:e2e` | Playwright at 390×844 in Chromium and WebKit (needs `npx playwright install --with-deps chromium webkit` once) |
| `npm run build && npm start` | Production build (the service worker only registers in production) |

## Try it on your iPhone

1. Put the phone and the computer on the same Wi-Fi.
2. Run a production build bound to your network: `npm run build && npx next start -H 0.0.0.0 -p 3000`.
3. Find the computer's local IP (macOS: `ipconfig getifaddr en0`) and open `http://<that-ip>:3000` in Safari on the phone.
4. To test it as an installed app: Share → **Add to Home Screen**. It opens full screen with safe-area padding around the notch and home indicator.

Safari only enables service workers (offline support) on `https://` or `localhost`, so over plain LAN HTTP everything works except offline caching. For a full PWA check on the phone, use any local HTTPS tunnel you already trust, or test on `localhost` in the iOS Simulator (Xcode → Open Developer Tool → Simulator, then open `http://localhost:3000`).

What to try:

- Library → *Il gatto di Sofia* → Chapter 1. Tap words; tap ⋯ at the end of a line for the whole sentence.
- Save a few words, then open **Review** and grade the cards (tap, or swipe right for good and left for again).
- Finish the chapter and take the quiz. The streak and chapter count on the Library update.

## Tests

- **Unit**: tokenizer (elision, apostrophes, NFC), syllables and stress, SRS scheduling, streak, validation schemas, and a content check that every word in every sentence has an English and Arabic annotation.
- **Integration**: every API route handler against a freshly migrated and seeded SQLite file, including validation errors, 404/422 cases, idempotent saves and best-score quiz progress.
- **E2E**: an iPhone-size journey (read, look up words in English and Arabic, save, review flashcards, pass the quiz) in Chromium and WebKit, with checks for horizontal overflow, 44px touch targets, console errors and failed requests, plus manifest and service-worker checks. CI uploads full-page screenshots of every screen as the `iphone-screens` artifact and also commits them to the `duet/screenshots` branch, one folder per commit, so they can be opened straight from GitHub.
