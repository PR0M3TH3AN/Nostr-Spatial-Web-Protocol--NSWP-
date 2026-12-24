import { isHex64 } from "@nswp/core";
import { id, pack, title, unpack, validId, type Entry } from "./library.js";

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
/** Slots are used this long after they were let go at the earliest: two devices that let go at once see by then whose they are. */
export const SETTLED = 2 * 60_000;
/** Another device may take over slots nobody used for this long. A save under way never works longer without looking again. */
export const UNUSED = 60 * 60_000;
const MOST = { kept: 200, gone: 600, free: 128 };

/** A version kept by hand, or no longer (no name). The latest decision holds. */
export type Kept = { event: string; at: number; name: string | null };
/** The slots of a version let go. `event` is what its first slot held then, "" if nothing. `by`: the device that may use it, since `at`. */
export type Free = { event: string; base: string; n: number; by: string; at: number };
export type Older = {
  /** When the owner pressed to let older versions go for the first time. 0: nothing goes. */
  agreed: number;
  kept: Kept[];
  /** The versions let go, newest first. */
  gone: { event: string; at: number }[];
  free: Free[];
};
export const none = (): Older => ({ agreed: 0, kept: [], gone: [], free: [] });

const time = (n: unknown): n is number => Number.isSafeInteger(n) && (n as number) >= 0 && (n as number) <= 8640000000000000;
export async function packOlder(o: Older) {
  const rows = {
    format: "forge-older/1", agreed: o.agreed,
    kept: mergeKept(o.kept).slice(0, MOST.kept).map((k) => [k.event, k.at, k.name]),
    gone: o.gone.slice(0, MOST.gone).map((g) => [g.event, g.at]),
    free: o.free.slice(0, MOST.free).map((f) => [f.event, f.base, f.n, f.by, f.at]),
  };
  return "fg1:" + (await pack(new TextEncoder().encode(JSON.stringify(rows))));
}
/** Throws for anything it doesn't know in full: then nothing is let go and nothing is written over. */
export async function unpackOlder(text: string): Promise<Older> {
  const o = text.startsWith("fg1:") ? JSON.parse(new TextDecoder().decode(await unpack(text.slice(4)))) : null;
  if (o?.format !== "forge-older/1" || !time(o.agreed) || ![o.kept, o.gone, o.free].every(Array.isArray)) throw Error("Unknown list of older versions.");
  const all = <T>(rows: unknown[][], good: (r: any[]) => boolean, make: (r: any[]) => T) => rows.map((r) => {
    if (!Array.isArray(r) || !good(r)) throw Error("Damaged list of older versions.");
    return make(r);
  });
  return {
    agreed: o.agreed,
    kept: all(o.kept, ([e, at, name]) => isHex64(e) && time(at) && (name === null || !!title(name)), ([event, at, name]) => ({ event, at, name: name === null ? null : title(name) })),
    gone: all(o.gone, ([e, at]) => isHex64(e) && time(at), ([event, at]) => ({ event, at })),
    free: all(o.free, ([e, base, n, by, at]) => (e === "" || isHex64(e)) && validId(base) && Number.isInteger(n) && n > 0 && n <= 64 && validId(by) && time(at),
      ([event, base, n, by, at]) => ({ event, base, n, by, at })),
  };
}
export function mergeKept(...sets: Kept[][]): Kept[] {
  const seen = new Map<string, Kept>();
  for (const k of sets.flat()) if (!seen.has(k.event) || k.at > seen.get(k.event)!.at) seen.set(k.event, k);
  return [...seen.values()].sort((a, b) => b.at - a.at || a.event.localeCompare(b.event));
}
export const keptName = (o: Older | undefined, event?: string) => o?.kept.find((k) => k.event === event)?.name ?? null;

const day = (ms: number) => new Date(ms).toDateString();
/**
 * The versions of one world that may go: all but the newest few, the last one of each of the few latest days before
 * those, the ones kept by hand, and the ones in use (`open`, by their hash). Only versions the account has count.
 */
