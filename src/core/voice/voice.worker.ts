/// <reference lib="webworker" />
/**
 * Runs the on-device voice away from the page: text to phonemes, then the Piper model through
 * ONNX Runtime's WebAssembly build, one sentence at a time. Everything it needs (model, settings,
 * pronunciation list and the runtime itself) is handed over from the device's own storage, so it
 * works offline and sends nothing anywhere.
 */
import * as ort from 'onnxruntime-web/wasm';
import { normaliseForSpeech } from '../lang/normalise';
import { parseLexicon, textToPhonemes, type PhonemeLexicon } from './g2p';
import { phonemeIds, type PiperConfig } from './piper';

export type VoiceRequest =
  | { type: 'init'; model: ArrayBuffer; config: PiperConfig; lexicon: string; wasm: ArrayBuffer }
  | { type: 'speak'; id: number; text: string; userLexicon: { term: string; spoken: string }[]; lengthScale: number };

export type VoiceReply =
  | { type: 'ready'; loadMs: number }
  | { type: 'audio'; id: number; samples: Float32Array; rate: number; computeMs: number; phonemes: string }
  | { type: 'error'; id?: number; message: string };

let session: ort.InferenceSession | null = null;
let config: PiperConfig | null = null;
let lexicon: PhonemeLexicon = new Map();

const post = (msg: VoiceReply, transfer: Transferable[] = []) => (self as unknown as DedicatedWorkerGlobalScope).postMessage(msg, transfer);

self.onmessage = async (e: MessageEvent<VoiceRequest>) => {
  const msg = e.data;
  if (msg.type === 'init') {
    try {
      const t0 = performance.now();
      ort.env.wasm.numThreads = 1;
      ort.env.wasm.proxy = false;
      ort.env.wasm.wasmBinary = msg.wasm;
      session = await ort.InferenceSession.create(new Uint8Array(msg.model), { executionProviders: ['wasm'], graphOptimizationLevel: 'all' });
      config = msg.config;
      lexicon = parseLexicon(msg.lexicon);
      post({ type: 'ready', loadMs: Math.round(performance.now() - t0) });
    } catch (err) {
      post({ type: 'error', message: err instanceof Error ? err.message : String(err) });
    }
    return;
  }
  if (msg.type === 'speak') {
    if (!session || !config) {
      post({ type: 'error', id: msg.id, message: 'The voice is not loaded' });
      return;
    }
    try {
      const t0 = performance.now();
      const phonemes = textToPhonemes(normaliseForSpeech(msg.text, msg.userLexicon), lexicon);
      const ids = phonemeIds(phonemes, config.phoneme_id_map);
      const inf = config.inference ?? {};
      const feeds = {
        input: new ort.Tensor('int64', BigInt64Array.from(ids.map(BigInt)), [1, ids.length]),
        input_lengths: new ort.Tensor('int64', BigInt64Array.from([BigInt(ids.length)]), [1]),
        scales: new ort.Tensor('float32', Float32Array.from([inf.noise_scale ?? 0.667, msg.lengthScale, inf.noise_w ?? 0.8]), [3])
      };
      const out = await session.run(feeds);
      const tensor = out[session.outputNames[0]!]!;
      const samples = new Float32Array(tensor.data as Float32Array);
      post(
        { type: 'audio', id: msg.id, samples, rate: config.audio.sample_rate, computeMs: Math.round(performance.now() - t0), phonemes },
        [samples.buffer]
      );
    } catch (err) {
      post({ type: 'error', id: msg.id, message: err instanceof Error ? err.message : String(err) });
    }
  }
};
