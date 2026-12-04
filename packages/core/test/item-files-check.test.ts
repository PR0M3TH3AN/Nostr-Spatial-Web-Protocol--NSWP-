// `nswp check` after a world is online: each file its signed items name is fetched as a world would fetch it, and
// said with its status, its open header and whether its hash matches (the stranger's walk, stage B, stop 7). A stand-in
// network here; nothing is fetched.
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { sha256 } from "@noble/hashes/sha2.js";
import { bytesToHex, utf8ToBytes } from "@noble/hashes/utils.js";
import { afterEach, describe, expect, it } from "vitest";
import { checkItemFiles, fileLine, filesOfNote } from "../../cli/src/item-files.js";
import { buildItem, finalizeEvent } from "../src/index.js";

const root = join(import.meta.dirname, "../../..");
const items = JSON.parse(readFileSync(join(root, "sites", "items", "items.json"), "utf8")) as { d: string }[];
const MAKER = sha256(utf8ToBytes("item files check test maker"));
const model = utf8ToBytes("a model, near enough");
const sound = utf8ToBytes("a sound");
const hex = (b: Uint8Array) => bytesToHex(sha256(b));
const dirs: string[] = [];
afterEach(() => {
  for (const d of dirs.splice(0)) rmSync(d, { recursive: true, force: true });
});

const world = () => {
  const dir = mkdtempSync(join(tmpdir(), "item-files-check-"));
  dirs.push(dir);
  mkdirSync(join(dir, "signed", "items"), { recursive: true });
  const mug = JSON.parse(JSON.stringify(JSON.parse(readFileSync(join(root, "sites", "items", "items.json"), "utf8")).find((i: { d: string }) => i.d === "tin-mug")));
  const input = { ...mug, model: { url: `https://my-world.example/items/${hex(model)}.glb`, sha256: hex(model) }, sounds: { pick: { url: `https://my-world.example/items/${hex(sound)}.ogg`, sha256: hex(sound) } } };
  const event = finalizeEvent(buildItem({ ...input, now: 1_800_000_000 })!, MAKER);
  writeFileSync(join(dir, "signed", "items", "mug.event.json"), JSON.stringify(event));
  return { dir, event };
};
const net = (holds: Record<string, { status?: number; open?: boolean; bytes?: Uint8Array }>) => async (url: string) => {
  const h = holds[url];
  if (!h) throw new Error("unreachable");
  return { status: h.status ?? 200, header: (n: string) => (n === "access-control-allow-origin" && h.open !== false ? "*" : null), bytes: async () => h.bytes ?? new Uint8Array() };
};

describe("nswp check: the files a world's signed items name", () => {
  it("names every file a note names, from its tags", () => {
    expect(items.length).toBeGreaterThan(0);
    const { event } = world();
    const files = filesOfNote(event);
    expect(files.map((f) => f.label)).toEqual(expect.arrayContaining(["model", "sound pick"]));
    expect(files.find((f) => f.label === "model")!.sha256).toBe(hex(model));
  });

  it("says each file's status, its open header and whether its hash matches; ok only with all three", async () => {
    const { dir, event } = world();
    const [m, s] = [filesOfNote(event).find((f) => f.label === "model")!, filesOfNote(event).find((f) => f.label === "sound pick")!];
    const good = await checkItemFiles(dir, net({ [m.url]: { bytes: model }, [s.url]: { bytes: sound } }));
    expect(good.every((c) => c.ok)).toBe(true);
    expect(fileLine(good[0]!)).toMatch(/sent open, its hash matches$/);
    const bad = await checkItemFiles(dir, net({ [m.url]: { bytes: utf8ToBytes("something else"), open: false }, [s.url]: { status: 404 } }));
    const byLabel = Object.fromEntries(bad.map((c) => [c.label, c]));
    expect(byLabel.model).toMatchObject({ ok: false, status: 200, open: false, matches: false });
    expect(fileLine(byLabel.model!)).toMatch(/sent without Access-Control-Allow-Origin: \*, its bytes aren't the file its note signed$/);
    expect(byLabel["sound pick"]).toMatchObject({ ok: false, status: 404, matches: null });
    expect(fileLine(byLabel["sound pick"]!)).toMatch(/answers HTTP 404$/);
    const gone = await checkItemFiles(dir, net({}));
    expect(gone.every((c) => c.status === null && !c.ok)).toBe(true);
    expect(fileLine(gone[0]!)).toMatch(/doesn't answer$/);
  });

  it("says nothing where there are no signed items, and leaves out a note that isn't a signed item", async () => {
    const empty = mkdtempSync(join(tmpdir(), "item-files-none-"));
    dirs.push(empty);
    expect(await checkItemFiles(empty, net({}))).toEqual([]);
    const { dir, event } = world();
    writeFileSync(join(dir, "signed", "items", "forged.event.json"), JSON.stringify({ ...event, sig: "0".repeat(128) }));
    writeFileSync(join(dir, "signed", "items", "junk.event.json"), "not json");
    const checks = await checkItemFiles(dir, net({}));
    expect(new Set(checks.map((c) => c.note))).toEqual(new Set(["signed/items/mug.event.json"]));
  });
});
