/// <reference lib="webworker" />
/**
 * Translates sentences on the device with an Opus-MT model through ONNX Runtime's WebAssembly
 * build. The model, its tokenizer and the runtime are handed over from the device's own storage;
 * nothing is sent anywhere.
 */
import * as ort from 'onnxruntime-web/wasm';
import { Tokenizer } from '@huggingface/tokenizers';
import { cleanTarget, greedyDecode, prepareSource, type Seq2Seq } from './marian';

export interface MarianConfig {
  decoder_start_token_id: number;
  eos_token_id: number;
  pad_token_id: number;
}

export type TranslateRequest =
  | { type: 'init'; encoder: ArrayBuffer; decoder: ArrayBuffer; tokenizer: object; tokenizerConfig: object; config: MarianConfig; wasm: ArrayBuffer }
  | { type: 'translate'; id: number; text: string };

export type TranslateReply =
  | { type: 'ready'; loadMs: number }
  | { type: 'text'; id: number; text: string; computeMs: number }
  | { type: 'error'; id?: number; message: string };

let encoder: ort.InferenceSession | null = null;
let decoder: ort.InferenceSession | null = null;
let tokenizer: Tokenizer | null = null;
let config: MarianConfig | null = null;

const post = (msg: TranslateReply) => (self as unknown as DedicatedWorkerGlobalScope).postMessage(msg);
const int64 = (ids: number[]) => new ort.Tensor('int64', BigInt64Array.from(ids.map(BigInt)), [1, ids.length]);

type Encoded = { hidden: ort.Tensor; mask: ort.Tensor };

const model: Seq2Seq<Encoded> = {
  async encode(ids) {
    const mask = int64(ids.map(() => 1));
    const out = await encoder!.run({ input_ids: int64(ids), attention_mask: mask });
    return { hidden: out.last_hidden_state!, mask };
  },
  async next(enc, decoded) {
    const out = await decoder!.run({ input_ids: int64(decoded), encoder_attention_mask: enc.mask, encoder_hidden_states: enc.hidden });
    const logits = out.logits!;
    const vocab = logits.dims[2]!;
    const data = logits.data as Float32Array;
    return data.subarray((decoded.length - 1) * vocab, decoded.length * vocab);
  }
};

self.onmessage = async (e: MessageEvent<TranslateRequest>) => {
  const msg = e.data;
  if (msg.type === 'init') {
    try {
      const t0 = performance.now();
      ort.env.wasm.numThreads = 1;
      ort.env.wasm.proxy = false;
      ort.env.wasm.wasmBinary = msg.wasm;
      const opts: ort.InferenceSession.SessionOptions = { executionProviders: ['wasm'], graphOptimizationLevel: 'all' };
      encoder = await ort.InferenceSession.create(new Uint8Array(msg.encoder), opts);
      decoder = await ort.InferenceSession.create(new Uint8Array(msg.decoder), opts);
      tokenizer = new Tokenizer(msg.tokenizer, msg.tokenizerConfig);
      config = msg.config;
      post({ type: 'ready', loadMs: Math.round(performance.now() - t0) });
    } catch (err) {
      post({ type: 'error', message: err instanceof Error ? err.message : String(err) });
    }
    return;
  }
  try {
    if (!tokenizer || !config) throw new Error('The translator is not ready');
    const t0 = performance.now();
    const ids = [...tokenizer.encode(prepareSource(msg.text)).ids];
    if (ids[ids.length - 1] !== config.eos_token_id) ids.push(config.eos_token_id);
    const out = await greedyDecode(model, ids.slice(0, 256), {
      start: config.decoder_start_token_id,
      eos: config.eos_token_id,
      banned: [config.pad_token_id],
      maxTokens: Math.min(256, ids.length * 3 + 10)
    });
    post({ type: 'text', id: msg.id, text: cleanTarget(tokenizer.decode(out, { skip_special_tokens: true })), computeMs: Math.round(performance.now() - t0) });
  } catch (err) {
    post({ type: 'error', id: msg.id, message: err instanceof Error ? err.message : String(err) });
  }
};
