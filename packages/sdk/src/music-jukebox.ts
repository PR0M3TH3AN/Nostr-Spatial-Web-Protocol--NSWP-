/**
 * A JUKEBOX (NSWP-18, "A jukebox"): the works a world serves, played one after another for everyone in a room, each
 * the next one somebody asked for, or, when nobody has, the one played longest ago. Built on a programme
 * (`ProgrammeRunner` and `hostProgramme`, music-programme.ts): the same host's lines, the same intervals, the same
 * director's events.
 *
 * - **Who may ask:** anyone in the room, wherever they stand, guest or signed in. One ask each: a new one takes the
 *   place of their last. Two asking for the same work share its place, at the earlier ask. An ask goes when its asker
 *   leaves, and is spent once its work begins. So the queue is never longer than the number present.
 * - **Who chooses:** the member who has been in the room longest (by the joining time each says, and the room's own
 *   word on who came after whom), and on their leaving the next. Alone, the visitor is their own host. Only the host
 *   begins a work: it says which, and the moment it begins, by the wall clock, a second and a half ahead, so everyone
 *   begins it together; anyone coming later joins it where it has got to.
 * - **What travels** is the room's own channel (protocol/06-rooms.md): `juke:here:` (each member's joining time and
 *   their ask, said to all when it changes and to each newcomer) and `juke:now:` (the host's: what plays, its start,
 *   and the next few, one message to all at each start and to each newcomer); and, for the host's time,
 *   `juke:ping:`/`juke:pong:` (each member's to the host alone and its answer: a few on choosing a host, then one every
 *   20 s, so the host answers as many as there are members, never their square). Someone blocked is never heard, so
 *   neither are their asks.
 * - **One time:** the host's clock. Each member reads how far theirs is from it from its answers (the one that came back
 *   soonest of the last few: half its round trip each way) and begins and joins by it, so a phone whose clock is off
 *   still hears the work with everyone. A member holds the host's word until its first few answers are in (1 s at
 *   most); a host that never answers (an older kit) is followed by the member's own clock, as before. The host's next few are the asks, then what the music would choose if nobody
 *   asks (`jukeboxChoices`), one plain list: a kit that knows only asks reads it as before.
 *
 *   const juke = new Jukebox(programme, { begin: (w, from, keep) => choirs.get(w)!.start(ctx, dest, from, { keep }), stop: (w) => choirs.get(w)!.stop() });
 *   juke.setChannel(roomJukeboxChannel(presence.session));   // again whenever the room changes; null out of one
 *   juke.begin();
 *   juke.progress(work, share);   // as each work's parts come
 *   juke.ended();                 // when the playing work has ended
 *   scene.add(jukeboxBoard(juke)); jukeboxMenu(juke, controls);
 */
import * as THREE from "three";
import { hostProgramme, ProgrammeRunner, type MusicEvent, type Programme, type ProgrammeHost } from "./music-programme.js";
import type { UiAction, UiSection } from "./ui/model.js";

export const JUKE = {
  /** How far ahead the host sets a work's start, so its word reaches everyone before it begins. */
  leadMs: 1500,
  /**
   * How long a visitor just come into a room listens before choosing as its host: long enough for the channels to
   * those already there to open (a second or two here). One opening later still is followed as soon as it does.
   */
  settleMs: 3000,
  /** How many the board shows next: the queue's first, then the music's own choices. The menu lists the whole queue. */
  shown: 3,
  /** The longest word the room carries. */
  longest: 200,
  /** How many times a member asks the host's time on choosing a host, how far apart, and then how often. */
  pings: 3,
  pingApartMs: 100,
  pingEveryMs: 20_000,
  /** How many answers a member keeps (the one that came back soonest is its reading), and the longest round trip taken. */
  pongsKept: 8,
  longestTripMs: 5000,
  /**
   * How long a member holds the host's word for its first answers (all of the first few: one round trip can be slow one
   * way, and the work is begun by what is read then), at most.
   */
  holdForTimeMs: 1000,
} as const;

const WORK = /^[a-z0-9-]{3,120}$/;
const SECONDS = /^\d{1,12}$/;
const MS = /^\d{1,15}$/;

export interface JukeAsk {
  work: string;
  /** When it was asked, by the asker's wall clock, in milliseconds. */
  at: number;
}

export type JukeWord =
  | { t: "here"; since: number; ask: JukeAsk | null }
  | { t: "now"; work: string; start: number; next: string[] }
  /** A member asking the host's time: its own clock when it asked, in milliseconds. */
  | { t: "ping"; sent: number }
  /** The host's answer: the asker's time, given back, and the host's own when it answered. */
  | { t: "pong"; sent: number; host: number };

/** A member asking the host's time (to the host alone). */
export function jukePing(sent: number): string {
  return `juke:ping:${Math.max(0, Math.floor(sent))}`;
}

/** The host's answer to `jukePing` (to the asker alone): their time, given back, and its own. */
export function jukePong(sent: number, host: number): string {
  return `juke:pong:${Math.max(0, Math.floor(sent))}:${Math.max(0, Math.floor(host))}`;
}

/** A member's word: when they joined the room (unix seconds), and their ask, if any. */
export function jukeHere(since: number, ask: JukeAsk | null): string {
  return `juke:here:${Math.max(0, Math.floor(since))}:${ask ? `${ask.work}@${Math.floor(ask.at)}` : ""}`;
}

