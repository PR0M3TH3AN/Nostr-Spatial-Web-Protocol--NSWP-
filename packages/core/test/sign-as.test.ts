// scripts/sign-as.mjs: signing as one of the owner's keys, named by its npub, for the owner. Every key here is a
// throwaway made for the test, in a folder of its own that stands in for a home; nothing is published, and the key
// never shows in anything the script says.
import { execFileSync, spawnSync } from "node:child_process";
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { schnorr } from "@noble/curves/secp256k1.js";
import { bytesToHex } from "@noble/hashes/utils.js";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { bitgateArgs, keyFileFor, keysPath, listingToSign, profileToSign, runBitgate, runOwn, runTessera, runTesseraStack, signingArgs, stackArgs, tesseraArgs, tesseraKeepsKeyOut, tesseraNamed, tesseraProven } from "../../../scripts/sign-as.mjs";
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

/**
 * Run a command in this process, with a Tessera already proven (`proven`, a test's own option): what is passed
 * and what is refused, with no trial of child processes each time. What it says is caught, so a test can read it.
 */
const inProcess = (run: () => number) => {
  const said: string[] = [];
  const log = vi.spyOn(console, "log").mockImplementation((...a) => void said.push(a.join(" ")));
  const err = vi.spyOn(console, "error").mockImplementation((...a) => void said.push(a.join(" ")));
  try {
    return { status: run(), said: said.join("\n") };
  } finally {
    log.mockRestore();
    err.mockRestore();
  }
};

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

  it("takes only the four signing commands and their output flags: never publish, never another key file", () => {
    expect(signingArgs(["sign-world", "w.json", "--out", "e.json"])).toEqual({ command: "sign-world", input: "w.json", flags: ["--out", "e.json"] });
    expect(signingArgs(["sign-item", "i.json", "--out-dir", "items"]).refused).toBeUndefined();
    expect(signingArgs(["publish", "e.json"]).refused).toMatch(/never publishes/);
    expect(signingArgs(["publish", "e.json"]).refused).toMatch(/bitgate-list, tessera-release and tessera-stack-publish/);
    expect(signingArgs(["keygen", "k"]).refused).toMatch(/never publishes/);
    expect(signingArgs(["sign-world-list", "block", "w"]).refused).toMatch(/Only sign-world, sign-list, sign-item, sign-layout, sign-profile, sign-listing/);
    expect(signingArgs(["sign-world", "w.json", "--key-file", "other.key"]).refused).toMatch(/the key file is the one keys.json names/);
    expect(signingArgs(["sign-list", "l.json", "--out-dir", "d"]).refused).toMatch(/only --out/);
    expect(signingArgs(["sign-list"]).refused).toMatch(/needs its input file/);
    expect(signingArgs(["sign-layout", "home.json", "--out", "e.json"]).refused).toBeUndefined();
    expect(signingArgs(["sign-layout", "home.json", "--key-file", "other.key"]).refused).toMatch(/the key file is the one keys.json names/);
  });
});

