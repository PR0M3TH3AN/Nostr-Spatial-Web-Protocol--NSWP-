// scripts/sign-as.mjs: signing as one of the owner's keys, named by its npub, for the owner. Every key here is a
// throwaway made for the test, in a folder of its own that stands in for a home; nothing is published, and the key
// never shows in anything the script says.
import { execFileSync, spawnSync } from "node:child_process";
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { schnorr } from "@noble/curves/secp256k1.js";
import { bytesToHex } from "@noble/hashes/utils.js";
import { afterEach, beforeAll, describe, expect, it } from "vitest";
import { bitgateArgs, keyFileFor, keysPath, signingArgs } from "../../../scripts/sign-as.mjs";
import * as core from "../src/index.js";

const root = join(import.meta.dirname, "../../..");
const SCRIPT = join(root, "scripts", "sign-as.mjs");
const homes: string[] = [];
afterEach(() => {
  for (const home of homes.splice(0)) rmSync(home, { recursive: true, force: true });
});

/** A home with a keys.json naming these keys, each in a file of its own at mode 600 unless said. */
const homeWith = (keys: { secret: Uint8Array; mode?: number; as?: string }[], o: { listMode?: number } = {}) => {
  const home = mkdtempSync(join(tmpdir(), "sign-as-"));
  homes.push(home);
  mkdirSync(join(home, ".config", "bitblocks"), { recursive: true });
  mkdirSync(join(home, "keys"), { mode: 0o700 });
  const listed: Record<string, string> = {};
  keys.forEach((k, i) => {
    const file = join(home, "keys", `${i}.key`);
    writeFileSync(file, `${bytesToHex(k.secret)}\n`, { mode: 0o600 });
    chmodSync(file, k.mode ?? 0o600);
    listed[k.as ?? core.encodeNpub(core.getPublicKey(k.secret))] = i === 0 ? `~/keys/${i}.key` : file;
  });
  writeFileSync(keysPath(home), JSON.stringify(listed), { mode: 0o600 });
  chmodSync(keysPath(home), o.listMode ?? 0o600);
  return home;
};
const secret = () => schnorr.utils.randomSecretKey();

