#!/usr/bin/env node
// Sign as one of the owner's keys, named by its npub, for the owner and at his word: the kit's own `sign-world`,
// `sign-list` or `sign-item` (packages/cli), handed that key's file and nothing else.
//
//   node scripts/sign-as.mjs <npub> sign-world <world-input.json> [--out <file>]
//   node scripts/sign-as.mjs <npub> sign-list <list-input.json> [--out <file>]
//   node scripts/sign-as.mjs <npub> sign-item <item-input.json> [--out <file> | --out-dir <dir>]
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
//   - any command but those three, and any flag but `--out` (and `--out-dir` for sign-item).
// The key is read here only to check what it derives to. It is never printed, copied, moved or written anywhere: its
// file's path goes to the kit's command, which reads it itself. Nothing is published: that is `nswp publish`, on the
// owner's word each time.
import { spawnSync } from "node:child_process";
import { existsSync, readFileSync, statSync } from "node:fs";
import { homedir } from "node:os";
import { isAbsolute, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(fileURLToPath(new URL(".", import.meta.url)), "..");
const CLI = join(ROOT, "packages", "cli", "dist", "nswp.mjs");
/** The commands this hands a key to: signing only. */
export const SIGN_COMMANDS = ["sign-world", "sign-list", "sign-item"];
const FLAGS = { "sign-world": ["--out"], "sign-list": ["--out"], "sign-item": ["--out", "--out-dir"] };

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
  if (!SIGN_COMMANDS.includes(command)) return { refused: `Only ${SIGN_COMMANDS.join(", ")}: this never publishes or does anything else.` };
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

async function main(argv) {
  const [npub, ...rest] = argv;
  if (!npub || npub === "--help") {
    console.log("usage: node scripts/sign-as.mjs <npub> <sign-world|sign-list|sign-item> <input.json> [--out <file> | --out-dir <dir>]");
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
