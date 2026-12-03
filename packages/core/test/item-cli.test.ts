// The kit's tool for a stranger's first item (docs/backlog/items-made-by-strangers.md, slice 2): `nswp validate`
// takes an item's words or its signed note, and with --model its model too; `sign-item` says each word it refuses
// and, once signed, the coordinate and address; `nswp address` says them for a signed note. Run as a maker runs it,
// in a folder of its own, with a key made for the test. Nothing is published.
import { execFileSync, spawnSync } from "node:child_process";
import { copyFileSync, existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { decodeNaddr, ITEM_KIND } from "../src/index.js";

const root = join(import.meta.dirname, "../../..");
const CLI = join(root, "packages", "cli", "dist", "nswp.mjs");
const items = JSON.parse(readFileSync(join(root, "sites", "items", "items.json"), "utf8")) as { d: string; model: { sha256: string } }[];
const mug = items.find((i) => i.d === "tin-mug")!;
let dir = "";
const nswp = (...args: string[]) => spawnSync(process.execPath, [CLI, ...args], { cwd: dir, encoding: "utf8" });
const said = (r: { stdout: string; stderr: string }) => `${r.stdout}${r.stderr}`;

beforeAll(() => {
  if (!existsSync(CLI)) execFileSync("npm", ["run", "build", "-w", "@nswp/cli"], { cwd: root, stdio: "ignore" });
  dir = mkdtempSync(join(tmpdir(), "item-cli-"));
  copyFileSync(join(root, "sites", "items", "models", `${mug.model.sha256}.glb`), join(dir, "mug.glb"));
  expect(nswp("make-item", "mug.glb", "--title", "My mug", "--host", "https://me.example/items/", "--out", "mug.json").status).toBe(0);
  expect(nswp("keygen", "k.key").status).toBe(0);
}, 120000);
afterAll(() => rmSync(dir, { recursive: true, force: true }));

const broken = () => {
  const words = JSON.parse(readFileSync(join(dir, "mug.json"), "utf8"));
  writeFileSync(join(dir, "bad.json"), JSON.stringify({ ...words, d: "My Mug", size: [0.1, 9, 0.1], behaviors: ["holdable", "throwable"] }));
};

describe("nswp validate, for an item", () => {
  it("says a description made by make-item is ready, and its model is its own", () => {
    const r = nswp("validate", "mug.json", "--model", "mug.glb");
    expect(r.status, said(r)).toBe(0);
    expect(r.stdout).toMatch(/My mug: its description is ready to sign, and mug\.glb is its model/);
  });

  it("says each word that stops it, and each a reader leaves out, by itself; and a model that isn't the one named", () => {
    broken();
    const r = nswp("validate", "bad.json", "--model", "mug.glb");
    expect(r.status).toBe(1);
    expect(r.stdout).toMatch(/My Mug can't be signed as it stands/);
    expect(r.stdout).toMatch(/✖ d is its name among its maker's items.*\[name\]/);
    expect(r.stdout).toMatch(/✖ size is its box.*\[size\]/);
    expect(r.stdout).toMatch(/! behaviors\[1\] "throwable" isn't one a reader knows.*\[unknown\]/);
    expect(r.stdout).toMatch(/! size says 0\.1 × 9 × 0\.1 m, and mug\.glb measures .*\[model-size\]/);
    writeFileSync(join(dir, "other.glb"), Buffer.concat([readFileSync(join(dir, "mug.glb")), Buffer.from([0])]));
    const other = nswp("validate", "mug.json", "--model", "other.glb");
    expect(other.status).toBe(1);
    expect(other.stdout).toMatch(/model\.sha256 isn't other\.glb's: its hash is [0-9a-f]{64}.*\[model-hash\]/);
  });
});

describe("nswp sign-item and nswp address", () => {
  it("refuses word by word, and signs nothing", () => {
    broken();
    const r = nswp("sign-item", "bad.json", "--key-file", "k.key", "--out", "bad.event.json");
    expect(r.status).toBe(1);
    expect(r.stdout).toMatch(/My Mug can't be signed as it stands\. Nothing was signed:/);
    expect(r.stdout).toMatch(/✖ d is its name/);
    expect(existsSync(join(dir, "bad.event.json"))).toBe(false);
  });

  it("once signed, says its coordinate and the address the Bag takes; and so do address and validate", () => {
    const key = readFileSync(join(dir, "k.key"), "utf8").trim();
    const r = nswp("sign-item", "mug.json", "--key-file", "k.key", "--out", "mug.event.json");
    expect(r.status, said(r)).toBe(0);
    const event = JSON.parse(readFileSync(join(dir, "mug.event.json"), "utf8"));
    const coordinate = `${ITEM_KIND}:${event.pubkey}:my-mug`;
    const lines = (text: string) => [text.match(/coordinate (\S+)/)?.[1], text.match(/address {4}(naddr1\S+)/)?.[1]];
    const [c, naddr] = lines(r.stdout);
    expect(c).toBe(coordinate);
    expect(decodeNaddr(naddr!)).toMatchObject({ kind: ITEM_KIND, pubkey: event.pubkey, identifier: "my-mug" });
    expect(decodeNaddr(naddr!).relays?.length).toBe(2);
    const a = nswp("address", "mug.event.json");
    expect(a.status, said(a)).toBe(0);
    expect(lines(a.stdout)).toEqual([coordinate, naddr]);
    const v = nswp("validate", "mug.event.json");
    expect(v.status, said(v)).toBe(0);
    expect(v.stdout).toMatch(/signature valid[\s\S]*item \(kind 37303\) is valid: My mug/);
    expect(lines(v.stdout)).toEqual([coordinate, naddr]);
    // Its own relays, where it says them.
    const mine = nswp("address", "mug.event.json", "--relays", "wss://relay.me.example");
    expect(decodeNaddr(lines(mine.stdout)[1]!).relays).toEqual(["wss://relay.me.example"]);
    // Printed to the terminal, the note goes to stdout and the address beside it to stderr.
    const plain = nswp("sign-item", "mug.json", "--key-file", "k.key");
    expect(JSON.parse(plain.stdout).pubkey).toBe(event.pubkey);
    expect(lines(plain.stderr)[0]).toBe(coordinate);
    for (const text of [said(r), said(a), said(v), said(plain)]) expect(text.includes(key)).toBe(false);
  });

  it("gives no address for what isn't signed, or has none", () => {
    writeFileSync(join(dir, "unsigned.json"), JSON.stringify({ kind: ITEM_KIND, tags: [["d", "x"]], content: "" }));
    const u = nswp("address", "unsigned.json");
    expect(u.status).toBe(1);
    expect(u.stdout).toMatch(/isn't a signed event: sign it first/);
    const e = JSON.parse(readFileSync(join(dir, "mug.event.json"), "utf8"));
    writeFileSync(join(dir, "altered.json"), JSON.stringify({ ...e, tags: e.tags.map((t: string[]) => (t[0] === "title" ? ["title", "Not mine"] : t)) }));
    expect(nswp("address", "altered.json").status).toBe(1);
    const v = nswp("validate", "altered.json");
    expect(v.status).toBe(1);
    expect(v.stdout).toMatch(/signature INVALID/);
  });
});