/** The host's word: what plays and when it began (or begins), and as many of the next as fit in one message. */
export function jukeNow(work: string, start: number, next: readonly string[] = []): string {
  let out = `juke:now:${work}@${Math.floor(start)}`;
  let sep = ";";
  for (const w of next) {
    if (out.length + sep.length + w.length > JUKE.longest) break;
    out += sep + w;
    sep = ",";
  }
  return out;
}

/** Reads a jukebox word strictly: anything else is null. */
export function readJukeWord(said: string): JukeWord | null {
  if (typeof said !== "string" || said.length > JUKE.longest) return null;
  let m = /^juke:here:([^:]*):(.*)$/.exec(said);
  if (m) {
    if (!SECONDS.test(m[1]!)) return null;
    if (!m[2]) return { t: "here", since: Number(m[1]), ask: null };
    const a = /^([^@]+)@([^@]+)$/.exec(m[2]);
    if (!a || !WORK.test(a[1]!) || !MS.test(a[2]!)) return null;
    return { t: "here", since: Number(m[1]), ask: { work: a[1]!, at: Number(a[2]) } };
  }
  m = /^juke:ping:(\d+)$/.exec(said);
  if (m) return MS.test(m[1]!) ? { t: "ping", sent: Number(m[1]) } : null;
  m = /^juke:pong:(\d+):(\d+)$/.exec(said);
  if (m) return MS.test(m[1]!) && MS.test(m[2]!) ? { t: "pong", sent: Number(m[1]), host: Number(m[2]) } : null;
  m = /^juke:now:([^@]+)@(\d+)(?:;(.*))?$/.exec(said);
  if (m) {
    if (!WORK.test(m[1]!) || !MS.test(m[2]!)) return null;
    const next = m[3] ? m[3].split(",") : [];
    if (next.some((w) => !WORK.test(w))) return null;
    return { t: "now", work: m[1]!, start: Number(m[2]), next };
  }
  return null;
}

/** The room's host: who has been there longest (the earliest `since`), the lower key between two of the same second. */
export function jukeboxHost(members: Iterable<{ key: string; since: number }>): string | null {
  let best: { key: string; since: number } | null = null;
  for (const m of members) if (!best || m.since < best.since || (m.since === best.since && m.key < best.key)) best = m;
  return best?.key ?? null;
}

export interface JukeQueued {
  work: string;
  /** The earliest ask for it: its place in the queue. */
  at: number;
  /** Who asked, by key, the earliest first. */
  askers: string[];
}

/**
 * The queue: each present member's ask that is for a work of the jukebox and not spent (asked after that work last
 * began), one place a work, at its earliest ask, in that order. One ask a member, so never longer than those present.
 */
export function jukeboxQueue(asks: Iterable<{ key: string; ask: JukeAsk | null }>, lastStart: ReadonlyMap<string, number>, works: readonly string[]): JukeQueued[] {
  const by = new Map<string, { work: string; at: number; askers: { key: string; at: number }[] }>();
  for (const { key, ask } of asks) {
    if (!ask || !works.includes(ask.work) || ask.at <= (lastStart.get(ask.work) ?? -Infinity)) continue;
    const q = by.get(ask.work) ?? { work: ask.work, at: ask.at, askers: [] };
    q.at = Math.min(q.at, ask.at);
    q.askers.push({ key, at: ask.at });
    by.set(ask.work, q);
  }
  return [...by.values()]
    .sort((a, b) => a.at - b.at || (a.work < b.work ? -1 : 1))
    .map((q) => ({ work: q.work, at: q.at, askers: q.askers.sort((a, b) => a.at - b.at || (a.key < b.key ? -1 : 1)).map((x) => x.key) }));
}

/** What the host begins next: the first asked for that is ready; else, of those ready, the one played longest ago. */
export function jukeboxPick(queue: readonly JukeQueued[], ready: readonly string[], lastStart: ReadonlyMap<string, number>, works: readonly string[]): string | null {
  for (const q of queue) if (ready.includes(q.work)) return q.work;
  let best: string | null = null;
  for (const w of works) {
    if (!ready.includes(w)) continue;
    if (best === null || (lastStart.get(w) ?? -Infinity) < (lastStart.get(best) ?? -Infinity)) best = w;
  }
  return best;
}

/**
 * What the music would choose, one after another, if nobody asked: `jukeboxPick`'s rule run on. Every work but those
 * in `leave` (asked for, or playing), those ready first, each by the one played longest ago (never played first, in
 * the programme's order).
 */
export function jukeboxChoices(works: readonly string[], lastStart: ReadonlyMap<string, number>, leave: Iterable<string>, ready: readonly string[]): string[] {
  const out = new Set(leave);
  const when = (w: string) => lastStart.get(w) ?? -Infinity;
  const left = works.filter((w) => !out.has(w));
  const oldest = (a: string, b: string) => (when(a) < when(b) ? -1 : when(a) > when(b) ? 1 : 0);
  return [...left.filter((w) => ready.includes(w)).sort(oldest), ...left.filter((w) => !ready.includes(w)).sort(oldest)];
}

/** The room as a jukebox needs it. `roomJukeboxChannel` makes one of the kit's `RoomSession`. */
export interface JukeboxChannel {
  /** This visitor's key in the room. */
  me(): string;
  /** When this visitor joined the room, in unix seconds. */
  since(): number;
  /**
   * Say a word to everyone, or to one member by key. `once`: said once only (the host's time, which a copy said again
   * later would only make wrong); otherwise as the channel says words.
   */
  send(word: string, to?: string, o?: { once?: boolean }): void;
  /** Who is in the room now, but this visitor: their key, their name as the room shows it, and whether they came after. */
  members(): { pubkey: string; name: string; joinedAfterYou?: boolean }[];
  /** Hear jukebox words, comings and goings. Returns how to stop. */
  listen(o: { heard(from: string, said: string): void; came(key: string): void; gone(key: string): void }): () => void;
}

