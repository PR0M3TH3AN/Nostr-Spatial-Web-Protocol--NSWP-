/**
 * The Bridge (browser/bridge.md): answers one owner's key, and opens a
 * terminal for a session that owner granted, once someone at this computer
 * has said yes.
 *
 * Everything that decides whether a terminal opens is in `consider()`, in the
 * order the document gives it. Nothing is started before it has run.
 */
import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import { hostname, userInfo } from "node:os";
import { RTCPeerConnection, type RTCDataChannel } from "werift";
import {
  BRIDGE_LIMITS,
  bridgeTopic,
  buildBridgeSignal,
  getPublicKey,
  grantCode,
  openBridgeSignal,
  parseBridgeControl,
  parseSpeechControl,
  cleanSpeechText,
  ROOM_SIGNAL_KIND,
  verifyBridgeGrant,
  verifyWorldGrant,
  BRIDGE_WORLD_GRANT_KIND,
  type BridgeMessage,
} from "@nswp/core";
import type { Transcribe } from "./ears.js";
import { openTerminal, type Terminal } from "./pty.js";
import { openRelays, type RelayLinks } from "./relays.js";
import { Tail } from "./tail.js";

export interface AskAbout {
  /** The four digits the panel is showing, if the request is the owner's own. */
  code: string;
  /** The throwaway key asking. */
  session: string;
  /** The world asking, when it is one the owner is building and not their home. */
  world?: string;
  /** How many terminals are open already, those without a page among them. */
  open: number;
  /** How many of the asker's own run on without a page, for it to take up. */
  kept: number;
  /** The page asking had one of them before, and comes back for that one. */
  again: boolean;
  /**
   * As many are open as may be. Opening another ends the one that has waited longest without a page, or if all have
   * one, the one that has been quiet longest.
   */
  replaces: boolean;
}

export interface BridgeOptions {
  /** This Bridge's own secret key. */
  key: Uint8Array;
  /** The one public key it answers, as 64 hex characters. */
  owner: string;
  relays: string[];
  /**
   * What a terminal runs: a shell, or one program. As a function, it is told
   * which of the places of whoever opens it the terminal has (1, 2, …), and
   * the world it is opened from, or nothing for the home: so that each can be
   * a lasting terminal of its own and be found again (`lastingTerminal`).
   */
  command: string[] | ((slot: number, world?: string) => string[]);
  /** How many terminals may be open at once. Four unless told. */
  maxSessions?: number;
  /**
   * The worlds the owner is building, as origins. A page at one of these may
   * open a terminal with a world grant its owner signed. Left out or empty,
   * only the owner's home can: every world grant is refused.
   */
  worlds?: readonly string[];
  /**
   * Turn what the owner says into text, on this computer. Left out, this
   * Bridge doesn't listen: a home is told so, and nothing it sends is kept.
   */
  transcribe?: Transcribe;
  cwd?: string;
  /**
   * Ask the person at the computer. Resolves true only for a yes. Not asked for a home that comes back for the program
   * it had, within half an hour (`mayReturn`).
   */
  ask(about: AskAbout): Promise<boolean>;
  /** After a yes, open without asking for this long. 0, the default, asks every time. */
  allowForSec?: number;
  log?(line: string): void;
  iceServers?: { urls: string | string[] }[];
  /** A session whose home hasn't been heard from for this long is over: the page was closed, or the headset is off. */
  quietMs?: number;
  /**
   * A program whose page went without a word runs on for this long, to be taken up again. Half an hour unless told; 0
   * ends it with its page. A page that doesn't know how to take one up has its program ended, as ever.
   */
  keepMs?: number;
  /**
   * What `command` starts goes on by itself and is found again by its place (tmux). Whoever opens a terminal then has
   * the lowest place that no page is at, instead of being asked which one to take up.
   */
  lasting?: boolean;
  /** End for good what a lasting terminal runs. Only for `end` at this computer: whatever else ends one lets it go on. */
  endLasting?(slot: number, world?: string): Promise<void>;
  /** No terminal lasts longer than this. */
  maxMs?: number;
  askTimeoutMs?: number;
  /** A key that isn't the owner's is answered no more often than this. */
  strangerReplyMs?: number;
  /** What the panel is told this computer is called. */
  name?: string;
  /** Told how many relays are connected, whenever that changes. With none, no home can find this computer. */
  onRelays?(open: number, of: number): void;
  now?(): number;
}

