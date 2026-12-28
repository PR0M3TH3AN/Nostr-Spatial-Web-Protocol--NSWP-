import { isHex64 } from "@nswp/core";
import { metadata, validId, type Entry, type Revision } from "./library.js";
import { stopWords, type Stop } from "./standing.js";

/**
 * A save into the account that has begun and isn't finished: which version, and which of its pieces are there. Kept on
 * the device, so that the next try, or the next visit, goes on instead of starting over.
 */
export type Sending = {
  info: Revision;
  /** The hash of the packed world. The pieces belong together only while this is the same. */
  sum?: string;
  /** The slot its pieces are in, and the save that holds each: the first is written last. */
  base?: string;
  ids: (string | null)[];
  /** Its slots held a version that was let go: this many. They may only be written while this device may use them. */
  reused?: number;
  /** Versions made here on the way to this one that the account's list may not have. */
  over: string[];
  /** Saved while this one was on its way: it goes next. */
  then?: Wanted;
  /** Kept on this device since, without a press on Save: these are no newer save. */
  drafts?: string[];
};
export type Wanted = { info: Revision; over: string[] };
/** No relay of the account answered. */
export const UNREACHED = "Your account can't be reached right now. Try again.";
/** Not finished, and worth another try by itself: a relay was slow or silent, or BitLogin takes no more this minute. */
export class Late extends Error {
  /** `after`: when it can go on, in ms, where that is known. */
  constructor(words: string, readonly after?: number) {
    super(words);
  }
}
/** Something has to be read first and couldn't be just now. It waits, others go first, and the words are for the person. */
export class Unsure extends Late {
  /** `here`: the drawing itself could be read on this device. */
  constructor(words: string, readonly here = true, after?: number) { super(words, after); }
}
/** It may never go by itself, or only once the person does something. It waits all the same, and they are told once. */
export class Stuck extends Unsure {}
/**
 * BitLogin gave no signature: it said no, was closed, or didn't answer, and not because of its own limit (`Cloud.signed`
 * tells them apart). Another try might put the question to the person again, so there is none until they press something.
 */
export class Unsigned extends Stuck {
  constructor() { super("Account save unavailable. Wait a minute and try again."); }
}
/** A version for their own folder waits. Its words say what for, and stand behind "Kept on this device." */
export class Waits extends Late {
  constructor(readonly stop: Stop, after: number, inXR = false) { super(stopWords(stop, inXR), after); }
}
/** The version this one goes over may have a table that isn't in it: see `withTable` in stream-open.ts. Nothing was written. */
export class Untabled extends Late {
  constructor(readonly event: string) { super("The last version has to be read first."); }
}
/** No relay took it, and at least one said the account has no more room: asking again soon wouldn't help. */
export class Full extends Late {
  /** `after`: when there is room, where some was just made. */
  constructor(after = Date.now() + HOUR) {
    super("The relays that keep your account have no more room.", after);
  }
}
/** No relay took it, and at least one takes no more today. A relay's day ends at midnight UTC. */
export class Today extends Late {
  constructor(now = Date.now()) {
    super("Your relays take no more saves today.", (Math.floor(now / DAY) + 1) * DAY + 60_000);
  }
}
/** How a relay says no: `publishEvent` puts "rejected: " before the relay's own words. */
const words = (answer: string) => answer.replace(/^rejected: /i, "");
/** "restricted: the relay is full for today…" and "rate-limited: 200 new records today on BitRelay; more after 00:00 UTC…" */
export const saysToday = (answer: string) => /^(restricted|blocked|error|rate-limited): .*\btoday\b/i.test(words(answer));
/** A relay's answer that says so, as BitRelay ("restricted: your 5 MB on BitRelay is full…") and others word it. */
export const saysFull = (answer: string) =>
  !saysToday(answer) && /^(restricted|blocked|error|invalid): .*(\bfull\b|quota|out of (space|storage)|storage limit)/i.test(words(answer));