/** The structural part of the kit's `RoomSession` a jukebox uses. */
interface RoomLike {
  readonly self: { pubkey: string };
  readonly joinedSince: number;
  readonly members: { pubkey: string; name: string; joinedAfterYou?: boolean }[];
  tellJuke(said: string, to?: string, o?: { once?: boolean }): void;
  on(event: "juke" | "member" | "leave", fn: (m: { pubkey: string }, said: string) => void): () => void;
}

/** A jukebox's channel over the kit's room (`presence.session`). */
export function roomJukeboxChannel(room: RoomLike): JukeboxChannel {
  return {
    me: () => room.self.pubkey,
    since: () => room.joinedSince,
    send: (word, to, o) => room.tellJuke(word, to, o),
    members: () => room.members,
    listen(o) {
      const offs = [room.on("juke", (m, said) => o.heard(m.pubkey, said)), room.on("member", (m) => o.came(m.pubkey)), room.on("leave", (m) => o.gone(m.pubkey))];
      return () => offs.forEach((off) => off());
    },
  };
}

export interface JukeboxBoard {
  /** What plays, or null. */
  now: { work: string; title: string } | null;
  /**
   * The next few, as the board shows them: the queue's first, then what the music chooses if nobody asks
   * (`chosen: "music"`, nobody in `askedBy`).
   */
  next: { work: string; title: string; askedBy: string[]; chosen?: "asked" | "music" }[];
  /** The whole queue, as the menu lists it. */
  queue: { work: string; title: string; askedBy: string[] }[];
  /** This visitor's own ask, if not spent. */
  mine: string | null;
}

export interface JukeboxOptions {
  /**
   * Begin this work's performers, `from` seconds into it (0, or later for someone who came in after it began). `keep`
   * is where the work is now by the room's time (the host's clock, as this member reads it: `position`), in seconds,
   * or null once it no longer plays here: forward it to the performers (`Choir.start(ctx, out, from, { keep })`) and
   * they stay in step with the room, moved back whenever this device's sound slips (a busy page, a stall) and onto
   * the host's clock once this member has read it (a work begun before the host's first answers). A world that
   * leaves it out plays by this device's audio clock alone, from where it began.
   */
  begin(work: string, from: number, keep: () => number | null): void;
  /** Stop this work's performers (one begun, or one about to be: harmless either way). */
  stop(work: string): void;
  /** Each work's title, by id; else its id. */
  titles?: Record<string, string>;
  /** The host's lines and interval, as `hostProgramme`'s. */
  lines?: Programme["lines"];
  intervalSec?: number;
  /** Every director's event, as `hostProgramme`'s `onEvent` (a world's own director). */
  onEvent?: (e: MusicEvent) => "mine" | void;
  /** For tests: the wall clock, in milliseconds. */
  now?: () => number;
}

export class Jukebox {
  readonly runner: ProgrammeRunner;
  readonly host: ProgrammeHost;
  private channel: JukeboxChannel | null = null;
  private unlisten: (() => void) | null = null;
  private readonly members = new Map<string, { since: number; ask: JukeAsk | null }>();
  /** Each member's last `now`, so a newly chosen host's word is followed at once. */
  private readonly nowOf = new Map<string, JukeWord & { t: "now" }>();
  private readonly lastStart = new Map<string, number>();
  private mine: JukeAsk | null = null;
  /** What plays, or is about to, and when it begins. */
  private current: { work: string; start: number } | null = null;
  private hostNext: string[] = [];
  private startTimer: ReturnType<typeof setTimeout> | null = null;
  private readonly timers = new Set<ReturnType<typeof setTimeout>>();
  private settledAt = 0;
  private wasLeading = false;
  private begun = false;
  private disposed = false;
  private readonly changeFns: (() => void)[] = [];
  private readonly clock: () => number;
  private readonly works: readonly string[];
  /** The host whose time this member reads (null: it hosts, or is alone), and what it has heard of it. */
  private timeOf: string | null = null;
  private timeRound = 0;
  private pongs: { trip: number; offset: number }[] = [];
  private readonly asked = new Set<number>();
  /** The host's clock less this one's, in milliseconds, by its quickest answer; null before the first. */
  private offsetMs: number | null = null;
  /** The host gave no answer in time (an older kit): its word is followed at once, by this member's own clock. */
  private unanswered = false;
  /** The first few answers are in (or the time to wait for them is up): the host's word is followed at once. */
  private settledTime = false;
  /** The host's word, held for a first answer. */
  private held: (JukeWord & { t: "now" }) | null = null;

  constructor(
    readonly programme: Programme,
    private readonly o: JukeboxOptions,
  ) {
    this.clock = o.now ?? (() => Date.now());
    this.works = programme.works;
    this.runner = new ProgrammeRunner(programme, {
      begin: (work) => this.beginNow(work),
      pick: (ready) => this.pick(ready),
    });
    this.host = hostProgramme(this.runner, {
      lines: o.lines,
      intervalSec: o.intervalSec,
      onEvent: (e) => {
        if (o.onEvent?.(e) === "mine") return "mine";
        // Only the host begins the next: everyone else waits for its word.
        if ((e.name === "music.interval" || e.name === "music.waiting") && !this.leading()) return "mine";
        if (e.name === "music.begun" || e.name === "music.ended") this.changed();
      },
    });
  }

