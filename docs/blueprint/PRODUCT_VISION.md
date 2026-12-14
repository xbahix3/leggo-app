# Leggo: product vision

Status: blueprint draft, 14 December 2026. Waiting for GO.

## Identity

**Leggo** is an Italian reader and audiobook player that explains any sentence when you ask, and remembers what you met for you.

- Promise: *Read and listen to real Italian. Understand every sentence. Remember without trying.*
- The unit of everything is the **sentence**. Leggo shows it, narrates it, explains it, saves it, reviews it and finds it again.
- Character: calm, literate and honest. Leggo looks like a well-made book, not a dashboard. Every explanation says where it came from.
- Name: "Leggo" means "I read" in Italian. The wordmark and icon are sketched in DESIGN_SYSTEM.md.

## Decisions from the interview (14 Dec 2026)

| Question | Decision | What it means for the build |
|---|---|---|
| Platform | Web app first, iPhone app later | An installable web app (PWA) added to the iPhone Home Screen. It costs nothing. A native shell with the same core is a later, separate decision. |
| AI explanations | Offline only | No API keys and no servers. Explanations come from shipped dictionaries, grammar notes written for Leggo, and translation models that run on the device. |
| Voices | Delegated: find good lightweight models | Open voice models run in the browser, picked in a listening test on your iPhone. There are no paid voice services. See VOICE_STRATEGY.md. |
| First learners | Adults A1 to B1; English and Arabic equal | Arabic is always Modern Standard Arabic (fusha), never dialect. |
| Look | All three | Carta, Piazza and Notturno ship as switchable themes on one component set. |
| Existing PR 1 | Delegated | PR 1 stays open as reference. The rebuild goes on a new branch. The hourly check is paused by the main chat. |
| First release | Everything through milestone 9 | ROADMAP.md plans all ten milestones (0 to 9). Each one has a gate. |

## Who it is for

**Primary:** adults from A1 to B1 who want to reach real books. Many of them listen more than they read: on a commute, a walk, at the gym, or in bed.

- **English speakers.** They are served by many tools, but few treat listening as seriously as reading.
- **Arabic speakers (fusha).** They are badly served today, because most Italian tools explain only in English. Leggo gives them right-to-left explanations next to the Italian, written in Modern Standard Arabic. It also shows Italian words that came from Arabic (Ponte).

**Secondary (served, not designed around):** B2 readers who want a calm reader with audio and a memory.

**Not for:** children, exam cramming, or classroom management.

## Jobs people hire Leggo for

1. "Let me read this Italian book and understand it right now."
2. "Let me keep going with my book when I can't look at a screen."
3. "Make what I met today stick, without me building a deck."
4. "Turn my own files into all of the above."
5. "Show me I'm getting better, honestly."

## Core principles

1. **Reading comes first.** Opening the app returns you to your sentence in under a second. Learning tools appear only when you reach for them.
2. **Listening is a first-class mode.** The player, the lock-screen controls and the handoff between reading and listening get the same care as the page.
3. **Learning is a by-product.** Lookups, replays and saves feed review automatically. You only ever delete cards, never build them.
4. **Personal content is central.** Your EPUBs, PDFs, photos and pasted text become first-class books.
5. **Honesty.** Each answer is labelled: dictionary, Leggo note, machine translation or rule. Voices are labelled with what they are. There are no invented scores.
6. **Private by construction.** Everything stays on the device. Nothing is uploaded, and there is no analytics or account.
7. **Respect for time.** There are no streaks, badges or guilt. The reward is that the next chapter is easier, and Leggo shows the evidence.

## Core user journeys

| # | Journey | Steps | Success looks like |
|---|---|---|---|
| J1 | First minute | Install from Safari, choose explanation language (English or Arabic) and level, pick a starter story, read the first sentence, tap a word | A word explained within 60 seconds of first launch, with no sign-up |
| J2 | Read and understand | Open book, tap a word (word sheet), long-press a sentence (sentence sheet: translation, structure, audio) | A hard sentence is clear in 2 taps |
| J3 | Listen hands-free | Tap Listen, lock the phone, use the headphone buttons; previous replays the last sentence slower | 30+ minutes locked, no stalls, resumes after a call |
| J4 | Switch modes | Listen on the walk, open the book at home, see "Continue from where you were listening?" | Lands on the exact sentence, and the reading position is never silently overwritten |
| J5 | Remember | Today shows 8 to 15 cards from your own sentences, weighted to the next chapter | About 5 minutes; the next chapter shows a higher known-word share |
| J6 | Make it yours | Import an EPUB, PDF, photo or text; preview chapters; fix splits; prepare audio | A 300-page EPUB is readable within 10 seconds and listenable after preparation |

## Navigation

There are three tabs, with the mini-player docked above them everywhere.

- **Today:** continue reading or listening, a short review, one honest progress line, and "Prepared for offline listening" status.
- **Library:** your books and the starter shelves, import, search, and collections.
- **Words:** saved words and phrases, review, Frasario and the progress page.

Settings, Voice Studio and backup are reached from the profile button on Today.

The brief proposed four tabs. I folded Progress into Today and Words, because a separate tab invites a dashboard. You can tell me to change this when you reply GO.

## Main screens

1. First-use flow (3 screens)
2. Today
3. Library (shelves, book detail, import preview)
4. Reader (page, word sheet, sentence sheet, display settings, chapter list, notes)
5. Full-screen player (sentence view, speed, voice, sleep timer, Mark)
6. Mini-player
7. Words (list, word detail, review session, Frasario, progress)
8. Voice Studio (audition, download, default per book)
9. Settings (languages, themes, storage, backup and restore, data sources and licences)

## What Leggo is not

- Not a course with lessons and units.
- Not a social network, an ebook store or a chatbot.
- Not a pronunciation scorer.
- Not a cloud service: it has no accounts and no sync in this plan.

## Success measures (personal use; no telemetry)

All are computed on the device and visible only to you:

- Days per week with reading or listening.
- Minutes listened with the screen locked.
- Share of known words in the next chapter, before and after.
- Review retention at 30 days.
- Lookups per 1,000 words, falling over time on similar texts.
