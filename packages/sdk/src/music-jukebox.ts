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
 * - **What travels** is the room's own channel, two words (protocol/06-rooms.md): `juke:here:` (each member's joining
 *   time and their ask, said to all when it changes and to each newcomer) and `juke:now:` (the host's: what plays,
 *   its start, and the next few, one message to all at each start and to each newcomer). Someone blocked is never
 *   heard, so neither are their asks.
 *
 *   const juke = new Jukebox(programme, { begin: (w, from) => choirs.get(w)!.start(ctx, dest, from), stop: (w) => choirs.get(w)!.stop() });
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
  /** How many of the queue the board shows; the menu lists them all. */
  shown: 3,
  /** The longest word the room carries. */
  longest: 200,
} as const;

const WORK = /^[a-z0-9-]{3,120}$/;
const SECONDS = /^\d{1,12}$/;
const MS = /^\d{1,15}$/;

export interface JukeAsk {
  work: string;
  /** When it was asked, by the asker's wall clock, in milliseconds. */
  at: number;
}

export type JukeWord = { t: "here"; since: number; ask: JukeAsk | null } | { t: "now"; work: string; start: number; next: string[] };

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

/** The room as a jukebox needs it. `roomJukeboxChannel` makes one of the kit's `RoomSession`. */
export interface JukeboxChannel {
  /** This visitor's key in the room. */
  me(): string;
  /** When this visitor joined the room, in unix seconds. */
  since(): number;
  /** Say a word to everyone, or to one member by key. */
  send(word: string, to?: string): void;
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
  tellJuke(said: string, to?: string): void;
  on(event: "juke" | "member" | "leave", fn: (m: { pubkey: string }, said: string) => void): () => void;
}

/** A jukebox's channel over the kit's room (`presence.session`). */
export function roomJukeboxChannel(room: RoomLike): JukeboxChannel {
  return {
    me: () => room.self.pubkey,
    since: () => room.joinedSince,
    send: (word, to) => room.tellJuke(word, to),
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
  /** The next few, as the board shows them. */
  next: { work: string; title: string; askedBy: string[] }[];
  /** The whole queue, as the menu lists it. */
  queue: { work: string; title: string; askedBy: string[] }[];
  /** This visitor's own ask, if not spent. */
  mine: string | null;
}

export interface JukeboxOptions {
  /** Begin this work's performers, `from` seconds into it (0, or later for someone who came in after it began). */
  begin(work: string, from: number): void;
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

  /** What plays, what comes next, and this visitor's own ask. */
  get board(): JukeboxBoard {
    const titled = (q: JukeQueued) => ({ work: q.work, title: this.titleOf(q.work), askedBy: q.askers.map((k) => this.nameOf(k)) });
    const queue = this.queue().map(titled);
    // A newcomer who has yet to hear everyone's asks shows the host's own word on what comes next.
    const next = queue.length || !this.hostNext.length ? queue.slice(0, JUKE.shown) : this.hostNext.slice(0, JUKE.shown).map((w) => ({ work: w, title: this.titleOf(w), askedBy: [] }));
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

  private electedHost(): string {
    const all = [...this.members].map(([key, m]) => ({ key, since: m.since }));
    all.push({ key: this.me(), since: this.mySince() });
    return jukeboxHost(all) ?? this.me();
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
    if (!lead) {
      const word = this.nowOf.get(this.electedHost());
      if (word) this.follow(word);
    } else if (this.begun && !this.runner.playing && (!this.current || became)) {
      // Nothing playing, or the last host left before what they chose began here: choose now.
      if (this.current && !this.runner.playing) this.current = null;
      this.runner.next();
    }
    this.changed();
  }

  private heard(from: string, said: string): void {
    const w = readJukeWord(said);
    if (!w || this.disposed) return;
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
    if (from === this.electedHost() && from !== this.me()) this.follow(w);
  }

  private came(key: string): void {
    // A newcomer: this visitor's ask to them alone, a moment apart from everyone else's; and from the host, what plays.
    this.later(Math.random() * 600, () => this.channel?.send(this.hereWord(), key));
    // Only while it plays or is about to: between works they hear the next at its start, with everyone.
    const c = this.current;
    if (this.leading() && c && (this.runner.playing === c.work || c.start > this.clock())) this.channel?.send(jukeNow(c.work, c.start, this.queue().map((q) => q.work)), key);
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
    this.channel?.send(jukeNow(work, start, this.queue().map((q) => q.work)));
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
    const start = this.current?.work === work ? this.current.start : this.clock();
    const wait = start - this.clock();
    if (wait > 0) {
      this.startTimer = setTimeout(() => {
        this.startTimer = null;
        if (!this.disposed && this.runner.playing === work) this.o.begin(work, 0);
      }, wait);
    } else this.o.begin(work, Math.max(0, -wait) / 1000);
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
 * The board by the stage: what plays and the next few, with who asked, drawn on a panel `width` metres wide that
 * redraws itself as they change. Where there is no page (a test), a blank panel.
 */
export function jukeboxBoard(juke: Jukebox, o: { width?: number } = {}): THREE.Mesh {
  const width = o.width ?? 2.4;
  const W = 1024;
  const H = 576;
  const geometry = new THREE.PlaneGeometry(width, (width * H) / W);
  if (typeof document === "undefined") return new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({ color: 0x1b1a22 }));
  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  const mesh = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({ map: texture, toneMapped: false }));
  mesh.name = "jukebox-board";
  const g = canvas.getContext("2d")!;
  const fit = (text: string, max: number) => {
    let t = text;
    while (t.length > 1 && g.measureText(t).width > max) t = `${t.slice(0, -2)}…`;
    return t;
  };
  const draw = () => {
    const board = juke.board;
    g.fillStyle = "#1b1a22";
    g.fillRect(0, 0, W, H);
    g.fillStyle = "#c9b98a";
    g.font = "600 34px system-ui, sans-serif";
    g.fillText("Playing now", 48, 70);
    g.fillStyle = "#ffffff";
    g.font = "600 52px Georgia, serif";
    g.fillText(fit(board.now?.title ?? "In a moment", W - 96), 48, 140);
    g.fillStyle = "#c9b98a";
    g.font = "600 34px system-ui, sans-serif";
    g.fillText("Next", 48, 230);
    g.font = "40px Georgia, serif";
    if (!board.next.length) {
      g.fillStyle = "#a8a4b4";
      g.fillText("Nobody has asked: the music chooses.", 48, 290);
    }
    board.next.forEach((q, i) => {
      const y = 290 + i * 86;
      g.fillStyle = "#ffffff";
      g.font = "40px Georgia, serif";
      g.fillText(fit(`${i + 1}. ${q.title}`, W - 96), 48, y);
      if (q.askedBy.length) {
        g.fillStyle = "#a8a4b4";
        g.font = "28px system-ui, sans-serif";
        g.fillText(fit(`asked by ${q.askedBy.join(", ")}`, W - 140), 92, y + 36);
      }
    });
    const more = board.queue.length - board.next.length;
    if (more > 0) {
      g.fillStyle = "#a8a4b4";
      g.font = "28px system-ui, sans-serif";
      g.fillText(`and ${more} more: "Ask for the next piece" in the menu`, 48, H - 30);
    }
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
