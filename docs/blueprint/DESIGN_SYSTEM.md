# Leggo: design system

Status: blueprint draft, 14 December 2026. You chose all three looks, so they ship as switchable themes on one set of components.

Previews: https://claude.ai/artifact/ASmUXbHKGCeTrJsqaSFFi4

## 1. How three looks share one app

- **One component set, three token sets.** Components read only semantic tokens (`--surface`, `--ink`, `--accent`, `--radius-sheet`…), never raw colours.
- **A theme** sets four things: colours, type families, shape (radius, borders) and a few motion values.
- **Defaults:** Carta is the default. Notturno can follow the system's dark mode ("Carta by day, Notturno by night"), and you can turn that off.
- **Reader text settings** (size, line height, margins, font) are separate from the theme and stay the same when you switch.

## 2. Themes

### Carta (default)

A well-made Italian paperback: quiet and literate.

| Token | Value |
|---|---|
| surface / surface-raised / surface-sunken | #F7F3EA / #FFFDF8 / #F3EEE4 |
| ink / ink-muted | #1D1B18 / #5E574D |
| accent / on-accent | #7A1F2B (oxblood) / #FFFFFF |
| highlight (current sentence) | #EFE3D3 |
| hairline | #E4DDCF |
| Reading font / UI font | Literata / Inter |
| radius: control / sheet | 12 px / 22 px |
| Low-light variant (Carta sera) | surface #1F1C18, ink #E9E2D4, accent #D98C8F |

### Piazza

Sunlit stone and terracotta: warm and welcoming.

| Token | Value |
|---|---|
| surface / surface-raised / surface-sunken | #EFE6D8 / #FFFAF3 / #E4D8C6 |
| ink / ink-muted | #2B2620 / #645A4E |
| accent (fills) / accent-text | #B4532A / #9A3F1B |
| highlight | #F7D9C4 |
| Reading font / UI font | Fraunces / Figtree |
| radius: control / sheet | 999 px (pill) / 28 px; sheets float with a 12 px inset |

### Notturno

A late-night radio studio: built for listening.

| Token | Value |
|---|---|
| surface / surface-raised | #0F1626 / #18213A |
| ink / ink-muted | #E8E6E1 / #A7ADB8 |
| accent / on-accent | #E0A458 / #0F1626 |
| hairline | #2A3553 |
| Reading font / UI font | Newsreader / Space Grotesk |
| radius: control / sheet | 10 px / 20 px |
| Player background | Taken from the book cover's dominant colour, darkened to keep text contrast at 4.5:1 or more |

**Arabic in every theme:** Noto Sans Arabic (changed from Noto Naskh Arabic on Dec 15 at the user's request: Naskh's stacked letters were hard to read on a phone). It is set slightly larger than the Latin text beside it, with a line height of 1.8, so harakat have room.

All fonts are SIL Open Font License and self-hosted, with no font CDN at runtime.

## 3. Type scale (all themes)

| Role | Size / line height |
|---|---|
| Reading text | 19 px / 1.6 (range 15–28 px) |
| Word headword | 30 px |
| Sheet body | 17 px / 1.4 |
| UI label | 15 px |
| Caption | 12 px (never below 11 px; contrast 4.5:1) |
| Player sentence | 20–28 px |

## 4. Core components

Each component has a spec with its states and RTL behaviour in M1.

- **App shell:** three tabs (Today, Library, Words), with the mini-player above the tabs.
- **Reader page:** the current-sentence highlight, tapped-word underline, highlight colours (4), and note marker.
- **Word sheet:**
  - The headword with article, part of speech and level.
  - The English meaning, and a fusha meaning with its source label.
  - The phrase in context.
  - Buttons: Listen, Explain, Save.
- **Sentence sheet:** translation (with its source label), structure (Spiega patterns), play at 0.8× and 1×, save sentence and note.
- **Full-screen player:** cover, the current sentence, progress (time and sentence number), previous sentence / play / next sentence, speed, Mark, voice, and sleep timer.
- **Mini-player:** cover thumbnail, title, sentence progress, and play/pause.
- **Review card:** your sentence with a cloze or a meaning prompt, audio, and four grade buttons (Again, Hard, Good, Easy).
- **Book cover (generated):**
  - A shared grid: title in the reading font, a level badge and a geometric emblem.
  - The colour is drawn from the theme's palette.
  - Covers don't imitate any real publisher.
- **Source label:** a small chip reading Dictionary / Leggo note / Machine translation / Rule / Checked. It is always visible, never hidden in a menu.
- **Download row:** name, size, progress, remove.
- **Empty states:** one sentence and one action. No illustrations of people.

## 5. Interaction rules

- Every touch target is at least 44×44 pt.
- Sheets never cover the tapped line, and swiping down closes them.
- Haptics are not available in Safari, so feedback is visual (sheet motion of 180 ms or less).
- Motion respects "Reduce Motion", with crossfades instead of slides.
- One primary action per screen.

## 6. Right-to-left and mixed text

- The interface language follows the explanation language you choose (English or Arabic).
- In the Arabic interface:
  - Navigation mirrors.
  - Italian reading text stays left to right inside the right-to-left frame.
  - Player arrows keep media meaning: previous points left in both directions, to match the lock screen.
- Italian inside Arabic sentences is wrapped in `<bdi lang="it">`.
- All Arabic is Modern Standard Arabic. Headwords that are ambiguous without vowels get tashkil (diacritics).

## 7. Accessibility

- Contrast is AA for all text, including 11 px labels, in every theme.
- Real buttons and links are used throughout, with VoiceOver labels on icon buttons.
- Dynamic type: the interface follows the browser's text size, and the reader has its own size control.
- Colour is never the only signal. Highlights also have an underline style, and the difficulty strip has a pattern option.
- Captions are always available. The sentence view in the player doubles as captions.

## 8. Identity

- **Wordmark:** *Leggo* set in a serif italic (Literata Italic in Carta), with the two g's drawn as a linked pair.
- **App icon:** a lowercase g whose lower bowl is drawn as a sound wave. It has one variant per theme, and Carta's is the Home Screen default.
