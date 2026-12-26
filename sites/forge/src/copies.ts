import { BITRELAY, cleanRelayUrl, getTagValue, isHex64, SAVE_KIND, verifyEvent, type NostrEvent, type publishEvent, type queryRelays } from "@nswp/core";
import { validId, type Entry } from "./library.js";
import { keptName, type Older } from "./older.js";

/** One record of a saved version: its id, and the address it stands at. */
export type Piece = [event: string, address: string];
/** A saved version, those of its records that aren't known to be in two places, since when that is known (ms), and whether an older save (1) is only being looked after. */
export type Thin = [world: string, root: string, pieces: Piece[], since: number, old: 0 | 1];

/** Relays run by the same people go together: both name one operator on their information pages (25 December 2026). */
const TOGETHER: Record<string, string> = { "wss://nostr.mom": "wss://nos.lol" };
const keeper = (url: string) => { const clean = cleanRelayUrl(url); return TOGETHER[clean] ?? clean; };
/** Kept well enough: BitRelay has it, or two who don't belong together. */
export const inTwoPlaces = (relays: Iterable<string>) => { const by = new Set([...relays].map(keeper)); return by.has(BITRELAY) || by.size > 1; };

const MOST = 40, PIECES = 64;
/** The versions still to be copied, newest first, on this device. One that can't note them loses only the second copy's certainty. */
export class Copies {
  constructor(private store: Pick<Storage, "getItem" | "setItem" | "removeItem">, private key: string) {}
  all(): Thin[] {
    try {
      const all: unknown = JSON.parse(this.store.getItem(this.key) ?? "[]");
      return Array.isArray(all) ? all.flatMap((t) => {
        if (!Array.isArray(t) || !validId(t[0]) || !isHex64(t[1]) || !Array.isArray(t[2])) return [];
        const pieces = t[2].filter((p): p is Piece => Array.isArray(p) && p.length === 2 && p.every(isHex64)).slice(0, PIECES);
        return pieces.length ? [[t[0], t[1], pieces, Number.isSafeInteger(t[3]) ? t[3] : Date.now(), t[4] === 1 ? 1 : 0] as Thin] : [];
      }).slice(0, MOST) : [];
    } catch {
      return [];
    }
  }
  /** A new save goes in front, an `old` one behind all others. */
  put(world: string, root: string, pieces: Piece[], old = false) {
    const all = this.all(), rest = all.filter((t) => t[0] !== world || t[1] !== root), had = all.find((t) => t[0] === world && t[1] === root);
    if (!pieces.length && !had) return;
    // A different signed record under the same root starts its own wait.
    const since = had && pieces.every(([id]) => had[2].some(([e]) => e === id)) ? had[3] : Date.now();
    const it: Thin[] = pieces.length ? [[world, root, pieces, since, old ? 1 : 0]] : [];
    // Full of others: the last older save steps out. It is looked at again another time.
    if (old && rest.length >= MOST) {
      const last = rest.map((t) => t[4]).lastIndexOf(1);
      // A new save's note never makes way for an old one.
      if (last < 0) return;
      rest.splice(last, 1);
    }
    this.write(old ? [...rest, ...it] : [...it, ...rest]);
  }
  /** Only versions that are still in the library are looked after. */
  only(there: (world: string, root: string) => boolean) {
    const all = this.all(), rest = all.filter(([world, root]) => there(world, root));
    if (rest.length < all.length) this.write(rest);
  }
  /** This record needs nothing more. */
  done(event: string) {
    this.write(this.all().map(([world, root, pieces, ...how]) => [world, root, pieces.filter(([e]) => e !== event), ...how] as Thin).filter((t) => t[2].length));
  }
  private write(all: Thin[]) {
    try {
      if (all.length) this.store.setItem(this.key, JSON.stringify(all.slice(0, MOST)));
      else this.store.removeItem(this.key);
    } catch {
      /* Full or closed storage. */
    }
  }
}