  /** The room, or null out of one (the visitor alone is their own host). Again whenever the room changes. */
  setChannel(channel: JukeboxChannel | null): void {
    this.unlisten?.();
    this.unlisten = null;
    this.channel = channel;
    this.members.clear();
    this.nowOf.clear();
    // Another room, or none: whatever was read of a host's time is let go.
    this.timeOf = null;
    this.timeRound++;
    this.offsetMs = null;
    this.pongs = [];
    this.asked.clear();
    this.held = null;
    // In a room, listen before choosing, even with nobody connected yet: those already there may be a moment from it.
    this.settledAt = this.clock() + (channel ? JUKE.settleMs : 0);
    if (channel) {
      this.unlisten = channel.listen({
        heard: (from, said) => this.heard(from, said),
        came: (key) => this.came(key),
        gone: (key) => this.gone(key),
      });
      channel.send(this.hereWord());
    }
    if (this.settledAt > this.clock()) this.later(JUKE.settleMs, () => this.elect());
    else this.elect();
    this.changed();
  }

  /** Begin: the host chooses at once (alone) or once it has listened to the room; anyone else waits for its word. */
  begin(): void {
    this.begun = true;
    this.elect();
  }

  /** A work's parts: the share made (0 to 1), as `ProgrammeRunner.progress`. */
  progress(work: string, share: number): void {
    this.runner.progress(work, share);
    // What the host began, waiting only for its parts here: begun now, where it has got to.
    if (share >= 1 && this.current?.work === work && !this.runner.playing) this.runner.play(work);
  }

  /** The playing work has ended. */
  ended(): void {
    this.runner.ended();
  }

  /** Ask for a work to be played next, or take the ask back (null). One ask each: a new one takes the last's place. */
  ask(work: string | null): void {
    if (work !== null && !this.works.includes(work)) return;
    if ((this.mine?.work ?? null) === work) return;
    this.mine = work === null ? null : { work, at: this.clock() };
    this.channel?.send(this.hereWord());
    this.changed();
    // Alone, or the host, and nothing playing or waiting to: it begins now.
    if (this.leading() && !this.runner.playing && !this.current && this.begun) this.runner.next();
  }

  /** Be told when what plays, the queue or the host changed. Returns how to stop. */
  onChange(fn: () => void): () => void {
    this.changeFns.push(fn);
    return () => {
      const i = this.changeFns.indexOf(fn);
      if (i >= 0) this.changeFns.splice(i, 1);
    };
  }

  /** Whether this visitor chooses for the room now. */
  get hosting(): boolean {
    return this.leading();
  }

  /**
   * Where `work` is now by the room's time (the host's clock, as this member reads it), in seconds; null unless it is
   * the one playing here. For a performer kept to the room (`Choir.start(…, { keep })`): it follows each new reading.
   */
  position(work: string): number | null {
    const c = this.current;
    if (!c || c.work !== work || this.runner.playing !== work) return null;
    return (this.roomNow() - c.start) / 1000;
  }

  /**
   * The host's time as this member reads it: its clock less this one's (ms; 0 hosting or alone), the round trip of the
   * answer that says so, and whether the host has answered at all (null: nothing to read).
   */
  get time(): { offsetMs: number; tripMs: number | null; answered: boolean } | null {
    if (this.timeOf === null) return this.channel ? { offsetMs: 0, tripMs: null, answered: true } : null;
    const best = this.pongs.length ? this.pongs.reduce((a, b) => (b.trip < a.trip ? b : a)) : null;
    return { offsetMs: this.offsetMs ?? 0, tripMs: best?.trip ?? null, answered: this.offsetMs !== null };
  }

  /** What plays, what comes next, and this visitor's own ask. */
  get board(): JukeboxBoard {
    const titled = (q: JukeQueued) => ({ work: q.work, title: this.titleOf(q.work), askedBy: q.askers.map((k) => this.nameOf(k)), chosen: "asked" as const });
    const queue = this.queue().map(titled);
    // Then the music's own choices: as the host last said them (it knows what has played longer than a newcomer
    // does), less what has since been asked for; the host itself, or with no word from one, by the rule here.
    const leave = new Set(queue.map((q) => q.work));
    const playing = this.current?.work ?? this.runner.playing;
    if (playing) leave.add(playing);
    const said = this.leading() ? [] : this.hostNext.filter((w) => !leave.has(w));
    const music = said.length ? said : this.choices(leave);
    const next = [...queue, ...music.map((w) => ({ work: w, title: this.titleOf(w), askedBy: [], chosen: "music" as const }))].slice(0, JUKE.shown);
    return {
      now: this.runner.playing ? { work: this.runner.playing, title: this.titleOf(this.runner.playing) } : null,
      next,
      queue,
      mine: this.mine && this.mine.at > (this.lastStart.get(this.mine.work) ?? -Infinity) ? this.mine.work : null,
    };
  }

  titleOf(work: string): string {
    return this.o.titles?.[work] ?? work;
  }

  dispose(): void {
    this.disposed = true;
    this.timeRound++;
    this.unlisten?.();
    if (this.startTimer) clearTimeout(this.startTimer);
    for (const t of this.timers) clearTimeout(t);
    this.host.dispose();
  }

  // ---

  private me(): string {
    return this.channel?.me() ?? "";
  }

