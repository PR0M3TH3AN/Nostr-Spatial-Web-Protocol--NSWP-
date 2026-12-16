import { sha256 } from "@noble/hashes/sha2.js";
import { utf8ToBytes } from "@noble/hashes/utils.js";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { buildItem, filesAt, finalizeEvent, getPublicKey, itemWithFiles, makeItem, signerMessage, type NostrEvent } from "@nswp/core";

/**
 * An item made on a world's page, published through the visitor's sign-in address at one press (BitLogin's `item`
 * ask): its files' bytes go to it, it saves them, builds the note naming them, and signs and publishes it. And
 * `publishItem`, which puts a made item to it and says what came of it.
 *
 * The signer is a stand-in that keeps what it was sent and is made to answer. Nothing real is signed or sent.
 */
const SIGN_IN = "https://signin.example";
const WORLD = "https://world.example";
const mine = sha256(utf8ToBytes("nswp item test key 1"));
const me = getPublicKey(mine);

const boxGlb = (): Uint8Array => {
  const text = new TextEncoder().encode(JSON.stringify({ asset: { version: "2.0" }, scene: 0, scenes: [{ nodes: [0] }], nodes: [{ mesh: 0 }], meshes: [{ primitives: [{ attributes: { POSITION: 0 }, indices: 1 }] }], accessors: [{ count: 8, min: [-0.05, 0, -0.05], max: [0.05, 0.3, 0.05] }, { count: 36 }], buffers: [{ byteLength: 0 }] }));
  const head = new Uint8Array(text.length + ((4 - (text.length % 4)) % 4)).fill(0x20);
  head.set(text);
  const out = new Uint8Array(20 + head.length);
  const v = new DataView(out.buffer);
  v.setUint32(0, 0x46546c67, true);
  v.setUint32(4, 2, true);
  v.setUint32(8, out.length, true);
  v.setUint32(12, head.length, true);
  v.setUint32(16, 0x4e4f534a, true);
  out.set(head, 20);
  return out;
};
const made = (() => {
  const m = makeItem(boxGlb(), { title: "Lantern", script: "export default () => {};" });
  if (!m.ok) throw new Error(m.words);
  return m;
})();
/** The item the stand-in signs, having saved the files at a host that keeps them by hash. */
const signedItem = (title = "Lantern"): NostrEvent => finalizeEvent(buildItem({ ...itemWithFiles({ ...made.item, title }, filesAt("https://blossom.example/", made.files)), now: Math.floor(Date.now() / 1000) })!, mine);

type Signer = import("../src/signer.js").WorldSigner;
let hear: (e: { source: unknown; origin: string; data: unknown }) => void = () => {};
let frameWindow: { postMessage: ReturnType<typeof vi.fn> };
let opened: ReturnType<typeof vi.fn>;
let signer: Signer;
const sentTo = () => frameWindow.postMessage.mock.calls.map((c) => c[0] as { t: string; id: string; item?: Record<string, unknown>; model?: { bytes: Uint8Array } });
const last = (t: string) => sentTo().filter((m) => m.t === t).at(-1);
const say = (reply: Parameters<typeof signerMessage>[0]) => hear({ source: frameWindow, origin: SIGN_IN, data: signerMessage(reply) });

