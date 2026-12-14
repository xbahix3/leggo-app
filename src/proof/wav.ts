/** 16-bit PCM WAV encoder (mono). */
export function encodeWav(samples: Float32Array, sampleRate: number): Uint8Array<ArrayBuffer> {
  const buf = new ArrayBuffer(44 + samples.length * 2);
  const v = new DataView(buf);
  const w = (o: number, s: string) => [...s].forEach((c, i) => v.setUint8(o + i, c.charCodeAt(0)));
  w(0, 'RIFF');
  v.setUint32(4, 36 + samples.length * 2, true);
  w(8, 'WAVE');
  w(12, 'fmt ');
  v.setUint32(16, 16, true);
  v.setUint16(20, 1, true);
  v.setUint16(22, 1, true);
  v.setUint32(24, sampleRate, true);
  v.setUint32(28, sampleRate * 2, true);
  v.setUint16(32, 2, true);
  v.setUint16(34, 16, true);
  w(36, 'data');
  v.setUint32(40, samples.length * 2, true);
  for (let i = 0; i < samples.length; i++) {
    const s = Math.max(-1, Math.min(1, samples[i] ?? 0));
    v.setInt16(44 + i * 2, s < 0 ? s * 0x8000 : s * 0x7fff, true);
  }
  return new Uint8Array(buf);
}

/**
 * A test "chapter": every 5 seconds, N soft beeps (N = chapter number), so you can hear
 * which chapter is playing with the screen locked. Rendered on the device, nothing downloaded.
 */
export function renderTestChapter(chapter: number, seconds: number, sampleRate = 16000): Float32Array {
  const out = new Float32Array(seconds * sampleRate);
  const freq = 440 + chapter * 110;
  for (let t0 = 0.5; t0 < seconds; t0 += 5) {
    for (let k = 0; k < chapter; k++) {
      const start = Math.floor((t0 + k * 0.28) * sampleRate);
      const len = Math.floor(0.16 * sampleRate);
      for (let i = 0; i < len && start + i < out.length; i++) {
        const env = Math.sin((Math.PI * i) / len);
        out[start + i] = 0.25 * env * Math.sin((2 * Math.PI * freq * i) / sampleRate);
      }
    }
  }
  return out;
}
