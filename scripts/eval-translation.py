"""
Measures how close open Opus-MT translation models come to Leggo's hand-written translations of the
starter stories (chrF, 0 to 100, higher is closer). Runs only in the `translation-eval` workflow;
nothing here ships in the app. The point is to decide, with numbers, whether a model is good enough
to offer as an opt-in "translate this sentence" for imported books, and with what warning.

Usage: python scripts/eval-translation.py <out.json>
"""
import glob
import json
import re
import sys
import time

import sacrebleu
from transformers import MarianMTModel, MarianTokenizer

rows = []
for path in sorted(glob.glob("src/content/stories/*.json")):
    story = json.load(open(path, encoding="utf-8"))
    for version, chapters in (("original", story["chapters"]), ("easier", story.get("easier", {}).get("chapters", []))):
        for ch in chapters:
            for para in ch["paragraphs"]:
                for it, en, ar in para:
                    rows.append({"story": story["id"], "version": version, "level": story["level"], "it": it, "en": en, "ar": ar})


def load(name):
    return MarianTokenizer.from_pretrained(name), MarianMTModel.from_pretrained(name).eval()


def translate(model, texts, batch=16):
    tok, net = model
    out = []
    for i in range(0, len(texts), batch):
        enc = tok(texts[i : i + batch], return_tensors="pt", padding=True, truncation=True)
        gen = net.generate(**enc, num_beams=1, max_new_tokens=128)
        out += tok.batch_decode(gen, skip_special_tokens=True)
    return out


report = {"sentences": len(rows), "systems": {}}
src = [r["it"] for r in rows]
t0 = time.time()
it_en = translate(load("Helsinki-NLP/opus-mt-it-en"), src)
report["systems"]["it-en"] = {"chrF": round(sacrebleu.corpus_chrf(it_en, [[r["en"] for r in rows]]).score, 1), "seconds": round(time.time() - t0, 1)}

# What the app does: plain quotation marks in, stray music notes out (see src/core/translate/marian.ts).
norm = lambda t: re.sub(r"\s+", " ", re.sub(r"[«»“”„]", '"', t)).strip()
clean = lambda t: re.sub(r"\s+([,.!?;:])", r"\1", re.sub(r"\s+", " ", t.replace("♪", ""))).strip()
it_en_app = [clean(x) for x in translate(load("Helsinki-NLP/opus-mt-it-en"), [norm(x) for x in src])]
report["systems"]["it-en as the app does it"] = {"chrF": round(sacrebleu.corpus_chrf(it_en_app, [[r["en"] for r in rows]]).score, 1)}

try:
    t0 = time.time()
    it_ar = translate(load("Helsinki-NLP/opus-mt-it-ar"), src)
    report["systems"]["it-ar direct"] = {"chrF": round(sacrebleu.corpus_chrf(it_ar, [[r["ar"] for r in rows]]).score, 1), "seconds": round(time.time() - t0, 1)}
except Exception as e:  # the model may need a target-language token or may not load
    it_ar = None
    report["systems"]["it-ar direct"] = {"error": str(e)[:300]}

t0 = time.time()
pivot = translate(load("Helsinki-NLP/opus-mt-en-ar"), it_en)
report["systems"]["it-en-ar pivot"] = {"chrF": round(sacrebleu.corpus_chrf(pivot, [[r["ar"] for r in rows]]).score, 1), "seconds": round(time.time() - t0, 1)}

# Same measure between two human-quality references gives a sense of scale: the English of the
# original story against the English of its easier retelling is NOT comparable, so instead report
# per-level scores, which show whether harder sentences fare worse.
for level in sorted({r["level"] for r in rows}):
    idx = [i for i, r in enumerate(rows) if r["level"] == level and r["version"] == "original"]
    if idx:
        report["systems"]["it-en"][f"chrF {level}"] = round(sacrebleu.corpus_chrf([it_en[i] for i in idx], [[rows[i]["en"] for i in idx]]).score, 1)

report["samples"] = [
    {"it": rows[i]["it"], "ref_en": rows[i]["en"], "mt_en": it_en[i], "ref_ar": rows[i]["ar"], "mt_ar_direct": it_ar[i] if it_ar else None, "mt_ar_pivot": pivot[i]}
    for i in range(0, len(rows), max(1, len(rows) // 25))
]
json.dump(report, open(sys.argv[1], "w", encoding="utf-8"), ensure_ascii=False, indent=1)
print(json.dumps(report["systems"], indent=1))
for s in report["samples"]:
    print("\nIT ", s["it"], "\nEN*", s["ref_en"], "\nEN ", s["mt_en"], "\nAR*", s["ref_ar"], "\nAR1", s["mt_ar_direct"], "\nAR2", s["mt_ar_pivot"])
