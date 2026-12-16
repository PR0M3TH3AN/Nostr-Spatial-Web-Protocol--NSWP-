import { sha256 } from "@noble/hashes/sha2.js";
import { utf8ToBytes } from "@noble/hashes/utils.js";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { buildLookNote, finalizeEvent, getPublicKey, signerMessage, type LookAskModel, type LookAskParts, type NostrEvent } from "@nswp/core";

/**
 * A look worn from a world's page (protocol/05-looks.md, "Changing a look"; protocol/10-identity.md, `look`): the
 * parts and a model already saved, put to the person by their sign-in address, which builds the note, signs it at
 * their press and hands it back. And `publishLook`, which makes a model into a look: saved, then signed.
 *
 * The signer is a stand-in that keeps what it was sent and is made to answer. Nothing real is signed or sent.
 */
const SIGN_IN = "https://signin.example";
const WORLD = "https://world.example";
const key = (n: number) => sha256(utf8ToBytes(`nswp look test key ${n}`));
const mine = key(1);
const me = getPublicKey(mine);
const H = (c: string) => c.repeat(64);
const MODEL: LookAskModel = { url: "https://blossom.example/look.glb", format: "glb", sha256: H("a"), height: 1.8 };

type Signer = import("../src/signer.js").WorldSigner;
let hear: (e: { source: unknown; origin: string; data: unknown }) => void = () => {};
let frameWindow: { postMessage: ReturnType<typeof vi.fn> };
let opened: ReturnType<typeof vi.fn>;
let signer: Signer;
const sentTo = () => frameWindow.postMessage.mock.calls.map((c) => c[0] as { t: string; id: string; look?: LookAskParts; model?: LookAskModel });
const last = (t: string) => sentTo().filter((m) => m.t === t).at(-1);
const say = (reply: Parameters<typeof signerMessage>[0]) => hear({ source: frameWindow, origin: SIGN_IN, data: signerMessage(reply) });
/** The look the stand-in signs, as a sign-in address builds it from what it was asked. */
const built = (parts: LookAskParts, model?: LookAskModel, extra: string[][] = []): NostrEvent => {
  const note = buildLookNote(parts, model, Date.now() / 1000);
  return finalizeEvent({ ...note, tags: [...note.tags, ...extra] }, mine);
};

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

describe("signer.look", () => {
  it("asks by parts and model, shows the page at 'asking', and takes back exactly the look it asked for", async () => {
    const got = signer.look({ color: "#AA0000", head: "tall" }, { ...MODEL, extra: "dropped" } as LookAskModel);
    const asked = last("look")!;
    // Colours as the signer writes them; the model as it reads it, and nothing else handed in.
    expect(asked.look).toEqual({ color: "#aa0000", head: "tall" });
    expect(asked.model).toEqual(MODEL);
    say({ t: "asking", id: asked.id });
    expect(opened).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(60_000);
    const note = built(asked.look!, asked.model);
    say({ t: "signed", id: asked.id, event: note });
    await expect(got).resolves.toEqual({ event: note });
  });

  it("refuses a look that isn't the one asked for, says the signer's why, and is a plain null at a plain no", async () => {
    const changed = signer.look({ color: "#aa0000" }, MODEL);
    const first = last("look")!;
    say({ t: "asking", id: first.id });
    say({ t: "signed", id: first.id, event: built({ color: "#aa0000" }, MODEL, [["nswp:world", WORLD]]) });
    await expect(changed).resolves.toEqual({ refused: null });

    const why = signer.look({ color: "#aa0000" }, MODEL);
    say({ t: "asking", id: last("look")!.id });
    say({ t: "refused", id: last("look")!.id, why: "model" });
    await expect(why).resolves.toEqual({ refused: "model" });

    const no = signer.look({ color: "#aa0000" }, MODEL);
    say({ t: "asking", id: last("look")!.id });
    say({ t: "refused", id: last("look")!.id });
    await expect(no).resolves.toEqual({ refused: null });
  });

  it("asks nothing for a part off its list, a model that couldn't be taken, or an empty look", async () => {
    await expect(signer.look({ head: "spiky" })).resolves.toEqual({ refused: "parts" });
    await expect(signer.look({}, { ...MODEL, url: "http://blossom.example/look.glb" })).resolves.toEqual({ refused: "model" });
    await expect(signer.look({})).resolves.toEqual({ refused: "parts" });
    expect(last("look")).toBeUndefined();
  });
});

