/**
 * Saves the open world by itself: it knows since when something waits, asks stream-pace.ts what is next, and has it done.
 * How a record is written and a version is made is the page's (`Doors`).
 *
 * What it remembers of each world stands on this device, for all pages of this browser: closing a page and opening it again
 * neither forgets what waits, nor lets anything go out more often. It never holds work, only times and numbers.
 */
import { covers, numberOf } from "./lasting-table.js";
import { Late, Today } from "./sending.js";
import { dayEnds, dayFull, due, leaving, PACE, pause, RECORD_FULL, spent, versionFits, type Due, type Stand } from "./stream-pace.js";
import { streamed } from "./streamed.js";
import type { EditRecord } from "./workshop-records.js";

type Upto = Record<string, number>;
/** `waits`: since when the account lacks something, and `since`: since when no version has all of it. `upTo`: what the record holds, and `at`: since when. `cost`: how many records its last version took. */
type Kept = { waits?: number; since?: number; record?: number; version?: number; length?: number; full?: 1; fails?: number; rest?: number; upTo?: Upto; at?: number; cost?: number; seen: number };
/** `day`: the records this device wrote today, `run` of them since the last record or version was through, and until when they count. */
type Noted = { worlds: Record<string, Kept>; sent: number[]; day?: { n: number; run?: number; until: number } };
/** How it is with the world on screen. `going`: a version is in line or on its way, which goes on by itself. */
export type Here = Pick<Stand, "folder" | "large" | "based" | "unsaved" | "walked" | "today"> & { world: string; going: boolean };
export type Doors = {
  /** Nothing: what is on screen isn't saved by itself just now. */
  here(): Here | undefined;
  /** The edits since the version, into their place in the account. `fits` false: nothing was written. Nothing at all: not at this moment. */
  record(world: string): Promise<{ length: number; fits: boolean; upTo: Upto } | undefined>;
  /** Makes a version and puts it in line. False: not at this moment. */
  version(world: string): Promise<boolean>;
  /** Whether the account's record still holds this. Another device may have written at the same moment. */
  holds(world: string, upTo: Upto): Promise<boolean>;
  store: Pick<Storage, "getItem" | "setItem">;
  key(): string;
  /** Something changed that a person may see. */
  told(): void;
};
/** Another look so long after a record, whether it is still there. */
export const LOOK_AGAIN = 90_000;
const SOON = 5000, MOST = 64;

export class Saver {
  private timer: ReturnType<typeof setTimeout> | undefined;
  private busy = false;
  /** The last change on this page, for what was built while something was on its way. */
  private last = 0;
  private again: { world: string; upTo: Upto; at: number } | undefined;
  constructor(private doors: Doors) {}
  private read(): Noted {
    try {
      const o = JSON.parse(this.doors.store.getItem(this.doors.key()) ?? "null");
      if (o && typeof o.worlds === "object" && o.worlds && Array.isArray(o.sent)) {
        const day = o.day && Number.isFinite(o.day.n) && o.day.until > Date.now() && o.day.until <= dayEnds(Date.now()) ? { n: o.day.n, run: Number(o.day.run) || 0, until: o.day.until } : undefined;
        return { worlds: o.worlds, sent: o.sent.filter(Number.isFinite), ...(day ? { day } : {}) };
      }
    } catch { /* Begins anew: at worst something goes out once more than it had to. */ }
    return { worlds: {}, sent: [] };
  }
  private write(change: (all: Noted) => void) {
    const all = this.read();
    change(all);
    const worlds = Object.entries(all.worlds).sort(([, a], [, b]) => b.seen - a.seen).slice(0, MOST);
    try { this.doors.store.setItem(this.doors.key(), JSON.stringify({ worlds: Object.fromEntries(worlds), sent: all.sent.slice(-MOST), ...(all.day ? { day: all.day } : {}) })); } catch { /* Full or closed: the work itself stands elsewhere. */ }
  }
  private set(world: string, change: (k: Kept) => void) {
    this.write(({ worlds }) => change((worlds[world] = { ...worlds[world], seen: Date.now() })));
  }
  of(world: string): Readonly<Kept> { return this.read().worlds[world] ?? { seen: 0 }; }

