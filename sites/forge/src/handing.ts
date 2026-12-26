import type { HandedSaves, MayGo } from "../../../packages/sdk/src/relay-room.js";
import { Looked, toLookAt } from "./copies.js";
import type { Entry } from "./library.js";
import type { Older } from "./older.js";

/** In seconds: after arriving, from one list to the next, and until it looks again whether anybody still plays or builds. */
export const HAND = { arrived: 60, next: 20, busy: 30 };
/** So many records go in one visit at most: each counts towards what the person may save today. */
const A_VISIT = 40;
/** So many versions in one list: each is opened first, to learn which records it is made of. */
const VERSIONS = 10;
/** A list read this lately still says what is in the account (ms): at the first question of a record, and at every later one. */
const FRESH = { first: 10_000, later: 60_000 };
const DAY = 86_400_000;

export interface HandPage {
  rows(): Entry[];
  older(): Older | undefined;
  /** The records of a version, those it is made of first and its own after them. Nothing: it can't be told now. */
  records(r: Entry, newest: boolean): Promise<string[] | undefined>;
  /** The versions as the account has them now, without what was deleted. */
  account(): Promise<Entry[]>;
  hand(ids: string[], o: { may(id: string): Promise<MayGo>; most: number }): Promise<HandedSaves>;
  /** Signed in, nothing is being saved, nobody plays or builds, and the list was read. */
  quiet(): boolean;
  /** BitLogin sends records on, and the room there isn't known to be full. */
  can(): boolean;
}

/**
 * Hands the saves from before to the person's own room at BitRelay: the newest version of each world, then those kept by name.
 * The other older ones stay on the public relays, so that they don't fill the room that the next save needs.
 * It goes on only while nobody plays, builds or saves. Closing the page loses nothing: BitRelay is asked first which it has.
 * Nothing is said of it, and nothing cleared for it.
 */
export class Handing {
  /** Versions that need nothing more: BitRelay has all of it, or never will. */
  private given: Looked;
  private untold = new Set<string>();
  private made = new Map<string, string[]>();
  private list: { at: number; rows: Entry[] } | undefined;
  private silent = 0;
  private left = A_VISIT;
  private timer: ReturnType<typeof setTimeout> | undefined;
  private stopped = false;
  constructor(private store: Pick<Storage, "getItem" | "setItem">, private prefix: string, private page: HandPage) {
    this.given = new Looked(store, prefix + "handed");
  }
  start() {
    if (!this.timer) this.in(HAND.arrived);
  }
  stop() {
    this.stopped = true;
    clearTimeout(this.timer);
  }
  private in(seconds: number | undefined) {
    clearTimeout(this.timer);
    if (seconds !== undefined && !this.stopped) this.timer = setTimeout(() => void this.next().catch(() => undefined).then((s) => this.in(s)), seconds * 1000);
  }
  private get rests() {
    try {
      return Number(this.store.getItem(this.prefix + "handing")) || 0;
    } catch {
      return 0;
    }
  }
  private restUntil(at: number) {
    try {
      this.store.setItem(this.prefix + "handing", String(at));
    } catch {
      /* Then the next visit tries one record more. */
    }
  }
  /** One list. In how many seconds the next one may go; nothing: not in this visit. */
  async next(): Promise<number | undefined> {
    if (this.stopped || this.left <= 0) return;
    // Refused for the day. A clock that was set back doesn't make it wait for ever.
    if (this.rests > Date.now() && this.rests < Date.now() + 2 * DAY) return;
    if (!this.page.quiet() || !this.page.can()) return HAND.busy;
    const all = toLookAt(this.page.rows(), this.page.older(), false), newest = (r: Entry) => all.find((o) => o.world === r.world) === r;
    const some = all.filter((r) => !this.given.has(r.event!) && !this.untold.has(r.event!)).slice(0, VERSIONS), of = new Map<string, { row: Entry; tip: boolean }>();
    if (!some.length) return;
    for (const row of some) {
      const ids = this.made.get(row.event!) ?? (await this.page.records(row, newest(row)).catch(() => undefined));
      if (this.stopped) return;
      if (!ids) { this.untold.add(row.event!); continue; }
      this.made.set(row.event!, ids);
      // One of them after the version's own record is the world's, which names its newest version.
      ids.forEach((id, n) => of.set(id, { row, tip: n > ids.indexOf(row.event!) }));
      if (!this.page.quiet()) return HAND.busy;
    }
    if (!of.size) return HAND.next;
    const asked = new Map<string, number>(), out = new Set<string>();
    const got = await this.page.hand([...of.keys()], { most: this.left, may: async (id) => {
      const { row, tip } = of.get(id)!, n = (asked.get(id) ?? 0) + 1;
      if (this.stopped) return "never";
      const may = await this.may(row, tip, n > 1);
      if (may === "never" && !tip) out.add(row.event!);
      if (may === true) asked.set(id, n);
      return may;
    } });
    if (this.stopped || got.why === "signed-out") return;
    const lacks = new Set(got.left);
    // Asked again as its turn came: it went, or was about to.
    this.left -= [...asked].filter(([id, n]) => n > 1 && !lacks.has(id)).length;
    for (const row of some) {
      const ids = this.made.get(row.event!);
      if (ids?.every((id) => !lacks.has(id)) && !out.has(row.event!)) this.given.add(row.event!);
      // No clear answer for it: another visit.
      else this.untold.add(row.event!);
    }
    if (got.why === "full") this.restUntil(Date.now() + DAY);
    if (got.why === "today") this.restUntil((Math.floor(Date.now() / DAY) + 1) * DAY);
    // Any other no, or silence: the kit sends the same record only once in a visit, so the next visit goes on.
    return got.why ? undefined : HAND.next;
  }
  /** Whether a record of this version may go now. A save made meanwhile waits for the answer, so a later one is quick. */
  private async may(row: Entry, tip: boolean, later: boolean): Promise<MayGo> {
    const here = () => this.page.rows().some((r) => r.world === row.world && r.event === row.event);
    if (!this.page.quiet()) return false;
    if (!here()) return "never";
    if (!this.list || this.list.at < Date.now() - (later ? FRESH.later : FRESH.first)) {
      // Silent relays aren't asked again and again.
      if (this.silent > Date.now()) return false;
      try {
        const rows = await this.page.account();
        this.list = { at: Date.now(), rows };
      } catch {
        this.silent = Date.now() + 60_000;
        return false;
      }
      if (this.stopped || !here()) return "never";
      if (!this.page.quiet()) return false;
    }
    const mine = this.list.rows.filter((r) => r.world === row.world).sort((a, b) => b.date - a.date);
    // Deleted on another device, or its place given to a newer one.
    if (!mine.some((r) => r.event === row.event)) return "never";
    return !tip || mine[0]!.event === row.event ? true : "never";
  }
}
