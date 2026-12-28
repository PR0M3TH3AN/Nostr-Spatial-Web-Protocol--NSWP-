import { sha256 } from "@noble/hashes/sha2.js";
import { utf8ToBytes } from "@noble/hashes/utils.js";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { FILE_BATCH, fileHash, getPublicKey, signerMessage } from "@nswp/core";

/**
 * Many public files at one press (`saveFiles`, protocol/10-identity.md, "Many files at one press"; the owner, 2026-12-21:
 * "in forge, right now to save a world and publish a door i have to approve like 23 bitlogin signs ... It needs to be
 * one approval"). The signer here is a stand-in: a frame that keeps what it was sent, and is made to answer.
 */
const SIGN_IN = "https://signin.example";
const WORLD = "https://world.example";
const me = getPublicKey(sha256(utf8ToBytes("nswp file batch test key")));

type Signer = import("../src/signer.js").WorldSigner;
let hear: (e: { source: unknown; origin: string; data: unknown }) => void = () => {};
let frameWindow: { postMessage: ReturnType<typeof vi.fn> };
let opened: ReturnType<typeof vi.fn>;
let signer: Signer;

type Sent = { t: string; id: string; title?: string; files?: { name: string; type: string; bytes: Uint8Array }[]; post?: boolean };
const sentTo = () => frameWindow.postMessage.mock.calls.map((c) => c[0] as Sent);
const batches = () => sentTo().filter((m) => m.t === "file-save-batch");
const say = (reply: Parameters<typeof signerMessage>[0]) => hear({ source: frameWindow, origin: SIGN_IN, data: signerMessage(reply) });
const bytesOf = (text: string) => new TextEncoder().encode(text);
const at = (bytes: Uint8Array) => ({ sha256: fileHash(bytes), url: `https://files.example/${fileHash(bytes)}`, size: bytes.length });

