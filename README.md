# Leggo

Read, listen and learn Italian on your iPhone, offline. Explanations in English or Modern Standard Arabic (fusha).
Local-first: no account, no server, no tracking. Everything you read, save and review stays on your device.

This branch (`leggo/rebuild`) is the ground-up rebuild described in [docs/blueprint](docs/blueprint/ULTRAPLAN.md).
Progress, decisions and known issues are in [PROGRESS.md](PROGRESS.md). To put it on a phone, see [docs/INSTALL.md](docs/INSTALL.md); the hand checks on a real iPhone are in [docs/IPHONE_CHECKLIST.md](docs/IPHONE_CHECKLIST.md).

## Run it

```bash
npm install
npm run dev        # http://localhost:5173
npm run build && npm run preview   # production build, with offline support
```

## Checks

```bash
npm run typecheck
npm run lint       # zero warnings allowed
npm test           # unit tests (Vitest)
npx playwright install webkit chromium && npm run e2e   # browser tests at iPhone widths
npm run screens    # preview screenshots into preview-screenshots/
```

CI runs all of these on every push to `leggo/rebuild` and publishes the screenshots to the `leggo/screenshots` branch.
Automated browser tests are not a substitute for checking on a real iPhone; PROGRESS.md keeps the two apart.

## Layout

- `src/core`: document model, language tools (dictionary, inflection, lemmatizer), storage, memory and audio.
- `src/content`: the starter stories and the starter dictionary, written for Leggo.
- `src/features`: one folder per screen (Today, Library, reader, Words, review, player, settings, first use).
- `src/ui`, `src/styles`: shared components and the three looks (Carta, Piazza, Notturno).