const DAY = 86_400_000;
/** "Too fast", in a relay's words: that passes. Anything else it refuses with is a clear no. */
const passes = (said: string) => /rate|slow|too (many|fast|much|often)|later|try again/i.test(said);
/** About this one record, not about whose it is: too large, not well made. The next one may still go. */
const thisOne = (said: string) => /^(invalid|error|duplicate|mute)\b|\b(large|big|size|bytes)\b/i.test(said);
/** What relays refused with, in their own words, on this device: nobody has to guess the next time. A clear no isn't asked again for a day. */
export class Refusals {
  constructor(private store: Pick<Storage, "getItem" | "setItem">, private key: string) {}
  all(): [relay: string, event: string, at: number, said: string][] {
    try {
      const all: unknown = JSON.parse(this.store.getItem(this.key) ?? "[]");
      return Array.isArray(all) ? all.filter((r) => Array.isArray(r) && [0, 1, 3].every((n) => typeof r[n] === "string") && Number.isSafeInteger(r[2])).slice(0, 80) : [];
    } catch {
      return [];
    }
  }
  /** Whether it was a clear no. An answer that never came is none. */
  add(relay: string, event: string, said: string): boolean {
    if (!/^rejected: /i.test(said)) return false;
    const short = event.slice(0, 16), rest = this.all().filter((r) => r[0] !== relay || r[1] !== short);
    try {
      this.store.setItem(this.key, JSON.stringify([[relay, short, Date.now(), said.slice(10, 170)], ...rest].slice(0, 80)));
    } catch {
      /* Then it is asked once more. */
    }
    return !passes(said);
  }
  /** Refused today: this record, or three different ones for no reason of their own, which says it of the relay. */
  closed(relay: string, event: string) {
    const today = this.all().filter((r) => r[0] === relay && !passes(r[3]) && r[2] > Date.now() - DAY);
    return today.filter((r) => !thisOne(r[3])).length > 2 || today.some((r) => r[1] === event.slice(0, 16));
  }
}

/** Which older versions were seen in two places, so that nobody looks again: this device's note. */
export class Looked {
  constructor(private store: Pick<Storage, "getItem" | "setItem">, private key: string, private width = 16) {}
  private all(): string[] {
    try {
      const all: unknown = JSON.parse(this.store.getItem(this.key) ?? "[]");
      return Array.isArray(all) ? all.filter((e) => typeof e === "string" && e.length === this.width).slice(0, 600) : [];
    } catch {
      return [];
    }
  }
  has(event: string) { return this.all().includes(event.slice(0, this.width)); }
  add(event: string) {
    try {
      this.store.setItem(this.key, JSON.stringify([...new Set([event.slice(0, this.width), ...this.all()])].slice(0, 600)));
    } catch {
      /* Looked at again another time. */
    }
  }
}
/** Versions in the account in the order they are looked at: the newest of each world, those kept by name, then the rest (unless `all` is false). */
export function toLookAt(rows: Entry[], older?: Older, all = true): Entry[] {
  const seen = new Set<string>(), first: Entry[] = [], named: Entry[] = [], rest: Entry[] = [];
  for (const r of rows.filter((r) => r.event && r.address).sort((a, b) => b.date - a.date)) (!seen.has(r.world) ? first : keptName(older, r.event) ? named : rest).push((seen.add(r.world), r));
  return [...first, ...named, ...(all ? rest : [])];
}

/** So long nothing is sent to a relay that refused, and one that didn't answer isn't asked (ms). */
export const RESTS = { refused: 600_000, silent: 300_000 };
/** Relays left alone for now: until when nothing is sent there, and until when nothing is asked. */
export class Rests { readonly send = new Map<string, number>(); readonly ask = new Map<string, number>(); clear() { this.send.clear(); this.ask.clear(); } }
/**
 * Looks which relays have this record, and gives it to those that don't until it is in two places. It is signed already, so
 * nobody is asked anything. `whole`: a look showed it there. `sent`: a relay says it took it, which counts once a look shows it. `gone`: a
 * newer record stands at its address, so nobody needs this one. BitRelay is asked, but never sent to: what it takes, and what
 * was removed there on purpose, is decided elsewhere. `still`: asked right before anything goes, whether the version is still in
 * the library; `unlisted`: it isn't, so nothing went. Another device may have deleted it meanwhile.
 */
