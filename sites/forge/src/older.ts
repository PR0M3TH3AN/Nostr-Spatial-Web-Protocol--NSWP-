import { fitsInSave, isHex64 } from "@nswp/core";
import { BACK_DAYS, deleted, id, pack, title, unpack, validId, type Entry, type Mark } from "./library.js";

/**
 * Older versions make room for new ones. A version's pieces stand in slots named after a random number, and a relay
 * keeps only the newest save of a slot, so a new version can be written where one stood that was let go.
 *
 * What was let go, what is kept by hand, and which slots are free stands in a save of its own: an older Forge writes the
 * list of worlds without what it doesn't know, and would lose it there.
 */
export const olderSlot = "forge-older-v1";
/** The newest saves of each world, and the last save of each of so many earlier days. */
export const STAY = { newest: 5, days: 5 };
/**
 * So long after BitRelay last said the account is full there, each save makes room for the next one. After that a save asks
 * again before any other version goes: it is written as a new one first. Refused, it goes where an older one stood.
 */
export const FULL_FOR = 6 * 60 * 60_000;
/** A version of more pieces doesn't ask: it would take too many signatures. Nothing goes for it until BitRelay says "full" again. */
export const ASKS = 12;
/** What is kept by name has a save of its own: letting versions go never writes it, so it can't undo a name. */
export const keptSlot = "forge-kept-v1";
/**
 * Slots are used this long after a device got them at the earliest: by then everyone sees whose they are. Longer than
 * signing and sending can take (about two minutes) and the time a device writes without looking again (`LOOK`).
 */
export const SETTLED = 5 * 60_000;
export const LOOK = 90_000;
/** Another device may take over slots nobody took out of the list for this long. */
export const UNUSED = 60 * 60_000;
const MOST = { kept: 150, unkept: 50, gone: 1000, free: 128, ended: 256 };
/** Enough of a save's number to know a version let go by. */
const SHORT = 16;

/** A version kept by hand, or no longer (no name). The latest decision holds. */
export type Kept = { event: string; at: number; name: string | null };
/** The slots of a version let go. `event` is what its first slot held then. `by`: the device that may use it, since `at`. */
export type Free = { event: string; base: string; n: number; by: string; at: number };
/** A deleted world whose versions the owner deleted for good at `at`: they are let go with that very time. `done`: all their pieces are emptied. Until then it goes on. */
export type Ended = { world: string; at: number; done: boolean };
export type Older = {
  /** When the owner pressed to let older versions go for the first time. 0: nothing goes. */
  agreed: number;
  /** When the owner agreed that the earlier days go too while the account is full. 0: they stay. An older Forge leaves this out when it writes, and then it is asked again. */
  earlier: number;
  /** When BitRelay last said the account is full there. 0: it has room again, or never said so. */
  full: number;
  /** When the owner was first told how long a deleted world can be brought back. 0: never yet. An older Forge leaves this out too, and then the days begin anew. */
  limit: number;
  /** From the save of its own. */
  kept: Kept[];
  /**
   * The versions let go, newest first, by the start of their number. `ended`: with a deleted world that the owner deleted for
   * good, and not to make room. An older Forge leaves that out when it writes, and then the devices keep their copies.
   */
  gone: { event: string; at: number; ended?: true }[];
  free: Free[];
  /** An older Forge leaves these out: it may show such a world among the deleted ones, but its versions stay gone. */
  ended: Ended[];
};
export const none = (): Older => ({ agreed: 0, earlier: 0, full: 0, limit: 0, kept: [], gone: [], free: [], ended: [] });

