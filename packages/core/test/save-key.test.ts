// scripts/save-key.mjs: the owner saving one of his keys from its nsec, where sign-as finds it. Its prompts are
// stood in for, every key is a throwaway made for the test, and each home is a temporary folder. The key must show in
// nothing it says.
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { schnorr } from "@noble/curves/secp256k1.js";
import { bytesToHex } from "@noble/hashes/utils.js";
import { bech32 } from "@scure/base";
import { afterEach, describe, expect, it } from "vitest";
import { keysFolder, newKey, nsecBytes, saveKey } from "../../../scripts/save-key.mjs";
import { keyFileFor, keysPath } from "../../../scripts/sign-as.mjs";
import * as core from "../src/index.js";

const root = join(import.meta.dirname, "../../..");
const homes: string[] = [];
afterEach(() => {
  for (const home of homes.splice(0)) rmSync(home, { recursive: true, force: true });
});
const aHome = () => {
  const home = mkdtempSync(join(tmpdir(), "save-key-"));
  homes.push(home);
  return home;
};
const throwaway = () => {
  const secret = schnorr.utils.randomSecretKey();
  return { secret, hex: bytesToHex(secret), nsec: bech32.encode("nsec", bech32.toWords(secret), 1000), npub: core.encodeNpub(core.getPublicKey(secret)) };
};
/** Run it with this pasted and this answer, keeping everything it said and asked. */
const run = async (home: string, pasted: string, yes = true) => {
  const said: string[] = [];
  const code = await saveKey({ home, core, askHidden: async (p: string) => (said.push(p), pasted), askYes: async (p: string) => (said.push(p), yes), say: (s: string) => said.push(s) });
  return { code, said: said.join("\n") };
};
const modeOf = (path: string) => statSync(path).mode & 0o777;

