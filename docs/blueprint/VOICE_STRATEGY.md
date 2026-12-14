# Leggo: voice strategy

Status: blueprint draft, 14 December 2026. You delegated the choice and asked for good lightweight models with no paid services, so this plan uses free and open voices only.

## 1. What "works perfectly" can honestly mean

No voice is chosen without a listening test. I have not listened to any of the candidates below; every quality statement comes from the model's authors.

So the plan is:

1. **A bake-off on your iPhone in milestone 0.** Each candidate reads the same Italian passages in Safari. You listen blind (labels hidden) and pick. I measure speed, size and battery use.
2. **Two tiers.** A light on-device voice reads any book, including your imports. A richer studio narration is made once for the starter books.
3. **A clear label on every voice**, saying what it is.

## 2. On-device candidates (run in the browser, free)

All of them run through ONNX Runtime Web: WebGPU when available, WebAssembly otherwise. Updated on 14 December 2026 after a search of Hugging Face; licences and sizes below are from each model card, which I read.

**Main voice (richer, larger download)**

| Model | Italian voices | Arabic | Size | Licence (model card) | Notes |
|---|---|---|---|---|---|
| **Pocket TTS, Italian** (Kyutai) | 26 (alba, anna, giovanni, vera and others) | No | int8 ONNX about 165 MB; fp32 about 440 MB | CC BY 4.0, as cited from Kyutai's card by the ONNX repackager | Most voice choice of any candidate. The ONNX export is for Python (phoonnx); a browser port is work for M0. Peak memory about 640 MB in int8 on a desktop, which may be too much for older iPhones |
| **Canora Italian** (Empirio Labs) | 1 (giulia, a designed voice) | No | 82M parameters; int8 ONNX 115 MB | Apache-2.0 | A Kokoro-82M fine-tune for Italian. Authors report 2.04% word error rate and UTMOS 4.31 (3.68 in int8). Loads in Transformers.js; phonemes need eSpeak NG, which kokoro-js already runs in WebAssembly |
| **Supertonic 3** (Supertone) | 10 presets | Yes (Arabic; fusha quality to check) | 99M parameters | OpenRAIL-M (use restrictions; full LICENSE file to read before shipping). Sample code MIT | The only candidate that also speaks Arabic. Runs on ONNX Runtime without a GPU |

**Light voice (fast, small, for older phones and instant playback)**

| Model | Italian voices | Size | Licence (model card) | Notes |
|---|---|---|---|---|
| **Teacher in the Loop** (MithrilMan) | 2 (if_sara, im_nicola, distilled from Kokoro) | 8M parameters; 9.2 MB int8 per voice | Apache-2.0 (weights trained on Kokoro outputs) | Has a browser demo Space. More than 20× real time on one CPU thread. Authors note a faint metallic ring and that it copies Kokoro's mispronunciations; Kokoro grades these Italian voices C |
| **tiny-voca-it** | 2 (Lorenzo, Chiara) | 6.8M parameters; 8.6 MB int8 | Apache-2.0 | 22× real time on one thread. Slight metallic trace on some sentences |
| **Piper it_IT paola** | 1 | int8 ONNX 18.7 MB; fp32 63 MB | CC0 1.0 (resolved; training data source unclear on the card) | Proven browser builds (piper-tts-web) |
| **Piper it_IT serena** (committa) | 1 (neutral Standard Italian) | Piper medium, about 60 MB | CC BY 4.0 | Trained on 28 hours of synthetic speech made with Qwen3-TTS |
| **Piper italiano** (kirys79) | 3 (Aurora, Leonardo, Giorgio) | Not stated | CC BY 4.0 | Trained on Multilingual LibriSpeech. Aurora has a marked accent |

The light voices that use eSpeak NG (GPL-3.0) load it as a separate, unmodified WebAssembly file.

My prior, before listening: Canora Italian or Pocket TTS Italian as the main voice, Teacher in the Loop or tiny-voca-it as the light voice, and Supertonic 3 for Arabic. The bake-off decides, and size on your iPhone may rule out Pocket TTS.

## 3. Studio narration for the starter library (free)

The starter books are narrated once, ahead of time, with larger open models. The result is shipped as audio plus timing maps.

