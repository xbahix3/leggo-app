# Installing Leggo

Leggo is a web app that installs to the Home Screen and then works offline. It needs to be served
over HTTPS once, from any static host; nothing runs on a server after that. It isn't hosted yet:
hosting waits for your yes, and this guide is ready for when it is.

## iPhone (Safari)

1. Open Leggo's address in **Safari** (other iPhone browsers can't install web apps on older iOS).
2. Tap the **Share** button, then **Add to Home Screen**, then **Add**.
3. Open Leggo from the new icon, not from Safari. This matters: on the Home Screen, iOS keeps
   Leggo's storage and lets prepared chapters play while the phone is locked.
4. Pick your explanation language, level and look. The eight starter stories are ready at once.
5. Optional downloads, each from Settings and each removable there:
   - **Paola on this phone** (about 79 MB) reads your own books aloud.
   - **Translation on this phone** (about 147 MB) translates sentences into English.
   - The dictionary pack loads by itself from Leggo's own files.

Leggo asks iOS to keep its storage. Settings → Storage on this device shows whether iOS agreed,
and a backup file is the safe copy of your books, words and progress either way.

## Android (Chrome)

Open the address in Chrome, then **⋮ → Add to Home screen** (or **Install app**). Everything else
is the same. Locked listening is less reliable on some Android phones that stop background tabs.

## Desktop (Chrome, Edge or Safari)

Open the address. Chrome and Edge show an install button in the address bar; Safari on macOS uses
**File → Add to Dock**. Leggo also works in an ordinary tab.

## Updating

When a new version is ready, Leggo shows a banner: tap **Update**. Your library, words and
reading places stay as they are; the starter stories are refreshed once.

## Moving to a new phone

In Settings, **Export a backup file** saves one `leggo-backup-<date>.zip`. Open Leggo on the new
phone and choose **Restore from a file** with it. Downloaded voices and the translation model aren't in the backup;
download them again on the new phone.

## Running it yourself

```bash
npm install
npm run build
npx vite preview --host   # serves dist/ on your network
```

The offline service worker only runs on HTTPS or on `localhost`, so a phone opening your
computer's address over plain HTTP gets the app without offline support. Any static host
with HTTPS serves `dist/` as it is. GitHub Pages is one, free for public repositories only.
