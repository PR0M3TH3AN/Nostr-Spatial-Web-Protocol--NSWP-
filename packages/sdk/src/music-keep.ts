/**
 * A singer's part, kept small in the visitor's browser (a review: 188 MB of float for a choir "is too
 * much to put in someone's phone unasked"). Each part is kept once, compressed, by the archive's own key for it (the
 * hash of the singer's inputs and the engine), and nothing is kept in float form:
 *
 * - **Opus**, mono, 48 kbit/s, through the browser's WebCodecs `AudioEncoder`, where it has one: about 0.65 MB for the
 *   Doxology's 108 s, about 8 MB the choir of twelve.
 * - **16-bit, mono, 24 kHz**, where it has none: about 5.2 MB a singer, about 62 MB the choir. Plainly larger; said so.
 *
 * Where the browser refuses the space (its quota, a private window, storage turned off), the part is used for this
 * visit from memory and made again next time: `keep` says false, and a world may say so. Never an error to the visitor.
 */

export const KEEP_DB = "nswp-music";
const STORE = "parts";
/** The fallback's rate: half the engine's, a voice's range is well inside it. */
export const PCM_RATE = 24000;

/** A part as kept. */
export type Kept =
  | { codec: "opus"; rate: number; frames: number; description: ArrayBuffer | null; chunks: { t: number; d: number; data: ArrayBuffer }[] }
  | { codec: "pcm16"; rate: number; frames: number; data: ArrayBuffer }
  /** A part its world served made (`music-served.ts`), kept as it came: WebM holding Opus, read back by Web Audio. */
  | { codec: "webm"; rate: number; frames: number; data: ArrayBuffer };

/** Its size in bytes, as kept. */
export const keptBytes = (k: Kept): number => (k.codec === "opus" ? k.chunks.reduce((n, c) => n + c.data.byteLength, 0) + (k.description?.byteLength ?? 0) : k.data.byteLength);

/** 48 kHz float to 24 kHz 16-bit: each pair of samples averaged (a plain low-pass before halving), clipped. */
export function toPcm16(samples: Float32Array, rate: number): { rate: number; data: Int16Array } {
  const step = Math.max(1, Math.round(rate / PCM_RATE));
  const out = new Int16Array(Math.ceil(samples.length / step));
  for (let i = 0, o = 0; i < samples.length; i += step, o++) {
    let sum = 0;
    let n = 0;
    for (let k = 0; k < step && i + k < samples.length; k++, n++) sum += samples[i + k];
    const v = Math.max(-1, Math.min(1, sum / n));
    out[o] = Math.round(v * 32767);
  }
  return { rate: rate / step, data: out };
}

/** 16-bit back to float, at its own rate (Web Audio plays a buffer at any rate). */
export function fromPcm16(data: Int16Array): Float32Array {
  const out = new Float32Array(data.length);
  for (let i = 0; i < data.length; i++) out[i] = data[i] / 32767;
  return out;
}

/** Whether this browser can keep a part as Opus. */
export async function canOpus(rate: number): Promise<boolean> {
  const AE = (globalThis as { AudioEncoder?: { isConfigSupported(c: unknown): Promise<{ supported?: boolean }> } }).AudioEncoder;
  if (!AE || !(globalThis as { AudioDecoder?: unknown }).AudioDecoder) return false;
  try {
    return (await AE.isConfigSupported({ codec: "opus", sampleRate: rate, numberOfChannels: 1, bitrate: 48000 })).supported === true;
  } catch {
    return false;
  }
}