- **Models to audition:** Qwen3-TTS (Apache-2.0, Italian among 10 languages) and Chatterbox Multilingual (MIT, about 0.5B, Italian; outputs carry an inaudible watermark). Pocket TTS's 24-layer Italian model is a third option.
- **Where it runs:** your own computer, if it has a capable GPU or Apple Silicon, or a free cloud notebook. Kaggle has offered a free GPU quota (30 hours a week per NVIDIA's 2020 article; the current quota is to check). There are no paid GPUs. If free options prove too slow, I'll tell you and you decide.
- **Process per story:**
  1. Normalise the text.
  2. Apply the pronunciation lexicon.
  3. Render sentence by sentence.
  4. Automatically check by transcribing the audio back with Whisper (run offline on the same machine) and comparing word error rate against the text.
  5. Re-render any sentence with an error rate above 5%.
  6. A human listening pass on chapter 1.
- **Size:** about 22 MB per hour at 48 kbps mono. A starter shelf of about 10 hours is about 220 MB, downloaded per book, not all at once.

## 4. Arabic audio

Glosses in fusha can be spoken by Supertonic 3, if it passes a quality check by a fusha speaker (you or someone you trust). Otherwise Arabic glosses stay text-only. Leggo never uses dialect voices.

## 5. Rendering pipeline (on the device)

```
text → normaliser (numbers, dates, abbreviations, roman numerals, symbols)
     → lexicon (names, foreign words, stress marks)
     → sentence queue (current chapter first, then the next two)
     → voice model in voice.worker → PCM
     → pauses by punctuation → encoder (AAC or MP3) → OPFS chapter file
     → timing map (sentenceId, startMs, endMs) → IndexedDB
```

- Instant mode plays sentence clips while the chapter file is being built (ARCHITECTURE.md §6).
- Rendering runs only while Leggo is open. Today shows "Ready for locked listening: chapters 3 to 5". A "Prepare this book" button renders ahead, with an estimate in minutes based on your phone's measured speed.
- The cache is per book and per voice, with a storage view and a delete option. It is evicted least-recently-used beyond a limit you set (default 2 GB).

## 6. Pronunciation lexicon

- A per-book lexicon and a global one, editable in Voice Studio. Example: *Giulia* → normal; *Lucca* → stress on the first syllable; *GPS* → "gi pi esse".
- Italian stress marks are inserted for ambiguous words where the model reads stress wrongly (found in the bake-off).
- Number reading uses Italian rules (*1883* → "milleottocentottantatré").

## 7. Voice Studio

- Audition every installed or downloadable voice on the same paragraph, or on a sentence you choose.
- Each voice shows its tier, size, speed on this phone, licence, and whether it is installed.
- Set a default voice, a default per book, and a default speed.
- Labels: "On-device voice", "Studio narration (made with Qwen3-TTS)", and so on. Nothing is called a human narrator unless it is one.

## 8. What is ruled out, and why

- **Paid voice services** such as ElevenLabs: excluded by your answer.
- **Azzurra (Cartesia):** CC BY-NC-SA, so no commercial use, and about 2B parameters.
- **Piper it_IT dii (high):** CC BY-NC-SA, so no commercial use.
- **Meta MMS-TTS:** no Italian model, and CC BY-NC.
- **XTTS-v2 (Coqui):** Coqui Public Model License, which bars commercial use.
- **Sibilia-TTS:** Apache-2.0 but about 2B parameters, far too large for a phone. Possible only for studio narration.
- **Kokoro-82M as is:** its own Italian voices are graded C. The Kokoro-based Canora and Teacher in the Loop are tested instead.
- **MOSS-TTS-Nano:** not yet licensed for redistribution.
- **Cloning a real person's voice** without their written consent.
- **Web Speech API voices as the main narrator.** They can't be captured to a file, so they would stop with the screen locked. They remain an option for tapping a single word.

## 9. Bake-off protocol (milestone 0)

- **Material:**
  - Three passages: an A2 starter paragraph, dialogue with names and numbers, and a literary paragraph from Collodi.
  - Plus 20 tricky words (stress pairs such as *àncora*/*ancóra*, and clitic clusters).
- **Measures:**
  - Real-time factor in Safari on your iPhone (WebGPU and WebAssembly).
  - First-audio latency.
  - Download size.
  - Memory peak.
  - Battery drain per rendered hour.
- **Listening:**
  - You rate each blind sample from 1 to 5 for naturalness and for clarity for a learner.
  - Optionally a second listener.
  - The scores pick the default; I report the numbers, not my impressions.

## Sources (opened 14 December 2026)

- Supertonic 3 browser guide: https://offlinetts.com/blog/supertonic-3-browser-tts-guide/
- Supertonic 3 language table (sherpa-onnx): https://csukuangfj.github.io/sherpa/onnx/tts/supertonic.html
- Supertonic 3 MLX card (licence "openrail"): https://huggingface.co/mlx-community/supertonic-3
- Pocket TTS: https://kyutai-labs.github.io/pocket-tts/ and https://raw.githubusercontent.com/kyutai-labs/pocket-tts/main/README.md
- tiny-voca-it: https://carbogninalberto.github.io/tiny-voca-it/
- MOSS-TTS-Nano: https://github.com/OpenMOSS/MOSS-TTS-Nano
- kokoro-js README: https://cdn.jsdelivr.net/npm/kokoro-js@1.2.0/README.md
- piper-tts-web: https://github.com/Mintplex-Labs/piper-tts-web
- Kaggle GPU quota (2020): https://developer.nvidia.com/blog/how-kaggle-makes-gpus-accessible-to-5-million-data-scientists/
- Hugging Face model cards (read 14 December 2026):
  - Supertonic 3: https://huggingface.co/Supertone/supertonic-3
  - Pocket TTS Italian ONNX: https://huggingface.co/Phoonnx/pockettts-it-kyutai-unicode
  - Canora Italian: https://huggingface.co/empiriolabsai/canora-italian
  - Teacher in the Loop: https://huggingface.co/MithrilMan/teacher-in-the-loop
  - Piper paola: https://huggingface.co/Phoonnx/vits-it_it-paola-espeak-v2
  - Piper serena: https://huggingface.co/committa/it_IT-serena-medium
  - Piper italiano: https://huggingface.co/kirys79/piper_italiano
  - Piper dii: https://huggingface.co/csukuangfj/vits-piper-it_IT-dii-high
  - Kokoro voices: https://huggingface.co/hexgrad/Kokoro-82M/blob/main/VOICES.md
  - MMS-TTS: https://huggingface.co/facebook/mms-tts
  - XTTS-v2: https://huggingface.co/coqui/XTTS-v2
  - Sibilia-TTS: https://huggingface.co/DeepMount00/Sibilia-TTS
  - Azzurra: https://huggingface.co/cartesia/azzurra-voice
- Earlier sources (Chatterbox, Qwen3-TTS) are listed in the discovery doc.

## Not verified yet

- How any voice sounds.
- Speed and battery use in Safari on your iPhone.
- The full OpenRAIL-M use restrictions of Supertonic 3.
- Pocket TTS's licence on Kyutai's own card (seen only as cited by the repackager).
- Whether Pocket TTS and Canora run in Safari within an iPhone's memory.
- Kaggle's current free quota.
- WebCodecs AAC encoding in Safari.