const time = (n: unknown): n is number => Number.isSafeInteger(n) && (n as number) >= 0 && (n as number) <= 8640000000000000;
const packed = async (rows: unknown) => "fg1:" + (await pack(new TextEncoder().encode(JSON.stringify(rows))));
/** Without `kept`. What doesn't fit loses the oldest versions let go, never one whose slots aren't used yet, or whose world is being emptied. */
export async function packOlder(o: Older) {
  const going = o.ended.filter((e) => !e.done), ended = [...going, ...o.ended.filter((e) => e.done).slice(0, Math.max(0, MOST.ended - going.length))];
  const free = o.free.slice(0, MOST.free), waiting = new Set(free.map((f) => f.event.slice(0, SHORT))), under = new Set(going.map((e) => e.at));
  for (let most = MOST.gone; ; most = Math.floor(most * 0.9)) {
    const gone = o.gone.filter((g, i) => i < most || waiting.has(g.event.slice(0, SHORT)) || under.has(g.at));
    const text = await packed({ format: "forge-older/1", agreed: o.agreed, earlier: o.earlier, full: o.full, limit: o.limit, gone: gone.map((g) => [g.event.slice(0, SHORT), g.at, ...(g.ended ? [1] : [])]), free: free.map((f) => [f.event, f.base, f.n, f.by, f.at]),
      ...(ended.length ? { ended: ended.map((e) => [e.world, e.at, e.done ? 1 : 0]) } : {}) });
    if (fitsInSave(text)) return text;
    if (!most) throw Error("The list of older versions is too large.");
  }
}
export async function packKept(kept: Kept[]) {
  const all = mergeKept(kept), named = all.filter((k) => k.name !== null);
  if (named.length > MOST.kept) throw Error("You keep " + MOST.kept + " versions by name already. Take the name off one first.");
  return packed({ format: "forge-kept/1", kept: [...named, ...all.filter((k) => k.name === null).slice(0, MOST.unkept)].map((k) => [k.event, k.at, k.name]) });
}
async function rowsOf(text: string, format: string) {
  const o = text.startsWith("fg1:") ? JSON.parse(new TextDecoder().decode(await unpack(text.slice(4)))) : null;
  if (o?.format !== format) throw Error("Unknown list of older versions.");
  return o;
}
function each<T>(rows: unknown, good: (r: any[]) => boolean, make: (r: any[]) => T): T[] {
  if (!Array.isArray(rows)) throw Error("Damaged list of older versions.");
  return rows.map((r) => {
    if (!Array.isArray(r) || !good(r)) throw Error("Damaged list of older versions.");
    return make(r);
  });
}
/** Throws for anything it doesn't know in full: then nothing is let go and nothing is written over. */
export async function unpackOlder(text: string): Promise<Older> {
  const o = await rowsOf(text, "forge-older/1");
  const { agreed, earlier = 0, full = 0, limit = 0 } = o;
  if (![agreed, earlier, full, limit].every(time)) throw Error("Damaged list of older versions.");
  return {
    agreed, earlier, full, limit,
    kept: [],
    gone: each(o.gone, ([e, at]) => typeof e === "string" && /^[0-9a-f]{16}$/.test(e) && time(at), ([event, at, ended]) => ({ event, at, ...(ended === 1 ? { ended: true as const } : {}) })),
    free: each(o.free, ([e, base, n, by, at]) => isHex64(e) && validId(base) && Number.isInteger(n) && n > 0 && n <= 64 && validId(by) && time(at),
      ([event, base, n, by, at]) => ({ event, base, n, by, at })),
    ended: each(o.ended ?? [], ([w, at, done]) => validId(w) && time(at) && (done === 0 || done === 1), ([world, at, done]) => ({ world, at, done: done === 1 })),
  };
}
export async function unpackKept(text: string): Promise<Kept[]> {
  return each((await rowsOf(text, "forge-kept/1")).kept, ([e, at, name]) => isHex64(e) && time(at) && (name === null || !!title(name)),
    ([event, at, name]) => ({ event, at, name: name === null ? null : title(name) }));
}
/** With what is kept by name. A name wins, whoever let that version go meanwhile. */
export function withNames(o: Older, ...kept: Kept[][]): Older {
  const all = mergeKept(...kept), named = new Set(all.filter((k) => k.name !== null).map((k) => k.event)), short = new Set([...named].map((e) => e.slice(0, SHORT)));
  return { ...o, kept: all, gone: o.gone.filter((g) => !short.has(g.event.slice(0, SHORT))), free: o.free.filter((f) => !named.has(f.event)) };
}
/** Whether a world deleted at `at` was deleted for good after that, and how far that is. */
export const endedOf = (o: Older | undefined, world: string, at: number) => o?.ended.find((e) => e.world === world && e.at >= at);
/** The list of those worlds with this one as it is now, or (nothing) without it. */
export const withEnded = (o: Older, world: string, now?: Omit<Ended, "world">): Ended[] => [...(now ? [{ world, ...now }] : []), ...o.ended.filter((e) => e.world !== world)];
/** Which versions were let go. */
export function goneFrom(o?: Older) {
  const gone = new Set(o?.gone.map((g) => g.event.slice(0, SHORT)));
  return (event?: string) => !!event && gone.has(event.slice(0, SHORT));
}
/** Which of them went at exactly this moment: with the world that was deleted for good then, and not to make room. */
export function goneAt(o: Older | undefined, at?: number) {
  return goneFrom(o && { ...o, gone: o.gone.filter((g) => g.at === at) });
}
/** Whether a world deleted for good is still being emptied: until that is done, nothing about its versions is settled. */
export const isEnding = (o: Older | undefined, world: string) => !!o?.ended.some((e) => e.world === world && !e.done);
/**
 * The versions emptied together with a world that was deleted for good, once that is done: no device needs its copy then.
 * One that only made room keeps its copy, whenever that was: a device that hasn't heard of the deletion yet may let versions
 * go after it. So does everything of a world that lives, and every drawing that is still wanted: `inUse` by its hash, or because any other row here has it.
 */
