/**
 * Greedy decoding for Opus-MT (Marian) translation models, kept apart from ONNX Runtime so it can
 * be tested with a stand-in model. The worker supplies the real encoder and decoder.
 */

export interface Seq2Seq<E> {
  /** Runs the encoder once over the source token ids. */
  encode(ids: number[]): Promise<E>;
  /** Returns the decoder's scores for the next token, given everything decoded so far. */
  next(encoded: E, decoded: number[]): Promise<Float32Array>;
}

export interface DecodeOptions {
  start: number;
  eos: number;
  /** Tokens the model must never produce (Marian bans its padding token). */
  banned: number[];
  maxTokens: number;
}

export async function greedyDecode<E>(model: Seq2Seq<E>, source: number[], opts: DecodeOptions): Promise<number[]> {
  const encoded = await model.encode(source);
  const out = [opts.start];
  const banned = new Set(opts.banned);
  for (let step = 0; step < opts.maxTokens; step++) {
    const scores = await model.next(encoded, out);
    let best = -1;
    let bestScore = -Infinity;
    for (let i = 0; i < scores.length; i++) {
      if (banned.has(i)) continue;
      const s = scores[i]!;
      if (s > bestScore) {
        bestScore = s;
        best = i;
      }
    }
    if (best === opts.eos || best < 0) break;
    out.push(best);
    // A model stuck repeating one token: stop rather than fill the sentence with it.
    if (out.length > 8 && out.slice(-6).every((t) => t === best)) break;
  }
  return out.slice(1);
}

/**
 * Opus-MT was trained largely on film subtitles, where «...» often marked song lyrics: given
 * Italian quotation marks it answers with ♪. Plain quotes avoid that; any stray notes are removed.
 */
export function prepareSource(text: string): string {
  return text.replace(/[«»“”„]/g, '"').replace(/\s+/g, ' ').trim();
}

export function cleanTarget(text: string): string {
  return text.replace(/♪/g, '').replace(/\s+/g, ' ').replace(/\s+([,.!?;:])/g, '$1').trim();
}
