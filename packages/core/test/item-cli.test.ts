// The kit's tool for a stranger's first item (docs/backlog/items-made-by-strangers.md, slice 2): `nswp validate`
// takes an item's words or its signed note, and with --model its model too; `sign-item` says each word it refuses
// and, once signed, the coordinate and address; `nswp address` says them for a signed note. Run as a maker runs it,
// in a folder of its own, with a key made for the test. Nothing is published.
import { execFileSync, spawnSync } from "node:child_process";
import { copyFileSync, existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { BITRELAY, decodeNaddr, DEFAULT_RELAYS, ITEM_KIND } from "../src/index.js";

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
  // It runs the command line as it is built, and builds it only where there is none.
  const first = nswp("make-item", "mug.glb", "--title", "My mug", "--host", "https://me.example/items/", "--out", "mug.json");
  expect(first.status, `${said(first)}\nIf the source changed since the command line was built, build it first: npm run build -w @nswp/cli`).toBe(0);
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
    // BitRelay and two others, as BitRelay never stands in for another.
    expect(decodeNaddr(naddr!).relays).toEqual(DEFAULT_RELAYS.slice(0, 3));
    expect(DEFAULT_RELAYS[0]).toBe(BITRELAY);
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

describe("nswp make-item --price: selling a thing through a platform", () => {
  // A test platform's terms and a test selling service (vectors/selling.json): passed as a sandbox's, as a trial does.
  const sell = JSON.parse(readFileSync(join(root, "vectors", "selling.json"), "utf8")) as { keys: { service: { pubkey: string; service: string }; platform: { pubkey: string }; second: { pubkey: string } }; terms: { name: string; event: unknown }[]; charges: { event: unknown }[] };
  const sandbox = ["--issuer", sell.keys.service.pubkey, "--service", sell.keys.service.service];
  const terms = (name: string) => (writeFileSync(join(dir, `${name}.json`), JSON.stringify(sell.terms.find((t) => t.name === name)!.event)), `${name}.json`);
  const policy = () => (writeFileSync(join(dir, "policy.json"), JSON.stringify({ signed: true, event: sell.charges[0]!.event })), ["--policy", "policy.json"]);
  const make = (...more: string[]) => nswp("make-item", "mug.glb", "--title", "My mug", "--host", "https://me.example/items/", "--out", "sold.json", ...more);

  it("is closed while selling is: refused with words, and nothing written; a service the kit believes is never a sandbox", () => {
    const closed = make("--price", "1000", "--terms", terms("terms"));
    expect(closed.status).toBe(1);
    expect(closed.stdout).toMatch(/Selling isn't open yet/);
    const believed = make("--price", "1000", "--terms", terms("terms"), "--issuer", "66be61cf5b8d286391f7b1a72ffa7c799ec2dc49eff0830c40df1cc964e6787d", "--service", "https://api.bitunlock.network");
    expect(believed.status).toBe(1);
    expect(believed.stdout).toMatch(/never one the kit believes/);
    expect(make("--days", "30").stdout).toMatch(/--days goes with --price/);
  });

  it("writes the sale from the platform's terms, says it, and what is still to do; sign-item signs it, and validate reads it", () => {
    const r = make("--price", "1000", "--place", "10", "--terms", terms("terms"), ...policy(), ...sandbox);
    expect(r.status, said(r)).toBe(0);
    expect(r.stdout).toContain(`for sale through ${sell.keys.platform.pubkey.slice(0, 4)}…, 1,000 sats: you keep 82%, the world it is bought in 10%`);
    expect(r.stdout).toMatch(/isn't for sale until it is registered/);
    expect(r.stdout).toMatch(/Signing it again changes its note/);
    expect(JSON.parse(readFileSync(join(dir, "sold.json"), "utf8")).sale).toMatchObject({ sats: 1000, place: 1000, platforms: [{ key: sell.keys.platform.pubkey, rate: 800 }] });
    expect(nswp("validate", "sold.json").stdout).toMatch(/you keep 82%, the world it is bought in 10%/);
    const signed = nswp("sign-item", "sold.json", "--key-file", "k.key", "--out", "sold.event.json");
    expect(signed.status, said(signed)).toBe(0);
    const event = JSON.parse(readFileSync(join(dir, "sold.event.json"), "utf8")) as { pubkey: string; tags: string[][] };
    expect(event.tags.filter((t) => t[0] === "nswp:share").map((t) => t.slice(1))).toEqual([["platform", "800", "platform"], ["place", "1000", "world"], [event.pubkey, "8200", "maker"]]);
    expect(nswp("validate", "sold.event.json", ...sandbox).stdout).toMatch(/for sale through .*1,000 sats: you keep 82%, the world it is bought in 10%/);
    // Read through the services the kit itself believes, it has a price but isn't for sale: its service is a test one.
    expect(nswp("validate", "sold.event.json").stdout).toMatch(/has a price, but a buyer's kit doesn't read it as for sale: unknown-service/);
  });

  it("sells one thing through several platforms, each named with its rate, and signs it once", () => {
    const r = make("--price", "1000", "--terms", `${terms("terms")},${terms("a_second_platform")}`, ...policy(), ...sandbox);
    expect(r.status, said(r)).toBe(0);
    expect(r.stdout).toContain(`for sale through ${sell.keys.platform.pubkey.slice(0, 4)}… and ${sell.keys.second.pubkey.slice(0, 4)}…, 1,000 sats: you keep 92%`);
    expect(nswp("sign-item", "sold.json", "--key-file", "k.key", "--out", "sold.event.json").status).toBe(0);
    const event = JSON.parse(readFileSync(join(dir, "sold.event.json"), "utf8")) as { tags: string[][] };
    expect(event.tags.filter((t) => t[0] === "nswp:platform").map((t) => t.slice(1))).toEqual([[sell.keys.platform.pubkey, "800"], [sell.keys.second.pubkey, "800"]]);
    expect(event.tags.filter((t) => t[0] === "nswp:share" && t[1] === "platform")).toHaveLength(1);
    expect(make("--price", "1000", "--terms", `${terms("terms")},${terms("terms")}`, ...policy(), ...sandbox).stdout).toMatch(/names one platform twice/);
  });

  it("refuses a price too low to be sold at, with the reason and the next that works, read from the service's own policy", () => {
    const small = make("--price", "249", "--terms", terms("terms"), ...policy(), ...sandbox);
    expect(small.status).toBe(1);
    expect(small.stdout).toMatch(/249 sats can't be the price: .*charge \(1%, 10 sats at least\).* The next price that works is 250 sats\./);
    expect(make("--price", "250", "--terms", terms("terms"), ...policy(), ...sandbox).status).toBe(0);
    // A policy that can't be believed is refused, never guessed past.
    writeFileSync(join(dir, "policy.json"), JSON.stringify(sell.terms[0]!.event));
    expect(make("--price", "250", "--terms", terms("terms"), "--policy", "policy.json", ...sandbox).stdout).toMatch(/isn't a selling service's policy in force/);
    // The service asked and not there (a test name that leads nowhere): said, and not guessed.
    const asked = make("--price", "249", "--terms", terms("terms"), ...sandbox);
    expect(asked.status, said(asked)).toBe(0);
    expect(asked.stdout).toMatch(/charges couldn't be read, so whether this price is high enough isn't checked here: https:\/\/unlock\.test\/\.well-known\/bitunlock\.json didn't answer/);
  }, 30_000);

  it("refuses a world's share over the terms and a price that isn't one", () => {
    const over = make("--price", "1000", "--place", "10", "--terms", terms("terms_with_a_most_for_a_world"), ...policy(), ...sandbox);
    expect(over.status).toBe(1);
    expect(over.stdout).toMatch(/more than the platform's terms let a world be offered \(5%\)/);
    expect(make("--price", "0", "--terms", terms("terms"), ...policy(), ...sandbox).stdout).toMatch(/whole number of sats, 1 or more/);
    expect(make("--price", "1000", "--terms", terms("withdrawn"), ...sandbox).stdout).toMatch(/withdrawn by its platform/);
  });
});