  private mySince(): number {
    return this.channel?.since() ?? 0;
  }

  private hereWord(): string {
    return jukeHere(this.mySince(), this.mine);
  }

  private nameOf(key: string): string {
    if (key === this.me()) return "you";
    const name = this.channel?.members().find((m) => m.pubkey === key)?.name ?? "someone";
    return name.length > 24 ? `${name.slice(0, 23)}…` : name;
  }

  private queue(): JukeQueued[] {
    const asks = [...this.members].map(([key, m]) => ({ key, ask: m.ask }));
    asks.push({ key: this.me(), ask: this.mine });
    return jukeboxQueue(asks, this.lastStart, this.works);
  }

  /** What the music would choose next, by the rule, leaving out `leave`. */
  private choices(leave: Iterable<string>): string[] {
    return jukeboxChoices(this.works, this.lastStart, leave, this.works.filter((w) => this.runner.isReady(w)));
  }

  /** The host's next few, for its word: the queue, then the music's own choices after `work`. */
  private nextWords(work: string): string[] {
    const asked = this.queue().map((q) => q.work);
    return [...asked, ...this.choices([...asked, work])];
  }

  private electedHost(): string {
    const all = [...this.members].map(([key, m]) => ({ key, since: m.since }));
    all.push({ key: this.me(), since: this.mySince() });
    return jukeboxHost(all) ?? this.me();
  }

  /** Now by the room's time: the host's clock, as this member reads it. */
  private roomNow(): number {
    return this.clock() + (this.timeOf !== null && this.offsetMs !== null ? this.offsetMs : 0);
  }

  /**
   * The host whose time to read: on choosing another, everything heard of the last is let go, and its time is asked a
   * few times and then every `pingEveryMs`, each to it alone and said once.
   */
  private watchTime(): void {
    const host = this.channel && !this.leading() && this.electedHost() !== this.me() ? this.electedHost() : null;
    if (host === this.timeOf) return;
    this.timeOf = host;
    this.pongs = [];
    this.asked.clear();
    this.offsetMs = null;
    this.unanswered = false;
    this.settledTime = false;
    const round = ++this.timeRound;
    if (host === null) {
      this.release();
      return;
    }
    const ask = () => {
      if (round !== this.timeRound) return;
      const t = Math.floor(this.clock());
      this.asked.add(t);
      if (this.asked.size > JUKE.pongsKept * 2) this.asked.delete(this.asked.values().next().value!);
      this.channel?.send(jukePing(t), host, { once: true });
    };
    for (let i = 0; i < JUKE.pings; i++) this.later(i * JUKE.pingApartMs, ask);
    const every = () => {
      if (round !== this.timeRound) return;
      ask();
      this.later(JUKE.pingEveryMs, every);
    };
    this.later(JUKE.pingEveryMs, every);
    this.later(JUKE.holdForTimeMs, () => {
      if (round !== this.timeRound) return;
      // Not all answered in time: with some, by the quickest; with none, an older kit's host, by this member's own clock.
      if (this.offsetMs === null) this.unanswered = true;
      this.settledTime = true;
      this.release();
    });
  }

  /** The host's word: followed now, or held for a first reading of its time (`holdForTimeMs` at most). */
  private followSoon(w: JukeWord & { t: "now" }): void {
    if (this.timeOf !== null && !this.settledTime) {
      this.held = w;
      return;
    }
    this.held = null;
    this.follow(w);
  }

  /** A held word followed, if it is still the host's last. */
  private release(): void {
    const w = this.held;
    this.held = null;
    if (w && !this.leading() && this.nowOf.get(this.electedHost()) === w) this.follow(w);
  }

  private leading(): boolean {
    if (!this.channel) return true;
    return this.electedHost() === this.me() && this.clock() >= this.settledAt;
  }

  /** Who hosts now: a newly chosen host follows on; anyone else follows the host's last word. */
  private elect(): void {
    if (this.disposed) return;
    const lead = this.leading();
    const became = lead && !this.wasLeading;
    this.wasLeading = lead;
    this.watchTime();
    if (!lead) {
      const word = this.nowOf.get(this.electedHost());
      if (word) this.followSoon(word);
    } else if (this.begun && !this.runner.playing && (!this.current || became)) {
      // Nothing playing, or the last host left before what they chose began here: choose now.
      if (this.current && !this.runner.playing) this.current = null;
      this.runner.next();
    } else if (became && this.current && this.runner.playing === this.current.work) {
      // Host now, with a work playing: what plays, to everyone, as at a work's start (those following it already hear
      // the same word, and nothing changes for them). A newcomer who came as the last host went heard its word too late,
      // or held it for a time reading that host never gave, and was silent until the next work (2026-12-16).
      const c = this.current;
      this.channel?.send(jukeNow(c.work, c.start, this.nextWords(c.work)));
    }
    this.changed();
  }