  /** Something was built in this world, and is on this device. */
  changed(world: string) {
    this.last = Date.now();
    if (this.of(world).waits === undefined) this.set(world, (k) => { k.waits = this.last; k.since ??= this.last; }), this.doors.told();
    this.plan();
  }
  /** This world is on screen from now on. `edits`: those on this device that its version hasn't got. `there`: the account has that version. */
  opened(world: string, edits: readonly EditRecord[], there: boolean) {
    const k = this.of(world), lacks = !there || edits.some((e) => !covers(k.upTo ?? {}, { [e.by]: numberOf(e.n).n }));
    // What an earlier visit left is owed, also where nobody noted that down.
    if (lacks && k.waits === undefined) this.set(world, (k) => { k.waits = Date.now(); k.since ??= k.waits; });
    if (!lacks && k.waits !== undefined) this.set(world, (k) => { delete k.waits; });
    this.plan();
  }
  /** A drawing got its place among the worlds: what waited for it waits under that name. */
  named(world: string) {
    this.write(({ worlds }) => { const k = worlds[""]; if (k) worlds[world] ??= { ...k, seen: Date.now() }; delete worlds[""]; });
  }
  /** A version is in the account, with all that was built up to `cut`. Not known, as for one an earlier visit made: then what waits goes on waiting, and a look at the record settles it. */
  saved(world: string, cut?: number) {
    this.set(world, (k) => {
      if (cut === undefined) { if (k.waits !== undefined) k.since = k.waits; else delete k.since; }
      else if (this.last > cut) k.since = k.waits = Math.max(cut, k.waits ?? 0); else delete k.waits, delete k.since;
      for (const f of ["length", "full", "fails", "rest", "upTo", "at"] as const) delete k[f];
      k.version = Date.now();
    });
    // What was written since the last of anything was this version.
    this.write((all) => { if (all.day?.run) all.worlds[world]!.cost = all.day.run, all.day.run = 0; });
    this.again = undefined;
    this.plan();
  }
  /** Something went out without `record` or `version` here: a version that was tried once more. */
  sent() { this.write((all) => void all.sent.push(Date.now())); }
  /** A record goes out to the account, by itself or by a press. */
  wrote() { if (streamed.open) this.write((all) => { all.day = { n: (all.day?.n ?? 0) + 1, run: (all.day?.run ?? 0) + 1, until: dayEnds(Date.now()) }; }); }
  /** For the line beside the name. `at`: when the account last got something. `all`: nothing waits. `until`: nothing more goes by itself today. */
  says(world: string): { at?: number; all: boolean; until?: number } {
    const k = this.of(world), h = this.doors.here(), { day } = this.read(), now = { large: !!h?.large, wrote: day?.n, ...(k.cost ? { cost: k.cost } : {}) }, out = !!h && dayFull(now), whole = !!k.full || (k.length ?? 0) >= RECORD_FULL || !h?.based;
    const full = h?.world === world && (h.folder ? (k.full || !h.based || out) && spent(h.today, Date.now()) : out || (whole && k.version !== undefined && !versionFits(now)));
    return { all: k.waits === undefined, ...(k.at ? { at: k.at } : {}), ...(full ? { until: dayEnds(Date.now()) } : {}) };
  }
  stop() { clearTimeout(this.timer); this.again = undefined; }
  /** Another world is opening, and what was on screen without a name is among the drawings. */
  left() {
    clearTimeout(this.timer);
    if (streamed.open && this.read().worlds[""]) this.write(({ worlds }) => { delete worlds[""]; });
  }
  /** The page is hidden, or the headset comes off: what waits goes now. */
  leave(): Promise<void> | undefined {
    const h = streamed.open ? this.doors.here() : undefined, now = Date.now(), stand = h && !h.going && !this.busy ? this.stand(h, now) : undefined, what = stand && leaving(stand);
    if (!what) return;
    clearTimeout(this.timer);
    return this.turn({ what, at: now });
  }
  /** The connection is back: what failed for want of it needn't wait any longer. */
  online() {
    const h = streamed.open ? this.doors.here() : undefined;
    if (h && this.of(h.world).rest !== undefined) this.set(h.world, (k) => { delete k.rest; });
    this.plan();
  }