export async function copy([event, address]: Piece, o: { owner: string; since?: number; relays: string[]; query: typeof queryRelays; publish: typeof publishEvent; rest: Rests; no?: Refusals; still?: () => Promise<boolean>; heard?: (relay: string, said: string) => void }): Promise<"whole" | "gone" | "sent" | "unlisted" | "later"> {
  const { no } = o, has: string[] = [], lacks: string[] = [], now = Date.now(), awake = o.relays.filter((r) => (o.rest.ask.get(r) ?? 0) <= now);
  const checked = new Map<string, NostrEvent>();
  await Promise.all(awake.map(async (r) => {
    const got = await o.query([r], { kinds: [SAVE_KIND], authors: [o.owner], "#d": [address], limit: 2 }, 6000).catch(() => null);
    const here = (got?.events ?? []).filter((e) => {
      if (e.pubkey !== o.owner || e.kind !== SAVE_KIND || getTagValue(e, "d") !== address) return false;
      const same = checked.get(e.id);
      if (same) return same.sig === e.sig && same.content === e.content;
      return verifyEvent(e) && !!checked.set(e.id, e);
    });
    if (here.some((e) => e.id === event)) has.push(r);
    else if (got?.relays[r] === "eose") lacks.push(r);
    else o.rest.ask.set(r, Date.now() + RESTS.silent);
  }));
  const top = checked.get(event);
  if (!top) {
    // With only a replacement to compare, use the time the signed record was queued (milliseconds).
    const since = o.since;
    if (since !== undefined && Number.isSafeInteger(since) && since > 0 && since < now) {
      for (const e of checked.values()) if (e.created_at * 1000 > since && e.created_at * 1000 <= now) return "gone";
    }
    return "later";
  }
  for (const e of checked.values()) if (e.created_at > top.created_at || (e.created_at === top.created_at && e.id < top.id)) return "gone";
  if (inTwoPlaces(has)) return "whole";
  // One after the other: a second place is enough.
  const may = o.relays.filter((r) => lacks.includes(r) && (o.rest.send.get(r) ?? 0) <= now && !no?.closed(r, event) && keeper(r) !== BITRELAY && !has.some((h) => keeper(h) === keeper(r)));
  if (may.length && o.still && !(await o.still())) return "unlisted";
  for (const r of may) {
    const said = (await o.publish([r], top, 8000).catch(() => null))?.relays[r] ?? "timeout";
    if (said === "ok") return "sent";
    // A clear no to this record says nothing of the next one.
    if (!no?.add(r, event, said)) o.rest.send.set(r, Date.now() + RESTS.refused);
    o.heard?.(r, said);
  }
  return "later";
}

/**
 * Which of these records aren't seen in two places. The relays are asked one after the other, BitRelay first, and only for what
 * is still missing: the records come along with every answer, so nothing is asked twice. `found`: the records themselves.
 */
export async function onlyOnce(ids: string[], o: { owner: string; relays: string[]; query: typeof queryRelays; rest: Rests }) {
  const at = new Map<string, string[]>(ids.map((id) => [id, []])), found = new Map<string, NostrEvent>(), left = () => ids.filter((id) => !inTwoPlaces(at.get(id)!));
  for (const r of [...o.relays].sort((a, b) => Number(keeper(b) === BITRELAY) - Number(keeper(a) === BITRELAY))) {
    const now = left();
    for (let i = 0; i < now.length && (o.rest.ask.get(r) ?? 0) <= Date.now(); i += 8) {
      const some = now.slice(i, i + 8), got = await o.query([r], { kinds: [SAVE_KIND], authors: [o.owner], ids: some }, 10_000).catch(() => null);
      if (got?.relays[r] !== "eose") o.rest.ask.set(r, Date.now() + RESTS.silent);
      for (const e of got?.events ?? []) {
        if (!some.includes(e.id) || e.pubkey !== o.owner || e.kind !== SAVE_KIND) continue;
        const same = found.get(e.id);
        if (same ? same.sig !== e.sig || same.content !== e.content : !verifyEvent(e)) continue;
        found.set(e.id, e);
        if (!at.get(e.id)!.includes(r)) at.get(e.id)!.push(r);
      }
    }
  }
  return { left: left(), found };
}

