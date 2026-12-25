#!/usr/bin/env node
// Sign as one of the owner's keys, named by its npub, for the owner and at his word: the kit's own `sign-world`,
// `sign-list`, `sign-item` or `sign-layout` (packages/cli), handed that key's file and nothing else.
//
//   node scripts/sign-as.mjs <npub> sign-world <world-input.json> [--out <file>]
//   node scripts/sign-as.mjs <npub> sign-list <list-input.json> [--out <file>]
//   node scripts/sign-as.mjs <npub> sign-item <item-input.json> [--out <file> | --out-dir <dir>]
//   node scripts/sign-as.mjs <npub> sign-layout <home.json> [--out <file>]
//   node scripts/sign-as.mjs <npub> bitgate-list <add|remove> <list> <entry> [--new] [--namespace <ns>] [--relays <urls>] [--yes]
//   node scripts/sign-as.mjs <npub> bitgate-list new <list> [--namespace <ns>] [--relays <urls>] [--yes]
//   node scripts/sign-as.mjs <npub> tessera-release <plugin-folder> --version <v> [--changelog <text>] [--topics <a,b>]
//   node scripts/sign-as.mjs <npub> tessera-stack-publish <slug>
//   node scripts/sign-as.mjs <npub> sign-profile <profile.json> --out <file>
//   node scripts/sign-as.mjs <npub> sign-listing <live-listing.json> --topics <a,b> --out <file>
//
// `sign-profile` signs the key's public profile (kind 0): only `name`, `about`, `website` and `picture`, plain text and
// https addresses. `sign-listing` takes one of the key's own Tessera listings (kind 33600), signed and as it is live,
// and signs the same listing again with only its topics changed: every other tag, the pointer to the newest release
// among them, and the content stay as they are. Neither publishes: they write the signed event to `--out`.
//
// `bitgate-list` runs BitGate's own `bitgate lists add|remove|new` (its packages/cli/src/bin.js), in the BitGate checkout
// named by `BITGATE_CHECKOUT` (left out, ~/Documents/GitHub/bitgate-lists), handed the same checked key file. Without
// `--yes` it is BitGate's dry run: it shows what would change, and nothing is signed or sent. **With `--yes`, BitGate
// signs the change and publishes it to the relays.** Pass `--yes` only at the owner's word, each time. `--new`, with
// `add` only, starts a list nobody has yet (BitGate's answer where no copy of it is found); BitGate refuses it where
// one exists. `new` starts a list with no entry at all (an empty list, published as the owner's): a list's name and
// only `--yes`, `--namespace` and `--relays`; BitGate refuses it where a copy exists or no relay answered.
//
// `tessera-release` runs Tessera's own `tessera release` (the Tessera `SIGN_AS_TESSERA` names, below) on a plugin's folder: the kit's plugin,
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
// **Neither Tessera command runs a Tessera that puts the key in nak's arguments.** Tessera up to 26a6d56 handed the key
// on to `nak` as an argument (`nak event --sec <key>`), where any account on the machine can read it while nak runs.
// So both run only a Tessera named by path in `SIGN_AS_TESSERA` (a clone's `packages/cli/bin/tessera.js`; never the
// `tessera` on PATH, which runs whatever checkout it points at), and that variable is read here and never passed on.
// Before the real key is handed over, `tesseraProven` runs that Tessera once with a throwaway key against a stand-in
// nak (`create`, `publish`, `id show`; nothing reaches a relay) and refuses unless the throwaway key reached nak only
// by its environment or standard input. With no Tessera named, both refuse with one line saying why.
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
//   - any command but those nine, and any flag but `--out` (and `--out-dir` for sign-item), or, for bitgate-list,
//     anything but `add` or `remove`, a list's name, one entry, and `--yes`, `--new` (with add), `--namespace` and
//     `--relays`, or `new`, a list's name and no entry, and only `--yes`, `--namespace` and `--relays`, or, for tessera-release, anything but a plugin's folder, `--version`, `--changelog` and `--topics`, or, for tessera-stack-publish, anything but a slug;
//   - for tessera-release, a folder with no plugin.json, or a `--version` that isn't its plugin.json's.
// The key is read here to check what it derives to. It is never printed, copied, moved or written anywhere: its
// file's path goes to the kit's command (or BitGate's), which reads it itself; for Tessera, which takes no key file,
// the key itself goes in the one place Tessera reads it from, `TESSERA_SEC` in its environment, and nowhere else (never
// in its arguments). The kit's four commands publish nothing: that is `nswp publish`, on the owner's word each time.
// `bitgate-list … --yes`, `tessera-release` and `tessera-stack-publish` publish.
import { spawnSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, statSync, writeFileSync } from "node:fs";
import { homedir, tmpdir } from "node:os";
import { isAbsolute, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(fileURLToPath(new URL(".", import.meta.url)), "..");
const CLI = join(ROOT, "packages", "cli", "dist", "nswp.mjs");
/** The kit's commands this hands a key to: signing only. */
export const SIGN_COMMANDS = ["sign-world", "sign-list", "sign-item", "sign-layout"];
const FLAGS = { "sign-world": ["--out"], "sign-list": ["--out"], "sign-item": ["--out", "--out-dir"], "sign-layout": ["--out"] };
/** What this signs itself, with the kit's own signing code: one event to a file, published by nothing here. */
export const OWN_COMMANDS = ["sign-profile", "sign-listing"];
/** BitGate's list command, where the owner's operator lists are kept: only adding to one, taking from one, and starting one empty. */
const BITGATE_OPS = ["add", "remove", "new"];
const BITGATE_FLAGS = ["--namespace", "--relays"];
/** Where BitGate's checkout is: `BITGATE_CHECKOUT`, or the orchestrator's own clone. */
export const bitgateCheckout = (home = homedir(), env = process.env) => env.BITGATE_CHECKOUT || join(home, "Documents", "GitHub", "bitgate-lists");

/** Tessera's release command: only a plugin's folder, its version and words on what changed. */
const TESSERA_FLAGS = ["--version", "--changelog", "--topics"];
/** `--topics`: one to eight topics, each words of letters, digits and hyphens, single spaces between, at most 32, comma-separated. */
const TOPICS = /^(?=[^,]{1,32}(,[^,]{1,32}){0,7}$)[A-Za-z0-9][A-Za-z0-9-]*( [A-Za-z0-9-]+)*(,[A-Za-z0-9][A-Za-z0-9-]*( [A-Za-z0-9-]+)*)*$/;
const TOPICS_SAID = "--topics is one to eight topics, comma-separated with no space after the comma, each of letters, digits, hyphens and single spaces, at most 32 (such as games,sign in).";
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

/** The kit's command and its arguments, checked: only the four signing commands, and only their output flags. */
export function signingArgs(args) {
  const [command, input, ...rest] = args;
  if (command === "bitgate-list") return bitgateArgs(args.slice(1));
  if (command === "tessera-release") return tesseraArgs(args.slice(1));
  if (command === "tessera-stack-publish") return stackArgs(args.slice(1));
  if (OWN_COMMANDS.includes(command)) return ownArgs(args);
  if (!SIGN_COMMANDS.includes(command)) return { refused: `Only ${[...SIGN_COMMANDS, ...OWN_COMMANDS].join(", ")}, bitgate-list, tessera-release and tessera-stack-publish: this never publishes anything else, and does nothing else.` };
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

/** `sign-profile` and `sign-listing`, checked: an input file, `--out` (needed), and `--topics` for a listing. */
export function ownArgs(args) {
  const [command, input, ...rest] = args;
  if (!input || input.startsWith("--")) return { refused: `${command} needs its input file.` };
  const takes = command === "sign-listing" ? ["--out", "--topics"] : ["--out"];
  const got = {};
  for (let i = 0; i < rest.length; i += 2) {
    const flag = rest[i];
    const value = rest[i + 1];
    if (!takes.includes(flag)) return { refused: `${command} here takes only ${takes.join(" and ")}${flag === "--sec" || flag === "--key-file" ? ": the key is the one keys.json names" : ""}.` };
    if (flag in got) return { refused: `${flag} is given twice.` };
    if (typeof value !== "string" || !value || value.startsWith("--")) return { refused: `${flag} needs a value.` };
    got[flag] = value;
  }
  if (!got["--out"]) return { refused: `${command} needs --out: the file the signed event is written to.` };
  if (command === "sign-listing" && !TOPICS.test(got["--topics"] ?? "")) return { refused: TOPICS_SAID };
  return { command, input, out: got["--out"], ...(command === "sign-listing" ? { topics: got["--topics"].split(",") } : {}) };
}

/** What a public profile may hold here, and how long each is at most. */
const PROFILE = { name: 64, about: 500, website: 200, picture: 300 };
const UNSEEN = /[\u0000-\u001f\u007f\u200b-\u200f\u202a-\u202e\u2066-\u2069\ufeff]/;

/** The profile (kind 0) to sign, from its input: only the four fields, or a refusal. */
export function profileToSign(input, now) {
  if (!input || typeof input !== "object" || Array.isArray(input)) return { refused: "a profile is { name, about, website, picture }." };
  for (const [field, value] of Object.entries(input)) {
    if (!Object.hasOwn(PROFILE, field)) return { refused: `a profile here holds only ${Object.keys(PROFILE).join(", ")}, not ${JSON.stringify(field.slice(0, 40))}.` };
    if (typeof value !== "string" || !value || value.length > PROFILE[field] || UNSEEN.test(value)) return { refused: `${field} is plain text of at most ${PROFILE[field]} characters.` };
    if ((field === "website" || field === "picture") && !(URL.canParse(value) && new URL(value).protocol === "https:")) return { refused: `${field} is an https address.` };
  }
  if (!input.name) return { refused: "a profile needs a name." };
  return { template: { kind: 0, created_at: now, tags: [], content: JSON.stringify(input) } };
}

/**
 * The same Tessera listing with other topics (`t` tags), to sign again: only a listing of this very key, signed and
 * whole, and only its topics change. Never older than the one it takes the place of, or relays would keep that one.
 */
export function listingToSign(live, topics, pubkey, now, core) {
  if (!core.verifyEvent(live)) return { refused: "the listing isn't a whole signed event, as a relay gives it." };
  if (live.kind !== 33600) return { refused: `a Tessera listing is kind 33600, and this is kind ${live.kind}.` };
  if (live.pubkey !== pubkey) return { refused: "the listing is another key's." };
  if (live.created_at > now) return { refused: "the listing is dated later than now." };
  const tags = [...live.tags.filter(([name]) => name !== "t"), ...topics.map((topic) => ["t", topic])];
  return { template: { kind: live.kind, created_at: Math.max(now, live.created_at + 1), tags, content: live.content } };
}

/** Sign a profile or a listing's topics with the checked key, to `--out`. Its exit: 0, or 1 with a reason. */
export function runOwn(asked, key, { core, now = Math.floor(Date.now() / 1000) } = {}) {
  let input;
  try {
    input = JSON.parse(readFileSync(asked.input, "utf8"));
  } catch {
    return (console.error(`sign-as: ${asked.input} isn't there, or isn't JSON. Nothing was signed.`), 1);
  }
  const made = asked.command === "sign-profile" ? profileToSign(input, now) : listingToSign(input, asked.topics, key.pubkey, now, core);
  if (made.refused) return (console.error(`sign-as: ${made.refused} Nothing was signed.`), 1);
  const secret = Uint8Array.from(readFileSync(key.file, "utf8").trim().match(/../g), (b) => parseInt(b, 16));
  const event = core.finalizeEvent(made.template, secret);
  secret.fill(0);
  if (event.pubkey !== key.pubkey || !core.verifyEvent(event)) return (console.error("sign-as: what was signed doesn't check out. Nothing was written."), 1);
  writeFileSync(asked.out, `${JSON.stringify(event)}\n`);
  console.log(`sign-as: ${asked.out} is signed as ${core.shortNpub(key.pubkey)}. Nothing was published.`);
  return 0;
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
  if (topics !== undefined && !TOPICS.test(topics)) return { refused: TOPICS_SAID };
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
 * `proven` is for tests alone, in this process: a Tessera already proven (`{ at }`), so a test of what is passed and
 * refused doesn't run the whole trial with child processes each time. Nothing outside a test reaches it: `main` never
 * passes it, and no setting or variable does.
 *
 * Run Tessera's release command as the checked key: the key in `TESSERA_SEC` and nowhere else, its configured identity
 * never used. Its exit, or 1 where the folder isn't a plugin of that version or there is no `tessera` to run.
 */
export function runTessera(asked, key, { env = process.env, core, proven } = {}) {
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
  const safe = proven ?? tesseraChecked(env);
  if (safe.refused) return (console.error(`sign-as: ${safe.refused}`), 1);
  const ran = spawnSync(process.execPath, [safe.at, "release", dir, ...asked.flags], { stdio: "inherit", env: tesseraEnv(env, key) });
  if (ran.status !== 0) return ran.status ?? 1;
  console.log(`sign-as: Tessera released ${dir} at ${asked.version}, signed as ${core ? core.shortNpub(key.pubkey) : key.pubkey}, and sent it to its relays.`);
  return 0;
}

/** The variable that names the Tessera the two Tessera commands run: read here, and never passed on. */
export const TESSERA_VAR = "SIGN_AS_TESSERA";

/**
 * The Tessera named by path (`SIGN_AS_TESSERA`: a clone's `packages/cli/bin/tessera.js`): never the `tessera` on PATH,
 * which runs whatever checkout it points at. Refuses with one plain line where none is named.
 */
export function tesseraNamed(env = process.env) {
  const at = env[TESSERA_VAR];
  if (!at) return { refused: `the Tessera commands run only a Tessera named by path in ${TESSERA_VAR} (a clone's packages/cli/bin/tessera.js, one that hands nak the key out of its arguments). None is named. Nothing was signed or published.` };
  if (!isAbsolute(at) || !existsSync(at) || !statSync(at).isFile()) return { refused: `${TESSERA_VAR} must be the whole path of a Tessera's packages/cli/bin/tessera.js, and ${JSON.stringify(at.slice(0, 120))} isn't one. Nothing was signed or published.` };
  return { at: realpathSync(at) };
}

/**
 * Whether Tessera's source keeps the key out of nak's arguments: every `nak([...])` call read, and refused while one
 * passes `--sec` or gives `key public` an argument (the key itself). A first look at the source; `tesseraProven` is the
 * proof. Refuses with a reason, or `{ ok: true }`.
 */
export function tesseraKeepsKeyOut(source) {
  if (typeof source !== "string" || !source) return { refused: "the Tessera named couldn't be read as a script." };
  const leaks = [];
  for (const m of source.matchAll(/nak\(\s*\[([^\]]*)\]/g)) {
    const args = m[1];
    if (/['"`]--sec['"`]/.test(args) || /['"`]key['"`]\s*,\s*['"`]public['"`]\s*,/.test(args)) leaks.push(`nak([${args.trim().slice(0, 60)}])`);
  }
  if (leaks.length) return { refused: `Tessera puts the key in nak's arguments, where any account on this machine can read it (${leaks.length} place${leaks.length === 1 ? "" : "s"}, the first ${leaks[0]}). Nothing was signed or published. It runs again once Tessera hands nak the key by NOSTR_SECRET_KEY and standard input.` };
  return { ok: true };
}

/** A stand-in nak, for `tesseraProven`: it writes down what it is handed and answers as nak would, and sends nothing. */
const STAND_IN_NAK = (log) => `#!${process.execPath}
const fs = require("node:fs");
let stdin = "";
try { stdin = fs.readFileSync(0, "utf8"); } catch {}
const argv = process.argv.slice(2);
fs.appendFileSync(${JSON.stringify(log)}, JSON.stringify({ argv, stdin, env: process.env.NOSTR_SECRET_KEY ?? null }) + "\\n");
const pub = "${"cd".repeat(32)}";
if (argv[0] === "key" && argv[1] === "public") { process.stdout.write(pub + "\\n"); process.exit(0); }
if (argv[0] === "event") { let t = {}; try { t = JSON.parse(stdin); } catch {} process.stdout.write(JSON.stringify({ ...t, id: "${"e".repeat(64)}", pubkey: pub, sig: "${"f".repeat(128)}" }) + "\\n"); process.stderr.write("success\\n"); process.exit(0); }
process.exit(0);
`;

/**
 * Run the named Tessera once with a throwaway key against a stand-in nak, before it is handed the real one: `create` a
 * made-up plugin, `publish` it (it signs), and `id show` (it asks for the public key). Proven only if every run ends
 * well, the throwaway key is in no argument nak is given, and it came to nak by its environment or standard input.
 * Nothing reaches a relay: the stand-in sends nothing. Refuses with a reason, or `{ ok: true }`.
 */
export function tesseraProven(bin, env = process.env) {
  const look = tesseraKeepsKeyOut((() => {
    try {
      return readFileSync(bin, "utf8");
    } catch {
      return "";
    }
  })());
  if (look.refused) return look;
  const work = mkdtempSync(join(tmpdir(), "sign-as-tessera-proof-"));
  try {
    const log = join(work, "nak.log");
    mkdirSync(join(work, "bin"));
    writeFileSync(join(work, "bin", "nak"), STAND_IN_NAK(log), { mode: 0o755 });
    const throwaway = randomBytes(32).toString("hex");
    const proofEnv = { PATH: `${join(work, "bin")}:${env.PATH ?? ""}`, HOME: work, TESSERA_CONFIG_DIR: join(work, "config"), TESSERA_SEC: throwaway };
    const step = (args) => spawnSync(process.execPath, [bin, ...args], { env: proofEnv, encoding: "utf8", timeout: 60_000 });
    for (const args of [["create", join(work, "proof-plugin")], ["publish", join(work, "proof-plugin")], ["id", "show"]]) {
      const ran = step(args);
      if (ran.status !== 0) return { refused: `the Tessera named failed its trial with a throwaway key (tessera ${args[0]}: ${(ran.stderr || ran.stdout || "").trim().split("\n").pop()?.slice(0, 160) ?? ""}). Nothing was signed or published.` };
    }
    const calls = existsSync(log) ? readFileSync(log, "utf8").trim().split("\n").filter(Boolean).map((l) => JSON.parse(l)) : [];
    if (calls.some((c) => JSON.stringify(c.argv).includes(throwaway))) return { refused: "the Tessera named put a throwaway key in nak's arguments, where any account on this machine can read it. Nothing was signed or published." };
    const signing = calls.filter((c) => c.argv[0] === "event");
    const asking = calls.filter((c) => c.argv[0] === "key" && c.argv[1] === "public");
    if (!signing.length || !signing.every((c) => c.env === throwaway)) return { refused: "the Tessera named didn't hand nak the key by its environment when it signed. Nothing was signed or published." };
    if (!asking.length || !asking.every((c) => c.stdin.trim() === throwaway || c.env === throwaway)) return { refused: "the Tessera named didn't hand nak the key by standard input or its environment for its public key. Nothing was signed or published." };
    return { ok: true };
  } finally {
    rmSync(work, { recursive: true, force: true });
  }
}

/** Before the key is read for Tessera: the Tessera named, proven with a throwaway key. Its path, or a refusal. */
function tesseraChecked(env) {
  const named = tesseraNamed(env);
  if (named.refused) return named;
  const proven = tesseraProven(named.at, env);
  return proven.refused ? proven : { at: named.at };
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
  delete handed[TESSERA_VAR];
  handed.TESSERA_SEC = readFileSync(key.file, "utf8").trim();
  return handed;
}

/** Run Tessera's stack publish as the checked key, the key handed as for a release. Its exit, or 1 with no `tessera`. */
export function runTesseraStack(asked, key, { env = process.env, core, proven } = {}) {
  const safe = proven ?? tesseraChecked(env);
  if (safe.refused) return (console.error(`sign-as: ${safe.refused}`), 1);
  const ran = spawnSync(process.execPath, [safe.at, "stack", "publish", asked.slug], { stdio: "inherit", env: tesseraEnv(env, key) });
  if (ran.status !== 0) return ran.status ?? 1;
  console.log(`sign-as: Tessera published the stack ${asked.slug}, signed as ${core ? core.shortNpub(key.pubkey) : key.pubkey}.`);
  return 0;
}

/** Run BitGate's list command with the checked key file. Its exit, or 1 where the checkout isn't there. */
export function runBitgate(asked, key, { home = homedir(), env = process.env } = {}) {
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
    console.log("usage: node scripts/sign-as.mjs <npub> <sign-world|sign-list|sign-item|sign-layout> <input.json> [--out <file> | --out-dir <dir>]");
    console.log("       node scripts/sign-as.mjs <npub> bitgate-list <add|remove> <list> <entry> [--new] [--namespace <ns>] [--relays <urls>] [--yes]");
    console.log("       node scripts/sign-as.mjs <npub> bitgate-list new <list> [--namespace <ns>] [--relays <urls>] [--yes]");
    console.log("bitgate-list runs BitGate's own `bitgate lists` in BITGATE_CHECKOUT (left out, ~/Documents/GitHub/bitgate-lists).");
    console.log("Without --yes it is a dry run. With --yes BitGate signs the change and PUBLISHES it: pass --yes only at the owner's word.");
    console.log("--new (with add only) starts a list that has no copy yet; BitGate refuses it where one exists.");
    console.log("new <list> starts a list with no entry at all; BitGate refuses it where a copy exists or no relay answered.");
    console.log("       node scripts/sign-as.mjs <npub> tessera-release <plugin-folder> --version <v> [--changelog <text>] [--topics <a,b>]");
    console.log("tessera-release runs `tessera release` with the key in TESSERA_SEC. It PUBLISHES, and a version can't be replaced: run it only at the owner's word.");
    console.log("       node scripts/sign-as.mjs <npub> tessera-stack-publish <slug>");
    console.log("tessera-stack-publish runs `tessera stack publish <slug>` the same way: it signs and PUBLISHES the stack drafted under that slug. Only at the owner's word.");
    console.log("       node scripts/sign-as.mjs <npub> sign-profile <profile.json> --out <file>");
    console.log("       node scripts/sign-as.mjs <npub> sign-listing <live-listing.json> --topics <a,b> --out <file>");
    console.log("sign-profile signs the key's public profile; sign-listing signs a live Tessera listing of the key's again with only its topics changed. Neither publishes.");
    console.log("Both Tessera commands run only the Tessera SIGN_AS_TESSERA names by path (a clone's packages/cli/bin/tessera.js), never the tessera on PATH.");
    console.log("Each first runs it once with a throwaway key against a stand-in nak, and refuses unless that key reached nak only by its environment or standard input.");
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
  if (OWN_COMMANDS.includes(asked.command)) return runOwn(asked, key, { core });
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
