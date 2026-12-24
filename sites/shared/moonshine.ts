/**
 * Moonshine Tiny in a page: a stretch of speech into words, all at once after a pause (docs/backlog/the-keyboard-in-vr.md,
 * "Speak"). It takes the engine (onnxruntime-web) and the model's files from its caller, and fetches nothing itself.
 * English only. Fed as Hugging Face's transformers.js feeds the same files.
 */
import { HEARD_RATE } from "../../packages/sdk/src/listen.js";

/** As much of onnxruntime-web as is used here. */
interface OrtTensor {
  readonly data: unknown;
  readonly dims: readonly number[];
}
interface OrtSession {
  readonly inputNames: readonly string[];
  run(feeds: Record<string, OrtTensor>): Promise<Record<string, OrtTensor>>;
}
export interface OrtEngine {
  Tensor: new (type: string, data: Float32Array | BigInt64Array | Uint8Array, dims: number[]) => OrtTensor;
  InferenceSession: { create(model: Uint8Array, options?: object): Promise<OrtSession> };
}
export interface MoonshineFiles {
  encoder: Uint8Array;
  decoder: Uint8Array;
  /** tokenizer.json and config.json, read. */
  tokenizer: unknown;
  config: unknown;
}
export interface MoonshineHeard {
  text: string;
  /** It was stopped by the limit, and not by having come to an end: the last words may be missing, or be nonsense. */
  cut: boolean;
}
export interface Moonshine {
  hear(sound: Int16Array): Promise<MoonshineHeard>;
}

/** The makers' own limit, so that it can't say the same words for ever: this many pieces of words for a second of sound. */
const PIECES_A_SECOND = 6.5;
/** Shorter than this isn't speech, and the model can't take it. */
const LEAST_S = 0.1;

type Json = Record<string, unknown>;
const part = (v: unknown): Json => (v && typeof v === "object" ? (v as Json) : {});

/** The pieces' numbers into text, by the tokenizer's own rules. One it doesn't know is a fault, not a guess. */
export function moonshineText(tokenizer: unknown): (ids: readonly number[]) => string {
  const t = part(tokenizer);
  const pieces: string[] = [];
  for (const [piece, id] of Object.entries(part(part(t.model).vocab))) pieces[Number(id)] = piece;
  const marks = new Set<number>();
  for (const a of (t.added_tokens as Json[] | undefined) ?? []) {
    pieces[Number(a.id)] = String(a.content);
    if (a.special) marks.add(Number(a.id));
  }
  const decoder = part(t.decoder);
  const rules = decoder.type === "Sequence" ? (decoder.decoders as Json[]) : [decoder];
  for (const r of rules) if (!["Replace", "ByteFallback", "Fuse", "Strip"].includes(String(r.type))) throw new Error(`the tokenizer has a rule that isn't known here: ${String(r.type)}`);
  return (ids) => {
    let all = ids.filter((id) => !marks.has(id)).map((id) => pieces[id] ?? "");
    for (const r of rules) {
      if (r.type === "Replace") {
        const from = part(r.pattern).String;
        if (typeof from !== "string") throw new Error("the tokenizer replaces by a pattern, which isn't known here");
        all = all.map((p) => p.replaceAll(from, String(r.content)));
      } else if (r.type === "ByteFallback") {
        // A letter it has no piece for comes as its bytes, one piece each.
        const out: string[] = [];
        let bytes: number[] = [];
        const flush = () => {
          if (bytes.length) out.push(new TextDecoder().decode(Uint8Array.from(bytes)));
          bytes = [];
        };
        for (const p of all) {
          const byte = /^<0x([0-9A-F]{2})>$/i.exec(p);
          if (byte) bytes.push(parseInt(byte[1]!, 16));
          else (flush(), out.push(p));
        }
        flush();
        all = out;
      } else if (r.type === "Fuse") all = [all.join("")];
      else {
        const sign = String(r.content);
        all = all.map((p) => {
          let from = 0;
          let to = p.length;
          for (let i = 0; i < Number(r.start) && p.startsWith(sign, from); i++) from += sign.length;
          for (let i = 0; i < Number(r.stop) && to > from && p.slice(from, to).endsWith(sign); i++) to -= sign.length;
          return p.slice(from, to);
        });
      }
    }
    return all.join("").trim();
  };
}

export async function createMoonshine(ort: OrtEngine, files: MoonshineFiles, options: object = { executionProviders: ["wasm"] }): Promise<Moonshine> {
  const c = part(files.config);
  const heads = Number(c.decoder_num_key_value_heads);
  const wide = Number(c.hidden_size) / Number(c.decoder_num_attention_heads);
  const first = Number(c.decoder_start_token_id);
  const last = [c.eos_token_id].flat().map(Number);
  if (![heads, wide, first, ...last].every(Number.isInteger)) throw new Error("the model's config.json isn't one that is known here");
  const text = moonshineText(files.tokenizer);
  // One after the other: both at once need twice the room for a moment.
  const encoder = await ort.InferenceSession.create(files.encoder, options);
  const decoder = await ort.InferenceSession.create(files.decoder, options);
  const pasts = decoder.inputNames.filter((n) => n.startsWith("past_key_values."));

  return {
    async hear(sound) {
      const seconds = sound.length / HEARD_RATE;
      if (seconds < LEAST_S) return { text: "", cut: false };
      const heard = await encoder.run({ [encoder.inputNames[0]!]: new ort.Tensor("float32", Float32Array.from(sound, (v) => v / 32768), [1, sound.length]) });
      const about = heard.last_hidden_state ?? Object.values(heard)[0]!;
      const past: Record<string, OrtTensor> = {};
      for (const n of pasts) past[n] = new ort.Tensor("float32", new Float32Array(0), [1, heads, 0, wide]);
      const said: number[] = [];
      const most = Math.ceil(seconds * PIECES_A_SECOND);
      let piece = first;
      for (let i = 0; i < most; i++) {
        const out = await decoder.run({
          ...past,
          input_ids: new ort.Tensor("int64", BigInt64Array.of(BigInt(piece)), [1, 1]),
          encoder_hidden_states: about,
          use_cache_branch: new ort.Tensor("bool", Uint8Array.of(i ? 1 : 0), [1]),
        });
        const logits = out.logits!;
        const vocab = logits.dims.at(-1)!;
        const all = logits.data as Float32Array;
        const from = all.length - vocab;
        piece = 0;
        for (let k = 1; k < vocab; k++) if (all[from + k]! > all[from + piece]!) piece = k;
        if (last.includes(piece)) return { text: text(said), cut: false };
        said.push(piece);
        // What it keeps of the sound is worked out by the first step only. Later steps hand back something empty for it.
        for (const n of pasts) if (!i || !n.includes(".encoder.")) past[n] = out[n.replace("past_key_values", "present")]!;
      }
      return { text: text(said), cut: true };
    },
  };
}