describe("sign-as, run", () => {
  beforeAll(() => {
    if (!existsSync(join(root, "packages", "cli", "dist", "nswp.mjs"))) execFileSync("npm", ["run", "build", "-w", "@nswp/cli"], { cwd: root, stdio: "ignore" });
  }, 120000);

  // The real path, end to end: this script, then the kit's own command, then this script again (three node processes):
  // 30 s, so a busy machine finishes it.
  it("signs as the npub asked for with the kit's own command, says nothing of the key, and publishes nothing", { timeout: 30_000 }, () => {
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

describe("sign-as sign-layout: a home's layout alone", () => {
  it("signs the layout as it is written, and refuses one part of which a reader would drop", { timeout: 60_000 }, () => {
    const mine = secret();
    const npub = core.encodeNpub(core.getPublicKey(mine));
    const home = homeWith([{ secret: mine }]);
    const layout = { d: "home", title: "My place", room: { template: "hall", color: "#060b11", accent: "#3df2a0" }, items: [{ type: "bench", position: [-4.4, 0, -3.4], rotation: 90 }, { type: "lamp", position: [4.4, 0, -5] }] };
    const sign = (input: object, name: string) => {
      writeFileSync(join(home, "home.json"), JSON.stringify(input));
      const out = join(home, name);
      return { out, ran: spawnSync(process.execPath, [SCRIPT, npub, "sign-layout", join(home, "home.json"), "--out", out], { env: { ...process.env, HOME: home }, encoding: "utf8" }) };
    };
    const good = sign(layout, "layout.event.json");
    expect(good.ran.status, good.ran.stderr).toBe(0);
    const event = JSON.parse(readFileSync(good.out, "utf8"));
    expect([event.kind, event.pubkey, core.verifyEvent(event)]).toEqual([core.HOME_LAYOUT_KIND, core.getPublicKey(mine), true]);
    expect(event.tags).toEqual(core.buildLayoutEvent(layout).tags);
    expect(good.ran.stdout).toMatch(/Nothing was published/);
    expect(`${good.ran.stdout}${good.ran.stderr}`.includes(bytesToHex(mine))).toBe(false);

    const far = sign({ ...layout, items: [...layout.items, { type: "lamp", position: [900, 0, 0] }] }, "not.json");
    expect(far.ran.status).toBe(1);
    expect(far.ran.stdout).toMatch(/would not be drawn\. Nothing was signed/);
    expect(existsSync(far.out)).toBe(false);
  });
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
    expect(bitgateArgs(["show", "worlds-blocked"]).refused).toMatch(/only add, remove or new/);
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

  it("takes new: a list's name and no entry, with only --yes, --namespace and --relays", () => {
    expect(bitgateArgs(["new", "people-blocked"])).toEqual({ command: "bitgate-list", op: "new", word: "people-blocked", entry: null, flags: [], publishes: false });
    expect(signingArgs(["bitgate-list", "new", "people-blocked", "--namespace", "bitportal", "--relays", "wss://a.example", "--yes"])).toEqual({ command: "bitgate-list", op: "new", word: "people-blocked", entry: null, flags: ["--namespace", "bitportal", "--relays", "wss://a.example", "--yes"], publishes: true });
    // An entry with it: refused, before and after its flags.
    expect(bitgateArgs(["new", "people-blocked", COORD]).refused).toMatch(/new starts a list with no entry/);
    expect(bitgateArgs(["new", "people-blocked", "--yes", COORD]).refused).toMatch(/new here takes only --yes, --namespace and --relays/);
    // --new is add's own flag.
    expect(bitgateArgs(["new", "people-blocked", "--new"]).refused).toMatch(/--new goes only with add/);
    // A stray flag, and the key file.
    expect(bitgateArgs(["new", "people-blocked", "--force"]).refused).toMatch(/new here takes only --yes, --namespace and --relays/);
    expect(bitgateArgs(["new", "people-blocked", "--key-file", "other.key"]).refused).toMatch(/the key file is the one keys.json names/);
    expect(bitgateArgs(["new", "people-blocked", "--relays"]).refused).toMatch(/--relays needs a value/);
    expect(bitgateArgs(["new"]).refused).toMatch(/a list's name/);
    expect(bitgateArgs(["new", "People Blocked"]).refused).toMatch(/a list's name/);
    // add and remove are as they were.
    expect(bitgateArgs(["add", "worlds-blocked", COORD])).toMatchObject({ op: "add", entry: COORD });
    expect(bitgateArgs(["remove", "worlds-blocked"]).refused).toMatch(/needs one entry/);
  });

  it("runs BitGate's lists command with the checked key file: a dry run, or with --yes its publishing; never the key in what it says", () => {
    const mine = secret();
    const home = homeWith([{ secret: mine }]);
    const key = keyFileFor(core.encodeNpub(core.getPublicKey(mine)), { home, core }) as { file: string; pubkey: string };
    const checkout = standIn();
    const env = { ...process.env, HOME: home, BITGATE_CHECKOUT: checkout };
    const handed = () => JSON.parse(readFileSync(join(checkout, "ran.json"), "utf8"));
    const file = join(home, "keys", "0.key");
    // Each case in this process: only BitGate's own command (the stand-in) is started.
    const cases: [string[], string[], RegExp][] = [
      [["add", "worlds-blocked", COORD], ["lists", "add", "worlds-blocked", COORD, "--key-file", file], /dry run\. Nothing was signed or sent/],
      [["remove", "worlds-blocked", COORD, "--yes"], ["lists", "remove", "worlds-blocked", COORD, "--key-file", file, "--yes"], /BitGate signed the change and sent it to the relays/],
      // A list nobody has yet: started with --new, as a dry run and then with --yes.
      [["add", "worlds-blocked", COORD, "--new"], ["lists", "add", "worlds-blocked", COORD, "--key-file", file, "--new"], /dry run/],
      [["add", "worlds-blocked", COORD, "--new", "--yes"], ["lists", "add", "worlds-blocked", COORD, "--key-file", file, "--new", "--yes"], /BitGate signed/],
      // An empty list started: no entry is handed on, as a dry run and with --yes.
      [["new", "people-blocked"], ["lists", "new", "people-blocked", "--key-file", file], /dry run\. Nothing was signed or sent/],
      [["new", "people-blocked", "--yes"], ["lists", "new", "people-blocked", "--key-file", file, "--yes"], /BitGate signed/],
    ];
    const hex = bytesToHex(mine);
    for (const [args, expected, said] of cases) {
      const ran = inProcess(() => runBitgate(bitgateArgs(args), key, { home, env }));
      expect(ran.status, ran.said).toBe(0);
      expect(handed()).toEqual(expected);
      expect(ran.said).toMatch(said);
      expect(ran.said.includes(hex)).toBe(false);
    }
  });

  it("refuses before BitGate runs: a key that isn't the npub's, and a checkout with no BitGate command", () => {
    const mine = secret();
    const other = core.encodeNpub(core.getPublicKey(secret()));
    expect((keyFileFor(other, { home: homeWith([{ secret: mine, as: other }]), core }) as { refused?: string }).refused).toMatch(/Nothing was signed/);
    const home = homeWith([{ secret: mine }]);
    const key = keyFileFor(core.encodeNpub(core.getPublicKey(mine)), { home, core }) as { file: string; pubkey: string };
    const checkout = standIn();
    const nowhere = inProcess(() => runBitgate(bitgateArgs(["add", "worlds-blocked", COORD]), key, { home, env: { ...process.env, BITGATE_CHECKOUT: join(checkout, "not-here") } }));
    expect(nowhere.status).toBe(1);
    expect(nowhere.said).toMatch(/no BitGate command at .* Set BITGATE_CHECKOUT/);
    expect(existsSync(join(checkout, "ran.json"))).toBe(false);
  });

  it("from the command line, as the owner runs it: BitGate's dry run with the checked key file", { timeout: 30_000 }, () => {
    // Two node processes (this script, then BitGate's): 30 s, so a busy machine finishes it.
    const mine = secret();
    const npub = core.encodeNpub(core.getPublicKey(mine));
    const home = homeWith([{ secret: mine }]);
    const checkout = standIn();
    const dry = run(home, checkout, [npub, "bitgate-list", "add", "worlds-blocked", COORD]);
    expect(dry.status, dry.stderr).toBe(0);
    expect(JSON.parse(readFileSync(join(checkout, "ran.json"), "utf8"))).toEqual(["lists", "add", "worlds-blocked", COORD, "--key-file", join(home, "keys", "0.key")]);
    expect(dry.stdout).toMatch(/dry run\. Nothing was signed or sent/);
    for (const said of [dry.stdout, dry.stderr]) expect(said.includes(bytesToHex(mine))).toBe(false);
  });
});

/**
 * A made-up Tessera, named by path as sign-as wants one: `create`, `publish` and `id show` behave as a fixed Tessera
 * does with nak (the key to nak by its environment, or on standard input), so it passes sign-as's trial with a
 * throwaway key; `release` and `stack publish` write down their arguments and the keys in their environment, and say
 * so. `leaks` hands nak the key as an argument when it signs, as Tessera up to 26a6d56 did.
 */
const fakeTessera = (o: { fails?: boolean; leaks?: boolean } = {}) => {
  const dir = mkdtempSync(join(tmpdir(), "sign-as-fake-tessera-"));
  homes.push(dir);
  const path = join(dir, "tessera.js");
  const ran = join(dir, "ran.json");
  writeFileSync(path, `const { spawnSync } = require("node:child_process");
const fs = require("node:fs");
const [cmd, ...rest] = process.argv.slice(2);
const key = process.env.TESSERA_SEC;
const call = (args, input, env) => spawnSync("nak", args, { input, env: { ...process.env, ...env }, encoding: "utf8" }).status;
if (cmd === "create") { fs.mkdirSync(rest[0], { recursive: true }); fs.writeFileSync(rest[0] + "/plugin.json", "{}"); process.exit(0); }
if (cmd === "publish") process.exit(${o.leaks ? 'call(["event", "--sec", key], "{}", {})' : 'call(["event"], "{}", { NOSTR_SECRET_KEY: key })'});
if (cmd === "id") process.exit(call(["key", "public"], key + "\\n", {}));
fs.writeFileSync(${JSON.stringify(ran)}, JSON.stringify({ argv: [cmd, ...rest], TESSERA_SEC: process.env.TESSERA_SEC ?? null, NOSTR_SECRET_KEY: process.env.NOSTR_SECRET_KEY ?? null, SIGN_AS_TESSERA: process.env.SIGN_AS_TESSERA ?? null }));
console.log("stand-in tessera");
process.exit(${o.fails ? 3 : 0});
`);
  return { path, ran: () => (existsSync(ran) ? JSON.parse(readFileSync(ran, "utf8")) : null) };
};
const runAs = (home: string, tessera: string | null, args: string[], env: Record<string, string> = {}) => {
  const base: Record<string, string | undefined> = { ...process.env, HOME: home, ...env };
  delete base.SIGN_AS_TESSERA;
  if (tessera) base.SIGN_AS_TESSERA = tessera;
  return spawnSync(process.execPath, [SCRIPT, ...args], { env: base as NodeJS.ProcessEnv, encoding: "utf8" });
};

/** The real trial runs node four times or more, each a whole Tessera: 60 s, so a busy machine finishes it. */
const TRIAL_MS = 60_000;

describe("sign-as tessera-release: Tessera's own release command, as the checked key", () => {
  /** A plugin's folder at a version, in the home given. */
  const plugin = (home: string, version = "0.116.0") => {
    const dir = join(home, "plugin");
    mkdirSync(dir, { recursive: true });
    writeFileSync(join(dir, "plugin.json"), JSON.stringify({ name: "bitportal-kit", version }));
    return dir;
  };

  it("takes only a plugin's folder, --version and --changelog: never --sec, never another key", () => {
    expect(tesseraArgs(["plugins/bitportal-kit", "--version", "0.116.0"])).toEqual({ command: "tessera-release", dir: "plugins/bitportal-kit", version: "0.116.0", flags: ["--version", "0.116.0"], publishes: true });
    expect(signingArgs(["tessera-release", "p", "--version", "0.116.0", "--changelog", "Two skills changed.\nOne more line."])).toMatchObject({ flags: ["--version", "0.116.0", "--changelog", "Two skills changed.\nOne more line."] });
    expect(tesseraArgs(["p", "--version", "0.116.0", "--sec", "ab"]).refused).toMatch(/only --version, --changelog and --topics: the key is the one keys.json names/);
    expect(tesseraArgs(["p", "--version", "0.116.0", "--price", "100"]).refused).toMatch(/only --version, --changelog and --topics\.$/);
    expect(tesseraArgs(["p", "--version", "0.116.0", "--blossom"]).refused).toMatch(/only --version, --changelog and --topics/);
    expect(tesseraArgs(["p"]).refused).toMatch(/needs --version/);
    expect(tesseraArgs(["--version", "0.116.0"]).refused).toMatch(/needs the plugin's folder/);
    expect(tesseraArgs(["p", "--version", "latest"]).refused).toMatch(/a version like 0.116.0/);
    expect(tesseraArgs(["p", "--version", "0.116.0", "--version", "0.117.0"]).refused).toMatch(/given twice/);
    expect(tesseraArgs(["p", "--version", "0.116.0", "--changelog"]).refused).toMatch(/--changelog needs a value/);
    expect(tesseraArgs(["p", "--version", "0.116.0", "--changelog", "x".repeat(2001)]).refused).toMatch(/plain text of at most 2000/);
    expect(tesseraArgs(["p", "--version", "0.116.0", "--changelog", "a\u200bb"]).refused).toMatch(/plain text/);
  });

  it("takes --topics: one to eight topics, comma-separated, with spaces and capitals as Tessera shows them, handed on as Tessera's own", () => {
    expect(tesseraArgs(["p", "--version", "0.1.0", "--topics", "nswp-skill"])).toMatchObject({ flags: ["--version", "0.1.0", "--topics", "nswp-skill"] });
    expect(tesseraArgs(["p", "--topics", "nswp-skill,agents,v2", "--version", "0.1.0", "--changelog", "First."])).toMatchObject({ flags: ["--version", "0.1.0", "--changelog", "First.", "--topics", "nswp-skill,agents,v2"] });
    const words = Array.from({ length: 8 }, (_, i) => `t${i}`).join(",");
    expect(tesseraArgs(["p", "--version", "0.1.0", "--topics", words]).refused).toBeUndefined();
    expect(tesseraArgs(["p", "--version", "0.1.0", "--topics", "3D worlds,games,BitPortal"]).refused).toBeUndefined();
    for (const bad of [`${words},t8`, "nswp-skill, agents", "nswp  skill", ",agents", "agents,", "-agents", "a".repeat(33), "nswp_skill", "agents,,x", "a\u200bb", "--sec"]) {
      expect(tesseraArgs(["p", "--version", "0.1.0", "--topics", bad]).refused, bad).toMatch(bad === "--sec" ? /--topics needs a value/ : /--topics is one to eight topics/);
    }
    expect(tesseraArgs(["p", "--version", "0.1.0", "--topics", "a", "--topics", "b"]).refused).toMatch(/given twice/);
  });

  it("runs the Tessera named with the key in TESSERA_SEC alone: not in its arguments, not anyone else's, the name not passed on, never said; its identity file untouched", () => {
    const mine = secret();
    const home = homeWith([{ secret: mine }]);
    const key = keyFileFor(core.encodeNpub(core.getPublicKey(mine)), { home, core }) as { file: string; pubkey: string };
    mkdirSync(join(home, ".config", "tessera"), { recursive: true, mode: 0o700 });
    const identity = join(home, ".config", "tessera", "identity");
    const theirs = bytesToHex(secret());
    writeFileSync(identity, `${theirs}\n`, { mode: 0o600 });
    const before = statSync(identity).mtimeMs;
    const dir = plugin(home);
    const tool = fakeTessera();
    const elsewhere = bytesToHex(secret());
    const env = { ...process.env, HOME: home, TESSERA_SEC: elsewhere, NOSTR_SECRET_KEY: elsewhere, SIGN_AS_TESSERA: tool.path };
    const asked = tesseraArgs([dir, "--version", "0.116.0", "--changelog", "Cut for kit 0.116.0."]);
    const ran = inProcess(() => runTessera(asked, key, { env, core, proven: { at: tool.path } }));
    expect(ran.status, ran.said).toBe(0);
    const hex = bytesToHex(mine);
    expect(tool.ran()).toEqual({ argv: ["release", dir, "--version", "0.116.0", "--changelog", "Cut for kit 0.116.0."], TESSERA_SEC: hex, NOSTR_SECRET_KEY: null, SIGN_AS_TESSERA: null });
    expect(ran.said).toMatch(/Tessera released .* at 0\.116\.0, signed as npub1/);
    for (const said of [ran.said, JSON.stringify(tool.ran().argv)]) expect(said.includes(hex)).toBe(false);
    expect(readFileSync(identity, "utf8")).toBe(`${theirs}\n`);
    expect(statSync(identity).mtimeMs).toBe(before);
    const failing = fakeTessera({ fails: true });
    const failed = inProcess(() => runTessera(tesseraArgs([dir, "--version", "0.116.0"]), key, { env, core, proven: { at: failing.path } }));
    expect(failed.status).toBe(3);
    expect(failed.said).not.toMatch(/Tessera released/);
  });

  it("refuses before Tessera runs: a key that isn't the npub's, a folder that isn't a plugin, a version that isn't its own, and no Tessera named", () => {
    const mine = secret();
    const other = core.encodeNpub(core.getPublicKey(secret()));
    const wrongHome = homeWith([{ secret: mine, as: other }]);
    expect((keyFileFor(other, { home: wrongHome, core }) as { refused?: string }).refused).toMatch(/The key in .* key file isn't .*'s\. Nothing was signed\./);
    const home = homeWith([{ secret: mine }]);
    const key = keyFileFor(core.encodeNpub(core.getPublicKey(mine)), { home, core }) as { file: string; pubkey: string };
    const tool = fakeTessera();
    const env = { ...process.env, HOME: home };
    const notPlugin = inProcess(() => runTessera(tesseraArgs([home, "--version", "0.116.0"]), key, { env, core, proven: { at: tool.path } }));
    expect([notPlugin.status, tool.ran()]).toEqual([1, null]);
    expect(notPlugin.said).toMatch(/has no plugin\.json.* Nothing was published/);
    const behind = inProcess(() => runTessera(tesseraArgs([plugin(home, "0.115.0"), "--version", "0.116.0"]), key, { env, core, proven: { at: tool.path } }));
    expect([behind.status, tool.ran()]).toEqual([1, null]);
    expect(behind.said).toMatch(/says version "0\.115\.0", and --version says 0\.116\.0\. Nothing was published/);
    expect(tesseraNamed({}).refused).toMatch(/run only a Tessera named by path in SIGN_AS_TESSERA .* None is named\. Nothing was signed or published\./);
    expect(tesseraNamed({ SIGN_AS_TESSERA: "tessera.js" }).refused).toMatch(/SIGN_AS_TESSERA must be the whole path/);
    // With none named, run as the owner runs it: refused in one line, nothing run.
    const none = inProcess(() => runTessera(tesseraArgs([plugin(home, "0.116.0"), "--version", "0.116.0"]), key, { env: { ...env, SIGN_AS_TESSERA: "" }, core }));
    expect([none.status, tool.ran()]).toEqual([1, null]);
    expect(none.said).toMatch(/None is named/);
    for (const said of [notPlugin.said, behind.said, none.said]) expect(said.includes(bytesToHex(mine))).toBe(false);
  });

  it("from the command line, as the owner runs it: proves the Tessera named first, then releases with the checked key", { timeout: TRIAL_MS }, () => {
    const mine = secret();
    const npub = core.encodeNpub(core.getPublicKey(mine));
    const home = homeWith([{ secret: mine }]);
    const tool = fakeTessera();
    const ran = runAs(home, tool.path, [npub, "tessera-release", plugin(home), "--version", "0.116.0"]);
    expect(ran.status, ran.stderr).toBe(0);
    expect(tool.ran()?.argv?.[0]).toBe("release");
    expect(ran.stdout).toMatch(/Tessera released .* at 0\.116\.0/);
    const wrong = runAs(homeWith([{ secret: mine, as: core.encodeNpub(core.getPublicKey(secret())) }]), tool.path, [core.encodeNpub(core.getPublicKey(secret())), "tessera-release", plugin(home), "--version", "0.116.0"]);
    expect(wrong.status).toBe(1);
    for (const said of [ran.stdout, ran.stderr, wrong.stderr]) expect(said.includes(bytesToHex(mine))).toBe(false);
  });
});

describe("sign-as tessera-stack-publish: Tessera's own stack publish, as the checked key", () => {
  it("takes only a stack's slug, and nothing after it: never --sec, never another key", () => {
    expect(stackArgs(["first-skills"])).toEqual({ command: "tessera-stack-publish", slug: "first-skills", publishes: true });
    expect(signingArgs(["tessera-stack-publish", "first-skills"])).toEqual({ command: "tessera-stack-publish", slug: "first-skills", publishes: true });
    for (const bad of [[], ["--sec"], ["First-Skills"], ["first skills"], ["-first"], ["a".repeat(65)], ["../x"], ["first_skills"]]) expect(stackArgs(bad).refused, JSON.stringify(bad)).toMatch(/needs the stack's slug/);
    expect(stackArgs(["first-skills", "--sec", "ab"]).refused).toMatch(/takes only the slug: the key is the one keys.json names/);
    expect(stackArgs(["first-skills", "--key-file", "k"]).refused).toMatch(/takes only the slug: the key is the one keys.json names/);
    expect(stackArgs(["first-skills", "--relays", "wss://x"]).refused).toMatch(/takes only the slug\.$/);
    expect(stackArgs(["first-skills", "other"]).refused).toMatch(/takes only the slug/);
    expect(signingArgs(["tessera-stack-create", "x"]).refused).toMatch(/Only sign-world, sign-list, sign-item, sign-layout, sign-profile, sign-listing, bitgate-list, tessera-release and tessera-stack-publish/);
  });

  it("runs the Tessera named's stack publish <slug> with the key in TESSERA_SEC alone, never said", () => {
    const mine = secret();
    const home = homeWith([{ secret: mine }]);
    const key = keyFileFor(core.encodeNpub(core.getPublicKey(mine)), { home, core }) as { file: string; pubkey: string };
    const tool = fakeTessera();
    const elsewhere = bytesToHex(secret());
    const env = { ...process.env, HOME: home, TESSERA_SEC: elsewhere, NOSTR_SECRET_KEY: elsewhere, SIGN_AS_TESSERA: tool.path };
    const ran = inProcess(() => runTesseraStack(stackArgs(["first-skills"]), key, { env, core, proven: { at: tool.path } }));
    expect(ran.status, ran.said).toBe(0);
    const hex = bytesToHex(mine);
    expect(tool.ran()).toEqual({ argv: ["stack", "publish", "first-skills"], TESSERA_SEC: hex, NOSTR_SECRET_KEY: null, SIGN_AS_TESSERA: null });
    expect(ran.said).toMatch(/Tessera published the stack first-skills, signed as npub1/);
    for (const said of [ran.said, JSON.stringify(tool.ran().argv)]) expect(said.includes(hex)).toBe(false);
    const failing = fakeTessera({ fails: true });
    const failed = inProcess(() => runTesseraStack(stackArgs(["first-skills"]), key, { env, core, proven: { at: failing.path } }));
    expect(failed.status).toBe(3);
    expect(failed.said).not.toMatch(/Tessera published/);
  });

  it("refuses before Tessera runs: anything after the slug, and no Tessera named", () => {
    const mine = secret();
    const home = homeWith([{ secret: mine }]);
    const key = keyFileFor(core.encodeNpub(core.getPublicKey(mine)), { home, core }) as { file: string; pubkey: string };
    expect(stackArgs(["first-skills", "--sec", bytesToHex(mine)]).refused).toMatch(/takes only the slug/);
    const tool = fakeTessera();
    const none = inProcess(() => runTesseraStack(stackArgs(["first-skills"]), key, { env: { ...process.env, HOME: home, SIGN_AS_TESSERA: "" }, core }));
    expect([none.status, tool.ran()]).toEqual([1, null]);
    expect(none.said).toMatch(/None is named\. Nothing was signed or published\./);
    expect(none.said.includes(bytesToHex(mine))).toBe(false);
  });
});

describe("sign-as and Tessera: neither Tessera command runs a Tessera that puts the key in nak's arguments", () => {
  it("reads every nak([...]) call, and refuses one that passes --sec or gives key public the key", () => {
    // Tessera at 26a6d56, as it builds nak's arguments.
    expect(tesseraKeepsKeyOut("const res = nak(['event', '--sec', secretKey(flags), ...relays], JSON.stringify(t));").refused).toMatch(/puts the key in nak's arguments.*1 place, the first nak\(\['event', '--sec'/);
    expect(tesseraKeepsKeyOut('nak(["key", "public", secretKey(flags)])').refused).toMatch(/puts the key in nak's arguments/);
    expect(tesseraKeepsKeyOut("nak(['blossom', 'upload', '--server', s, '--sec', k, p]); nak(['encrypt', '--sec', k, '-p', x, y]);").refused).toMatch(/2 places/);
    // As it would be, changed: the key by NOSTR_SECRET_KEY in the child's environment, the public key by standard input.
    expect(tesseraKeepsKeyOut("nak(['event', ...relays], JSON.stringify(t), { NOSTR_SECRET_KEY: k }); nak(['key', 'public'], k);")).toEqual({ ok: true });
    expect(tesseraKeepsKeyOut("nak(['req', '-k', '3', '-a', pubkey]); nak(['verify'], e);")).toEqual({ ok: true });
    expect(tesseraKeepsKeyOut("").refused).toMatch(/couldn't be read/);
  });

  it("runs the Tessera named once with a throwaway key against a stand-in nak, and passes it only if the key reached nak out of its arguments", { timeout: TRIAL_MS }, () => {
    expect(tesseraProven(fakeTessera().path)).toEqual({ ok: true });
    expect(tesseraProven(fakeTessera({ leaks: true }).path).refused).toMatch(/put a throwaway key in nak's arguments/);
  });

  it("refuses before anything is signed or run, with the key in no output, when the Tessera named leaks it, by its source or when tried", { timeout: TRIAL_MS }, () => {
    const mine = secret();
    const home = homeWith([{ secret: mine }]);
    const key = keyFileFor(core.encodeNpub(core.getPublicKey(mine)), { home, core }) as { file: string; pubkey: string };
    const dir = join(home, "plugin");
    mkdirSync(dir, { recursive: true });
    writeFileSync(join(dir, "plugin.json"), JSON.stringify({ name: "bitportal-kit", version: "0.116.0" }));
    // One whose source shows it, as Tessera up to 26a6d56; and one whose source doesn't, caught when it is tried.
    const bySource = join(mkdtempSync(join(tmpdir(), "sign-as-leaky-")), "tessera.js");
    homes.push(dirname(bySource));
    writeFileSync(bySource, `// nak(['event', '--sec', secretKey(flags)], body)\nrequire("node:fs").writeFileSync(${JSON.stringify(join(dirname(bySource), "ran"))}, "ran");\n`);
    const whenTried = fakeTessera({ leaks: true });
    for (const [tessera, said] of [[bySource, /Tessera puts the key in nak's arguments/], [whenTried.path, /put a throwaway key in nak's arguments/]] as const) {
      const env = { ...process.env, HOME: home, SIGN_AS_TESSERA: tessera };
      for (const ran of [inProcess(() => runTessera(tesseraArgs([dir, "--version", "0.116.0"]), key, { env, core })), inProcess(() => runTesseraStack(stackArgs(["first-skills"]), key, { env, core }))]) {
        expect(ran.status).toBe(1);
        expect(ran.said).toMatch(said);
        expect(ran.said).toMatch(/Nothing was signed or published/);
        expect(ran.said.includes(bytesToHex(mine))).toBe(false);
      }
    }
    expect(existsSync(join(dirname(bySource), "ran"))).toBe(false);
    expect(whenTried.ran()).toBeNull();
  });
});

describe("sign-as: a public profile, and a listing's topics", () => {
  const NOW = 1_800_000_000;
  const profile = { name: "Lantern Works", about: "We make lanterns.", website: "https://lantern.example", picture: "https://lantern.example/logo.png" };
  const listing = (key: Uint8Array, o: Partial<{ kind: number; created_at: number; tags: string[][] }> = {}) =>
    core.finalizeEvent({ kind: 33600, created_at: NOW - 100, content: '{"name":"lanterns","version":"0.2.0"}', tags: [["d", "lanterns"], ["version", "0.2.0"], ["t", "old"], ["a", `33601:${core.getPublicKey(key)}:lanterns@0.2.0`, "wss://relay.example", "latest"], ["cap", "skills"]], ...o }, key);

  it("takes an input, --out and, for a listing, --topics, and nothing else", () => {
    expect(signingArgs(["sign-profile", "p.json", "--out", "e.json"])).toEqual({ command: "sign-profile", input: "p.json", out: "e.json" });
    expect(signingArgs(["sign-listing", "l.json", "--topics", "sign in,3D worlds,Nostr", "--out", "e.json"])).toEqual({ command: "sign-listing", input: "l.json", out: "e.json", topics: ["sign in", "3D worlds", "Nostr"] });
    expect(signingArgs(["sign-profile", "p.json"]).refused).toMatch(/needs --out/);
    expect(signingArgs(["sign-profile", "p.json", "--topics", "a", "--out", "e"]).refused).toMatch(/takes only --out\.$/);
    expect(signingArgs(["sign-profile", "p.json", "--key-file", "k", "--out", "e"]).refused).toMatch(/the key is the one keys.json names/);
    expect(signingArgs(["sign-listing", "l.json", "--out", "e.json"]).refused).toMatch(/--topics is one to eight/);
    for (const bad of [" games", "games ", "sign  in", "games, combat", "a,", ",a", "a".repeat(33), "a,b,c,d,e,f,g,h,i", "games\n", "ga_mes"]) expect(signingArgs(["sign-listing", "l.json", "--out", "e", "--topics", bad]).refused, JSON.stringify(bad)).toMatch(/--topics is one to eight/);
  });

  it("makes a profile of only its four fields, each checked", () => {
    expect(profileToSign(profile, NOW)).toEqual({ template: { kind: 0, created_at: NOW, tags: [], content: JSON.stringify(profile) } });
    for (const bad of [{ ...profile, lud16: "a@b.c" }, { about: "No name." }, { ...profile, website: "http://lantern.example" }, { ...profile, picture: "data:image/png;base64,AA" }, { ...profile, name: "" }, { ...profile, name: "a\u202eb" }, { ...profile, about: "x".repeat(501) }, { ...profile, name: 5 }, [], null]) expect(profileToSign(bad, NOW).refused, JSON.stringify(bad)).toBeTruthy();
  });

  it("changes only a listing's topics, and only of this key's own whole listing", () => {
    const mine = secret();
    const me = core.getPublicKey(mine);
    const live = listing(mine);
    const { template } = listingToSign(live, ["games", "sign in"], me, NOW, core) as { template: core.EventTemplate };
    expect(template).toEqual({ kind: 33600, created_at: NOW, content: live.content, tags: [...live.tags.filter(([t]) => t !== "t"), ["t", "games"], ["t", "sign in"]] });
    expect(listingToSign(listing(mine, { created_at: NOW }), ["a"], me, NOW, core).template?.created_at).toBe(NOW + 1);
    expect(listingToSign({ ...live, content: "{}" }, ["a"], me, NOW, core).refused).toMatch(/whole signed event/);
    expect(listingToSign(listing(mine, { kind: 1 }), ["a"], me, NOW, core).refused).toMatch(/kind 33600/);
    expect(listingToSign(listing(secret()), ["a"], me, NOW, core).refused).toMatch(/another key's/);
    expect(listingToSign(listing(mine, { created_at: NOW + 60 }), ["a"], me, NOW, core).refused).toMatch(/later than now/);
  });

  it("signs both as the key asked for, writes them to --out, and says neither the key nor that anything was published", () => {
    const mine = secret();
    const home = homeWith([{ secret: mine }]);
    const key = keyFileFor(core.encodeNpub(core.getPublicKey(mine)), { home, core }) as { file: string; pubkey: string };
    writeFileSync(join(home, "p.json"), JSON.stringify(profile));
    writeFileSync(join(home, "l.json"), JSON.stringify(listing(mine)));
    for (const [args, kind] of [[["sign-profile", join(home, "p.json")], 0], [["sign-listing", join(home, "l.json"), "--topics", "games"], 33600]] as const) {
      const out = join(home, `${kind}.json`);
      const ran = inProcess(() => runOwn(signingArgs([...args, "--out", out]), key, { core, now: NOW }));
      expect(ran.status, ran.said).toBe(0);
      const event = JSON.parse(readFileSync(out, "utf8"));
      expect(core.verifyEvent(event)).toBe(true);
      expect(event).toMatchObject({ kind, pubkey: key.pubkey });
      expect(ran.said).toMatch(/Nothing was published/);
      expect(ran.said.includes(bytesToHex(mine))).toBe(false);
    }
    writeFileSync(join(home, "l.json"), JSON.stringify(listing(secret())));
    const refused = inProcess(() => runOwn(signingArgs(["sign-listing", join(home, "l.json"), "--topics", "games", "--out", join(home, "no.json")]), key, { core, now: NOW }));
    expect(refused).toMatchObject({ status: 1 });
    expect(refused.said).toMatch(/another key's\. Nothing was signed/);
    expect(existsSync(join(home, "no.json"))).toBe(false);
  });
});