describe("sign-as: which key file, checked", () => {
  it("gives the key file keys.json names when its key is the npub's, from ~/ or a whole path", () => {
    const a = secret();
    const b = secret();
    const home = homeWith([{ secret: a }, { secret: b }]);
    for (const k of [a, b]) {
      const npub = core.encodeNpub(core.getPublicKey(k));
      const got = keyFileFor(npub, { home, core });
      expect(got.refused).toBeUndefined();
      expect(got.pubkey).toBe(core.getPublicKey(k));
      expect(got.file.startsWith(join(home, "keys"))).toBe(true);
    }
  });

  it("refuses a key that isn't the npub's, a file others can read, a keys.json others can change, and an npub it doesn't name", () => {
    const mine = secret();
    const npub = core.encodeNpub(core.getPublicKey(mine));
    const said = (home: string, n = npub) => keyFileFor(n, { home, core }).refused ?? "";
    // keys.json says this file is the npub's, but the key in it is another's.
    expect(said(homeWith([{ secret: secret(), as: npub }]))).toMatch(/isn't .*'s\. Nothing was signed/);
    expect(said(homeWith([{ secret: mine, mode: 0o640 }]))).toMatch(/read or changed by others \(mode 640\)/);
    expect(said(homeWith([{ secret: mine, mode: 0o604 }]))).toMatch(/mode 604/);
    expect(said(homeWith([{ secret: mine }], { listMode: 0o666 }))).toMatch(/can be changed by others/);
    expect(said(homeWith([{ secret: mine }]), core.encodeNpub(core.getPublicKey(secret())))).toMatch(/names no key file/);
    expect(said(homeWith([{ secret: mine }]), "npub1nothing")).toMatch(/isn't an npub/);
    const none = mkdtempSync(join(tmpdir(), "sign-as-"));
    homes.push(none);
    expect(said(none)).toMatch(/There is no .*keys\.json\. The owner writes it himself/);
  });

  it("takes only the three signing commands and their output flags: never publish, never another key file", () => {
    expect(signingArgs(["sign-world", "w.json", "--out", "e.json"])).toEqual({ command: "sign-world", input: "w.json", flags: ["--out", "e.json"] });
    expect(signingArgs(["sign-item", "i.json", "--out-dir", "items"]).refused).toBeUndefined();
    expect(signingArgs(["publish", "e.json"]).refused).toMatch(/never publishes/);
    expect(signingArgs(["keygen", "k"]).refused).toMatch(/never publishes/);
    expect(signingArgs(["sign-world-list", "block", "w"]).refused).toMatch(/Only sign-world, sign-list, sign-item/);
    expect(signingArgs(["sign-world", "w.json", "--key-file", "other.key"]).refused).toMatch(/the key file is the one keys.json names/);
    expect(signingArgs(["sign-list", "l.json", "--out-dir", "d"]).refused).toMatch(/only --out/);
    expect(signingArgs(["sign-list"]).refused).toMatch(/needs its input file/);
  });
});

describe("sign-as, run", () => {
  beforeAll(() => {
    if (!existsSync(join(root, "packages", "cli", "dist", "nswp.mjs"))) execFileSync("npm", ["run", "build", "-w", "@nswp/cli"], { cwd: root, stdio: "ignore" });
  }, 120000);

  it("signs as the npub asked for with the kit's own command, says nothing of the key, and publishes nothing", () => {
    const mine = secret();
    const npub = core.encodeNpub(core.getPublicKey(mine));
    const home = homeWith([{ secret: mine }]);
    const input = join(home, "list.json");
    const out = join(home, "list.event.json");
    writeFileSync(input, JSON.stringify({ d: "trial", title: "A trial list", description: "Signed in a test.", worlds: [`37300:${core.getPublicKey(secret())}:somewhere`] }));
    const ran = spawnSync(process.execPath, [SCRIPT, npub, "sign-list", input, "--out", out], { env: { ...process.env, HOME: home }, encoding: "utf8" });
    expect(ran.status, ran.stderr).toBe(0);
    const event = JSON.parse(readFileSync(out, "utf8"));
    expect(event.pubkey).toBe(core.getPublicKey(mine));
    expect(core.verifyEvent(event)).toBe(true);
    expect(ran.stdout).toMatch(/Nothing was published/);
    const hex = bytesToHex(mine);
    for (const said of [ran.stdout, ran.stderr, readFileSync(out, "utf8")]) expect(said.includes(hex)).toBe(false);

    // Asked as someone else, with this key in their place: refused before the kit's command runs, nothing written.
    const other = core.encodeNpub(core.getPublicKey(secret()));
    writeFileSync(keysPath(home), JSON.stringify({ [other]: "~/keys/0.key" }), { mode: 0o600 });
    const refused = spawnSync(process.execPath, [SCRIPT, other, "sign-list", input, "--out", join(home, "not.json")], { env: { ...process.env, HOME: home }, encoding: "utf8" });
    expect(refused.status).toBe(1);
    expect(refused.stderr).toMatch(/Nothing was signed/);
    expect(existsSync(join(home, "not.json"))).toBe(false);
    for (const said of [refused.stdout, refused.stderr]) expect(said.includes(hex)).toBe(false);
  }, 60000);
});

describe("sign-as bitgate-list: BitGate's own list command, with the checked key", () => {
  const COORD = `37300:${"2".repeat(64)}:block-list-test-world`;
  /** A stand-in BitGate checkout: its bin.js writes down what it was handed, and says nothing of any key. */
  const standIn = () => {
    const dir = mkdtempSync(join(tmpdir(), "sign-as-bitgate-"));
    homes.push(dir);
    mkdirSync(join(dir, "packages", "cli", "src"), { recursive: true });
    writeFileSync(join(dir, "packages", "cli", "src", "bin.js"), `require("node:fs").writeFileSync(require("node:path").join(process.cwd(), "ran.json"), JSON.stringify(process.argv.slice(2))); console.log("stand-in bitgate");\n`);
    writeFileSync(join(dir, "package.json"), "{}");
    return dir;
  };
  const run = (home: string, checkout: string, args: string[]) => spawnSync(process.execPath, [SCRIPT, ...args], { env: { ...process.env, HOME: home, BITGATE_CHECKOUT: checkout }, encoding: "utf8" });

  it("takes only add or remove, a list's name, one entry, and --yes, --namespace and --relays", () => {
    expect(bitgateArgs(["add", "worlds-blocked", COORD])).toEqual({ command: "bitgate-list", op: "add", word: "worlds-blocked", entry: COORD, flags: [], publishes: false });
    expect(signingArgs(["bitgate-list", "remove", "worlds-blocked", COORD, "--namespace", "bitportal", "--relays", "wss://a.example", "--yes"])).toMatchObject({ flags: ["--namespace", "bitportal", "--relays", "wss://a.example", "--yes"], publishes: true });
    expect(bitgateArgs(["show", "worlds-blocked"]).refused).toMatch(/only add or remove/);
    expect(bitgateArgs(["add", "worlds-blocked", COORD, "--key-file", "other.key"]).refused).toMatch(/the key file is the one keys.json names/);
    expect(bitgateArgs(["add", "worlds-blocked", COORD, "--new"])).toMatchObject({ flags: ["--new"], publishes: false });
    expect(bitgateArgs(["add", "worlds-blocked", COORD, "--new", "--yes"])).toMatchObject({ flags: ["--new", "--yes"], publishes: true });
    expect(bitgateArgs(["remove", "worlds-blocked", COORD, "--new"]).refused).toMatch(/--new starts a list, so it goes only with add/);
    expect(bitgateArgs(["add", "worlds-blocked", COORD, "--force"]).refused).toMatch(/only --yes, --new \(with add\), --namespace and --relays/);
    expect(bitgateArgs(["add", "worlds-blocked"]).refused).toMatch(/needs one entry/);
    expect(bitgateArgs(["add", "worlds-blocked", "--yes"]).refused).toMatch(/needs one entry/);
    expect(bitgateArgs(["add", "Worlds Blocked", COORD]).refused).toMatch(/a list's name/);
    expect(bitgateArgs(["add", "worlds-blocked", COORD, "--relays"]).refused).toMatch(/--relays needs a value/);
  });

  it("runs BitGate's lists command with the checked key file: a dry run, or with --yes its publishing; never the key in what it says", () => {
    const mine = secret();
    const npub = core.encodeNpub(core.getPublicKey(mine));
    const home = homeWith([{ secret: mine }]);
    const checkout = standIn();
    const dry = run(home, checkout, [npub, "bitgate-list", "add", "worlds-blocked", COORD]);
    expect(dry.status, dry.stderr).toBe(0);
    expect(JSON.parse(readFileSync(join(checkout, "ran.json"), "utf8"))).toEqual(["lists", "add", "worlds-blocked", COORD, "--key-file", join(home, "keys", "0.key")]);
    expect(dry.stdout).toMatch(/dry run\. Nothing was signed or sent/);
    const sent = run(home, checkout, [npub, "bitgate-list", "remove", "worlds-blocked", COORD, "--yes"]);
    expect(sent.status, sent.stderr).toBe(0);
    expect(JSON.parse(readFileSync(join(checkout, "ran.json"), "utf8"))).toEqual(["lists", "remove", "worlds-blocked", COORD, "--key-file", join(home, "keys", "0.key"), "--yes"]);
    expect(sent.stdout).toMatch(/BitGate signed the change and sent it to the relays/);
    // A list nobody has yet: started with --new, as a dry run and then with --yes.
    const started = run(home, checkout, [npub, "bitgate-list", "add", "worlds-blocked", COORD, "--new"]);
    expect(started.status, started.stderr).toBe(0);
    expect(JSON.parse(readFileSync(join(checkout, "ran.json"), "utf8"))).toEqual(["lists", "add", "worlds-blocked", COORD, "--key-file", join(home, "keys", "0.key"), "--new"]);
    const startedSent = run(home, checkout, [npub, "bitgate-list", "add", "worlds-blocked", COORD, "--new", "--yes"]);
    expect(startedSent.status, startedSent.stderr).toBe(0);
    expect(JSON.parse(readFileSync(join(checkout, "ran.json"), "utf8"))).toEqual(["lists", "add", "worlds-blocked", COORD, "--key-file", join(home, "keys", "0.key"), "--new", "--yes"]);
    const hex = bytesToHex(mine);
    for (const said of [dry.stdout, dry.stderr, sent.stdout, sent.stderr]) expect(said.includes(hex)).toBe(false);
  });

  it("refuses before BitGate runs: a key that isn't the npub's, and a checkout with no BitGate command", () => {
    const mine = secret();
    const other = core.encodeNpub(core.getPublicKey(secret()));
    const home = homeWith([{ secret: mine, as: other }]);
    const checkout = standIn();
    const wrong = run(home, checkout, [other, "bitgate-list", "add", "worlds-blocked", COORD, "--yes"]);
    expect(wrong.status).toBe(1);
    expect(wrong.stderr).toMatch(/Nothing was signed/);
    expect(existsSync(join(checkout, "ran.json"))).toBe(false);
    const npub = core.encodeNpub(core.getPublicKey(mine));
    const right = homeWith([{ secret: mine }]);
    const nowhere = run(right, join(checkout, "not-here"), [npub, "bitgate-list", "add", "worlds-blocked", COORD]);
    expect(nowhere.status).toBe(1);
    expect(nowhere.stderr).toMatch(/no BitGate command at .* Set BITGATE_CHECKOUT/);
  });
});
