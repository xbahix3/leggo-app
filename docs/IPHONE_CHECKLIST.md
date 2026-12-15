# Real-iPhone checklist

Automated tests run in WebKit and Chromium on Linux. They can't lock a phone, take a call or feel
a scroll, so these checks are done by hand on an iPhone with Leggo added to the Home Screen.
Write each result in the table at the end with the date, the iPhone model and the iOS version.

1. **Locked listening.** Prepare 2 chapters, lock the phone and listen for 30 minutes.
   Expected: no stall, and the next chapter starts on its own.
2. **Interruptions.** A phone call, Siri, an alarm, unplugging headphones.
   Expected: a clean pause, and playback resumes at the start of the sentence.
3. **Lock-screen and headphone buttons.** Play and pause, previous, next, and the AirPods
   double and triple press.
4. **Back from the background** after 1 hour. Expected: audio still plays and the place is right.
5. **Storage.** Settings shows storage as protected; reopen after 10 days unused and everything
   is still there; the warning appears when storage is nearly full.
6. **Offline.** In flight mode: open Leggo, read, look up a word, translate a sentence (after
   downloading translation), play prepared audio.
7. **Voices.** Download Paola, prepare a chapter of your own book: note how long it takes, the
   battery used, and whether iOS reloads the app.
8. **Reading feel.** Smooth scrolling on a long chapter, small words easy to tap, the sheet never
   covers the tapped line.
9. **Arabic interface.** Navigation is mirrored, the Italian text stays left to right, punctuation
   sits in the right place, and the dots under a final ي show (WebKit on Linux loses them; see
   PROGRESS.md).
10. **Easier versions.** On an A2 or B1 story, switch between Original and Easier: each keeps its
    own reading place.
11. **Translation download.** About 147 MB from Settings; then a sentence translates in about
    a second, and Remove frees the space.
12. **Backup round trip.** Export a backup, delete Leggo from the Home Screen, add it again and
    restore: books, words, review cards and reading places come back.
13. **VoiceOver.** With VoiceOver on, go through first use, open a story, open a sentence and
    save a word. Every control is announced with a name.

| # | Date | iPhone and iOS | Result | Notes |
|---|------|----------------|--------|-------|
| 1 | | | | |
| 2 | | | | |
| 3 | | | | |
| 4 | | | | |
| 5 | | | | |
| 6 | | | | |
| 7 | | | | |
| 8 | | | | |
| 9 | | | | |
| 10 | | | | |
| 11 | | | | |
| 12 | | | | |
| 13 | | | | |
