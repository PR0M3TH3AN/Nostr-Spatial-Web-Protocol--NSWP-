#!/usr/bin/env node
// Save one of the owner's keys where `scripts/sign-as.mjs` finds it. Only he runs this, in his own terminal:
//
//   node scripts/save-key.mjs          save a key he has, from its nsec
//   node scripts/save-key.mjs --new    make a fresh key on this machine and save it (a test creator's, say)
//
// With `--new` it asks for nothing: it makes a key from this machine's own randomness, shows only its npub, and saves
// it as below if he says yes. The key itself is never shown, in any form; it exists only in the file it is saved to.
//
// Without it, it asks for the nsec with nothing shown as it is typed or pasted, from the terminal only: it refuses when its input
// isn't a terminal, so it can't be piped or scripted, and it never takes the key as an argument (shell history) or
// from the environment. It says which npub that key is, and saves it only if he says yes:
//   - the key, as `nswp keygen` writes one (hex, one line), in ~/.config/bitblocks/keys/<npub>.key, mode 600, in a
//     folder that only he can open (700). A different key already at that path is never overwritten.
//   - that file named for the npub in ~/.config/bitblocks/keys.json (mode 600), which sign-as reads.
// The key then sits on this machine unencrypted, readable only by his user. (A key kept under a passphrase, NIP-49's
// `ncryptsec`, could come later.) It is never printed, logged or sent anywhere: this has no network at all. What it
// held is cleared where Node lets it be.
import { schnorr } from "@noble/curves/secp256k1.js";
import { bech32 } from "@scure/base";
import { chmodSync, closeSync, existsSync, mkdirSync, openSync, readFileSync, renameSync, statSync, writeSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { keysPath } from "./sign-as.mjs";

const ROOT = join(fileURLToPath(new URL(".", import.meta.url)), "..");
/** The folder the keys are kept in, under the home of whoever runs this. */
export const keysFolder = (home = homedir()) => join(home, ".config", "bitblocks", "keys");

/** An nsec's 32 bytes, or null when it isn't one. The caller clears them. */
export function nsecBytes(typed) {
  const text = typed.trim();
  if (!text.startsWith("nsec1")) return null;
  try {
    const { prefix, words } = bech32.decode(text, 1000);
    if (prefix !== "nsec") return null;
    const bytes = bech32.fromWords(words);
    return bytes.length === 32 ? Uint8Array.from(bytes) : null;
  } catch {
    return null;
  }
}

/** Write bytes to a file that only its owner can read, never through a string where it can be helped. */
const writePrivate = (path, bytes) => {
  const fd = openSync(path, "wx", 0o600);
  try {
    writeSync(fd, bytes);
  } finally {
    closeSync(fd);
  }
  chmodSync(path, 0o600);
};
const hexOf = (bytes) => {
  const out = Buffer.alloc(bytes.length * 2 + 1);
  const digits = "0123456789abcdef";
  bytes.forEach((b, i) => {
    out[i * 2] = digits.charCodeAt(b >> 4);
    out[i * 2 + 1] = digits.charCodeAt(b & 15);
  });
  out[out.length - 1] = 10;
  return out;
};

/**
 * Save a key, asked for through `askHidden` (nothing shown) and confirmed through `askYes`; what is said goes to `say`,
 * never the key. Returns 0 when it is saved (or already was), 1 otherwise. `core` is @nswp/core.
 */
export async function saveKey({ home = homedir(), core, askHidden, askYes, say }) {
  const typed = await askHidden("Paste the nsec (nothing will show): ");
  const secret = nsecBytes(typed ?? "");
  if (!secret) return (say("That isn't an nsec. Nothing was saved."), 1);
  return saveSecret({ home, core, secret, askYes, say });
}

/**
 * `--new`: make a fresh key from this machine's own randomness (`random`, 32 bytes, left out the kit's), show only its
 * npub, and save it as `saveKey` does if they say yes. Nothing is asked for and the key is never shown. Not saved,
 * it is gone: it was never anywhere else.
 */
export async function newKey({ home = homedir(), core, askYes, say, random = () => schnorr.utils.randomSecretKey() }) {
  const secret = Uint8Array.from(random());
  if (secret.length !== 32) return (say("Couldn't make a key here. Nothing was saved."), 1);
  try {
    core.getPublicKey(secret);
  } catch {
    secret.fill(0);
    return (say("Couldn't make a key here. Nothing was saved."), 1);
  }
  say("A new key was made on this machine.");
  return saveSecret({ home, core, secret, askYes, say });
}

/** Save these key bytes, once they say yes, where sign-as finds them. Clears them, whatever happens. */
async function saveSecret({ home, core, secret, askYes, say }) {
  let key = null;
  try {
    const pubkey = core.getPublicKey(secret);
    const npub = core.encodeNpub(pubkey);
    if (!(await askYes(`This is the key for ${npub}. Save it? (y/N) `))) return (say("Not saved."), 1);
    const folder = keysFolder(home);
    mkdirSync(folder, { recursive: true, mode: 0o700 });
    chmodSync(join(home, ".config", "bitblocks"), 0o700);
    chmodSync(folder, 0o700);
    const file = join(folder, `${npub}.key`);
    key = hexOf(secret);
    if (existsSync(file)) {
      const there = readFileSync(file);
      const same = there.equals(key) || there.subarray(0, 64).equals(key.subarray(0, 64));
      there.fill(0);
      if (!same) return (say(`A different key is already saved at ${file}. Nothing was changed.`), 1);
      chmodSync(file, 0o600);
    } else writePrivate(file, key);
    // keys.json: this npub's entry added or brought up to date, the rest as they were.
    const list = keysPath(home);
    let keys = {};
    if (existsSync(list)) {
      try {
        keys = JSON.parse(readFileSync(list, "utf8"));
      } catch {
        return (say(`${list} isn't JSON. The key is saved at ${file}; keys.json wasn't changed.`), 1);
      }
      if (!keys || typeof keys !== "object" || Array.isArray(keys)) return (say(`${list} isn't a map of npubs to key files. The key is saved at ${file}; keys.json wasn't changed.`), 1);
    }
    keys[npub] = `~/.config/bitblocks/keys/${npub}.key`;
    const next = `${list}.${process.pid}.new`;
    writePrivate(next, Buffer.from(`${JSON.stringify(keys, null, 2)}\n`));
    renameSync(next, list);
    chmodSync(list, 0o600);
    say(`Saved. node scripts/sign-as.mjs ${npub} … signs as this key now.`);
    say(`It is kept unencrypted at ${file}, readable only by you (${(statSync(file).mode & 0o777).toString(8)}).`);
    return 0;
  } finally {
    secret.fill(0);
    key?.fill(0);
  }
}

/** Ask for a line with nothing shown as it is typed or pasted. Only from a terminal. */
const askHiddenFromTerminal = (prompt) =>
  new Promise((done) => {
    const input = process.stdin;
    process.stdout.write(prompt);
    const got = [];
    input.setRawMode(true);
    input.resume();
    const finish = (text) => {
      input.setRawMode(false);
      input.pause();
      input.removeListener("data", onData);
      process.stdout.write("\n");
      done(text);
    };
    const onData = (chunk) => {
      for (const b of chunk) {
        if (b === 3) {
          got.length = 0;
          finish(null);
          process.exit(130);
        } else if (b === 13 || b === 10) {
          const text = Buffer.from(got).toString("utf8");
          got.fill(0);
          chunk.fill(0);
          return finish(text);
        } else if (b === 127 || b === 8) got.pop();
        else got.push(b);
      }
      chunk.fill(0);
    };
    input.on("data", onData);
  });
const askYesFromTerminal = (prompt) =>
  new Promise((done) => {
    process.stdout.write(prompt);
    process.stdin.resume();
    process.stdin.once("data", (d) => {
      process.stdin.pause();
      done(/^y(es)?$/i.test(d.toString("utf8").trim()));
    });
  });

async function main(argv) {
  const fresh = argv.length === 1 && argv[0] === "--new";
  if (argv.length && !fresh) return (console.error("save-key: it takes nothing on the command line but --new. Run it alone and paste the key when it asks (node scripts/save-key.mjs), or have it make a new one (node scripts/save-key.mjs --new)."), 1);
  // Either way, only in their own terminal: a new key too is made only where the person who will hold it says yes.
  if (!process.stdin.isTTY || typeof process.stdin.setRawMode !== "function") return (console.error("save-key: run it yourself in a terminal; it doesn't read a key, or make one, for a pipe or a script."), 1);
  const core = await import(join(ROOT, "packages", "core", "dist", "index.js"));
  const say = (s) => console.log(s);
  return fresh ? newKey({ core, askYes: askYesFromTerminal, say }) : saveKey({ core, askHidden: askHiddenFromTerminal, askYes: askYesFromTerminal, say });
}

if (process.argv[1] === fileURLToPath(import.meta.url)) process.exit(await main(process.argv.slice(2)));
