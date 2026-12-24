#!/usr/bin/env node
/**
 * nswp-bridge: a terminal on this computer, opened from your home.
 * See browser/bridge.md for what it trusts and how it connects.
 */
import { chmodSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { createInterface } from "node:readline";
import { randomBytes } from "node:crypto";
import { cleanWorldOrigin, decodeNpub, encodeNpub, getPublicKey, LIVE_RELAYS } from "@nswp/core";
import { createBridge, lastingTerminal, type Bridge } from "./bridge.js";
import { endTmux } from "./tmux.js";
import { commandEars, whisperEars, type Ears, type Transcribe } from "./ears.js";

export { createBridge, lastingTerminal, type Bridge, type BridgeOptions, type AskAbout } from "./bridge.js";

const HELP = `nswp-bridge: a terminal on this computer, opened from your home.

  nswp-bridge --owner <npub>        the one key it answers (kept after the first run)

  --command "<program>"   run this instead of your shell, for example "claude"
  --cwd <folder>          start there instead of your home folder
  --tmux                  lasting terminals that outlive the connection (needs tmux)
  --voice                 turn what you say in your home into text, here, with Whisper
  --voice-model <name>    which Whisper model: base.en unless told (tiny.en is quicker)
  --transcribe "<cmd>"    or with any command: it is given a .wav file, and prints the words
  --world <address>       a world you are building: its page may open a terminal here too,
                          when you bring your terminals to it from your home. Say it once per world
  --keep <minutes>        when a page goes without a word, what its terminal runs goes on for
                          this long, to be taken up again (default 30; 0 ends it at once)
  --allow-for <minutes>   after you say yes once, don't ask again for this long
  --relays <a,b,c>        where to be found (default: the four NSWP uses)
  --home <address>        your home, for the pairing link
  --dir <folder>          where its key and settings are kept (default ~/.config/nswp)

It asks here, on this screen, before a terminal opens, unless told --allow-for. Only a
home that comes back for the terminal it had, in the same browser and within 30 minutes,
is let in without asking, and this screen says so. With --keep 0 it is always asked.
Type kept here to see every terminal, and end 3 to end number 3 at once.
Whoever can open a terminal can do anything you can. Read browser/bridge.md.`;

function fail(message: string): never {
  console.error(message);
  process.exit(1);
}

const worldsAsked: string[] = [];
function parse(argv: string[]) {
  const o: Record<string, string | boolean> = {};
  const takes = new Set(["owner", "command", "cwd", "keep", "allow-for", "relays", "home", "dir", "voice-model", "transcribe"]);
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i]!;
    if (!a.startsWith("--")) fail(`Unexpected "${a}".\n\n${HELP}`);
    const name = a.slice(2);
    if (name === "help" || name === "tmux" || name === "voice") o[name] = true;
    else if (name === "world") {
      const value = argv[++i];
      if (value === undefined) fail("--world needs a world's address.");
      worldsAsked.push(value);
    } else if (takes.has(name)) {
      const value = argv[++i];
      if (value === undefined) fail(`--${name} needs a value.`);
      o[name] = value;
    } else fail(`Unknown option ${a}.\n\n${HELP}`);
  }
  return o;
}

const stamp = (at = new Date()) => at.toTimeString().slice(0, 5);

/** One terminal, as this computer's screen lists it. */
export function describeRunning(x: ReturnType<Bridge["running"]>[number]): string {
  const page = x.leftMs === undefined ? "its page is there" : `no page, kept for ${Math.max(1, Math.round(x.leftMs / 60_000))} min more`;
  const came = x.returns.length ? ` Your home came back to it ${x.returns.length === 1 ? "once" : `${x.returns.length} times`} without asking here, last at ${stamp(new Date(x.returns.at(-1)!))}.` : "";
  return `  ${x.number}  ${x.label}: ${page}.${came} Type end ${x.number} to end it now.`;
}