  private heard(from: string, said: string): void {
    const w = readJukeWord(said);
    if (!w || this.disposed) return;
    if (w.t === "ping") {
      // Asked the time: this member's own clock, to the asker alone (only the one they count as host is asked).
      this.channel?.send(jukePong(w.sent, this.clock()), from, { once: true });
      return;
    }
    if (w.t === "pong") {
      // The host's answer to one of this member's own asks: half the round trip each way.
      if (from !== this.timeOf || !this.asked.delete(w.sent)) return;
      const now = this.clock();
      const trip = now - w.sent;
      if (trip < 0 || trip > JUKE.longestTripMs) return;
      this.pongs.push({ trip, offset: w.host + trip / 2 - now });
      if (this.pongs.length > JUKE.pongsKept) this.pongs.shift();
      this.offsetMs = this.pongs.reduce((a, b) => (b.trip < a.trip ? b : a)).offset;
      if (!this.settledTime && this.pongs.length >= JUKE.pings) {
        this.settledTime = true;
        this.release();
      }
      return;
    }
    if (w.t === "here") {
      // Their joining time as they say it, but never before this visitor's where the room says they came after.
      const after = this.channel?.members().find((m) => m.pubkey === from)?.joinedAfterYou;
      const since = after && w.since <= this.mySince() ? this.mySince() + 1 : w.since;
      this.members.set(from, { since, ask: w.ask });
      this.elect();
      return;
    }
    this.nowOf.set(from, w);
    if (!this.members.has(from)) return; // their own here word comes with it; followed then
    if (from === this.electedHost() && from !== this.me()) this.followSoon(w);
  }

  private came(key: string): void {
    // A newcomer: this visitor's ask to them alone, a moment apart from everyone else's; and from the host, what plays.
    // The host's comes at once: the newcomer counts it as host from its first word, and asks its time alone. A moment
    // apart, in whatever order, a newcomer counted each earlier member it heard as host in turn and asked each one's
    // time (six joining together asked 19 to 38 times where 18 were enough, the 0.167.0 gate, 2026-12-16).
    this.later(this.leading() ? 0 : Math.random() * 600, () => this.channel?.send(this.hereWord(), key));
    // Only while it plays or is about to: between works they hear the next at its start, with everyone.
    const c = this.current;
    if (this.leading() && c && (this.runner.playing === c.work || c.start > this.roomNow())) this.channel?.send(jukeNow(c.work, c.start, this.nextWords(c.work)), key);
  }

  private gone(key: string): void {
    this.members.delete(key);
    this.nowOf.delete(key);
    this.elect();
  }

  /** The host chose `work` to begin at `start`: every ask for it from before is spent. */
  private spend(work: string, start: number): void {
    this.lastStart.set(work, Math.max(this.lastStart.get(work) ?? -Infinity, start));
  }

  /** The host's pick, at the interval or when something is asked for while nothing plays. */
  private pick(ready: readonly string[]): string | null {
    if (!this.leading()) return null;
    const work = jukeboxPick(this.queue(), ready, this.lastStart, this.works);
    if (!work) return null;
    const alone = !this.channel || !this.channel.members().length;
    const start = this.clock() + (alone ? 0 : JUKE.leadMs);
    this.spend(work, start);
    this.current = { work, start };
    this.hostNext = [];
    this.channel?.send(jukeNow(work, start, this.nextWords(work)));
    return work;
  }

  /** The host's word: begin that work at its start, or join it where it has got to; stop anything else first. */
  private follow(w: JukeWord & { t: "now" }): void {
    this.spend(w.work, w.start);
    this.hostNext = w.next;
    if (this.current && this.current.work === w.work && this.current.start === w.start) return this.changed();
    if (this.startTimer) clearTimeout(this.startTimer);
    this.startTimer = null;
    const was = this.runner.playing;
    if (was) {
      this.o.stop(was);
      this.runner.ended();
    }
    this.current = { work: w.work, start: w.start };
    if (this.runner.isReady(w.work)) this.runner.play(w.work);
    this.changed();
  }

  /** The runner began a work: the performers begin at its start, or now, as far into it as it has got. */
  private beginNow(work: string): void {
    const start = this.current?.work === work ? this.current.start : this.roomNow();
    const wait = start - this.roomNow();
    const keep = () => this.position(work);
    if (wait > 0) {
      this.startTimer = setTimeout(() => {
        this.startTimer = null;
        // A timer comes when the page is free, not on the moment (a busy phone's can be tens of milliseconds late):
        // the work begins where it has got to by now, so it is heard with everyone's, not that much behind.
        if (!this.disposed && this.runner.playing === work) this.o.begin(work, Math.max(0, this.roomNow() - start) / 1000, keep);
      }, wait);
    } else this.o.begin(work, Math.max(0, -wait) / 1000, keep);
  }

  private later(ms: number, fn: () => void): void {
    const t = setTimeout(() => {
      this.timers.delete(t);
      if (!this.disposed) fn();
    }, ms);
    this.timers.add(t);
  }

  private changed(): void {
    for (const fn of [...this.changeFns]) {
      try {
        fn();
      } catch (err) {
        console.error("nswp-sdk jukebox listener failed", err);
      }
    }
  }
}

/** The menu's own part: what a world gives `jukeboxMenu` (the kit's controls do). */
export interface JukeboxControls {
  add(...actions: UiAction[]): void;
  addSection(section: UiSection): void;
}

/** The most queue lines the menu lists: a lobby's eight, and room to spare for an open room's own size. */
const MENU_LINES = 16;

/**
 * The jukebox's tab, "Ask for the next piece": what plays, the whole queue and who asked, and a row for each work
 * (pressed, it is this visitor's ask; pressed again, taken back). Works anywhere in the world, near the music or not.
 */