export interface Bridge {
  readonly pubkey: string;
  readonly topic: string;
  start(): void;
  stop(): Promise<void>;
  /** What it is doing now. `sessions` counts every terminal there is, `kept` those of them without a page. */
  state(): { busy: "no" | "asking" | "connecting" | "open"; relays: number; opened: number; refused: number; sessions: number; kept: number };
  /** The programs that run on without a page. */
  kept(): { number: number; label: string; leftMs: number }[];
  /**
   * Every program there is, for this computer's own screen. `leftMs`: how long it runs on, where it has no page.
   * `returns`: when its home came back to it without a question here.
   */
  running(): { number: number; label: string; leftMs?: number; returns: number[] }[];
  /** End one, by its number, from the computer itself, whether a page is at it or not. False where there is none. */
  end(number: number): boolean;
}

/**
 * The name of a lasting terminal: whoever opened it, and its place. A home's are what they always were, so one that
 * was running before is still found by its home. A world's carry its whole address, shortened: two never share one.
 */
export function lastingTerminal(slot: number, world?: string): string {
  if (world === undefined) return `nswp-bridge-${slot}`;
  const words = world.replace(/^https?:\/\//, "").replace(/[^a-z0-9]+/gi, "-").slice(0, 40);
  return `nswp-bridge-world-${words}-${createHash("sha256").update(world).digest("hex").slice(0, 16)}-${slot}`;
}

/**
 * How long after its page went a home is let back in to what it had without a question, however long that is kept. The
 * owner's decision of 2026-12-23, for the home alone (AGENTS.md): never more, and never for a world.
 */
const RETURN_MS = 30 * 60_000;
/** A page says it is there every ten seconds. One that has missed two has gone, whatever the connection thinks. */
const SILENT_MS = 25_000;

const DEFAULT_ICE = [{ urls: ["stun:stun.cloudflare.com:3478", "stun:stun.l.google.com:19302"] }];
const CHUNK = 16 * 1024;
const HIGH_WATER = 1024 * 1024;
const WHY: Record<string, string> = {
  not_owner: "This computer answers a different key.",
  world_not_allowed: "This computer wasn't told about this world. Start its Bridge again, naming it with --world.",
  bridge_mismatch: "That was meant for a different computer.",
  grant_expired: "That request was too old. Try again.",
  created_in_future: "This computer's clock and yours disagree.",
  grant_reused: "That request was already used. Try again.",
};

export function createBridge(o: BridgeOptions): Bridge {
  const pubkey = getPublicKey(o.key);
  const log = o.log ?? (() => undefined);
  const now = o.now ?? (() => Math.floor(Date.now() / 1000));
  const seen = new Map<string, number>(); // grant id -> when it expires
  let relays: RelayLinks | null = null;
  let asking = false;
  /** One page's connection. */
  interface Session {
    at: "connecting" | "choosing" | "open";
    /** The world that opened it; nothing for the home. */
    world?: string;
    /** When its home was last heard from. */
    heard: number;
    terminal: Running | null;
    size?: { cols: number; rows: number };
    /** The connection is over. What it had running is kept or ended, by `why` it is over. */
    end(why: string): void;
  }
  /** One program in its terminal, with a page or, for a while, without. */
  interface Running {
    number: number;
    /** Which of its opener's places it has: 1, 2, … */
    slot: number;
    world?: string;
    label: string;
    pty: Terminal;
    page: { session: Session; channel: RTCDataChannel } | null;
    /** Kept for a page that can take it up again. */
    tail: Tail | null;
    /** What that page was given for its return. Said to it alone: never in a log, never to anybody else. */
    back: Buffer | null;
    /** When its page went, when that page was last heard from, and when it is ended for that. */
    gone: number;
    heard: number;
    /** When its home came back to it without a question here: each time. */
    returns: number[];
    ends?: NodeJS.Timeout;
    end(why: string): void;
  }
  const sessions = new Set<Session>();
  const running = new Set<Running>();
  const keepMs = Math.max(0, o.keepMs ?? 30 * 60_000);
  /** An opener's own programs that no page is at, the lowest place first. */
  const waitingFor = (world: string | undefined) => [...running].filter((x) => !x.page && x.world === world).sort((x, y) => x.slot - y.slot);
  const sayMinutes = (ms: number) => (ms >= 60_000 ? `${Math.round(ms / 60_000)} min` : "under a minute");
  let numbers = 0;
  const most = Math.max(1, Math.min(o.maxSessions ?? 4, 8));
  /** Until when each asker is let in without asking again: the home, and each world, by itself. A yes to one is not a yes to another. */
  const allowedUntil = new Map<string, number>();
  let opened = 0;
  let refused = 0;
  let lastReply = 0;

  /** Every note this program writes answers a request: `re` is that request's id. */
  const say = (to: string, re: string, message: BridgeMessage) => relays?.publish(buildBridgeSignal(pubkey, o.key, to, message, { re }));

  /**
   * Say no. A stranger is answered at most once in a while, so nobody gets to
   * make this computer chatter; the owner is always answered.
   */
  const refuse = (to: string, re: string, why: string, note: string, theirs = false) => {
    refused++;
    const t = Date.now();
    if (!theirs && t - lastReply < (o.strangerReplyMs ?? 1000)) return;
    if (!theirs) lastReply = t;
    log(`Refused: ${note}.`);
    say(to, re, { t: "refused", why });
  };

  async function consider(raw: unknown): Promise<void> {
    const note = openBridgeSignal(raw, o.key, pubkey, now());
    if (!note || note.message.t !== "open") return;
    const from = note.from;
    for (const [id, until] of seen) if (until < now() - BRIDGE_LIMITS.skewSec) seen.delete(id);
    // Two kinds of grant, never taken for each other: a home's, for one connection in the next five minutes, and a
    // world's, for a world the owner is building and this computer was told about, good until it expires.
    const fromWorld = (note.message.grant as { kind?: unknown } | null)?.kind === BRIDGE_WORLD_GRANT_KIND;
    const asWorld = fromWorld ? verifyWorldGrant(note.message.grant, { owner: o.owner, bridge: pubkey, session: from, worlds: o.worlds ?? [], now: now() }) : null;
    const grant = asWorld ?? verifyBridgeGrant(note.message.grant, { owner: o.owner, bridge: pubkey, session: from, now: now(), seen });
    if (!grant.ok) {
      const codes = grant.errors.map((e) => e.code);
      return refuse(from, note.id, WHY[codes[0]!] ?? "That request wasn't one this computer accepts.", codes.join(", "));
    }
    const world = asWorld?.ok ? asWorld.value.world : undefined;
    // From here the request is the owner's. A home's grant is used up whatever happens next.
    if (!fromWorld) seen.set(grant.value.id, grant.value.expiresAt);
    // One question at a time, and one connection being made at a time.
    if (asking || [...sessions].some((x) => x.at === "connecting")) return refuse(from, note.id, "This computer is already answering a request. Try again in a moment.", "busy with another request", true);

    // The four digits come from the grant, or for a world from this very request: its grant is used many times.
    const code = grantCode(fromWorld ? note.id : grant.value.id);
    const asker = world ?? "home";
    const asks = now() >= (allowedUntil.get(asker) ?? 0);
    const had = theirs(note.message.back, world);
    // The one thing that isn't asked about: their home, back for what it had. It is let in to that program and no other.
    const returns = asks && had && mayReturn(had) ? had : undefined;
    if (asks && !returns) {
      asking = true;
      say(from, note.id, { t: "wait" });
      const timeout = new Promise<boolean>((resolve) => setTimeout(() => resolve(false), o.askTimeoutMs ?? 60_000).unref());
      const yes = await Promise.race([o.ask({ code, session: from, ...(world ? { world } : {}), open: running.size, kept: o.lasting ? 0 : waitingFor(world).length, again: !!had, replaces: running.size >= most }).catch(() => false), timeout]);
      asking = false;
      if (!yes) return refuse(from, note.id, "Nobody at the computer said yes.", "not allowed at the computer", true);
      if (o.allowForSec) allowedUntil.set(asker, now() + o.allowForSec);
    }
    await reach(from, note.id, note.message.sdp, world, note.message.back, returns);
  }

  /** The program a page may have back, by what it was given for it. Its opener must be the same too. */
  function theirs(said: string | undefined, world: string | undefined): Running | undefined {
    if (!said) return undefined;
    const given = Buffer.from(said, "hex");
    return [...running].find((x) => x.back?.length === given.length && timingSafeEqual(x.back, given) && x.world === world);
  }

  /**
   * Whether the page that brings what this program's last page was given may have it without a question at the
   * computer. Only the home, never a world; only once that page has gone, so nothing is taken from one that is there;
   * and only for half an hour, by the computer's clock, counted from when the page was last heard from.
   */
  function mayReturn(it: Running): boolean {
    if (it.world !== undefined || !running.has(it)) return false;
    const away = Date.now() - (it.page?.session.heard ?? it.heard);
    return away >= (it.page ? SILENT_MS : 0) && away <= RETURN_MS;
  }

  async function reach(from: string, re: string, sdp: string, world?: string, back?: string, returns?: Running): Promise<void> {
    let mine: Session | undefined;
    try {
      await connect(from, re, sdp, world, back, returns, (x) => (mine = x));
    } catch (e) {
      mine?.end("it couldn't be made");
      refuse(from, re, "This computer couldn't make the connection.", `could not connect: ${(e as Error).message}`, true);
    }
  }

  /** Start a program for a page, in the lowest place of its opener's that is free. */
  function start(mine: Session, channel: RTCDataChannel, cols: number, rows: number, keeps: boolean): Running {
    // A few terminals at a time. When as many run as may, another takes the place of one that nobody came back to, the
    // longest gone first; else of the one whose home has been quiet longest: a headset in a drawer, a page that froze.
    // So terminals nobody is at can never keep the owner out.
    while (running.size >= most) {
      const all = [...running];
      const left = all.filter((x) => !x.page).sort((x, y) => x.gone - y.gone)[0];
      (left ?? all.sort((x, y) => (x.page?.session.heard ?? 0) - (y.page?.session.heard ?? 0))[0]!).end("another was opened in its place");
    }
    // A lasting one goes on by itself: only the hold on it is let go, and whoever comes finds it by its place.
    if (o.lasting) waitingFor(mine.world)[0]?.end("it was opened again");
    let slot = 1;
    while ([...running].some((x) => x.slot === slot && x.world === mine.world)) slot++;
    const command = typeof o.command === "function" ? o.command(slot, mine.world) : o.command;
    const label = `${most > 1 ? `Terminal ${slot}` : "Terminal"}${mine.world ? `, from the world ${mine.world}` : ""}`;
    const comma = mine.world ? "," : "";
    const started = Date.now();
    let over = false;
    const longest = setTimeout(() => it.end("it had been open as long as a session may be"), o.maxMs ?? 12 * 3600_000);
    longest.unref();
    const it: Running = {
      number: ++numbers,
      slot,
      ...(mine.world ? { world: mine.world } : {}),
      label,
      page: { session: mine, channel },
      tail: keeps && keepMs ? new Tail() : null,
      back: null,
      gone: 0,
      heard: 0,
      returns: [],
      pty: openTerminal({
        command,
        ...(o.cwd ? { cwd: o.cwd } : {}),
        cols,
        rows,
        onData(data) {
          it.tail?.add(data);
          const ch = it.page?.channel;
          if (ch?.readyState !== "open") return;
          for (let i = 0; i < data.length; i += CHUNK) ch.send(data.subarray(i, i + CHUNK));
          // A program that writes faster than the link carries is made to wait, not kept in memory.
          if (ch.bufferedAmount > HIGH_WATER) it.pty.pause();
        },
        onExit(code) {
          const ch = it.page?.channel;
          if (ch?.readyState === "open") ch.send(JSON.stringify({ t: "exit", code }));
          it.end("the program ended");
        },
      }),
      end(why) {
        if (over) return;
        over = true;
        clearTimeout(longest);
        clearTimeout(it.ends);
        running.delete(it);
        it.back = null;
        it.tail?.clear();
        it.pty.close();
        log(`${label}${comma} closed after ${sayMinutes(Date.now() - started)}: ${why}.`);
        const page = it.page;
        it.page = null;
        page?.session.end(why);
      },
    };
    running.add(it);
    opened++;
    log(`${label} open. Running ${command.join(" ")}.`);
    return it;
  }

  /** A page is at this program now. Told `past`, it is shown what was written before. */
  function ready(it: Running, channel: RTCDataChannel, past: boolean): void {
    if (it.tail) it.back = randomBytes(32); // the last one is no use from here
    const before = past ? it.tail?.read() : undefined;
    channel.send(JSON.stringify({ t: "ready", name: o.name ?? `${userInfo().username}@${hostname()}`, speech: !!o.transcribe, ...(it.back ? { back: it.back.toString("hex"), keptSec: Math.round(keepMs / 1000) } : {}), ...(before ? { past: before.length } : {}) }));
    if (before) for (let i = 0; i < before.length; i += CHUNK) channel.send(before.subarray(i, i + CHUNK));
  }

  /** Give a program that runs already to a page: one it was kept for, or one whose last page hasn't been missed yet. */
  function takeUp(it: Running, mine: Session, channel: RTCDataChannel, cols: number, rows: number, unasked: boolean): void {
    clearTimeout(it.ends);
    const last = it.page;
    it.page = { session: mine, channel };
    mine.terminal = it;
    if (last) {
      last.session.terminal = null;
      last.session.end("its terminal was taken up on another page");
    }
    if (unasked) it.returns.push(Date.now());
    log(`${it.label}${it.world ? "," : ""} taken up again${it.gone ? ` after ${sayMinutes(Date.now() - it.gone)}` : ""}${unasked ? ` by your home, in the browser that had it, without asking here (${it.returns.length === 1 ? "once" : `${it.returns.length} times`} so far). Type end ${it.number} to end it` : ""}.`);
    it.gone = 0;
    ready(it, channel, true);
    it.pty.resume();
    // A program that has the whole screen draws it anew when its size changes, and only then.
    it.pty.resize(cols, rows > BRIDGE_LIMITS.minRows ? rows - 1 : rows + 1);
    setTimeout(() => it.page?.channel === channel && it.pty.resize(mine.size?.cols ?? cols, mine.size?.rows ?? rows), 60).unref();
  }

  /** A page went. Its program runs on for a while if somebody may come back for it. */
  function leave(it: Running, why: string): void {
    it.heard = it.page?.session.heard ?? Date.now();
    it.page = null;
    if (!it.tail || !it.back) return it.end(why);
    it.gone = Date.now();
    it.pty.resume(); // nobody is behind now: it is read, so that it never waits for a page
    it.ends = setTimeout(() => it.end("nobody came back for it"), keepMs);
    it.ends.unref();
    log(`${it.label}${it.world ? "," : ""} lost its page: ${why}. What it runs is kept for ${sayMinutes(keepMs)}, as number ${it.number}.`);
  }

  async function connect(to: string, re: string, offer: string, world: string | undefined, back: string | undefined, returns: Running | undefined, made: (mine: Session) => void): Promise<void> {
    const pc = new RTCPeerConnection({ iceServers: o.iceServers ?? DEFAULT_ICE, iceUseDefaultStunServer: false });
    let channel: RTCDataChannel | null = null;
    let over = false;
    let keeps = false;
    const mine: Session = { at: "connecting", ...(world ? { world } : {}), heard: Date.now(), terminal: null, end: (why) => end(why) };
    sessions.add(mine);
    made(mine);

    const end = (why: string) => {
      if (over) return;
      over = true;
      clearTimeout(waiting);
      clearInterval(listening);
      sessions.delete(mine);
      const it = mine.terminal;
      mine.terminal = null;
      if (it?.page?.session === mine) leave(it, why);
      else if (mine.at !== "open") log(`No terminal opened: ${why}.`);
      // Let the last frames leave before the connection goes.
      setTimeout(() => void pc.close().catch(() => undefined), 300).unref();
    };
    const waiting = setTimeout(() => mine.at === "connecting" && end("the other end never connected"), 30_000);
    // The home says it is there every few seconds. One that stops has gone, whatever the connection thinks. And while
    // it says so, a terminal is never ended for being quiet: a build may say nothing for an hour.
    const listening = setInterval(() => Date.now() - mine.heard > (o.quietMs ?? 60_000) && end("the home went quiet"), Math.min(5000, o.quietMs ?? 5000));
    waiting.unref();
    listening.unref();

    const have = (it: Running) => {
      clearTimeout(waiting);
      mine.at = "open";
      takeUp(it, mine, channel!, mine.size!.cols, mine.size!.rows, !!returns);
    };
    const fresh = () => {
      clearTimeout(waiting);
      mine.at = "open";
      const it = start(mine, channel!, mine.size!.cols, mine.size!.rows, keeps);
      mine.terminal = it;
      ready(it, channel!, false);
    };
    /** The programs of this opener's that wait for a page, for the person to choose from; none, and another is opened. */
    const choose = () => {
      const list = keeps && !o.lasting ? waitingFor(world) : [];
      if (!list.length) return fresh();
      clearTimeout(waiting);
      mine.at = "choosing";
      channel!.send(JSON.stringify({ t: "kept", list: list.map((x) => ({ place: x.slot, gone: Math.floor((Date.now() - x.gone) / 1000), left: Math.max(0, Math.ceil((x.gone + keepMs - Date.now()) / 1000)) })) }));
    };
    const begin = (cols: number, rows: number, keep: boolean) => {
      mine.size = { cols, rows };
      if (mine.at !== "connecting" || over || !channel) return;
      keeps = keep;
      // What it came back for, if that still runs: it may have ended since the question, or been taken up elsewhere.
      const it = theirs(back, world);
      // Nobody was asked: so it is that program or nothing, never the list and never another terminal.
      if (returns && !(it === returns && mayReturn(it))) end("what your home came back for isn't there any more");
      else if (it) have(it);
      else choose();
    };

    // What the owner says, to be typed: sound in, words back. Only where this computer was told to listen.
    let ears: RTCDataChannel | null = null;
    const listen = (ch: RTCDataChannel) => {
      ears = ch;
      const most = BRIDGE_LIMITS.speechSeconds * BRIDGE_LIMITS.speechRate * 2;
      let said: { chunks: Buffer[]; bytes: number; lang: string } | null = null;
      let working = false;
      const reply = (message: object) => ch.readyState === "open" && ch.send(JSON.stringify(message));
      ch.onMessage.subscribe((data) => {
        if (over) return;
        mine.heard = Date.now();
        if (typeof data !== "string") {
          if (!said) return;
          said.bytes += data.length;
          if (said.bytes <= most) said.chunks.push(Buffer.from(data));
          return;
        }
        const control = parseSpeechControl(data);
        if (control?.t === "begin") said = { chunks: [], bytes: 0, lang: control.lang };
        else if (control?.t === "cancel") said = null;
        else if (control?.t === "end" && said) {
          const heard = said;
          said = null;
          if (working) return void reply({ t: "sorry", why: "Still working out the last thing you said." });
          if (heard.bytes > most) return void reply({ t: "sorry", why: `That was more than ${BRIDGE_LIMITS.speechSeconds} seconds. Say it in shorter pieces.` });
          if (heard.bytes < BRIDGE_LIMITS.speechRate / 2) return void reply({ t: "text", text: "" });
          working = true;
          o.transcribe!(Buffer.concat(heard.chunks), { rate: BRIDGE_LIMITS.speechRate, lang: heard.lang }).then(
            (text) => reply({ t: "text", text: cleanSpeechText(text) }),
            (e: Error) => {
              log(`Couldn't make out what was said: ${e.message}`);
              reply({ t: "sorry", why: "Your computer couldn't make that out." });
            },
          ).finally(() => (working = false));
        }
      });
    };

    pc.onDataChannel.subscribe((ch) => {
      if (ch.label === "speech" && o.transcribe && !ears) return listen(ch);
      // One terminal channel, and one for speech where this computer listens. Anything else is not something this program does.
      if (ch.label !== "term" || channel) return ch.close();
      channel = ch;
      ch.bufferedAmountLowThreshold = HIGH_WATER / 4;
      ch.bufferedAmountLow.subscribe(() => mine.terminal?.pty.resume());
      ch.onMessage.subscribe((data) => {
        if (over) return;
        mine.heard = Date.now();
        if (typeof data === "string") {
          const said = parseBridgeControl(data);
          if (said?.t === "size") {
            if (mine.terminal) mine.terminal.pty.resize(said.cols, said.rows);
            begin(said.cols, said.rows, said.keep === true);
          } else if (said?.t === "take" && mine.at === "choosing") {
            if (!said.place) return fresh();
            const it = waitingFor(world).find((x) => x.slot === said.place);
            // Ended meanwhile, or taken up elsewhere: what is there now, said again.
            if (it) have(it);
            else choose();
          } else if (said?.t === "end") {
            if (mine.terminal) mine.terminal.end("it was closed there");
            else end("it was closed there");
          }
          return;
        }
        if (data.length > BRIDGE_LIMITS.frameBytes) return;
        if (mine.at === "connecting") begin(100, 30, false);
        mine.terminal?.pty.write(data);
      });
      ch.stateChanged.subscribe((state) => {
        if (state === "closed" || state === "closing") end("the panel was closed");
      });
    });
    pc.connectionStateChange.subscribe((state) => {
      if (state === "failed" || state === "closed") end("the connection was lost");
      // A headset that fell asleep may wake; one that doesn't is gone.
      if (state === "disconnected") setTimeout(() => pc.connectionState !== "connected" && end("the connection was lost"), 20_000).unref();
    });

    await pc.setRemoteDescription({ type: "offer", sdp: offer });
    await pc.setLocalDescription(await pc.createAnswer());
    if (pc.iceGatheringState !== "complete") await Promise.race([pc.iceGatheringStateChange.watch((s) => s === "complete"), new Promise((r) => setTimeout(r, 3000).unref())]);
    if (!over) say(to, re, { t: "answer", sdp: pc.localDescription!.sdp });
  }

  return {
    pubkey,
    topic: bridgeTopic(pubkey),
    start() {
      if (relays) return;
      relays = openRelays(
        o.relays,
        { kinds: [ROOM_SIGNAL_KIND], "#x": [bridgeTopic(pubkey)], "#p": [pubkey] },
        (event) => {
          void consider(event).catch((e) => log(`Something went wrong reading a request: ${(e as Error).message}`));
        },
        (open) => o.onRelays?.(open, o.relays.length),
      );
    },
    async stop() {
      for (const x of [...running]) x.end("the Bridge was stopped");
      for (const x of [...sessions]) x.end("the Bridge was stopped");
      relays?.close();
      relays = null;
      await new Promise((r) => setTimeout(r, 350));
    },
    state: () => ({
      busy: asking ? "asking" : [...sessions].some((x) => x.at === "connecting") ? "connecting" : sessions.size ? "open" : "no",
      relays: relays?.count() ?? 0,
      opened,
      refused,
      sessions: running.size + [...sessions].filter((x) => !x.terminal).length,
      kept: [...running].filter((x) => !x.page).length,
    }),
    kept: () => [...running].filter((x) => !x.page).map((x) => ({ number: x.number, label: x.label, leftMs: Math.max(0, x.gone + keepMs - Date.now()) })),
    running: () => [...running].map((x) => ({ number: x.number, label: x.label, ...(x.page ? {} : { leftMs: Math.max(0, x.gone + keepMs - Date.now()) }), returns: [...x.returns] })),
    end(number) {
      const it = [...running].find((x) => x.number === number);
      // A page that is there is told that it is over, so it doesn't offer to come back.
      const channel = it?.page?.channel;
      if (channel?.readyState === "open") channel.send(JSON.stringify({ t: "exit", code: 0 }));
      it?.end("it was ended here");
      if (it && o.lasting)
        void Promise.resolve(o.endLasting?.(it.slot, it.world)).catch((e: Error) => log(`${it.label}${it.world ? "," : ""} may still run on by itself: ${e.message}.`));
      return !!it;
    },
  };
}
