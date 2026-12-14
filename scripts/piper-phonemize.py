#!/usr/bin/env python3
"""Phonemizes many texts with Piper 1.5+'s own phonemizer (pip package piper-tts), the one the
voice was trained with. Runs in the voice-lexicon workflow only; nothing here ships in the app.

Usage: python3 scripts/piper-phonemize.py <voice.onnx> <texts.txt> <out.jsonl>
Each input line is one text. Each output line is {"text": ..., "tokens": [[...], ...]}: the
phoneme tokens Piper feeds the voice, one list per sentence.
"""
import json
import sys

from piper import PiperVoice

voice = PiperVoice.load(sys.argv[1])
with open(sys.argv[2], encoding="utf-8") as src, open(sys.argv[3], "w", encoding="utf-8") as out:
    for line in src:
        text = line.rstrip("\n")
        out.write(json.dumps({"text": text, "tokens": voice.phonemize(text)}, ensure_ascii=False) + "\n")