export function jukeboxMenu(juke: Jukebox, controls: JukeboxControls, o: { section?: string } = {}): void {
  const section = o.section ?? "jukebox";
  controls.addSection({ id: section, label: "Ask for the next piece", icon: "music", note: "Anyone here may ask for one piece at a time. With nobody asking, the music chooses for itself." });
  const b = () => juke.board;
  controls.add({ id: `${section}-now`, section, kind: "line", icon: "music", label: () => (b().now ? `Playing now: ${b().now!.title}` : "Nothing is playing just now."), act: () => {} });
  for (let i = 0; i < MENU_LINES; i++) {
    controls.add({
      id: `${section}-q${i}`,
      section,
      kind: "line",
      icon: "list",
      hidden: () => !b().queue[i],
      label: () => {
        const q = b().queue[i];
        return q ? `${i + 1}. ${q.title}, asked by ${q.askedBy.join(", ")}` : "";
      },
      act: () => {},
    });
  }
  for (const work of juke.programme.works) {
    controls.add({
      id: `${section}-ask-${work}`,
      section,
      icon: "play",
      on: () => b().mine === work,
      label: () => (b().mine === work ? `Your ask: ${juke.titleOf(work)}. Press to take it back` : `Ask for ${juke.titleOf(work)}`),
      act: () => juke.ask(b().mine === work ? null : work),
    });
  }
}

/**
 * How big the board's smallest words are to be: as a menu row's words read on a desk's screen (13 px of its 720 px
 * tall view, the kit's 70° view), seen from `readFrom` metres. A phone held upright shows them a little larger (its
 * view is taller); held on its side, about half that (its view is 390 px tall): a world that wants them read there
 * sets `readFrom` twice as far.
 */
export const BOARD_READS = { px: 13, tall: 720, fov: 70 } as const;

/** The height of the board's smallest words, in metres, to read from `readFrom` metres as a menu row does. */
export function boardLetterHeight(readFrom: number): number {
  return (readFrom * 2 * Math.tan(((BOARD_READS.fov / 2) * Math.PI) / 180) * BOARD_READS.px) / BOARD_READS.tall;
}

/** How tall words of `em` metres look, in pixels, from `distance` metres, on a view `tall` pixels high at `fov`°. */
export function pixelsAt(em: number, distance: number, tall: number, fov = BOARD_READS.fov): number {
  return (em / (2 * distance * Math.tan(((fov / 2) * Math.PI) / 180))) * tall;
}

/** One line of the board as laid out: its words, their size and where it sits, both in the smallest words' height. */
export interface BoardLine {
  text: string;
  size: number;
  y: number;
  kind: "heading" | "title" | "next" | "asked" | "quiet";
  indent: number;
}

const LINE = 1.2;

/**
 * Words to lines no wider than `width` at `size`, at most `most` lines, broken only between words. Where they won't
 * go, smaller, down to `least`; and only then, the last line ends at a word with "…": never a word cut.
 */
export function fitWords(text: string, width: number, measure: (t: string, size: number) => number, o: { size: number; least: number; most: number }): { lines: string[]; size: number } {
  const words = text.split(/\s+/).filter(Boolean);
  const wrap = (size: number): string[] | null => {
    const lines: string[] = [];
    let line = "";
    for (const w of words) {
      const next = line ? `${line} ${w}` : w;
      if (measure(next, size) <= width) line = next;
      else {
        if (!line || measure(w, size) > width) return null;
        lines.push(line);
        line = w;
      }
    }
    if (line) lines.push(line);
    return lines.length <= o.most ? lines : null;
  };
  for (let size = o.size; size >= o.least - 1e-9; size -= 0.05) {
    const lines = wrap(size);
    if (lines) return { lines, size };
  }
  // Still too long at the least size: as many whole words as fit, then "…".
  const lines: string[] = [];
  let line = "";
  for (const w of words) {
    const next = line ? `${line} ${w}` : w;
    if (measure(lines.length === o.most - 1 ? `${next} …` : next, o.least) <= width) line = next;
    else if (lines.length < o.most - 1 && line) {
      lines.push(line);
      line = w;
    } else break;
  }
  lines.push(line ? `${line} …` : "…");
  return { lines, size: o.least };
}

/**
 * The board's lines: "Playing now" and its title (up to two lines, smaller before it is ever cut), "Next" and the next
 * `next` (each up to two lines, with who asked, or that it is the music's own choice), and how many more asks. Sizes in
 * the smallest words' height: nothing smaller than 1. `width` the board's, less its margins. Also how tall these lines
 * are, margins and all (`height`), and the most it can ever need (`tallest`).
 */
export function boardLayout(board: JukeboxBoard, width: number, measure: (t: string, size: number) => number, next: number = JUKE.shown): { lines: BoardLine[]; height: number; tallest: number } {
  const lines: BoardLine[] = [];
  let y = 1;
  const put = (text: string, size: number, kind: BoardLine["kind"], indent = 0) => {
    y += size * LINE;
    lines.push({ text, size, y: y - size * 0.25, kind, indent });
  };
  put("Playing now", 1, "heading");
  const now = fitWords(board.now?.title ?? "In a moment", width, measure, { size: 1.7, least: 1, most: 2 });
  for (const l of now.lines) put(l, now.size, "title");
  y += 0.5;
  put("Next", 1, "heading");
  if (!board.next.length) put("Nobody has asked: the music chooses.", 1, "quiet");
  // Only the asks are counted as more: the music's choices beyond these are what it would play after.
  const asked = board.next.slice(0, next).filter((q) => q.chosen !== "music").length;
  board.next.slice(0, next).forEach((q, i) => {
    const t = fitWords(`${i + 1}. ${q.title}`, width, measure, { size: 1.3, least: 1, most: 2 });
    for (const l of t.lines) put(l, t.size, "next");
    if (q.askedBy.length) {
      const a = fitWords(`asked by ${q.askedBy.join(", ")}`, width - 1, measure, { size: 1, least: 1, most: 1 });
      put(a.lines[0]!, 1, "asked", 1);
    } else if (q.chosen === "music") put("the music's own choice", 1, "quiet", 1);
    y += 0.25;
  });
  const more = board.queue.length - asked;
  if (more > 0) for (const l of fitWords(`and ${more} more: "Ask for the next piece" in the menu`, width, measure, { size: 1, least: 1, most: 2 }).lines) put(l, 1, "quiet");
  // The most it can ever need: two lines of title, and each of the next with two lines and who asked.
  const tallest = 1 + 1 * LINE + 2 * 1.7 * LINE + 0.5 + 1 * LINE + next * (2 * 1.3 * LINE + LINE + 0.25) + 2 * LINE + 1;
  return { lines, height: y + 1, tallest };
}

