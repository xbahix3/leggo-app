#!/usr/bin/env python3
"""Speaks one sentence with Piper 1.5+ (pip package piper-tts) into a 16-bit mono WAV file.

Used by render-narration.mjs in the narration workflow only; nothing here ships in the app.
Paola's model card asks for Piper 1.5 or newer, whose phonemizer matches what she was trained on.

Usage: python3 scripts/piper-say.py <voice.onnx> <out.wav> <length scale> [phonemes.tsv] < text
With a phonemes file, appends "text<TAB>phonemes" so the app's own phonemizer can be compared.
"""
import sys
import wave

from piper import PiperVoice, SynthesisConfig

model, out, length_scale = sys.argv[1], sys.argv[2], float(sys.argv[3])
phonemes_file = sys.argv[4] if len(sys.argv) > 4 else None
text = sys.stdin.read().strip()

voice = PiperVoice.load(model)
config = SynthesisConfig(length_scale=length_scale, normalize_audio=False)
phonemes = []
with wave.open(out, "wb") as wav:
    first = True
    for chunk in voice.synthesize(text, syn_config=config):
        if first:
            wav.setnchannels(1)
            wav.setsampwidth(2)
            wav.setframerate(chunk.sample_rate)
            first = False
        wav.writeframes(chunk.audio_int16_bytes)
        phonemes.append("".join(chunk.phonemes))
if phonemes_file:
    with open(phonemes_file, "a", encoding="utf-8") as f:
        f.write(f"{text}\t{' | '.join(phonemes)}\n")