export function endedRows(rows: Entry[], marks: Mark[], o: Older | undefined, inUse: Iterable<string | null | undefined> = []): Entry[] {
  if (!o?.gone.length) return [];
  const at = new Map(deleted(rows, marks).map((m) => [m.world, m.at])), went = new Map(o.gone.filter((g) => g.ended).map((g) => [g.event.slice(0, SHORT), g.at]));
  const over = new Set(rows.filter((r) => r.event && at.has(r.world) && (went.get(r.event.slice(0, SHORT)) ?? 0) > at.get(r.world)! && !keptName(o, r.event) && !isEnding(o, r.world)));
  const stays = new Set([...inUse, ...rows.filter((r) => !over.has(r)).map((r) => r.root)]);
  return [...over].filter((r) => !stays.has(r.root));
}
export function mergeKept(...sets: Kept[][]): Kept[] {
  const seen = new Map<string, Kept>();
  for (const k of sets.flat()) if (!seen.has(k.event) || k.at > seen.get(k.event)!.at) seen.set(k.event, k);
  return [...seen.values()].sort((a, b) => b.at - a.at || a.event.localeCompare(b.event));
}
export const keptName = (o: Older | undefined, event?: string) => o?.kept.find((k) => k.event === event)?.name ?? null;

/**
 * How many days a world deleted at `at` can still be brought back. One deleted before anybody was told of a limit has all
 * of them from then on. Nothing where that isn't known.
 */
export function daysLeft(at: number, o?: Older, now = Date.now()): number | undefined {
  if (!o?.limit) return;
  return Math.min(BACK_DAYS, Math.max(0, Math.ceil((Math.max(at, o.limit) - now) / 86400_000 + BACK_DAYS)));
}

const day = (ms: number) => new Date(ms).toDateString();
/**
 * The versions of one world that may go: all but the newest few, the last one of each of the few latest days before
 * those, the ones kept by hand, and the ones in use (`open`, by their hash). Only versions the account has count.
 * `days`: 0 where the account is full and the earlier days go too.
 */