/**
 * The board by the stage: what plays and the next few, with who asked or that the music chose it, redrawn as they
 * change. `readFrom`: how far off it is to be read from, in metres; its smallest words are then as a menu row's read on
 * a desk (`BOARD_READS`), and it is as wide as 24 of them unless `width` says. Without it, `width` metres wide (2.4 if
 * not said). Its size is `userData.size` (width, height, and the smallest words' height), all in metres: `height` is
 * the most it can ever show, its plane that size and its middle the middle of that, never changed once made, so a
 * world places its foot by it, once. It is drawn only as tall as what it shows now, from its foot up, and grows upward
 * as lines come (`userData.shown`, its height now): above its last line nothing is drawn, and nothing is there to
 * press. Where there is no page (a test), a blank panel of the most it can show.
 */
export function jukeboxBoard(juke: Jukebox, o: { width?: number; readFrom?: number; next?: number } = {}): THREE.Mesh {
  const em = o.readFrom ? boardLetterHeight(o.readFrom) : (o.width ?? 2.4) / 24;
  const width = o.width ?? 24 * em;
  const widthEm = width / em;
  const next = o.next ?? JUKE.shown;
  const heightEm = boardLayout({ now: null, next: [], queue: [], mine: null }, widthEm - 2, () => 0, next).tallest;
  const height = heightEm * em;
  const geometry = new THREE.PlaneGeometry(width, height);
  const size = { width, height, letters: em };
  if (typeof document === "undefined") {
    const blank = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({ color: 0x1b1a22 }));
    blank.userData.size = size;
    return blank;
  }
  // As many pixels to a smallest word's height as reads crisply close to, within what a graphics card takes.
  const perEm = Math.max(16, Math.min(48, Math.floor(4096 / Math.max(widthEm, heightEm))));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(widthEm * perEm);
  canvas.height = Math.round(heightEm * perEm);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  // Its plane is the most it can show, made once: a world places it by that, once. Above its last line the canvas is
  // left clear and cut out (`alphaTest`), not blended: drawn with the solid things, never sorted against a window
  // behind it, so it can't flicker; and nothing there to press.
  const mesh = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({ map: texture, toneMapped: false, alphaTest: 0.5 }));
  mesh.name = "jukebox-board";
  mesh.userData.size = size;
  // A ray finds the board only where it is drawn: its foot up to its last line.
  const raycast = mesh.raycast.bind(mesh);
  mesh.raycast = (caster, hits) => {
    const mine: THREE.Intersection[] = [];
    raycast(caster, mine);
    for (const h of mine) if (!h.uv || h.uv.y * height <= (mesh.userData.shown ?? height)) hits.push(h);
  };
  const g = canvas.getContext("2d")!;
  const font = (kind: BoardLine["kind"], size: number) => `${kind === "heading" || kind === "title" ? 600 : 400} ${size * perEm}px ${kind === "title" || kind === "next" ? "Georgia, serif" : "system-ui, sans-serif"}`;
  const measureAs = (kind: BoardLine["kind"]) => (t: string, size: number) => {
    g.font = font(kind, size);
    return g.measureText(t).width / perEm;
  };
  const colour = { heading: "#c9b98a", title: "#ffffff", next: "#ffffff", asked: "#b8b4c4", quiet: "#b8b4c4" } as const;
  const draw = () => {
    // Laid out with the serif's own widths for titles, the plain face's for the rest.
    const serif = measureAs("title");
    const plain = measureAs("asked");
    const { lines, height: used } = boardLayout(juke.board, widthEm - 2, (t, s) => (/^(Playing now|Next|asked by|the music|and \d|Nobody|"Ask|in the menu)/.test(t) ? plain(t, s) : serif(t, s)), next);
    // Its lines at the canvas's foot, as the panel is drawn from its foot.
    const top = Math.max(0, heightEm - used);
    g.clearRect(0, 0, canvas.width, canvas.height);
    g.fillStyle = "#1b1a22";
    g.fillRect(0, top * perEm, canvas.width, canvas.height);
    for (const l of lines) {
      g.font = font(l.kind, l.size);
      g.fillStyle = colour[l.kind];
      g.fillText(l.text, (1 + l.indent) * perEm, (top + l.y) * perEm);
    }
    mesh.userData.shown = Math.min(heightEm, used) * em;
    texture.needsUpdate = true;
  };
  draw();
  const off = juke.onChange(draw);
  mesh.userData.dispose = () => {
    off();
    texture.dispose();
    geometry.dispose();
    (mesh.material as THREE.Material).dispose();
  };
  return mesh;
}