beforeEach(async () => {
  vi.resetModules();
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "setInterval", "clearInterval", "Date"] });
  frameWindow = { postMessage: vi.fn() };
  opened = vi.fn(() => ({}));
  const frame = { contentWindow: frameWindow, style: {}, setAttribute: () => {}, addEventListener: () => {}, remove: () => {} };
  const self = { open: opened } as unknown as Window & { parent: unknown };
  self.parent = self;
  vi.stubGlobal("window", self);
  vi.stubGlobal("document", { createElement: () => frame, body: { append: () => {} } });
  vi.stubGlobal("location", { origin: WORLD, search: "", pathname: "/" });
  vi.stubGlobal("addEventListener", (type: string, fn: typeof hear) => {
    if (type === "message") hear = fn;
  });
  const { createWorldSigner } = await import("../src/signer.js");
  signer = createWorldSigner({ at: { signer: `${SIGN_IN}/signer/`, window: `${SIGN_IN}/connect/` } } as Parameters<typeof createWorldSigner>[0]);
  await vi.advanceTimersByTimeAsync(0);
  say({ t: "ready" });
  say({ t: "state", unlocked: true, pubkey: me, name: "Test Person" });
  frameWindow.postMessage.mockClear();
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("signer.item", () => {
  it("sends the description and the files' bytes, shows the page at 'asking', and takes back exactly that item", async () => {
    const got = signer.item(made);
    const asked = last("item")!;
    expect(asked.model?.bytes).toBe(made.files.model.bytes);
    expect((asked.item?.script as { bytes: Uint8Array }).bytes).toBe(made.files.script!.bytes);
    say({ t: "asking", id: asked.id });
    expect(opened).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(60_000);
    const note = signedItem();
    say({ t: "signed", id: asked.id, event: note });
    const back = await got;
    expect("event" in back && back.event).toEqual(note);
    expect("event" in back && back.files.model.url).toBe(`https://blossom.example/${made.files.model.sha256}.glb`);
  });

  it("refuses an item that isn't the one asked for, and says the signer's why", async () => {
    const changed = signer.item(made);
    say({ t: "asking", id: last("item")!.id });
    say({ t: "signed", id: last("item")!.id, event: signedItem("Lamp") });
    await expect(changed).resolves.toEqual({ refused: null });

    const why = signer.item(made);
    say({ t: "asking", id: last("item")!.id });
    say({ t: "refused", id: last("item")!.id, why: "files" });
    await expect(why).resolves.toEqual({ refused: "files" });
  });

  it("tells a sign-in address that never answers (one that doesn't take items yet) from a no", async () => {
    const silent = signer.item(made);
    await vi.advanceTimersByTimeAsync(8_001);
    await expect(silent).resolves.toEqual({ refused: null, unanswered: true });

    const no = signer.item(made);
    say({ t: "asking", id: last("item")!.id });
    say({ t: "refused", id: last("item")!.id });
    await expect(no).resolves.toEqual({ refused: null });
  });
});

describe("publishItem", () => {
  const stub = (answer: Awaited<ReturnType<Signer["item"]>>, o: { guest?: boolean } = {}) => {
    const asked: unknown[] = [];
    return { asked, s: { state: "unlocked" as const, pubkey: me, guest: o.guest ?? false, item: async (m: unknown) => (asked.push(m), answer) } };
  };

  it("publishes at one ask, and hands back the note and where its files were saved", async () => {
    const { publishItem } = await import("../src/publish-item.js");
    const note = signedItem();
    const files = { model: { url: "https://blossom.example/x.glb", sha256: made.files.model.sha256 } };
    const { s, asked } = stub({ event: note, files });
    await expect(publishItem(s, made)).resolves.toEqual({ ok: true, event: note, files });
    expect(asked).toHaveLength(1);
  });

  it("says why not in words: a refusal, no answer at all, a guest, or a JPEG picture, asking nothing for the last two", async () => {
    const { publishItem } = await import("../src/publish-item.js");
    await expect(publishItem(stub({ refused: "host" }).s, made)).resolves.toMatchObject({ ok: false, why: "host" });
    const silent = await publishItem(stub({ refused: null, unanswered: true }).s, made);
    expect(silent).toMatchObject({ ok: false, why: "unanswered" });
    expect(!silent.ok && silent.words).toContain("didn't answer");
    await expect(publishItem(stub({ refused: null }).s, made)).resolves.toMatchObject({ ok: false, why: "no" });
    const guest = stub({ refused: null }, { guest: true });
    await expect(publishItem(guest.s, made)).resolves.toMatchObject({ ok: false, why: "guest" });
    const jpeg = stub({ refused: null });
    const withJpeg = { ...made, files: { ...made.files, thumb: { bytes: new Uint8Array([0xff, 0xd8, 0xff, 0]), sha256: "a".repeat(64), type: "image/jpeg" } } };
    await expect(publishItem(jpeg.s, withJpeg)).resolves.toMatchObject({ ok: false, why: "thumb" });
    expect(guest.asked.length + jpeg.asked.length).toBe(0);
  });
});
