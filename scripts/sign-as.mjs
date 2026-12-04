#!/usr/bin/env node
// Sign as one of the owner's keys, named by its npub, for the owner and at his word: the kit's own `sign-world`,
// `sign-list` or `sign-item` (packages/cli), handed that key's file and nothing else.
//
//   node scripts/sign-as.mjs <npub> sign-world <world-input.json> [--out <file>]
//   node scripts/sign-as.mjs <npub> sign-list <list-input.json> [--out <file>]
//   node scripts/sign-as.mjs <npub> sign-item <item-input.json> [--out <file> | --out-dir <dir>]
//   node scripts/sign-as.mjs <npub> bitgate-list <add|remove> <list> <entry> [--new] [--namespace <ns>] [--relays <urls>] [--yes]
//   node scripts/sign-as.mjs <npub> bitgate-list new <list> [--namespace <ns>] [--relays <urls>] [--yes]
//   node scripts/sign-as.mjs <npub> tessera-release <plugin-folder> --version <v> [--changelog <text>] [--topics <a,b>]
//   node scripts/sign-as.mjs <npub> tessera-stack-publish <slug>
//
// `bitgate-list` runs BitGate's own `bitgate lists add|remove|new` (its packages/cli/src/bin.js), in the BitGate checkout
// named by `BITGATE_CHECKOUT` (left out, ~/Documents/GitHub/bitgate-lists), handed the same checked key file. Without
// `--yes` it is BitGate's dry run: it shows what would change, and nothing is signed or sent. **With `--yes`, BitGate
// signs the change and publishes it to the relays.** Pass `--yes` only at the owner's word, each time. `--new`, with
// `add` only, starts a list nobody has yet (BitGate's answer where no copy of it is found); BitGate refuses it where
// one exists. `new` starts a list with no entry at all (an empty list, published as the owner's): a list's name and
// only `--yes`, `--namespace` and `--relays`; BitGate refuses it where a copy exists or no relay answered.
//
// `tessera-release` runs Tessera's own `tessera release` (the `tessera` on PATH) on a plugin's folder: the kit's plugin,
// published by the official key (docs/backlog/kit-plugin-on-tessera.md). **It publishes: Tessera signs the release and
// its listing and sends them to its relays, and a version can't be replaced.** Run it only at the owner's word, each
// time. The key goes to Tessera by its own key input, `TESSERA_SEC`, which it reads before its configured identity
// (~/.config/tessera/identity, never read or written here), so that identity is never used; any `TESSERA_SEC` or
// `NOSTR_SECRET_KEY` this was run with is not passed on. The `--version` given must be the folder's plugin.json's.
// `--topics` is handed on as Tessera's own (`t` tags on the listing): one to eight topic words, comma-separated.
//
// `tessera-stack-publish` runs Tessera's own `tessera stack publish <slug>`, with the key handed the same way: **it signs
// the set (a stack) Tessera has as a draft under that slug on this machine, and publishes it.** The draft is made
// beforehand with `tessera stack create` and `stack add`, which need no key and stay outside this script. Only a
// slug is taken. Run it only at the owner's word, each time.
//
// **Neither Tessera command runs while Tessera puts the key in nak's arguments.** Tessera (26a6d56) hands the key on
// to `nak` as an argument (`nak event --sec <key>`, `nak key public <key>`), where any account on the machine can read
// it while nak runs (/proc/<pid>/cmdline). So before either runs, `tesseraKeepsKeyOut` reads the `tessera.js` the
// `tessera` on PATH resolves to, and refuses while any `nak([...])` call in it passes `--sec`, or a key to `key
// public`. It reads the source; it does not prove what runs. Tessera taking the key by `NOSTR_SECRET_KEY` in that
// child's environment, and the public key by standard input, passes it.
//
// Which file holds which key is the owner's own `~/.config/bitblocks/keys.json`, which he writes himself and no
// session ever does: `{ "npub1…": "/path/to/its.key" }` (a path may start with `~/`). A key file is what `nswp keygen`
// writes: the secret key in hex, one line. To save one from its nsec, he runs `node scripts/save-key.mjs` himself, in
// his own terminal, and pastes it when asked; it writes both files.
//
// It refuses, before anything is signed:
//   - a keys.json that anyone but its owner can write, or that isn't there or isn't that shape;
//   - an npub keys.json doesn't name;
//   - a key file that isn't the person running this's own, isn't a plain file, or that group or others can read or
//     write (chmod 600 it);
//   - a key that doesn't derive to the npub asked for;
//   - any command but those six, and any flag but `--out` (and `--out-dir` for sign-item), or, for bitgate-list,
//     anything but `add` or `remove`, a list's name, one entry, and `--yes`, `--new` (with add), `--namespace` and
//     `--relays`, or `new`, a list's name and no entry, and only `--yes`, `--namespace` and `--relays`, or, for tessera-release, anything but a plugin's folder, `--version`, `--changelog` and `--topics`, or, for tessera-stack-publish, anything but a slug;
//   - for tessera-release, a folder with no plugin.json, or a `--version` that isn't its plugin.json's.
// The key is read here to check what it derives to. It is never printed, copied, moved or written anywhere: its
// file's path goes to the kit's command (or BitGate's), which reads it itself; for Tessera, which takes no key file,
// the key itself goes in the one place Tessera reads it from, `TESSERA_SEC` in its environment, and nowhere else (never
// in its arguments). The kit's three commands publish nothing: that is `nswp publish`, on the owner's word each time.
// `bitgate-list … --yes`, `tessera-release` and `tessera-stack-publish` publish.
import { spawnSync } from "node:child_process";
import { existsSync, readFileSync, realpathSync, statSync } from "node:fs";
import { homedir } from "node:os";
import { isAbsolute, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(fileURLToPath(new URL(".", import.meta.url)), "..");
const CLI = join(ROOT, "packages", "cli", "dist", "nswp.mjs");
/** The kit's commands this hands a key to: signing only. */
export const SIGN_COMMANDS = ["sign-world", "sign-list", "sign-item"];
const FLAGS = { "sign-world": ["--out"], "sign-list": ["--out"], "sign-item": ["--out", "--out-dir"] };
/** BitGate's list command, where the owner's operator lists are kept: only adding to one, taking from one, and starting one empty. */
const BITGATE_OPS = ["add", "remove", "new"];
const BITGATE_FLAGS = ["--namespace", "--relays"];
/** Where BitGate's checkout is: `BITGATE_CHECKOUT`, or the orchestrator's own clone. */
export const bitgateCheckout = (home = homedir(), env = process.env) => env.BITGATE_CHECKOUT || join(home, "Documents", "GitHub", "bitgate-lists");

/** Tessera's release command: only a plugin's folder, its version and words on what changed. */
const TESSERA_FLAGS = ["--version", "--changelog", "--topics"];
/** `--topics`: one to eight topic words, each lower-case letters, digits and hyphens, at most 32, comma-separated. */
const TOPICS = /^[a-z0-9][a-z0-9-]{0,31}(,[a-z0-9][a-z0-9-]{0,31}){0,7}$/;
/** A stack's slug, as `tessera stack create` was given it. */
const STACK_SLUG = /^[a-z0-9][a-z0-9-]{0,63}$/;
/** The longest `--changelog` taken: a few lines on what changed. */
const CHANGELOG_MOST = 2000;

/** Where the owner's keys.json is: under the home of whoever runs this. */
export const keysPath = (home = homedir()) => join(home, ".config", "bitblocks", "keys.json");
const expand = (path, home) => (path.startsWith("~/") ? join(home, path.slice(2)) : path);

/**
 * Which key file signs as `npub`, checked: refuses with a reason (never the key) unless keys.json is the owner's own
 * and names it, the file is a plain one only its owner can read, and its key derives to `npub`. `core` is @nswp/core.
 */
export function keyFileFor(npub, { home = homedir(), core, uid = process.getuid?.() } = {}) {
  const at = keysPath(home);
  if (!existsSync(at)) return { refused: `There is no ${at}. The owner writes it himself: { "npub1…": "/path/to/its.key" }.` };
  const listed = statSync(at);
  if (uid !== undefined && listed.uid !== uid) return { refused: `${at} isn't yours.` };
  if (listed.mode & 0o022) return { refused: `${at} can be changed by others (mode ${(listed.mode & 0o777).toString(8)}). chmod 600 it.` };
  let keys;
  try {
    keys = JSON.parse(readFileSync(at, "utf8"));
  } catch {
    return { refused: `${at} isn't JSON.` };
  }
  if (!keys || typeof keys !== "object" || Array.isArray(keys)) return { refused: `${at} must map each npub to its key file's path.` };
  let want;
  try {
    want = core.decodeNpub(npub);
  } catch {
    want = null;
  }
  if (typeof npub !== "string" || !want) return { refused: `${String(npub)} isn't an npub.` };
  const named = keys[npub];
  if (typeof named !== "string" || !named) return { refused: `${at} names no key file for ${npub}.` };
  const file = resolve(expand(named, home));
  if (!isAbsolute(expand(named, home))) return { refused: `${npub}'s key file must be named by its whole path, or from ~/.` };
  if (!existsSync(file)) return { refused: `${npub}'s key file isn't there.` };
  const kept = statSync(file);
  if (!kept.isFile()) return { refused: `${npub}'s key file isn't a plain file.` };
  if (uid !== undefined && kept.uid !== uid) return { refused: `${npub}'s key file isn't yours.` };
  if (kept.mode & 0o077) return { refused: `${npub}'s key file can be read or changed by others (mode ${(kept.mode & 0o777).toString(8)}). chmod 600 it.` };
  const hex = readFileSync(file, "utf8").trim();
  // Said without the key, and without saying how near it came.
  if (!/^[0-9a-f]{64}$/.test(hex)) return { refused: `${npub}'s key file doesn't hold a key as \`nswp keygen\` writes one (64 hex characters).` };
  let derived = null;
  try {
    derived = core.getPublicKey(Uint8Array.from(hex.match(/../g), (b) => parseInt(b, 16)));
  } catch {
    derived = null;
  }
  if (derived !== want) return { refused: `The key in ${npub}'s key file isn't ${npub}'s. Nothing was signed.` };
  return { file, pubkey: want };
}

/** The kit's command and its arguments, checked: only the three signing commands, and only their output flags. */
export function signingArgs(args) {
  const [command, input, ...rest] = args;
  if (command === "bitgate-list") return bitgateArgs(args.slice(1));
  if (command === "tessera-release") return tesseraArgs(args.slice(1));
  if (command === "tessera-stack-publish") return stackArgs(args.slice(1));
  if (!SIGN_COMMANDS.includes(command)) return { refused: `Only ${SIGN_COMMANDS.join(", ")}, bitgate-list, tessera-release and tessera-stack-publish: this never publishes anything else, and does nothing else.` };
  if (!input || input.startsWith("--")) return { refused: `${command} needs its input file.` };
  const out = [];
  for (let i = 0; i < rest.length; i += 2) {
    const flag = rest[i];
    const value = rest[i + 1];
    if (!FLAGS[command].includes(flag)) return { refused: `${command} here takes only ${FLAGS[command].join(" or ")}${flag === "--key-file" ? ": the key file is the one keys.json names" : ""}.` };
    if (!value || value.startsWith("--")) return { refused: `${flag} needs a path.` };
    out.push(flag, value);
  }
  return { command, input, flags: out };
}

/**
 * BitGate's list command, checked: `add` or `remove`, a list's name, one entry, and only its three flags; or `new`, a
 * list's name and no entry, with only `--yes`, `--namespace` and `--relays`.
 */
export function bitgateArgs(args) {
  const [op, word] = args;
  if (!BITGATE_OPS.includes(op)) return { refused: "bitgate-list here takes only add, remove or new." };
  if (typeof word !== "string" || !/^[a-z][a-z0-9.-]{0,63}$/.test(word)) return { refused: "bitgate-list needs a list's name, such as worlds-blocked." };
  // `new` starts a list with nothing in it: no entry, and `--new` (add's own way to start one) isn't taken with it.
  const starting = op === "new";
  if (starting && typeof args[2] === "string" && !args[2].startsWith("--")) return { refused: "bitgate-list new starts a list with no entry: give only the list's name." };
  const entry = starting ? null : args[2];
  const rest = args.slice(starting ? 2 : 3);
  if (!starting && (typeof entry !== "string" || !entry || entry.startsWith("--") || entry.length > 300 || /\s/.test(entry))) return { refused: "bitgate-list needs one entry: a world's coordinate, an npub or a key." };
  const flags = [];
  for (let i = 0; i < rest.length; i++) {
    const flag = rest[i];
    if (flag === "--yes") {
      if (!flags.includes("--yes")) flags.push("--yes");
      continue;
    }
    // Start the list: only in adding to it, and BitGate itself refuses where a copy of it exists already.
    if (flag === "--new") {
      if (starting) return { refused: "--new goes only with add: new starts the list itself." };
      if (op !== "add") return { refused: "--new starts a list, so it goes only with add." };
      if (!flags.includes("--new")) flags.push("--new");
      continue;
    }
    if (!BITGATE_FLAGS.includes(flag)) return { refused: `bitgate-list ${starting ? "new here takes only --yes, --namespace and --relays" : "here takes only --yes, --new (with add), --namespace and --relays"}${flag === "--key-file" ? ": the key file is the one keys.json names" : ""}.` };
    const value = rest[++i];
    if (!value || value.startsWith("--")) return { refused: `${flag} needs a value.` };
    flags.push(flag, value);
  }
  return { command: "bitgate-list", op, word, entry, flags, publishes: flags.includes("--yes") };
}

/** Tessera's release command, checked: a plugin's folder, `--version` (needed), `--changelog` and `--topics`, and nothing else. */
export function tesseraArgs(args) {
  const [dir, ...rest] = args;
  if (typeof dir !== "string" || !dir || dir.startsWith("--")) return { refused: "tessera-release needs the plugin's folder." };
  const got = {};
  for (let i = 0; i < rest.length; i += 2) {
    const flag = rest[i];
    const value = rest[i + 1];
    if (!TESSERA_FLAGS.includes(flag)) return { refused: `tessera-release here takes only --version, --changelog and --topics${flag === "--sec" || flag === "--key-file" ? ": the key is the one keys.json names" : ""}.` };
    if (flag in got) return { refused: `${flag} is given twice.` };
    if (typeof value !== "string" || !value || value.startsWith("--")) return { refused: `${flag} needs a value.` };
    got[flag] = value;
  }
  const version = got["--version"];
  if (!version) return { refused: "tessera-release needs --version: the plugin's version, as its plugin.json says it." };
  if (!/^\d+\.\d+\.\d+$/.test(version)) return { refused: `--version is a version like 0.116.0, not ${JSON.stringify(version.slice(0, 40))}.` };
  const changelog = got["--changelog"];
  // Words on what changed: plain text, lines allowed, nothing unseen, and not a page of it.
  if (changelog !== undefined && (changelog.length > CHANGELOG_MOST || /[\u0000-\u0009\u000b-\u001f\u007f\u200b-\u200f\u202a-\u202e\u2066-\u2069\ufeff]/.test(changelog))) return { refused: `--changelog is plain text of at most ${CHANGELOG_MOST} characters.` };
  const topics = got["--topics"];
  if (topics !== undefined && !TOPICS.test(topics)) return { refused: "--topics is one to eight topic words, comma-separated with no spaces, each lower-case letters, digits and hyphens, at most 32 (such as nswp-skill,agents)." };
  return { command: "tessera-release", dir, version, flags: ["--version", version, ...(changelog !== undefined ? ["--changelog", changelog] : []), ...(topics !== undefined ? ["--topics", topics] : [])], publishes: true };
}

/** Tessera's stack publish, checked: a slug, and nothing after it. */
export function stackArgs(args) {
  const [slug, ...rest] = args;
  if (typeof slug !== "string" || !STACK_SLUG.test(slug)) return { refused: "tessera-stack-publish needs the stack's slug: lower-case letters, digits and hyphens, as `tessera stack create` was given it." };
  if (rest.length) return { refused: `tessera-stack-publish takes only the slug${rest.includes("--sec") || rest.includes("--key-file") ? ": the key is the one keys.json names" : ""}.` };
  return { command: "tessera-stack-publish", slug, publishes: true };
}

/**
 * Run Tessera's release command as the checked key: the key in `TESSERA_SEC` and nowhere else, its configured identity
 * never used. Its exit, or 1 where the folder isn't a plugin of that version or there is no `tessera` to run.
 */
export function runTessera(asked, key, { env = process.env, core } = {}) {
  const dir = resolve(asked.dir);
  const manifest = join(dir, "plugin.json");
  if (!existsSync(manifest)) return (console.error(`sign-as: ${dir} has no plugin.json: it isn't a plugin's folder. Nothing was published.`), 1);
  let version;
  try {
    version = JSON.parse(readFileSync(manifest, "utf8")).version;
  } catch {
    return (console.error(`sign-as: ${manifest} isn't JSON. Nothing was published.`), 1);
  }
  if (version !== asked.version) return (console.error(`sign-as: ${manifest} says version ${JSON.stringify(version)}, and --version says ${asked.version}. Nothing was published.`), 1);
  const safe = tesseraChecked(env);
  if (safe.refused) return (console.error(`sign-as: ${safe.refused}`), 1);
  const ran = spawnSync("tessera", ["release", dir, ...asked.flags], { stdio: "inherit", env: tesseraEnv(env, key) });
  if (ran.error?.code === "ENOENT") return (console.error("sign-as: there is no `tessera` on PATH. Nothing was published."), 1);
  if (ran.status !== 0) return ran.status ?? 1;
  console.log(`sign-as: Tessera released ${dir} at ${asked.version}, signed as ${core ? core.shortNpub(key.pubkey) : key.pubkey}, and sent it to its relays.`);
  return 0;
}

/** The file the `tessera` on PATH runs: its real path, or null where there is none. */
export function tesseraOnPath(env = process.env) {
  for (const dir of (env.PATH ?? "").split(":").filter(Boolean)) {
    const at = join(dir, "tessera");
    try {
      if (statSync(at).isFile()) return realpathSync(at);
    } catch {
      /* not here */
    }
  }
  return null;
}

/**
 * Whether Tessera's source keeps the key out of nak's arguments: every `nak([...])` call read, and refused while one
 * passes `--sec` or gives `key public` an argument (the key itself). A tripwire on the source, not a proof of what
 * runs: Tessera's own change is what closes it. Refuses with a reason, or `{ ok: true }`.
 */
export function tesseraKeepsKeyOut(source) {
  if (typeof source !== "string" || !source) return { refused: "the `tessera` on PATH couldn't be read as a script." };
  const leaks = [];
  for (const m of source.matchAll(/nak\(\s*\[([^\]]*)\]/g)) {
    const args = m[1];
    if (/['"`]--sec['"`]/.test(args) || /['"`]key['"`]\s*,\s*['"`]public['"`]\s*,/.test(args)) leaks.push(`nak([${args.trim().slice(0, 60)}])`);
  }
  if (leaks.length) return { refused: `Tessera puts the key in nak's arguments, where any account on this machine can read it (${leaks.length} place${leaks.length === 1 ? "" : "s"}, the first ${leaks[0]}). Nothing was signed or published. It runs again once Tessera hands nak the key by NOSTR_SECRET_KEY and standard input.` };
  return { ok: true };
}

/** Refuses before the key is read for Tessera, unless the Tessera on PATH keeps it out of nak's arguments. */
function tesseraChecked(env) {
  const at = tesseraOnPath(env);
  if (!at) return { refused: "there is no `tessera` on PATH. Nothing was published." };
  let source;
  try {
    source = readFileSync(at, "utf8");
  } catch {
    source = "";
  }
  return tesseraKeepsKeyOut(source);
}

/**
 * Tessera's environment: its own key input, ahead of its configured identity (its `secretKey`: --sec, then TESSERA_SEC,
 * then NOSTR_SECRET_KEY, then ~/.config/tessera/identity), holding the checked key. Whatever key this was run with is
 * not passed on.
 */
function tesseraEnv(env, key) {
  const handed = { ...env };
  delete handed.TESSERA_SEC;
  delete handed.NOSTR_SECRET_KEY;
  handed.TESSERA_SEC = readFileSync(key.file, "utf8").trim();
  return handed;
}

/** Run Tessera's stack publish as the checked key, the key handed as for a release. Its exit, or 1 with no `tessera`. */
export function runTesseraStack(asked, key, { env = process.env, core } = {}) {
  const safe = tesseraChecked(env);
  if (safe.refused) return (console.error(`sign-as: ${safe.refused}`), 1);
  const ran = spawnSync("tessera", ["stack", "publish", asked.slug], { stdio: "inherit", env: tesseraEnv(env, key) });
  if (ran.error?.code === "ENOENT") return (console.error("sign-as: there is no `tessera` on PATH. Nothing was published."), 1);
  if (ran.status !== 0) return ran.status ?? 1;
  console.log(`sign-as: Tessera published the stack ${asked.slug}, signed as ${core ? core.shortNpub(key.pubkey) : key.pubkey}.`);
  return 0;
}

/** Run BitGate's list command with the checked key file. Its exit, or 1 where the checkout isn't there. */
function runBitgate(asked, key, { home = homedir(), env = process.env } = {}) {
  const checkout = bitgateCheckout(home, env);
  const bin = join(checkout, "packages", "cli", "src", "bin.js");
  if (!existsSync(bin)) return (console.error(`sign-as: there is no BitGate command at ${bin}. Set BITGATE_CHECKOUT to a BitGate checkout.`), 1);
  const ran = spawnSync(process.execPath, [bin, "lists", asked.op, asked.word, ...(asked.entry === null ? [] : [asked.entry]), "--key-file", key.file, ...asked.flags], { stdio: "inherit", cwd: checkout });
  if (ran.status !== 0) return ran.status ?? 1;
  console.log(asked.publishes ? "sign-as: BitGate signed the change and sent it to the relays." : "sign-as: BitGate's dry run. Nothing was signed or sent: add --yes, at the owner's word, to publish it.");
  return 0;
}

async function main(argv) {
  const [npub, ...rest] = argv;
  if (!npub || npub === "--help") {
    console.log("usage: node scripts/sign-as.mjs <npub> <sign-world|sign-list|sign-item> <input.json> [--out <file> | --out-dir <dir>]");
    console.log("       node scripts/sign-as.mjs <npub> bitgate-list <add|remove> <list> <entry> [--new] [--namespace <ns>] [--relays <urls>] [--yes]");
    console.log("       node scripts/sign-as.mjs <npub> bitgate-list new <list> [--namespace <ns>] [--relays <urls>] [--yes]");
    console.log("bitgate-list runs BitGate's own `bitgate lists` in BITGATE_CHECKOUT (left out, ~/Documents/GitHub/bitgate-lists).");
    console.log("Without --yes it is a dry run. With --yes BitGate signs the change and PUBLISHES it: pass --yes only at the owner's word.");
    console.log("--new (with add only) starts a list that has no copy yet; BitGate refuses it where one exists.");
    console.log("new <list> starts a list with no entry at all; BitGate refuses it where a copy exists or no relay answered.");
    console.log("       node scripts/sign-as.mjs <npub> tessera-release <plugin-folder> --version <v> [--changelog <text>] [--topics <a,b>]");
    console.log("tessera-release runs `tessera release` on PATH with the key in TESSERA_SEC. It PUBLISHES, and a version can't be replaced: run it only at the owner's word.");
    console.log("       node scripts/sign-as.mjs <npub> tessera-stack-publish <slug>");
    console.log("tessera-stack-publish runs `tessera stack publish <slug>` the same way: it signs and PUBLISHES the stack drafted under that slug. Only at the owner's word.");
    console.log("Neither Tessera command runs while Tessera puts the key in nak's arguments: each reads the tessera on PATH first and refuses if it does.");
    console.log("Until Tessera changes: no tessera-release and no tessera-stack-publish with the official key.");
    console.log("To save a key for it from its nsec, run this yourself in your own terminal and paste the key when asked: node scripts/save-key.mjs");
    console.log("To make a fresh one and save it (shown only by its npub): node scripts/save-key.mjs --new");
    console.log("The key is then kept unencrypted on this machine, readable only by your user.");
    return npub ? 0 : 1;
  }
  const asked = signingArgs(rest);
  if (asked.refused) return (console.error(`sign-as: ${asked.refused}`), 1);
  const core = await import(join(ROOT, "packages", "core", "dist", "index.js"));
  const key = keyFileFor(npub, { core });
  if (key.refused) return (console.error(`sign-as: ${key.refused}`), 1);
  if (asked.command === "bitgate-list") return runBitgate(asked, key);
  if (asked.command === "tessera-release") return runTessera(asked, key, { core });
  if (asked.command === "tessera-stack-publish") return runTesseraStack(asked, key, { core });
  if (!existsSync(CLI)) return (console.error("sign-as: build the kit's command first: npm run build -w @nswp/cli"), 1);
  const ran = spawnSync(process.execPath, [CLI, asked.command, asked.input, "--key-file", key.file, ...asked.flags], { stdio: "inherit" });
  if (ran.status !== 0) return ran.status ?? 1;
  // What it wrote is signed by the key asked for, or it says so.
  const outAt = asked.flags.indexOf("--out");
  if (outAt >= 0) {
    const event = JSON.parse(readFileSync(asked.flags[outAt + 1], "utf8"));
    if (event.pubkey !== key.pubkey || !core.verifyEvent(event)) return (console.error(`sign-as: ${asked.flags[outAt + 1]} isn't signed as ${npub}.`), 1);
  }
  console.log(`sign-as: signed as ${core.shortNpub(key.pubkey)}. Nothing was published: that is \`nswp publish\`, on the owner's word.`);
  return 0;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) process.exit(await main(process.argv.slice(2)));