  /** When it looks next. Never more than a minute ahead: the clock of a computer that slept, or another page, may have gone on. */
  plan(soon?: number) {
    clearTimeout(this.timer);
    if (!streamed.open) return;
    const h = this.doors.here();
    // Somebody has to press or choose first, or builds with others: it is looked at again.
    if (!h) { this.timer = setTimeout(() => this.plan(), 60_000); return; }
    // A version is on its way: what was built meanwhile, or what it already has, is looked at once it has arrived.
    if (h.going) { this.timer = setTimeout(() => this.plan(), SOON); return; }
    const now = Date.now(), next = this.next(h, now), at = Math.min(next?.at ?? Infinity, this.again?.world === h.world ? this.again.at : Infinity);
    if (at === Infinity) return;
    this.timer = setTimeout(() => void this.turn(), Math.min(60_000, Math.max(soon ?? 0, at - now, 0)));
  }
  private stand(h: Here, now: number): Stand | undefined {
    const { worlds, sent, day } = this.read(), k = worlds[h.world];
    return k && { ...h, now, sent, wrote: day?.n ?? 0, waits: k.waits, since: k.since, length: k.length ?? 0, fits: !k.full, ...(k.cost ? { cost: k.cost } : {}), record: k.record, version: k.version, rest: k.rest, ...(this.last ? { last: this.last } : {}) };
  }
  private next(h: Here, now: number) {
    const stand = h.going || this.busy ? undefined : this.stand(h, now);
    return stand && due(stand);
  }
  private async turn(last?: Due) {
    const h = this.doors.here(), now = Date.now();
    if (!h || this.busy) return this.busy ? undefined : this.plan();
    const next = last ?? this.next(h, now), { world } = h;
    let soon: number | undefined;
    this.busy = true;
    try {
      if (next && next.at <= now) {
        const done = next.what === "version" ? await this.doors.version(world) : await this.record(world, now);
        if (!done) soon = SOON;
        // One with records of its own notes that itself: only what really went out counts.
        else if (next.what === "version") this.write((all) => { all.sent.push(now); all.worlds[world] = { ...all.worlds[world], version: now, seen: now }; });
      } else if (this.again && this.again.at <= now) {
        const { world: of, upTo } = this.again;
        this.again = undefined;
        // No answer says nothing: the next record looks before it writes.
        if (of === world && !await this.doors.holds(world, upTo).catch(() => true)) this.set(world, (k) => { k.waits ??= now; delete k.upTo; });
      }
    } catch (e) {
      // The account's day is used up, by whatever wrote there. Files are counted on their own: a version can still go.
      if (e instanceof Today && next?.what !== "version" && h.folder) this.write((all) => { all.day = { n: Math.max(all.day?.n ?? 0, PACE.daily), until: dayEnds(now) }; });
      else {
        const after = e instanceof Late ? e.after : undefined;
        this.set(world, (k) => { k.fails = (k.fails ?? 0) + 1; k.rest = Math.max(after ?? 0, now + pause(k.fails)); });
        if (!(e instanceof Late)) console.warn("Forge: saving by itself didn't work out this time.", e);
      }
    } finally {
      this.busy = false;
      this.doors.told();
      this.plan(soon);
    }
  }
  private async record(world: string, now: number): Promise<boolean> {
    // Noted before it goes out: a page that is closed halfway counts, too.
    const before = this.of(world).record;
    this.write((all) => { all.sent.push(now); all.worlds[world] = { ...all.worlds[world], record: now, seen: now }; });
    const got = await this.doors.record(world), took = got?.fits;
    this.write((all) => {
      const k = all.worlds[world]!;
      if (!took) { all.sent = all.sent.filter((t) => t !== now); if (before === undefined) delete k.record; else k.record = before; }
      if (!got) return;
      if (all.day) all.day.run = 0;
      k.length = got.length;
      delete k.fails, delete k.rest;
      // Nothing of it was written: a version is next, and has it all.
      if (!took) { k.full = 1; return; }
      delete k.full;
      k.upTo = got.upTo;
      k.at = Date.now();
      if (this.last > now) k.waits = now; else delete k.waits;
    });
    if (took) this.again = { world, upTo: got!.upTo, at: Date.now() + LOOK_AGAIN };
    return !!got;
  }
}