/** The account is full there, not the relay: "restricted: your 2 MB on BitRelay is full…" Only then does it help that an older version goes. */
export const saysMine = (answer: string) => saysFull(answer) && /\byour\b/i.test(words(answer));
/** How many bytes the account has there, where the answer says so: "your 2 MB on BitRelay is full…" */
export function saysRoom(answer: string): number | undefined {
  const mb = saysMine(answer) ? /\byour ([\d,]+(?:\.\d+)?) MB\b/i.exec(words(answer))?.[1] : undefined;
  return mb ? Math.round(Number(mb.replaceAll(",", "")) * 1_000_000) || undefined : undefined;
}
/**
 * "auth-required: sign in as the author to use your BitLogin allowance": the free room that needs no signing in is used
 * up. It says the same when the day's saves are.
 */
export const saysAllowance = (answer: string) => /^auth-required: .*\ballowance\b/i.test(words(answer));

/** Another device saved this world meanwhile, from the same version before it: this save never takes its place. */
export class Newer extends Error {}
/** Another device's version is in their folder, and this one can go onto it: that one opens first, with what was built here on top. */
export class Behind extends Newer {}
/** Its world was deleted after this save was made (`at`): it never undoes that by itself. They are asked. */
export class Since extends Newer {
  constructor(readonly at: number) { super("This world was deleted since."); }
}
/**
 * Why a save that failed waits. It leaves the list only when it is in the account, was deleted, or was read and is damaged;
 * where another device's save is newer (nothing here) it is noted as one that stayed. Whatever else went wrong, it waits.
 */
export const waitsFor = (e: unknown): Late | undefined => e instanceof Newer ? undefined : e instanceof Late ? e : new Stuck(e instanceof Error ? e.message : "The save failed.");

const HOUR = 3600_000, DAY = 24 * HOUR;
/** When this browser last had saves signed, for an hour: BitLogin counts them, and doesn't say how many are left. */
export class Signings {
  private here: number[] = [];
  constructor(private store?: Pick<Storage, "getItem" | "setItem">, private key = "") {}
  all(now = Date.now()): number[] {
    let kept: unknown;
    try {
      kept = JSON.parse(this.store?.getItem(this.key) ?? "null");
    } catch {
      /* Only what this page signed is known. */
    }
    // Other pages of this browser write here too.
    const all = Array.isArray(kept) ? [...kept.filter((t): t is number => Number.isFinite(t)), ...this.here] : this.here;
    return [...new Set(all)].filter((t) => t <= now && now - t < HOUR).sort((a, b) => a - b).slice(-120);
  }
  add(now = Date.now()) {
    const all = this.all(now);
    // Two in the same millisecond are two.
    let at = now;
    while (all.includes(at)) at--;
    this.here = [...all, at];
    try {
      this.store?.setItem(this.key, JSON.stringify(this.here));
    } catch {
      /* Full or closed storage. */
    }
  }
}

