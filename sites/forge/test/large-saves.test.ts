// The first piece of a save also names the others. From 35 pieces on those names wouldn't fit beside a full one, and such a
// world could never be saved: everything but that piece was sent, and then it was refused.
import { beforeEach, expect, test, vi } from "vitest";
import { SAVE_LIMITS } from "@nswp/core";
import { account, signer } from "./worlds-page.js";
import { id, metadata, pack, PRIVATE_BYTES, privateFile, thumbnail } from "../src/library.js";
import { Stuck, Unsent } from "../src/sending.js";
import { newRecipe, normalize, stateRoot } from "../src/voxel/recipe.js";

vi.stubGlobal("localStorage", { getItem: () => null, setItem() {}, removeItem() {} });
const { Cloud, cutUp } = await import("../src/cloud.js");
const FULL = 30_500, evenly = (all: string, chars: number) => Array.from({ length: Math.ceil(all.length / chars) }, (_, i) => all.slice(i * chars, (i + 1) * chars));
/** As a save holds it. */
const record = (parts: string[]) => JSON.stringify({ format: "forge-chunks/1", first: parts[0], ids: parts.slice(1).map(() => "a".repeat(64)) }).length;
const text = (length: number) => Array.from({ length: Math.ceil(length / 8) }, (_, i) => i.toString(36).padStart(8, "x")).join("").slice(0, length);

test("up to 34 pieces a world is cut as it always was", () => {
  for (const length of [1, FULL - 1, FULL, FULL + 1, 7 * FULL, 33 * FULL + 1, 34 * FULL]) expect(cutUp(text(length)), String(length)).toEqual(evenly(text(length), FULL));
});

test("from 35 on the first piece is as long as it can be, and nothing of the world is lost", () => {
  for (const length of [34 * FULL + 1, 35 * FULL - 60, 35 * FULL - 56, 35 * FULL - 55, 35 * FULL, 47 * FULL, 48 * FULL - 927]) {
    const all = text(length), parts = cutUp(all), n = parts.length;
    expect(parts.join("") === all, String(length)).toBe(true);
    expect(parts.slice(1).every((p) => p.length > 0 && p.length <= FULL)).toBe(true);
    expect(record(parts), String(length)).toBe(SAVE_LIMITS.dataBytes);
    // It costs one piece more at the most.
    expect(n - Math.ceil(length / FULL), String(length)).toBeLessThanOrEqual(1);
  }
  expect([35 * FULL - 56, 35 * FULL - 55, 48 * FULL - 927, 48 * FULL - 926].map((n) => cutUp(text(n)).length)).toEqual([35, 36, 48, 49]);
});

/**
 * Nobody can draw a world this large: drawings pack too well. So here they are packed without being squeezed, and filled up
 * with empty blocks to the length a test wants. It is ordinary gzip, and the Forge's own reader opens it.
 */
const packs = vi.hoisted(() => ({ to: 0 }));
vi.mock("../src/library.js", async (real) => {
  const all = await real<typeof import("../src/library.js")>(), z = await import("node:zlib");
  return { ...all, pack: async (bytes: Uint8Array, most?: number) => {
    if (!packs.to || !new TextDecoder().decode(bytes.subarray(0, 40)).startsWith('{"format":"forge-terrain/1"')) return all.pack(bytes, most);
    const body = z.deflateRawSync(bytes, { level: 0, finishFlush: z.constants.Z_SYNC_FLUSH }), end = Buffer.alloc(8);
    end.writeUInt32LE(z.crc32(bytes), 0);
    end.writeUInt32LE(bytes.length, 4);
    const fill = Math.floor((packs.to * 0.75 - 23 - body.length) / 5);
    if (fill < 0) throw Error("The world itself is longer than that.");
    const out = Buffer.concat([Buffer.from([31, 139, 8, 0, 0, 0, 0, 0, 0, 255]), body, ...Array<Buffer>(fill).fill(Buffer.from([0, 0, 0, 255, 255])), Buffer.from([1, 0, 0, 255, 255]), end]);
    return out.toString("base64");
  } };
});
async function world() {
  let n = 7;
  const at = () => ((n = (n * 48271) % 2147483647) % 60_000) - 30_000;
  // Short ones: long strokes would be more work than a world may have.
  const near = (x: number, z: number) => Array.from({ length: 10 }, () => [x + (at() % 500), 0, z + (at() % 500)] as [number, number, number]);
  const recipe = normalize({ ...newRecipe(5), edits: Array.from({ length: 3000 }, (_, i) => ({ id: i + 1, op: "dig" as const, radiusMm: 1500, pointsMm: near(at(), at()) })) });
  return { recipe, info: metadata({ world: id(), root: await stateRoot(recipe), name: "Large", parent: null, date: 1_700_000_000_000, seed: 5, count: 3000, thumb: thumbnail([]) }) };
}
const doc = await world(), page = () => { const c = new Cloud(signer as any); c.waits = [0, 1, 1]; c.lateYes = 20; return c; };
/** The pieces signed since the account was emptied, in the order they went. */
const pieces = () => account.signed.filter((s) => s.startsWith("fg-v-"));
beforeEach(() => { account.reset(); packs.to = 0; });

test.each([[34, 34 * FULL], [35, 34 * FULL + 4000], [48, 48 * FULL - 1000]])("a world of %i pieces is saved, and a new page opens it", async (n, length) => {
  packs.to = length;
  const rows = await page().save(doc, []);
  expect(pieces()).toHaveLength(n);
  // The first piece goes last: with it, all of them can be read.
  expect(pieces().at(-1)).toMatch(/^fg-v-[a-f0-9]{24}$/);
  expect((await page().exact(rows[0]!.event!)).recipe).toEqual(doc.recipe);
});

test("one that needs too many pieces, or whose names alone are too long, is refused before anything is sent", async () => {
  packs.to = 48 * FULL;
  const refused = async (c: InstanceType<typeof Cloud>) => {
    const said = await c.save(doc, []).then(() => undefined, (e) => e);
    expect(said).toBeInstanceOf(Stuck);
    expect(said.message).toBe("Too large for your account. Save to Files keeps it.");
    expect(account.signed).toEqual([]);
  };
  await refused(page());
  const many = page();
  many.most = { parts: 1000, chars: 2000 };
  await refused(many);
});

test("a save that an earlier Forge left half-sent goes on in the same places", async () => {
  packs.to = 34 * FULL + 4000;
  const all = await pack(privateFile(doc), PRIVATE_BYTES), base = "fg-v-" + id(), old = evenly(all, FULL), kept = new Map<string, string>();
  expect(old).toHaveLength(35);
  const ids = old.map((data, i) => (i ? account.write(base + "-" + i, data).id : null));
  const c = page(), hash = Buffer.from(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(all))).toString("hex");
  c.unsent = new Unsent({ getItem: (k) => kept.get(k) ?? null, setItem: (k, v) => void kept.set(k, v), removeItem: (k) => void kept.delete(k) }, "sending");
  c.unsent.put({ info: doc.info, over: [], ids, sum: hash, base });
  const rows = await c.save(doc, []);
  expect(new Set(pieces())).toEqual(new Set(old.map((_, i) => (i ? base + "-" + i : base))));
  expect((await page().exact(rows[0]!.event!)).recipe).toEqual(doc.recipe);
});