beforeEach(async () => {
  vi.resetModules();
  vi.useFakeTimers();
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
  say({ t: "state", unlocked: true, pubkey: me, name: "Test Person", supportsFileBatch: true });
  frameWindow.postMessage.mockClear();
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("saveFiles: many public files at one press", () => {
  it("is asked only of a signer that says it saves them so, signed in", async () => {
    expect(signer.filesAtOnce).toBe(true);
    say({ t: "state", unlocked: true, pubkey: me, name: "Test Person" });
    expect(signer.filesAtOnce).toBe(false);
    expect(await signer.saveFiles({ title: "Publish", files: [{ name: "a.gz", bytes: bytesOf("a") }] })).toBeNull();
    say({ t: "state", unlocked: false, supportsFileBatch: true });
    expect(signer.filesAtOnce).toBe(false);
    expect(batches()).toEqual([]);
  });

  it("asks once, shows the page once, tells each file saved, and answers each file in the order given", async () => {
    const scene = bytesOf("the scene");
    const tile = bytesOf("a tile");
    const told: [number, number][] = [];
    const saving = signer.saveFiles(
      { title: "  Save Lantern Tarn\nand publish its door ", files: [{ name: "forge/scene.gz", type: "application/gzip", bytes: scene }, { name: "tile.gz", bytes: tile }], post: true },
      (done, total) => told.push([done, total]),
    );
    expect(batches()).toHaveLength(1);
    const sent = batches()[0]!;
    expect(sent.title).toBe("Save Lantern Tarn and publish its door");
    expect(sent.post).toBe(true);
    expect(sent.files!.map((f) => [f.name, f.type, f.bytes])).toEqual([
      ["forge scene.gz", "application/gzip", scene],
      ["tile.gz", "application/octet-stream", tile],
    ]);
    say({ t: "asking", id: sent.id });
    say({ t: "asking", id: sent.id });
    expect(opened).toHaveBeenCalledTimes(1);
    // Being saved is not the answer, however long it takes: each file has as long as a question does.
    await vi.advanceTimersByTimeAsync(4 * 60_000);
    say({ t: "files-saving", id: sent.id, done: 1, total: 2 });
    await vi.advanceTimersByTimeAsync(4 * 60_000);
    say({ t: "files-saving", id: sent.id, done: 2, total: 2 });
    say({ t: "files-saved", id: sent.id, files: [at(scene), { ...at(tile), already: true }] });
    expect(told).toEqual([
      [1, 2],
      [2, 2],
    ]);
    expect(await saving).toEqual({
      files: [
        { ...at(scene), already: false },
        { ...at(tile), already: true },
      ],
      partial: false,
      reason: null,
    });
  });

  it("its window closed while they are being saved: the last word is still waited for a while, and no longer", async () => {
    const win = { closed: false };
    opened.mockImplementation(() => win);
    const start = () => {
      win.closed = false;
      const saving = signer.saveFiles({ title: "Publish", files: [{ name: "a", bytes: bytesOf("a") }, { name: "b", bytes: bytesOf("b") }] });
      return { saving, id: batches().at(-1)!.id };
    };
    const one = start();
    say({ t: "asking", id: one.id });
    say({ t: "files-saving", id: one.id, done: 1, total: 2 });
    await vi.advanceTimersByTimeAsync(5000);
    win.closed = true;
    await vi.advanceTimersByTimeAsync(5000);
    say({ t: "files-saved", id: one.id, files: [at(bytesOf("a"))], partial: true, reason: "window-closed" });
    expect(await one.saving).toMatchObject({ partial: true, reason: "window-closed" });
    const two = start();
    say({ t: "asking", id: two.id });
    say({ t: "files-saving", id: two.id, done: 1, total: 2 });
    await vi.advanceTimersByTimeAsync(5000);
    win.closed = true;
    expect((await Promise.all([two.saving, vi.advanceTimersByTimeAsync(11_000)]))[0]).toBeNull();
  });

  it("says which were saved where only some were, and why; and passes on no address that isn't these bytes", async () => {
    const a = bytesOf("first");
    const b = bytesOf("second");
    const c = bytesOf("third");
    const some = signer.saveFiles({ title: "Publish", files: [{ name: "a", bytes: a }, { name: "b", bytes: b }, { name: "c", bytes: c }] });
    const id = batches().at(-1)!.id;
    say({ t: "asking", id });
    say({ t: "files-saved", id, files: [at(a)], partial: true, reason: "window-closed" });
    expect(await some).toEqual({ files: [{ ...at(a), already: false }, null, null], partial: true, reason: "window-closed" });

    const odd = signer.saveFiles({ title: "Publish", files: [{ name: "a", bytes: a }, { name: "b", bytes: b }] });
    const id2 = batches().at(-1)!.id;
    say({ t: "asking", id: id2 });
    // The second named at an address of other bytes, and a third that was never given.
    say({ t: "files-saved", id: id2, files: [at(a), { ...at(b), url: `https://files.example/${"ab".repeat(32)}` }, at(c)] });
    expect(await odd).toEqual({ files: [{ ...at(a), already: false }, null], partial: true, reason: "not-these-bytes" });

    // The same bytes twice: each named once, in turn.
    const twice = signer.saveFiles({ title: "Publish", files: [{ name: "a", bytes: a }, { name: "a again", bytes: a }] });
    const id3 = batches().at(-1)!.id;
    say({ t: "asking", id: id3 });
    say({ t: "files-saved", id: id3, files: [at(a), at(a)] });
    expect((await twice)?.files).toEqual([
      { ...at(a), already: false },
      { ...at(a), already: false },
    ]);
  });

  it("is null where they said no, or nothing came, and asks nothing for a batch that isn't sound", async () => {
    const no = signer.saveFiles({ title: "Publish", files: [{ name: "a", bytes: bytesOf("a") }] });
    say({ t: "asking", id: batches().at(-1)!.id });
    say({ t: "refused", id: batches().at(-1)!.id });
    expect(await no).toBeNull();
    const silent = signer.saveFiles({ title: "Publish", files: [{ name: "a", bytes: bytesOf("a") }] });
    await vi.advanceTimersByTimeAsync(9000);
    expect(await silent).toBeNull();
    const before = batches().length;
    const one = { name: "a", bytes: bytesOf("a") };
    expect(await signer.saveFiles({ title: "   ", files: [one] })).toBeNull();
    expect(await signer.saveFiles({ title: "Publish", files: [] })).toBeNull();
    expect(await signer.saveFiles({ title: "Publish", files: [one, { name: "empty", bytes: new Uint8Array(0) }] })).toBeNull();
    expect(await signer.saveFiles({ title: "Publish", files: [one, { name: "..", bytes: bytesOf("b") }] })).toBeNull();
    expect(await signer.saveFiles({ title: "Publish", files: Array.from({ length: FILE_BATCH.files + 1 }, () => one) })).toBeNull();
    expect(batches().length).toBe(before);
  });
});