describe("save-key", () => {
  it("saves the key where sign-as finds it: shows only the npub, the file 600 in a folder 700, keys.json 600", async () => {
    const home = aHome();
    const k = throwaway();
    const { code, said } = await run(home, `  ${k.nsec}\n`);
    expect(code).toBe(0);
    expect(said).toContain(`This is the key for ${k.npub}. Save it? (y/N)`);
    for (const secret of [k.hex, k.nsec]) expect(said.includes(secret)).toBe(false);
    const file = join(keysFolder(home), `${k.npub}.key`);
    expect(readFileSync(file, "utf8")).toBe(`${k.hex}\n`);
    expect(modeOf(file)).toBe(0o600);
    expect(modeOf(keysFolder(home))).toBe(0o700);
    expect(modeOf(keysPath(home))).toBe(0o600);
    expect(JSON.parse(readFileSync(keysPath(home), "utf8"))).toEqual({ [k.npub]: `~/.config/bitblocks/keys/${k.npub}.key` });
    // sign-as takes it as it is.
    const found = keyFileFor(k.npub, { home, core });
    expect(found.refused).toBeUndefined();
    expect(found.file).toBe(file);
  });

  it("keeps the other npubs in keys.json, saves the same key again as a no-op, and never overwrites a different one", async () => {
    const home = aHome();
    const a = throwaway();
    const b = throwaway();
    mkdirSync(join(home, ".config", "bitblocks"), { recursive: true });
    writeFileSync(keysPath(home), JSON.stringify({ [b.npub]: "/somewhere/b.key" }), { mode: 0o600 });
    expect((await run(home, a.nsec)).code).toBe(0);
    expect((await run(home, a.nsec)).code).toBe(0);
    expect(JSON.parse(readFileSync(keysPath(home), "utf8"))).toEqual({ [b.npub]: "/somewhere/b.key", [a.npub]: `~/.config/bitblocks/keys/${a.npub}.key` });
    // A different key at a's path: refused, both files as they were.
    const file = join(keysFolder(home), `${a.npub}.key`);
    writeFileSync(file, `${throwaway().hex}\n`);
    const before = readFileSync(file, "utf8");
    const { code, said } = await run(home, a.nsec);
    expect(code).toBe(1);
    expect(said).toMatch(/A different key is already saved/);
    expect(readFileSync(file, "utf8")).toBe(before);
    expect(said.includes(a.hex) || said.includes(before.trim())).toBe(false);
  });

  it("saves nothing for a no, or for what isn't an nsec, and says nothing of what was pasted", async () => {
    const home = aHome();
    const k = throwaway();
    const no = await run(home, k.nsec, false);
    expect(no.code).toBe(1);
    expect(no.said).toMatch(/Not saved/);
    // Its last letter changed, so its checksum fails: never to the letter it already is (one nsec in 32 ends in "q").
    const changed = `${k.nsec.slice(0, -1)}${k.nsec.endsWith("q") ? "p" : "q"}`;
    for (const pasted of [k.hex, k.npub, changed, "", "nsec1"]) {
      const r = await run(home, pasted);
      expect(r.code, pasted).toBe(1);
      expect(r.said).toMatch(/isn't an nsec\. Nothing was saved/);
      if (pasted.length > 8) expect(r.said.includes(pasted)).toBe(false);
    }
    expect(() => statSync(keysFolder(home))).toThrow();
    expect(nsecBytes(k.nsec)).toEqual(k.secret);
  });

  it("refuses a key from a pipe, an argument, or anything but the owner's own terminal", () => {
    const home = aHome();
    const k = throwaway();
    const env = { ...process.env, HOME: home, NSEC: k.nsec };
    const piped = spawnSync(process.execPath, [join(root, "scripts", "save-key.mjs")], { env, input: `${k.nsec}\ny\n`, encoding: "utf8" });
    expect(piped.status).toBe(1);
    expect(piped.stderr).toMatch(/run it yourself in a terminal/);
    const argued = spawnSync(process.execPath, [join(root, "scripts", "save-key.mjs"), k.nsec], { env, input: "", encoding: "utf8" });
    expect(argued.status).toBe(1);
    expect(argued.stderr).toMatch(/takes nothing on the command line/);
    for (const r of [piped, argued]) for (const s of [r.stdout, r.stderr]) expect(s.includes(k.nsec) || s.includes(k.hex)).toBe(false);
    expect(() => statSync(keysFolder(home))).toThrow();
  });

  it("--new: makes a fresh key here and saves it as a pasted one is, showing only its npub; sign-as takes it", async () => {
    const home = aHome();
    const k = throwaway();
    const said: string[] = [];
    const code = await newKey({ home, core, random: () => Uint8Array.from(k.secret), askYes: async (p: string) => (said.push(p), true), say: (s: string) => said.push(s) });
    expect(code).toBe(0);
    const out = said.join("\n");
    expect(out).toContain("A new key was made on this machine.");
    expect(out).toContain(`This is the key for ${k.npub}. Save it? (y/N)`);
    for (const secret of [k.hex, k.nsec]) expect(out.includes(secret)).toBe(false);
    const file = join(keysFolder(home), `${k.npub}.key`);
    expect(readFileSync(file, "utf8")).toBe(`${k.hex}\n`);
    expect([modeOf(file), modeOf(keysFolder(home)), modeOf(keysPath(home))]).toEqual([0o600, 0o700, 0o600]);
    expect(JSON.parse(readFileSync(keysPath(home), "utf8"))).toEqual({ [k.npub]: `~/.config/bitblocks/keys/${k.npub}.key` });
    expect(keyFileFor(k.npub, { home, core }).file).toBe(file);
    // Two made with the machine's own randomness: two keys, both kept.
    for (let i = 0; i < 2; i++) expect(await newKey({ home, core, askYes: async () => true, say: () => {} })).toBe(0);
    expect(Object.keys(JSON.parse(readFileSync(keysPath(home), "utf8")))).toHaveLength(3);
  });

  it("--new: saves nothing for a no; refused from a pipe or with anything else on the command line", async () => {
    const home = aHome();
    expect(await newKey({ home, core, askYes: async () => false, say: () => {} })).toBe(1);
    expect(() => statSync(keysFolder(home))).toThrow();
    const env = { ...process.env, HOME: home };
    const piped = spawnSync(process.execPath, [join(root, "scripts", "save-key.mjs"), "--new"], { env, input: "y\n", encoding: "utf8" });
    expect(piped.status).toBe(1);
    expect(piped.stderr).toMatch(/run it yourself in a terminal/);
    const more = spawnSync(process.execPath, [join(root, "scripts", "save-key.mjs"), "--new", "--yes"], { env, input: "", encoding: "utf8" });
    expect(more.status).toBe(1);
    expect(more.stderr).toMatch(/nothing on the command line but --new/);
    expect(() => statSync(keysFolder(home))).toThrow();
  });
});