/** How it goes about it, in seconds: from one record to the next, the same in a headset, after a save, after arriving; and from one older version to the next. */
export const PACE = { copy: 4, slow: 20, saved: 4, arrived: 20, look: 15, looks: 40 };
/** BitLogin gave no answer for BitRelay: after so many seconds one record is tried again, and the rest where that one gets through. The last goes on. `busy`: a save is going on. */
export const ASK_AGAIN = { gaps: [120, 300, 900, 1800], busy: 10 };
/** So many older versions are looked at in one visit: each brings its records along. */
const LOOKS = 20;
/** No more than so many wait for their copies while the next one is looked at. Those that get nowhere don't count. */
const AT_ONCE = 8;
/** Ten minutes, then twice as long each time, up to two hours (ms). */
const longer = (n: number) => Math.min(2 ** (n - 1) * 600_000, 7_200_000);
export interface Page {
  /** The versions in the account, without what was deleted or let go. */
  rows(): Entry[];
  older(): Older | undefined;
  cloud(): { copy(piece: Piece, of: { world: string; root: string; since: number }, rest: Rests): ReturnType<typeof copy>; onlyOnce(r: Entry, rest: Rests, newest: boolean): Promise<Piece[] | undefined> };
  changed(): void;
  /** Signed in, and no save is going on. */
  free(): boolean;
  /** Nobody builds or plays, and the list was read. */
  quiet(): boolean;
  slow(): boolean;
}
/**
 * Looks after one account's saved versions until all are in two places. What was just saved goes on at once; older versions
 * are looked at, and copied, only while nobody builds or plays. Closing the page loses nothing: the next visit goes on.
 */