describe("publishLook", () => {
  /** A box, as a binary glTF. */
  const glb = (): Uint8Array => {
    const text = new TextEncoder().encode(JSON.stringify({ asset: { version: "2.0" }, scene: 0, scenes: [{ nodes: [0] }], nodes: [{ mesh: 0 }], meshes: [{ primitives: [{ attributes: { POSITION: 0 }, indices: 1 }] }], accessors: [{ count: 8, min: [-0.3, 0, -0.2], max: [0.3, 1.8, 0.2] }, { count: 36 }], buffers: [{ byteLength: 0 }] }));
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
  const stub = (o: { saved?: (name: string) => string | null | "no"; guest?: boolean } = {}) => {
    const saves: { name: string; private?: boolean }[] = [];
    const looks: { parts: LookAskParts; model?: LookAskModel }[] = [];
    const s = {
      state: "unlocked" as const,
      pubkey: me,
      guest: o.guest ?? false,
      saveFile: async (f: { name: string; private?: boolean }) => {
        saves.push(f);
        const url = o.saved ? o.saved(f.name) : `https://blossom.example/${f.name}`;
        return url === "no" ? null : { name: f.name, size: 1, private: false, url };
      },
      look: async (parts: LookAskParts, model?: LookAskModel) => {
        looks.push({ parts, ...(model ? { model } : {}) });
        return { event: built(parts, model) };
      },
    };
    return { s, saves, looks };
  };

  it("saves the model in public, then asks for the look naming it, keeping their current colours and shape", async () => {
    const { publishLook } = await import("../src/publish-look.js");
    const { s, saves, looks } = stub();
    const current = finalizeEvent(buildLookNote({ color: "#123456", body: "robe" }, undefined, 1794430800), mine);
    const got = await publishLook(s, glb(), { height: 1.8, current: async () => current });
    expect(got.ok).toBe(true);
    expect(saves).toHaveLength(1);
    expect(saves[0]!.private).toBe(false);
    expect(saves[0]!.name).toMatch(/^look-[0-9a-f]{8}\.glb$/);
    expect(looks[0]!.parts).toEqual({ color: "#123456", body: "robe" });
    expect(looks[0]!.model).toMatchObject({ url: `https://blossom.example/${saves[0]!.name}`, format: "glb", height: 1.8 });
  });

  it("keeps nothing of a look note that isn't theirs, and uses the parts it is given over their current ones", async () => {
    const { publishLook } = await import("../src/publish-look.js");
    const someone = finalizeEvent(buildLookNote({ color: "#654321" }, undefined, 1794430800), key(2));
    const a = stub();
    await publishLook(a.s, glb(), { current: async () => someone });
    expect(a.looks[0]!.parts).toEqual({});
    const b = stub();
    await publishLook(b.s, glb(), { parts: { head: "flat" }, current: async () => someone });
    expect(b.looks[0]!.parts).toEqual({ head: "flat" });
  });

  it("stops before signing at a no to the save, or where the save came back with no address for those bytes", async () => {
    const { publishLook } = await import("../src/publish-look.js");
    const no = stub({ saved: () => "no" });
    await expect(publishLook(no.s, glb(), { current: async () => null })).resolves.toMatchObject({ ok: false, why: "no" });
    expect(no.looks).toHaveLength(0);
    const nowhere = stub({ saved: () => null });
    await expect(publishLook(nowhere.s, glb(), { current: async () => null })).resolves.toMatchObject({ ok: false, why: "host" });
    expect(nowhere.looks).toHaveLength(0);
  });

  it("saves nothing for a guest, or for a file that can't be worn", async () => {
    const { publishLook } = await import("../src/publish-look.js");
    const guest = stub({ guest: true });
    await expect(publishLook(guest.s, glb())).resolves.toMatchObject({ ok: false, why: "guest" });
    const bad = stub();
    await expect(publishLook(bad.s, new Uint8Array(10))).resolves.toMatchObject({ ok: false, why: "model" });
    expect(guest.saves.length + bad.saves.length).toBe(0);
  });
});