export function mayGo(rows: Entry[], o: Older, open: ReadonlySet<string> = new Set(), days: number = STAY.days, now = Date.now()): Entry[] {
  // Saved by a clock that is ahead: every save since has the day after it, and the days say nothing.
  if (rows.some((r) => r.event && r.date > now + 60 * 60_000)) return [];
  const mine = rows.filter((r) => r.event).sort((a, b) => b.date - a.date || a.root.localeCompare(b.root));
  const first = mine.slice(0, STAY.newest), rest = mine.slice(STAY.newest), seen = new Set<string>();
  // A day that the newest ones already reach back to isn't an earlier one.
  const reached = first.length ? day(first.at(-1)!.date) : "";
  return rest.filter((r) => {
    const d = day(r.date);
    if (d !== reached && !seen.has(d) && seen.size < days) return seen.add(d), false;
    return !keptName(o, r.event) && !open.has(r.root);
  });
}
/** The same for every world, with the worlds it is about. A version two rows share stays. */
export function allThatMayGo(rows: Entry[], o: Older, open?: ReadonlySet<string>, days?: number): Entry[] {
  const uses = new Map<string, number>();
  for (const r of rows) if (r.event) uses.set(r.event, (uses.get(r.event) ?? 0) + 1);
  return [...new Set(rows.map((r) => r.world))].flatMap((w) => mayGo(rows.filter((r) => r.world === w), o, open, days)).filter((r) => uses.get(r.event!) === 1);
}
/** Without the versions let go, which a device may still have in its own list. */
export function withoutGone(rows: Entry[], o?: Older): Entry[] {
  const gone = goneFrom(o);
  return o?.gone.length ? rows.filter((r) => !gone(r.event)) : rows;
}
/** This device's free slots that can be used by now: the smallest that holds `n` pieces first, then the largest. */
export function fitting(o: Older, by: string, n: number, now = Date.now()): Free[] {
  return o.free.filter((f) => f.by === by && now - f.at >= SETTLED)
    .sort((a, b) => Number(b.n >= n) - Number(a.n >= n) || (a.n >= n ? a.n - b.n : b.n - a.n) || a.at - b.at);
}
/** Slots nobody has used for long become this device's. It can use them once that has settled. */
export function takeOver(o: Older, by: string, now = Date.now()): Older {
  return { ...o, free: o.free.map((f) => (f.by !== by && now - f.at >= UNUSED ? { ...f, by, at: now } : f)) };
}
/** This device's number and the slots it used, where the browser keeps such things. Else there is none, and nothing goes. */
export function thisDevice(store: Pick<Storage, "getItem" | "setItem">, prefix: string) {
  try {
    const name = "forge:this-device", list = prefix + "used", empty = prefix + "emptied";
    if (!validId(store.getItem(name))) store.setItem(name, id());
    const me = store.getItem(name);
    if (!validId(me)) return;
    const used = (): string[] => {
      const all: unknown = JSON.parse(store.getItem(list) ?? "[]");
      return Array.isArray(all) ? all.filter((s) => typeof s === "string") : [];
    };
    used();
    return {
      id: me,
      used,
      /** Throws where the device is full. */
      use: (slots: string) => store.setItem(list, JSON.stringify([slots, ...used()].slice(0, 300))),
      forget: (slots: string) => store.setItem(list, JSON.stringify(used().filter((s) => s !== slots))),
      /** Slots in which a save asked for room and was refused, empty again: the next one asks there. Given to one save only. */
      emptied: () => {
        const base = store.getItem(empty);
        store.setItem(empty, "");
        return validId(base) ? base : undefined;
      },
      keepEmpty: (base: string) => store.setItem(empty, base),
    };
  } catch {
    return;
  }
}
/** What the owner is asked before the first ones go. None now: the account is full, and the earlier days would. */
export function roomQuestion(going: Entry[]) {
  const worlds = new Map<string, { name: string; n: number }>();
  for (const r of going) worlds.set(r.world, { name: worlds.get(r.world)?.name ?? r.name, n: (worlds.get(r.world)?.n ?? 0) + 1 });
  const all = [...worlds.values()].sort((a, b) => b.n - a.n), some = all.slice(0, 4), rest = all.slice(4);
  return (!going.length ? "Your BitRelay storage is full. Let older versions make room for new ones?" : "Make room by letting " + (going.length === 1 ? "1 older version" : going.length.toLocaleString("en-US") + " older versions") + " go? " +
    some.map((w) => w.name + ": " + w.n).join(", ") + (rest.length ? ", and " + rest.reduce((n, w) => n + w.n, 0) + " in " + rest.length + " more" : "") + ".") +
    " Each world keeps its " + STAY.newest + " newest saves, the last save of each of " + STAY.days + " earlier days, and every version you named. When your storage is full, the earlier days go too." +
    " New saves then take the place of older ones, now and from here on. That can't be undone, and links to those versions stop working.";
}
/** About how much that is, for a person. */
export const roomWords = (bytes: number) => bytes >= 950_000 ? (bytes / 1e6).toFixed(1).replace(".0", "") + " MB" : Math.max(10, Math.round(bytes / 1e4) * 10) + " KB";
/**
 * What the owner is asked before a deleted world goes for good. `named`: versions kept by hand. They stay, or it is about one of
 * them alone (`only`). `door`: as in `deleteQuestion`.
 */
export function endQuestion(name: string, versions: number, bytes: number, named: string[], door?: string | null, only?: string) {
  const it = only === undefined ? versions === 1 ? "Its one version leaves" : "Its " + versions + " versions leave" : "It leaves";
  return (only === undefined ? "Delete " + name + " for good? " : "Delete “" + only + "” of " + name + " for good? You named this version to keep it. ") +
    it + " your account on all your devices" + (bytes ? " and free" + (only !== undefined || versions === 1 ? "s" : "") + " about " + roomWords(bytes) : "") + ". That can't be undone, and private links to " + (only === undefined && versions > 1 ? "them" : "it") + " stop working." +
    (named.length ? " " + (named.length > 3 ? named.length + " versions you named stay" : named.map((n) => "“" + n + "”").join(" and ") + (named.length === 1 ? " stays, because you named it" : " stay, because you named them")) + "." : "") +
    (door ? " Its public door “" + door + "” has a copy of its own and stays open to visitors." : door === null ? "" : " If it has a public door, that has a copy of its own and stays open.") +
    " Anything you published stays public.";
}