/** A part made smaller to keep: Opus where the browser can, else 16-bit at 24 kHz. */
export async function compress(samples: Float32Array, rate: number): Promise<Kept> {
  if (await canOpus(rate)) {
    const chunks: { t: number; d: number; data: ArrayBuffer }[] = [];
    let description: ArrayBuffer | null = null;
    const enc = new AudioEncoder({
      output: (chunk, meta) => {
        const data = new ArrayBuffer(chunk.byteLength);
        chunk.copyTo(data);
        chunks.push({ t: chunk.timestamp, d: chunk.duration ?? 0, data });
        const desc = meta?.decoderConfig?.description;
        if (desc && !description) description = desc instanceof ArrayBuffer ? desc.slice(0) : new Uint8Array((desc as ArrayBufferView).buffer).slice().buffer;
      },
      error: (e) => {
        throw e;
      },
    });
    enc.configure({ codec: "opus", sampleRate: rate, numberOfChannels: 1, bitrate: 48000 });
    const block = rate; // a second at a time
    for (let i = 0; i < samples.length; i += block) {
      const part = samples.subarray(i, Math.min(samples.length, i + block));
      const data = new AudioData({ format: "f32-planar", sampleRate: rate, numberOfFrames: part.length, numberOfChannels: 1, timestamp: Math.round((i / rate) * 1e6), data: part.slice() });
      enc.encode(data);
      data.close();
    }
    await enc.flush();
    enc.close();
    return { codec: "opus", rate, frames: samples.length, description, chunks };
  }
  const p = toPcm16(samples, rate);
  return { codec: "pcm16", rate: p.rate, frames: p.data.length, data: p.data.buffer as ArrayBuffer };
}

/** A kept part back to samples, at the rate it was kept at. */
export async function expand(k: Kept): Promise<{ samples: Float32Array; rate: number }> {
  if (k.codec === "pcm16") return { samples: fromPcm16(new Int16Array(k.data)), rate: k.rate };
  if (k.codec === "webm") {
    const b = await new OfflineAudioContext(1, 1, k.rate).decodeAudioData(k.data.slice(0));
    return { samples: b.getChannelData(0), rate: b.sampleRate };
  }
  const out = new Float32Array(k.frames);
  let at = 0;
  const dec = new AudioDecoder({
    output: (d) => {
      const n = Math.min(d.numberOfFrames, out.length - at);
      if (n > 0) {
        const tmp = new Float32Array(d.numberOfFrames);
        d.copyTo(tmp, { planeIndex: 0, format: "f32-planar" });
        out.set(tmp.subarray(0, n), at);
        at += n;
      }
      d.close();
    },
    error: (e) => {
      throw e;
    },
  });
  dec.configure({ codec: "opus", sampleRate: k.rate, numberOfChannels: 1, ...(k.description ? { description: k.description } : {}) });
  for (const c of k.chunks) dec.decode(new EncodedAudioChunk({ type: "key", timestamp: c.t, duration: c.d, data: c.data }));
  await dec.flush();
  dec.close();
  return { samples: out, rate: k.rate };
}

const open = () =>
  new Promise<IDBDatabase>((ok, no) => {
    const r = indexedDB.open(KEEP_DB, 1);
    r.onupgradeneeded = () => r.result.createObjectStore(STORE);
    r.onsuccess = () => ok(r.result);
    r.onerror = () => no(r.error);
  });

/** The part kept under `key`, or null (none kept, or no storage here). */
export async function recall(key: string): Promise<Kept | null> {
  try {
    const db = await open();
    return await new Promise<Kept | null>((ok) => {
      const q = db.transaction(STORE).objectStore(STORE).get(key);
      q.onsuccess = () => ok((q.result as Kept | undefined) ?? null);
      q.onerror = () => ok(null);
    });
  } catch {
    return null;
  }
}

/** Keeps a part; false where the browser refused the space (then it is used from memory this visit only). */
export async function keep(key: string, k: Kept): Promise<boolean> {
  try {
    const db = await open();
    return await new Promise<boolean>((ok) => {
      const tx = db.transaction(STORE, "readwrite");
      tx.objectStore(STORE).put(k, key);
      tx.oncomplete = () => ok(true);
      tx.onerror = () => ok(false);
      tx.onabort = () => ok(false);
    });
  } catch {
    return false;
  }
}

/** Forgets every kept part (a line by the stage: "Forget this music"). */
export async function forgetAll(): Promise<void> {
  try {
    const db = await open();
    await new Promise<void>((ok) => {
      const tx = db.transaction(STORE, "readwrite");
      tx.objectStore(STORE).clear();
      tx.oncomplete = () => ok();
      tx.onerror = () => ok();
    });
  } catch {
    /* nothing kept */
  }
}