function main() {
  const args = parse(process.argv.slice(2));
  if (args.help) return console.log(HELP);

  // Read what was asked before anything is made: a mistyped command leaves nothing behind.
  let asked: string | undefined;
  if (typeof args.owner === "string") {
    try {
      asked = decodeNpub(args.owner);
    } catch {
      // The commonest mistake is running an example as it was written.
      fail(/…|\.\.\.|<|>/.test(args.owner) ? `"${args.owner}" is the example. Put your own public key in its place: the whole of it, starting npub1 and 63 characters long.` : `--owner isn't a public key. One starts npub1 and is 63 characters long, or is 64 hex characters.`);
    }
  }

  const dir = typeof args.dir === "string" ? args.dir : process.env.NSWP_BRIDGE_DIR ?? join(homedir(), ".config", "nswp");
  mkdirSync(dir, { recursive: true, mode: 0o700 });
  const keyFile = join(dir, "bridge.key");
  const settingsFile = join(dir, "bridge.json");

  // Its own key: made once, readable by this user only, never sent anywhere.
  if (!existsSync(keyFile)) writeFileSync(keyFile, `${randomBytes(32).toString("hex")}\n`, { mode: 0o600 });
  chmodSync(keyFile, 0o600);
  const hex = readFileSync(keyFile, "utf8").trim();
  if (!/^[0-9a-f]{64}$/.test(hex)) fail(`${keyFile} isn't a key. Move it away and run this again to make a new one.`);
  const key = Uint8Array.from(Buffer.from(hex, "hex"));

  let kept: { owner?: string } = {};
  try {
    kept = JSON.parse(readFileSync(settingsFile, "utf8")) as { owner?: string };
  } catch {
    /* first run */
  }
  let owner = typeof kept.owner === "string" && /^[0-9a-f]{64}$/.test(kept.owner) ? kept.owner : undefined;
  if (asked !== undefined) {
    // Changing whose computer this is must be something a person does on purpose.
    if (owner && owner !== asked) fail(`This computer already answers ${encodeNpub(owner)}.\nTo give it to another key, delete ${settingsFile} and run this again.`);
    owner = asked;
    writeFileSync(settingsFile, `${JSON.stringify({ owner }, null, 2)}\n`, { mode: 0o600 });
  }
  if (!owner) fail(`Say whose computer this is: nswp-bridge --owner npub1…\n\n${HELP}`);
  if (owner === getPublicKey(key)) fail("The owner's key and this computer's key can't be the same.");

  const allowFor = typeof args["allow-for"] === "string" ? Number(args["allow-for"]) : 0;
  if (!Number.isFinite(allowFor) || allowFor < 0 || allowFor > 24 * 60) fail("--allow-for is a number of minutes, at most 1440.");
  const keep = typeof args.keep === "string" ? Number(args.keep) : 30;
  if (!Number.isFinite(keep) || keep < 0 || keep > 12 * 60) fail("--keep is a number of minutes, at most 720.");
  const plain = typeof args.command === "string" ? ["/bin/sh", "-c", args.command] : [process.env.SHELL || "/bin/sh", "-l"];
  // With tmux each of the few terminals is a lasting one of its own, found again by who opened it and its number.
  const command = args.tmux ? (slot: number, world?: string) => ["tmux", "new-session", "-A", "-s", lastingTerminal(slot, world)] : plain;
  const cwd = typeof args.cwd === "string" ? args.cwd : homedir();
  if (!existsSync(cwd)) fail(`There is no folder ${cwd}.`);
  const relays = typeof args.relays === "string" ? args.relays.split(",").map((r) => r.trim()).filter(Boolean) : [...LIVE_RELAYS];
  if (!relays.length || relays.some((r) => !/^wss?:\/\//.test(r))) fail("--relays is a list of wss:// addresses, separated by commas.");
  const home = typeof args.home === "string" ? args.home : "https://portal.bitblocks.network/walk/";

  // The worlds whose own pages may ask. Named here, at the computer, each time it is started: never remembered, and
  // never taken from anything a page sends.
  const worlds = worldsAsked.map((w) => cleanWorldOrigin(w) ?? fail(`"${w}" can't be a world to bring a terminal to. Give an https address, or one on this computer like http://127.0.0.1:5173.`));

  // Speech becomes text on this computer, or not at all.
  const model = typeof args["voice-model"] === "string" ? args["voice-model"] : "base.en";
  if (!/^[a-zA-Z0-9._-]{1,40}$/.test(model)) fail("--voice-model is a Whisper model's name, like base.en or small.");
  let ears: Ears | null = null;
  let transcribe: Transcribe | undefined;
  if (typeof args.transcribe === "string") transcribe = commandEars(args.transcribe);
  else if (args.voice) {
    ears = whisperEars({ model });
    transcribe = ears.transcribe;
    ears.ready.then(
      () => console.log(`[${stamp()}] Voice is ready: Whisper (${model}), on this computer.`),
      (e: Error) => console.log(`[${stamp()}] Voice is off. ${e.message}`),
    );
  }

  // Answers are typed here. Nothing a page sends can reach this.
  const lines = createInterface({ input: process.stdin });
  let waiting: ((yes: boolean) => void) | null = null;
  let nobody = false;
  lines.on("line", (line) => {
    // What runs can be seen and ended here, with a page or without, also while a question waits for its answer.
    const said = /^\s*(kept|end\s+(\d+))\s*$/i.exec(line);
    if (said) {
      if (said[2]) {
        if (!bridge.end(Number(said[2]))) console.log(`[${stamp()}] There is no number ${said[2]}. Type kept to see what there is.`);
        return;
      }
      const list = bridge.running();
      console.log(list.length ? list.map(describeRunning).join("\n") : "  No terminal runs.");
      return;
    }
    const answer = waiting;
    waiting = null;
    answer?.(/^y(es)?$/i.test(line.trim()));
  });
  lines.on("close", () => {
    nobody = true;
    waiting?.(false);
    waiting = null;
  });

  // Whether a home can find this computer at all is worth saying, once it is known and whenever it stops or starts being true.
  let reached = -1;
  let settled = false;
  const sayRelays = () => {
    const n = bridge.state().relays;
    if (n === reached) return;
    const was = reached;
    reached = n;
    if (n === 0) console.log(`[${stamp()}] No relay can be reached. Your home can't find this computer until one can. It keeps trying.`);
    else if (was <= 0) console.log(`[${stamp()}] Listening on ${n} of ${relays.length} relays. Your home can find this computer.`);
  };
  setTimeout(() => {
    settled = true;
    sayRelays();
  }, 4000).unref();

  const bridge = createBridge({
    key,
    owner,
    relays,
    onRelays: () => settled && sayRelays(),
    command,
    cwd,
    allowForSec: allowFor * 60,
    keepMs: keep * 60_000,
    lasting: !!args.tmux,
    endLasting: (slot, world) => endTmux(lastingTerminal(slot, world)),
    ...(transcribe ? { transcribe } : {}),
    worlds,
    log: (line) => console.log(`[${stamp()}] ${line}`),
    ask({ code, open, kept, again, replaces, world }) {
      if (nobody) {
        console.log(`[${stamp()}] A terminal was asked for, and there is nobody here to ask. Run this in a terminal of its own.`);
        return Promise.resolve(false);
      }
      waiting?.(false);
      process.stdout.write(`\u0007\n[${stamp()}] ${world ? `The world ${world} is asking to open a terminal on this computer.\n        Its page will be able to read and type into it. Say yes only if you just asked for this.` : "Your home is asking to open a terminal on this computer."}\n        The code is ${code}. It should be the one showing ${world ? "on the panel there" : "in your home"}.\n${open ? `        ${open === 1 ? "One terminal is" : `${open} terminals are`} open already${replaces ? ", which is as many as there may be. Another ends the one nobody came back to, or the quietest" : ""}.\n` : ""}${again ? "        It comes back for the one it had, which still runs.\n" : kept ? `        ${kept === 1 ? "One waits" : `${kept} wait`} for a page, and it can take ${kept === 1 ? "that" : "one"} up.\n` : ""}        Open it? Type y and press Enter. Anything else says no: `);
      return new Promise((resolve) => {
        waiting = resolve;
      });
    },
  });

  const me = encodeNpub(bridge.pubkey);
  console.log(`NSWP Bridge 0.1

  This computer   ${me}
  Answers only    ${encodeNpub(owner)}
  A terminal runs ${args.tmux ? `tmux (lasting terminals: nswp-bridge-1, -2, …${worlds.length ? "; a world's own have its name" : ""})` : typeof args.command === "string" ? args.command : plain[0]}
  Starting in     ${cwd}
  Worlds          ${worlds.length ? worlds.join(", ") : "none (--world names one you are building)"}
  Voice           ${typeof args.transcribe === "string" ? "heard by your own command, on this computer" : args.voice ? `Whisper (${model}), on this computer. It is loading` : "off (--voice turns it on)"}
  Kept            ${keep ? `${keep} min, when a page goes without a word (type kept to see every terminal)` : "no (--keep 30 lets a terminal outlive its page)"}
  ${allowFor ? `After you say yes once, it opens without asking for ${allowFor} minutes.` : keep ? `It asks here before a terminal opens. Your home may come back to one it had within ${Math.min(keep, 30)} min without asking.` : "It asks here before every session."}

To add this computer to your home, open this while signed in as that key:

  ${home}#bridge=${me}${typeof args.relays === "string" ? relays.map((r) => `&relay=${encodeURIComponent(r)}`).join("") : ""}

Whoever can open a terminal here can do anything you can. Ctrl-C stops it.
`);
  bridge.start();

  const stop = () => {
    console.log(`\n[${stamp()}] Stopping.`);
    ears?.close();
    void bridge.stop().then(() => process.exit(0));
  };
  process.on("SIGINT", stop);
  process.on("SIGTERM", stop);
}

// Run as a program, not when a test brings in createBridge.
if (process.argv[1] && /nswp-bridge(\.mjs)?$|bridge[\\/]src[\\/]index\.ts$/.test(process.argv[1])) main();
