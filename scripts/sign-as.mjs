#!/usr/bin/env node
// Sign as one of the owner's keys, named by its npub, for the owner and at his word: the kit's own `sign-world`,
// `sign-list` or `sign-item` (packages/cli), handed that key's file and nothing else.
//
//   node scripts/sign-as.mjs <npub> sign-world <world-input.json> [--out <file>]
//   node scripts/sign-as.mjs <npub> sign-list <list-input.json> [--out <file>]
//   node scripts/sign-as.mjs <npub> sign-item <item-input.json> [--out <file> | --out-dir <dir>]
//   node scripts/sign-as.mjs <npub> bitgate-list <add|remove> <list> <entry> [--new] [--namespace <ns>] [--relays <urls>] [--yes]
//
// `bitgate-list` runs BitGate's own `bitgate lists add|remove` (its packages/cli/src/bin.js), in the BitGate checkout
// named by `BITGATE_CHECKOUT` (left out, ~/Documents/GitHub/bitgate-lists), handed the same checked key file. Without
// `--yes` it is BitGate's dry run: it shows what would change, and nothing is signed or sent. **With `--yes`, BitGate
// signs the change and publishes it to the relays.** Pass `--yes` only at the owner's word, each time. `--new`, with
// `add` only, starts a list nobody has yet (BitGate's answer where no copy of it is found); BitGate refuses it where
// one exists.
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
//   - any command but those four, and any flag but `--out` (and `--out-dir` for sign-item), or, for bitgate-list,
//     anything but `add` or `remove`, a list's name, one entry, and `--yes`, `--new` (with add), `--namespace` and
//     `--relays`.
// The key is read here only to check what it derives to. It is never printed, copied, moved or written anywhere: its
// file's path goes to the kit's command (or BitGate's), which reads it itself. The kit's three commands publish
// nothing: that is `nswp publish`, on the owner's word each time. Only `bitgate-list … --yes` publishes.
import { spawnSync } from "node:child_process";
import { existsSync, readFileSync, statSync } from "node:fs";
import { homedir } from "node:os";
import { isAbsolute, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(fileURLToPath(new URL(".", import.meta.url)), "..");
const CLI = join(ROOT, "packages", "cli", "dist", "nswp.mjs");
/** The kit's commands this hands a key to: signing only. */
export const SIGN_COMMANDS = ["sign-world", "sign-list", "sign-item"];
const FLAGS = { "sign-world": ["--out"], "sign-list": ["--out"], "sign-item": ["--out", "--out-dir"] };
/** BitGate's list command, where the owner's operator lists are kept: only adding to one and taking from one. */
const BITGATE_OPS = ["add", "remove"];
const BITGATE_FLAGS = ["--namespace", "--relays"];
/** Where BitGate's checkout is: `BITGATE_CHECKOUT`, or the orchestrator's own clone. */
export const bitgateCheckout = (home = homedir(), env = process.env) => env.BITGATE_CHECKOUT || join(home, "Documents", "GitHub", "bitgate-lists");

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
  if (!SIGN_COMMANDS.includes(command)) return { refused: `Only ${SIGN_COMMANDS.join(", ")} and bitgate-list: this never publishes anything else, and does nothing else.` };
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

/** BitGate's list command, checked: `add` or `remove`, a list's name, one entry, and only its three flags. */
export function bitgateArgs(args) {
  const [op, word, entry, ...rest] = args;
  if (!BITGATE_OPS.includes(op)) return { refused: "bitgate-list here takes only add or remove." };
  if (typeof word !== "string" || !/^[a-z][a-z0-9.-]{0,63}$/.test(word)) return { refused: "bitgate-list needs a list's name, such as worlds-blocked." };
  if (typeof entry !== "string" || !entry || entry.startsWith("--") || entry.length > 300 || /\s/.test(entry)) return { refused: "bitgate-list needs one entry: a world's coordinate, an npub or a key." };
  const flags = [];
  for (let i = 0; i < rest.length; i++) {
    const flag = rest[i];
    if (flag === "--yes") {
      if (!flags.includes("--yes")) flags.push("--yes");
      continue;
    }
    // Start the list: only in adding to it, and BitGate itself refuses where a copy of it exists already.
    if (flag === "--new") {
      if (op !== "add") return { refused: "--new starts a list, so it goes only with add." };
      if (!flags.includes("--new")) flags.push("--new");
      continue;
    }
    if (!BITGATE_FLAGS.includes(flag)) return { refused: `bitgate-list here takes only --yes, --new (with add), --namespace and --relays${flag === "--key-file" ? ": the key file is the one keys.json names" : ""}.` };
    const value = rest[++i];
    if (!value || value.startsWith("--")) return { refused: `${flag} needs a value.` };
    flags.push(flag, value);
  }
  return { command: "bitgate-list", op, word, entry, flags, publishes: flags.includes("--yes") };
}

/** Run BitGate's list command with the checked key file. Its exit, or 1 where the checkout isn't there. */
function runBitgate(asked, key, { home = homedir(), env = process.env } = {}) {
  const checkout = bitgateCheckout(home, env);
  const bin = join(checkout, "packages", "cli", "src", "bin.js");
  if (!existsSync(bin)) return (console.error(`sign-as: there is no BitGate command at ${bin}. Set BITGATE_CHECKOUT to a BitGate checkout.`), 1);
  const ran = spawnSync(process.execPath, [bin, "lists", asked.op, asked.word, asked.entry, "--key-file", key.file, ...asked.flags], { stdio: "inherit", cwd: checkout });
  if (ran.status !== 0) return ran.status ?? 1;
  console.log(asked.publishes ? "sign-as: BitGate signed the change and sent it to the relays." : "sign-as: BitGate's dry run. Nothing was signed or sent: add --yes, at the owner's word, to publish it.");
  return 0;
}

async function main(argv) {
  const [npub, ...rest] = argv;
  if (!npub || npub === "--help") {
    console.log("usage: node scripts/sign-as.mjs <npub> <sign-world|sign-list|sign-item> <input.json> [--out <file> | --out-dir <dir>]");
    console.log("       node scripts/sign-as.mjs <npub> bitgate-list <add|remove> <list> <entry> [--new] [--namespace <ns>] [--relays <urls>] [--yes]");
    console.log("bitgate-list runs BitGate's own `bitgate lists` in BITGATE_CHECKOUT (left out, ~/Documents/GitHub/bitgate-lists).");
    console.log("Without --yes it is a dry run. With --yes BitGate signs the change and PUBLISHES it: pass --yes only at the owner's word.");
    console.log("--new (with add only) starts a list that has no copy yet; BitGate refuses it where one exists.");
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