export class Caretaker {
  readonly refusals: Refusals;
  private copies: Copies;
  private looked: Looked;
  private rest = new Rests();
  private passed = new Map<string, { until: number; n: number }>();
  /**
   * Versions that get nowhere: two records in a row that no relay takes now. Such a one waits as a whole, so that it holds
   * nobody up: with one relay silent and one that says no, that can be so for every visit.
   */
  private stuck = new Map<string, { row: number; n: number; until: number }>();
  private waits(key: string) { return Math.max(0, (this.stuck.get(key)?.until ?? 0) - Date.now()); }
  /** Those that can't be told in this visit. */
  private untold = new Set<string>();
  private looks = 0;
  private known: Map<string, number> | undefined;
  private timers: { copy?: ReturnType<typeof setTimeout>; look?: ReturnType<typeof setTimeout> } = {};
  private stopped = false;
  constructor(store: Pick<Storage, "getItem" | "setItem" | "removeItem">, prefix: string, private page: Page) {
    this.copies = new Copies(store, prefix + "copies");
    this.looked = new Looked(store, prefix + "copied");
    this.refusals = new Refusals(store, prefix + "refused");
  }
  /** Since when a version is known to be in one place only. Asked with every picture: the storage is read again only after a change here. */
  since(r: Pick<Entry, "world" | "root">) {
    this.known ??= new Map(this.copies.all().map(([world, root, , since]) => [world + root, since]));
    return this.known.get(r.world + r.root);
  }
  put(world: string, root: string, pieces: Piece[], old = false) {
    this.copies.put(world, root, pieces, old);
    this.told();
  }
  private told() {
    this.known = undefined;
    this.page.changed();
  }
  start(saved = false) {
    this.copyIn(saved ? PACE.saved : PACE.arrived);
    this.lookIn(PACE.looks);
  }
  /** The net is back. */
  again() {
    this.rest.clear();
    this.passed.clear();
    this.stuck.clear();
    this.untold.clear();
    this.start();
  }
  stop() {
    this.stopped = true;
    clearTimeout(this.timers.copy);
    clearTimeout(this.timers.look);
  }
  private copyIn(seconds: number | undefined) {
    clearTimeout(this.timers.copy);
    if (seconds !== undefined && !this.stopped) this.timers.copy = setTimeout(() => void this.copyNext().then((s) => this.copyIn(s)), seconds * 1000);
  }
  private lookIn(seconds: number | undefined) {
    clearTimeout(this.timers.look);
    if (seconds !== undefined && !this.stopped) this.timers.look = setTimeout(() => void this.lookNext().then((s) => this.lookIn(s)), seconds * 1000);
  }
  /** One record. In how many seconds the next one may go; nothing: there is none. */
  async copyNext(): Promise<number | undefined> {
    if (this.stopped || !this.copies.all().length) return;
    if (!this.page.free()) return 5;
    // Deleted here, or its place given to a newer one: nobody looks after it any more.
    const there = new Set(this.page.rows().map((r) => r.world + r.root)), before = this.copies.all().length;
    this.copies.only((world, root) => there.has(world + root));
    if (this.copies.all().length < before) this.told();
    // What was just saved goes first, then the older ones in the order they are looked at, whatever was noted before.
    const rank = new Map(toLookAt(this.page.rows(), this.page.older()).map((r, n) => [r.world + r.root, n])), place = (t: Thin) => (t[4] ? 1 + (rank.get(t[0] + t[1]) ?? 0) : 0);
    const all = this.copies.all().filter((t) => !t[4] || this.page.quiet()).sort((a, b) => place(a) - place(b)).flatMap(([world, root, pieces, since, old]) => pieces.map((piece) => ({ world, root, piece, since, old })));
    const until = (o: { world: string; root: string; piece: Piece }) => Math.max(this.passed.get(o.piece[0])?.until ?? 0, this.stuck.get(o.world + o.root)?.until ?? 0), next = all.find((o) => until(o) <= Date.now());
    if (!next) return !this.copies.all().length ? undefined : all.length ? Math.max(1, Math.min(60, (Math.min(...all.map(until)) - Date.now()) / 1000)) : 30;
    const event = next.piece[0], key = next.world + next.root, was = this.stuck.get(key) ?? { row: 0, n: 0, until: 0 }, how = await this.page.cloud().copy(next.piece, next, this.rest).catch(() => "later" as const);
    if (this.stopped) return;
    if (how !== "later" && how !== "unlisted") this.stuck.delete(key);
    else {
      const row = was.row + 1, n = was.n + (row > 1 ? 1 : 0);
      this.stuck.set(key, row > 1 ? { row: 0, n, until: Date.now() + longer(n) } : { ...was, row });
    }
    if (how === "whole" || how === "gone") {
      this.copies.done(event);
      this.told();
      // An older one, and this was its last record: that needs no other look.
      const row = !this.copies.all().some(([world, root]) => world === next.world && root === next.root) && next.old && this.page.rows().find((r) => r.world === next.world && r.root === next.root);
      if (row && how === "whole") this.looked.add(row.event!);
      // Nothing went out for this one.
      return this.page.slow() ? PACE.slow : 1;
    } else {
      const n = (this.passed.get(event)?.n ?? 0) + 1;
      this.passed.set(event, { n, until: Date.now() + (how === "sent" ? 60_000 : longer(n)) });
    }
    return this.page.slow() ? PACE.slow : PACE.copy;
  }
  /** One older version: is every record of it in two places? */
  async lookNext(): Promise<number | undefined> {
    if (this.stopped || this.looks >= LOOKS) return;
    const waiting = this.copies.all();
    if (!this.page.free() || !this.page.quiet() || waiting.filter(([world, root]) => !this.waits(world + root)).length >= AT_ONCE) return 30;
    const all = toLookAt(this.page.rows(), this.page.older());
    const next = all.find((r) => !this.untold.has(r.event!) && !waiting.some(([world, root]) => world === r.world && root === r.root) && !this.looked.has(r.event!));
    if (!next) return waiting.length ? 300 : undefined;
    this.looks++;
    const thin = await this.page.cloud().onlyOnce(next, this.rest, all.find((r) => r.world === next.world) === next).catch(() => undefined);
    if (this.stopped) return;
    if (!thin) this.untold.add(next.event!);
    else if (!thin.length) this.looked.add(next.event!);
    else {
      this.put(next.world, next.root, thin, true);
      if (this.since(next) === undefined) this.untold.add(next.event!);
      this.copyIn(PACE.saved);
    }
    return PACE.look;
  }
}