const MOST = 64;
/** The unfinished saves of one account. A device that can't keep them loses nothing but the head start. */
export class Unsent {
  constructor(private store: Pick<Storage, "getItem" | "setItem" | "removeItem">, private key: string) {}
  all(): Sending[] {
    try {
      const rows: unknown = JSON.parse(this.store.getItem(this.key) ?? "[]");
      return Array.isArray(rows) ? rows.flatMap((r) => read(r) ?? []) : [];
    } catch {
      return [];
    }
  }
  of(world: string) {
    return this.all().find((s) => s.info.world === world);
  }
  put(s: Sending) {
    const before = this.of(s.info.world), same = before?.info.root === s.info.root, then = s.then ?? (same ? before!.then : undefined), drafts = s.drafts ?? (same ? before!.drafts : undefined);
    return this.write([{ ...s, ...(then ? { then } : {}), ...(drafts ? { drafts } : {}) }, ...this.all().filter((o) => o.info.world !== s.info.world)].slice(0, MOST));
  }
  /** A drawing kept without a press on Save. */
  draft(world: string, root: string) {
    const s = this.of(world);
    if (s && root !== s.info.root && !s.drafts?.includes(root)) this.put({ ...s, drafts: [root, ...(s.drafts ?? [])].slice(0, 32) });
  }
  /** A version to send. While another one of its world is on its way (`going`), it waits behind that one. Whether it is noted down. */
  want(next: Wanted, going?: string): boolean {
    const now = this.of(next.info.world), same = now?.info.root === next.info.root && now.info.name === next.info.name && now.info.parent === next.info.parent;
    if (now && same) return !now.then || this.write(this.all().map((s) => (s.info.world === now.info.world ? { ...s, then: undefined } : s)));
    return this.put(now && going === now.info.root ? { ...now, then: next } : { ...next, ids: [] });
  }
  /** Done with the one of this world, or given up. What was saved meanwhile is up next. */
  drop(world: string, all = false) {
    const rows = this.all(), gone = rows.find((s) => s.info.world === world), rest = rows.filter((s) => s !== gone);
    if (gone) this.write(gone.then && !all ? [{ ...gone.then, ids: [], ...(gone.drafts ? { drafts: gone.drafts } : {}) }, ...rest] : rest);
  }
  private write(rows: Sending[]): boolean {
    try {
      if (rows.length) this.store.setItem(this.key, JSON.stringify(rows));
      else this.store.removeItem(this.key);
      return true;
    } catch {
      // Closed storage: this save starts over next time.
      return false;
    }
  }
}
function wanted(row: unknown): Wanted | null {
  try {
    const s = row as Wanted, { event, address, ...info } = metadata(s.info as Entry);
    return Array.isArray(s.over) && s.over.every(isHex64) ? { info, over: s.over } : null;
  } catch {
    return null;
  }
}
function read(row: unknown): Sending | null {
  try {
    const s = row as Sending, now = wanted(s), then = s.then && wanted(s.then);
    if (!now || !Array.isArray(s.ids) || !s.ids.every((i) => i === null || isHex64(i))) return null;
    const drafts = Array.isArray(s.drafts) ? s.drafts.filter(isHex64).slice(0, 32) : [];
    const begun = isHex64(s.sum) && typeof s.base === "string" && /^fg-v-/.test(s.base) && validId(s.base.slice(5));
    return { ...now, ...(then && then.info.world === now.info.world ? { then } : {}), ...(drafts.length ? { drafts } : {}), ids: begun ? s.ids : [], ...(begun ? { sum: s.sum, base: s.base, ...(Number.isInteger(s.reused) && s.reused! > 0 && s.reused! <= 64 ? { reused: s.reused } : {}) } : {}) };
  } catch {
    return null;
  }
}
/**
 * Whether a newer save of this world stands here or in the account: then the noted one never goes. A browser with a full
 * storage once kept the old note and couldn't write the new one.
 */
export function overtaken(s: Sending, rows: Entry[]): boolean {
  const own = new Set([s.info.root, s.then?.info.root, ...(s.drafts ?? [])]), from = new Set([s.info.parent, s.then?.info.parent, ...s.over, ...(s.then?.over ?? [])]);
  const its = rows.filter((r) => r.world === s.info.world);
  // What it was made from is older, whatever another device's clock said.
  const last = Math.max(s.info.date, s.then?.info.date ?? 0, ...its.filter((r) => from.has(r.root)).map((r) => r.date));
  return its.some((r) => r.date > last && !own.has(r.root));
}
const listOf = (names: string[]) => names.slice(0, 3).join(", ") + (names.length > 3 ? " and " + (names.length - 3) + " more" : "");
/** Several worlds sent with one press: which got in, and what to say about it. */
export class Round {
  private readonly open = new Map<string, string>();
  private readonly public: string[] = [];
  private readonly noRoom = new Map<string, string>();
  private readonly failed: string[] = [];
  private readonly stayed: string[] = [];
  private inside = 0;
  of: number;
  constructor(rows: Pick<Entry, "world" | "name">[]) {
    for (const r of rows) this.open.set(r.world, r.name);
    this.of = this.open.size;
  }
  /**
   * `how`: in the account; there, but on public relays alone; no relay has room for it just now; not at all; it stayed on
   * this device, as another one saved a newer version (My Worlds tells of it); or no longer wanted, as it was deleted. Whether this world belongs to it.
   */
  heard(world: string, how: "in" | "public" | "full" | "failed" | "stayed" | "gone"): boolean {
    const name = this.open.get(world) ?? this.noRoom.get(world);
    if (name === undefined) return false;
    this.open.delete(world);
    this.noRoom.delete(world);
    if (how === "full") this.noRoom.set(world, name);
    else if (how === "failed") this.failed.push(name);
    else if (how === "stayed") this.stayed.push(name);
    else if (how === "gone") this.of--;
    else this.inside++, how === "public" && this.public.push(name);
    return true;
  }
  /** While one is being saved: how many wait behind it. Nothing for the last one. */
  get behind() { const n = this.open.size - 1; return n > 0 ? n + (n === 1 ? " more world" : " more worlds") + " after it." : ""; }
  /** Every world had its turn. One without room is tried again later. */
  get over() { return !this.open.size; }
  get done() { return this.over && !this.noRoom.size; }
  get count() { return this.inside + " of " + this.of + (this.of === 1 ? " world " : " worlds ") + (this.inside === 1 ? "is" : "are") + " in your account."; }
  get words() {
    return this.count + (this.public.length ? " Only public relays have " + listOf(this.public) + "." : "") +
      (this.noRoom.size ? " No room for " + listOf([...this.noRoom.values()]) + " yet, the Forge tries again later." : "") +
      (this.stayed.length ? " Another device saved a newer version of " + listOf(this.stayed) + ". Yours stayed on this device." : "") + (this.failed.length ? " Not saved: " + listOf(this.failed) + "." : "");
  }
}
/** One version of one world. Copies of a world begin with the same drawing, so its hash alone isn't enough. */
export const versionOf = (r: Pick<Entry, "world" | "root">) => r.world + ":" + r.root;
/**
 * Which one goes next: the one that has waited longest, but not one the account had no room for a moment ago. `noRoom`: until
 * when, by `versionOf`. Another one may still fit. Without `next`, `at` is when the first of them may try again.
 */