export function mayGo(rows: Entry[], o: Older, open: ReadonlySet<string> = new Set()): Entry[] {
  const mine = rows.filter((r) => r.event).sort((a, b) => b.date - a.date || a.root.localeCompare(b.root));
  const first = mine.slice(0, STAY.newest), rest = mine.slice(STAY.newest), days = new Set<string>();
  // A day that the newest ones already reach back to isn't an earlier one.
  const reached = first.length ? day(first.at(-1)!.date) : "";
  return rest.filter((r) => {
    const d = day(r.date);
    if (d !== reached && !days.has(d) && days.size < STAY.days) return days.add(d), false;
    return !keptName(o, r.event) && !open.has(r.root);
  });
}
/** The same for every world, with the worlds it is about. A version two rows share stays. */
export function allThatMayGo(rows: Entry[], o: Older, open?: ReadonlySet<string>): Entry[] {
  const uses = new Map<string, number>();
  for (const r of rows) if (r.event) uses.set(r.event, (uses.get(r.event) ?? 0) + 1);
  return [...new Set(rows.map((r) => r.world))].flatMap((w) => mayGo(rows.filter((r) => r.world === w), o, open)).filter((r) => uses.get(r.event!) === 1);
}
/** Without the versions let go, which a device may still have in its own list. */
export function withoutGone(rows: Entry[], o?: Older): Entry[] {
  if (!o?.gone.length) return rows;
  const gone = new Set(o.gone.map((g) => g.event));
  return rows.filter((r) => !r.event || !gone.has(r.event));
}
/** This device's free slots that can be used by now, the best fitting for `n` pieces first. */
export function fitting(o: Older, by: string, n: number, now = Date.now()): Free[] {
  return o.free.filter((f) => f.by === by && now - f.at >= SETTLED).sort((a, b) => Math.abs(a.n - n) - Math.abs(b.n - n) || b.n - a.n || a.at - b.at);
}
/** Slots nobody has used for long become this device's. It can use them once that has settled. */
export function takeOver(o: Older, by: string, now = Date.now()): Older {
  return { ...o, free: o.free.map((f) => (f.by !== by && now - f.at >= UNUSED ? { ...f, by, at: now } : f)) };
}
/** This device's number and the slots it used, where the browser keeps such things. Else there is none, and nothing goes. */
export function thisDevice(store: Pick<Storage, "getItem" | "setItem">, prefix: string) {
  try {
    const name = "forge:this-device", list = prefix + "used";
    if (!validId(store.getItem(name))) store.setItem(name, id());
    const me = store.getItem(name);
    if (!validId(me)) return;
    const used = (): string[] => {
      const all: unknown = JSON.parse(store.getItem(list) ?? "[]");
      return Array.isArray(all) ? all.filter((s) => typeof s === "string") : [];
    };
    used();
    return { id: me, used, use: (slots: string) => store.setItem(list, JSON.stringify([slots, ...used()].slice(0, 300))) };
  } catch {
    return;
  }
}
/** What the owner is asked before the first ones go. */
export function roomQuestion(going: Entry[]) {
  const worlds = new Map<string, { name: string; n: number }>();
  for (const r of going) worlds.set(r.world, { name: worlds.get(r.world)?.name ?? r.name, n: (worlds.get(r.world)?.n ?? 0) + 1 });
  const all = [...worlds.values()].sort((a, b) => b.n - a.n), some = all.slice(0, 4), rest = all.slice(4);
  return "Make room by letting " + (going.length === 1 ? "1 older version" : going.length.toLocaleString("en-US") + " older versions") + " go? " +
    some.map((w) => w.name + ": " + w.n).join(", ") + (rest.length ? ", and " + rest.reduce((n, w) => n + w.n, 0) + " in " + rest.length + " more" : "") +
    ". Each world keeps its " + STAY.newest + " newest saves, the last save of each of " + STAY.days + " earlier days, and every version you named." +
    " New saves then take the place of older ones, now and from here on. That can't be undone.";
}
