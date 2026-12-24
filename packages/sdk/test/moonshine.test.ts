/** The model that turns a whole stretch of speech into words in a page: what it is fed, when it stops, and how its pieces become text. The engine is a stand-in. */
import { describe, expect, it } from "vitest";
import { createMoonshine, moonshineText, type OrtEngine } from "../../../sites/shared/moonshine.js";
import { HEARD_RATE } from "../src/listen.js";

const vocab = { "<unk>": 0, "<s>": 1, "</s>": 2, "▁Open": 3, "▁the": 4, "▁door": 5, ".": 6, "<0xC3>": 7, "<0xA9>": 8, "▁caf": 9 };
const tokenizer = {
  added_tokens: [0, 1, 2].map((id) => ({ id, content: Object.keys(vocab)[id], special: true })),
  decoder: { type: "Sequence", decoders: [{ type: "Replace", pattern: { String: "▁" }, content: " " }, { type: "ByteFallback" }, { type: "Fuse" }, { type: "Strip", content: " ", start: 1, stop: 0 }] },
  model: { vocab },
};
const config = { decoder_num_key_value_heads: 8, decoder_num_attention_heads: 8, hidden_size: 288, decoder_start_token_id: 1, eos_token_id: 2 };

class Tensor { constructor(readonly type: string, readonly data: never, readonly dims: number[]) {} }
type Feeds = Record<string, Tensor>;
/** Says these pieces one after the other, for ever if there is no end among them, and keeps what each step was fed. */
function engine(says: number[]) {
  const fed: Feeds[] = [];
  const names = ["decoder.key", "decoder.value", "encoder.key", "encoder.value"].map((k) => `past_key_values.0.${k}`);
  let sessions = 0;
  const ort = {
    Tensor,
    InferenceSession: {
      create: async () =>
        sessions++ === 0
          ? { inputNames: ["input_values"], run: async (f: Feeds) => (fed.push(f), { last_hidden_state: new Tensor("float32", [] as never, [1, 40, 288]) }) }
          : {
              inputNames: ["input_ids", "encoder_hidden_states", ...names, "use_cache_branch"],
              run: async (f: Feeds) => {
                fed.push(f);
                const step = fed.length - 2;
                const logits = new Float32Array(10);
                logits[says[step % says.length]!] = 5;
                const present = Object.fromEntries(names.map((n) => [n.replace("past_key_values", "present"), new Tensor("float32", [] as never, [step, n.includes("encoder") && step ? 0 : 1])]));
                return { logits: new Tensor("float32", logits as never, [1, 1, 10]), ...present };
              },
            },
    },
  };
  return { ort: ort as unknown as OrtEngine, fed };
}
const make = (ort: OrtEngine) => createMoonshine(ort, { encoder: new Uint8Array(), decoder: new Uint8Array(), tokenizer, config });
const sound = (seconds: number) => new Int16Array(seconds * HEARD_RATE).fill(-32768);

describe("the model in a page", () => {
  it("is given the sound once, then its own last piece each time, and what it kept", async () => {
    const e = engine([3, 4, 5, 6, 2]);
    expect(await (await make(e.ort)).hear(sound(2))).toEqual({ text: "Open the door.", cut: false });
    const [heard, ...steps] = e.fed;
    expect(heard!.input_values!.dims).toEqual([1, 2 * HEARD_RATE]);
    expect((heard!.input_values!.data as Float32Array)[0]).toBe(-1);
    expect(steps.map((s) => Number((s.input_ids!.data as BigInt64Array)[0]))).toEqual([1, 3, 4, 5, 6]);
    expect(steps.map((s) => (s.use_cache_branch!.data as Uint8Array)[0])).toEqual([0, 1, 1, 1, 1]);
    // Nothing kept at first; then its own words from the step before, and the sound's part from the first step for good.
    expect(steps[0]!["past_key_values.0.decoder.key"]!.dims).toEqual([1, 8, 0, 36]);
    expect(steps.slice(1).map((s) => s["past_key_values.0.decoder.key"]!.dims)).toEqual([[0, 1], [1, 1], [2, 1], [3, 1]]);
    expect(steps.slice(1).map((s) => s["past_key_values.0.encoder.key"]!.dims)).toEqual([[0, 1], [0, 1], [0, 1], [0, 1]]);
  });
  it("is stopped where it goes on for ever, and says so; a knock isn't given to it", async () => {
    const e = engine([4]);
    const model = await make(e.ort);
    expect(await model.hear(sound(2))).toEqual({ text: Array(13).fill("the").join(" "), cut: true });
    const fed = e.fed.length;
    expect(await model.hear(sound(0.05))).toEqual({ text: "", cut: false });
    expect(e.fed).toHaveLength(fed);
  });
  it("puts a letter together from its bytes, and leaves the marks out", () => {
    expect(moonshineText(tokenizer)([1, 9, 7, 8, 6, 2])).toBe("café.");
    expect(moonshineText(tokenizer)([])).toBe("");
  });
  it("refuses a model it doesn't know, before it says anything wrong", async () => {
    expect(() => moonshineText({ ...tokenizer, decoder: { type: "Metaspace" } })).toThrow("isn't known here");
    const { ort } = engine([2]);
    await expect(createMoonshine(ort, { encoder: new Uint8Array(), decoder: new Uint8Array(), tokenizer, config: {} })).rejects.toThrow("config.json");
  });
});