export function nextUp(all: Sending[], noRoom: ReadonlyMap<string, number>, now = Date.now()): { next?: Sending; at?: number } {
  const next = all.filter((s) => (noRoom.get(versionOf(s.info)) ?? 0) <= now).at(-1);
  return next ? { next } : all.length ? { at: Math.min(...all.map((s) => noRoom.get(versionOf(s.info))!)) } : {};
}
/** The worlds whose newest version is on this device only and isn't on its way, newest first. `here`: what this device lists, `all`: with the account's. */
export function notSent(here: Entry[], all: Entry[], going: Sending[]): Entry[] {
  const newest = new Map<string, Entry>(), mine = new Set(here.map((r) => r.world + r.root)), sent = new Set(going.map((s) => s.info.world));
  for (const r of all) if (r.date > (newest.get(r.world)?.date ?? -1)) newest.set(r.world, r);
  return [...newest.values()].filter((r) => !r.event && mine.has(r.world + r.root) && !sent.has(r.world)).sort((a, b) => b.date - a.date);
}
/** A save made here, while the account got a newer one of the same world from another device: it stays here, and that is said once. */
export type Stayed = [world: string, root: string];
export function readStayed(text: string | null, most = MOST): Stayed[] {
  try {
    const all: unknown = JSON.parse(text ?? "[]");
    return Array.isArray(all) ? all.filter((s): s is Stayed => Array.isArray(s) && s.length === 2 && validId(s[0]) && isHex64(s[1])).slice(0, most) : [];
  } catch {
    return [];
  }
}
/** Versions in the account that BitRelay didn't take, the newest first, and why: heard while each was sent, and nowhere later. */
export type Lacking = [world: string, root: string, why: "full" | "relay" | "today" | "later"];
export function readLacking(text: string | null): Lacking[] {
  try {
    const all: unknown = JSON.parse(text ?? "[]");
    return Array.isArray(all) ? all.filter((l): l is Lacking => Array.isArray(l) && l.length === 3 && validId(l[0]) && isHex64(l[1]) && ["full", "relay", "today", "later"].includes(l[2])).slice(0, MOST) : [];
  } catch {
    return [];
  }
}
/** Those of them that are still only here, of worlds that live. */
export function stayedHere(stayed: Stayed[], here: Entry[], all: Entry[]): Entry[] {
  return stayed.flatMap(([world, root]) => {
    const it = (r: Entry) => r.world === world && r.root === root;
    return all.some((r) => it(r) && r.event) || !all.some((r) => r.world === world && r.event) ? [] : here.filter(it).slice(0, 1);
  });
}
/** The versions between the last one the account confirmed and this one: made here, one after the other, none confirmed. */
export function unconfirmed(rows: Entry[], active: Entry | undefined): string[] {
  if (!active || active.event) return [];
  return rows.filter((r) => r.world === active.world && !r.event && r.parent === active.parent && r.date <= active.date).map((r) => r.root).slice(0, 64);
}
