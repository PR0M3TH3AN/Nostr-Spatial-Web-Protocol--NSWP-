/**
 * The edits after a version, as they stand in the account: one save slot for each world, written over each time. Opening a
 * world is always the version and its edits. Whoever can't read them says so, and saves nothing over them.
 *
 *   { v: 1, on: <the version, by stampOf>, upTo: { <tag>: <last number> }, edits: <gzip, base64: a list of edits> }
 *
 * `on` and `upTo` can be read without unpacking: a version that holds all of `upTo` has every one of these edits in it.
 */
import { covers, hash, isTag, numberOf } from "./lasting-table.js";
import { MAX_BYTES, pack, unpack } from "./library.js";
import { NewerForm, Unreadable } from "./streamed.js";
import type { Content } from "./workshop-names.js";
import { whats, type EditRecord, type RecordStep } from "./workshop-records.js";

export const editsSlot = (world: string) => "fg-e-" + world;
export type Slot = { on: string; upTo: Record<string, number>; edits: EditRecord[] };

/** Unpacked. A slot holds 32 KB packed, and what packs a hundred times as small isn't work anybody did. */
const MOST = 4 * MAX_BYTES;
type Point = [number, number, number];
const lines = ["pointsMm", "points"] as const;
/** The points of a stroke as steps from one to the next: most are small numbers, which pack to nearly half. */
function stepped(v: Content): Content {
  const k = lines.find((l) => Array.isArray(v[l]) && (v[l] as Point[]).every((p) => Array.isArray(p) && p.length === 3 && p.every(Number.isSafeInteger)));
  if (!k) return v;
  const all = v[k] as Point[];
  return { ...v, [k]: { steps: all.flatMap((p, i) => (i ? p.map((n, j) => n - all[i - 1][j]) : p)) } };
}
function whole(v: Content): Content {
  const k = lines.find((l) => Array.isArray((v[l] as { steps?: unknown } | undefined)?.steps));
  if (!k) return v;
  const flat = (v[k] as { steps: number[] }).steps, out: Point[] = [];
  if (flat.length % 3 || !flat.every(Number.isSafeInteger)) throw new Unreadable();
  for (let i = 0; i < flat.length; i += 3) out.push([0, 1, 2].map((j) => flat[i + j] + (i ? out[i / 3 - 1][j] : 0)) as Point);
  return { ...v, [k]: out };
}
const lined = (s: RecordStep, change: (v: Content) => Content) => (s[1] !== "stroke" && s[1] !== "mark" ? s : s.map((v, i) => (i === 3 || (i === 4 && s[0] === "set") ? change(v as Content) : v)) as RecordStep);

const good = (n: unknown): n is number => Number.isSafeInteger(n) && (n as number) >= 0, plain = (v: unknown): v is Content => !!v && typeof v === "object";
/** An edit this Forge knows in full. A step it doesn't know would leave the world without a part of somebody's work. */
export function readEdit(input: unknown): EditRecord {
  const e = input as EditRecord;
  if (!plain(e) || e.v !== 1) throw new NewerForm();
  const { tag, n } = numberOf(String(e.n));
  if (!good(e.prev) || (e.knew !== undefined && !(plain(e.knew) && !Array.isArray(e.knew) && Object.entries(e.knew).every(([by, last]) => isTag(by) && by !== e.by && good(last) && last > 0)))) throw new NewerForm();
  if (!isTag(tag) || !good(n) || n < 1 || e.prev >= n || e.by !== tag || !good(e.t) || !good(e.at) || typeof e.on !== "string" || !Array.isArray(e.steps)) throw new Unreadable();
  for (const s of e.steps) {
    if (!Array.isArray(s) || !["add", "set", "cut"].includes(s[0]) || !whats.includes(s[1])) throw new NewerForm();
    if (typeof s[2] !== "string" || !plain(s[3]) || (s[0] === "set" && !plain(s[4])) || (s[0] === "add" && s[4] !== undefined && typeof s[4] !== "string")) throw new Unreadable();
  }
  return e;
}
const upTo = (edits: readonly EditRecord[]) => { const all: Slot["upTo"] = {}; for (const e of edits) all[e.by] = Math.max(all[e.by] ?? 0, numberOf(e.n).n); return all; };
export async function packEdits(on: string, edits: readonly EditRecord[]): Promise<string> {
  const text = JSON.stringify(edits.map((e) => ({ ...e, steps: e.steps.map((s) => lined(s, stepped)) })));
  return JSON.stringify({ v: 1, on, upTo: upTo(edits), edits: await pack(new TextEncoder().encode(text), MOST) });
}
/** What stands before the edits, which every Forge from this one on can read of its own form. */
export function readSlotHead(text: string): Omit<Slot, "edits"> & { edits: string } {
  let o: { v?: unknown; on?: unknown; upTo?: Slot["upTo"]; edits?: unknown };
  try { o = JSON.parse(text); } catch { throw new NewerForm(); }
  if (!plain(o) || o.v !== 1) throw new NewerForm();
  if (!hash(o.on) || !plain(o.upTo) || !Object.entries(o.upTo).every(([tag, n]) => isTag(tag) && good(n)) || typeof o.edits !== "string") throw new NewerForm();
  return { on: o.on, upTo: o.upTo!, edits: o.edits };
}
export async function readEdits(text: string): Promise<Slot> {
  const head = readSlotHead(text);
  let all: unknown;
  try { all = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(await unpack(head.edits, MOST))); } catch { throw new NewerForm(); }
  if (!Array.isArray(all)) throw new NewerForm();
  const edits = all.map((e) => { const r = readEdit(e); return { ...r, steps: r.steps.map((s) => lined(s, whole)) }; });
  if (!covers(upTo(edits), head.upTo)) throw new NewerForm();
  return { ...head, edits };
}

/**
 * Edits from several places as one row, the same one everywhere: none twice, and each after all that its page knew of when
 * it was made. Those made at once, on two devices, come in an order that means nothing.
 */
export function inOrder(...sets: readonly EditRecord[][]): EditRecord[] {
  const by = new Map<string, Map<number, EditRecord>>();
  for (const e of sets.flat()) { let mine = by.get(e.by); if (!mine) by.set(e.by, (mine = new Map())); mine.set(numberOf(e.n).n, e); }
  return [...by.values()].flatMap((mine) => [...mine.values()]).sort((a, b) => a.t! - b.t! || (a.by < b.by ? -1 : a.by > b.by ? 1 : numberOf(a.n).n - numberOf(b.n).n));
}
