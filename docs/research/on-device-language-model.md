# A small language model on the phone: research note (parked)

Status: parked in M8. Leggo's explanations stay rule-based and hand-written. Nothing here is built.

## The question

Could a small open language model, running in the browser on the iPhone, explain a sentence
("why *fosse* and not *era*?") better than Leggo's grammar notes, without sending text anywhere?

## What it would take

- A model of roughly 0.5 to 2 billion parameters, quantized to 4 bits: about 0.4 to 1.2 GB to
  download once, and a similar amount of memory while it runs.
- A runtime in the browser: WebGPU (through transformers.js, WebLLM or ONNX Runtime Web) or
  WebAssembly on the processor, which is several times slower.
- Candidates to try: multilingual instruction models in that size range from the Qwen, Gemma and
  SmolLM families. Their Italian is usable; their Arabic, and fusha explanations in particular,
  need checking sentence by sentence.

## Why it is parked

1. **Correctness.** Small models state grammar wrongly with confidence. A wrong explanation teaches
   the wrong thing, and A1 to B1 learners can't catch it. Leggo's notes are checked by hand
   (151 patterns, about 98% precision on the starter stories).
2. **The phone.** Safari gives a web page far less memory than a native app, and a page that uses
   too much is reloaded. A 1 GB model next to the reader, the dictionary and a voice is a real risk.
   Battery and heat during long reading sessions are another.
3. **Arabic.** The brief asks for fusha explanations equal to the English ones. Small models are
   weakest exactly there.
4. **Size.** It would be the largest download in the app by far, for a feature the rule-based notes
   already cover for the common cases.

## What would reopen it

- A model that, in an automated check like `translation-eval`, explains a fixed set of sentences
  with checked answers at a high rate in both languages.
- Measured memory and speed on your iPhone (a test page like M0's), not in CI.
- If it ships, it would be an opt-in download with its size and a warning shown first, used only on
  request, and every answer labelled as the model's, not Leggo's.
