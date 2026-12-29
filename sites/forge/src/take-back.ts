/**
 * "Take back what <name> did": the steps that put the world back as it stood before somebody's edits, as far as nothing was
 * built on them since. A piece goes back only while it still is as they left it, and while nothing that stays holds on to it.
 */
import { studio } from "./voxel/studio.js";
import { same, type Author, type Content } from "./workshop-names.js";
import { copied, put, type EditRecord, type Lists, type RecordStep, type What } from "./workshop-records.js";

/** `count`: how many pieces and settings go back. `stay`: how many of theirs don't, since something was done with them. */
export type GoesBack = { steps: RecordStep[]; count: number; stay: number };
type Piece = { what: What; name: string; was?: Content; is?: Content };

/** What this one holds on to: an effect at another effect or at a thing, a passage at its two rooms. */
function holdsOn(what: What, c: Content): [What, string][] {
  if (what === "joint") return (c as unknown as string[]).map((n) => ["block", n]);
  if (what !== "effect") return [];
  return [
    ...(["support", "pinA", "pinB"] as const).flatMap((k): [What, string][] => (c[k] ? [["effect", c[k] as string]] : [])),
    ...(["studioBody", "studioFace"] as const).flatMap((k): [What, string][] => (c[k] ? [["thing", (c[k] as { copy: string }).copy]] : [])),
  ];
}
/** What a world has from its first piece on, and can't be without: with that piece it came along, and nobody chose it. */
const begins = Object.entries(studio()).filter(([, v]) => !Array.isArray(v)), first = new Map(begins.map(([k, is]) => [k, { is } as Content]));
const alike = (a?: Content, b?: Content) => a === b || (!!a && !!b && same(a, b));

/** `edits`: theirs, in the order they were made. */
export function goesBack(now: Lists, edits: readonly EditRecord[]): GoesBack {
  const theirs = new Map<string, Piece>(), models = new Map<string, Content>();
  for (const e of edits) for (const step of e.steps) {
    const [op, what, name, value] = step;
    if (what === "model") { models.set(name, value); continue; }
    const from = op === "set" ? step[4] : op === "cut" ? value : what === "rest" ? first.get(name) : undefined, key = what + " " + name, had = theirs.get(key);
    // Changed by somebody else between two of theirs: only what they did after that can go.
    theirs.set(key, { what, name, was: had && alike(had.is, from) ? had.was : from, is: op === "cut" ? (what === "rest" ? first.get(name) : undefined) : value });
  }
  const all = [...theirs.values()].filter((p) => !alike(p.was, p.is));
  // Ground isn't taken back here: what was drawn over it would change its shape.
  let going = all.filter((p) => p.what !== "stroke" && alike(now[p.what].get(p.name) ?? (p.what === "rest" ? first.get(p.name) : undefined), p.is) && (p.what !== "thing" || !p.was || now.model.has(p.was.hash as string) || models.has(p.was.hash as string)));
  for (;;) {
    const then = copied(now);
    for (const s of steps(going, models, now)) put(then, s);
    const missing = new Set<string>();
    for (const what of ["effect", "joint"] as const) for (const [name, c] of then[what]) for (const [w, n] of holdsOn(what, c)) {
      if (then[w].has(n)) continue;
      // Either this one stays away, or what it holds on to stays.
      missing.add(w + " " + n);
      missing.add(what + " " + name);
    }
    const left = going.filter((p) => !missing.has(p.what + " " + p.name));
    if (left.length === going.length) break;
    going = left;
  }
  return { steps: steps(going, models, now), count: going.length, stay: all.length - going.length };
}
function steps(going: readonly Piece[], models: ReadonlyMap<string, Content>, now: Lists): RecordStep[] {
  const lacking = new Set(going.flatMap((p) => (p.what === "thing" && p.was && !now.model.has(p.was.hash as string) ? [p.was.hash as string] : [])));
  return [
    ...[...lacking].map((h): RecordStep => ["add", "model", h, models.get(h)!]),
    ...going.map(({ what, name, was, is }): RecordStep => (!was ? ["cut", what, name, is!] : !is ? ["add", what, name, was] : ["set", what, name, was, is])),
  ];
}

/** Everybody's edits that came in while a world was open, and which of them can still go. */
export type Back = { who: Author; key: string } & ({ is: "goes"; count: number; stay: number; steps: RecordStep[] } | { is: "older" });
/** An agent by name; a person's other devices are one. */
export const whoKey = (who: Author) => (who.kind === "agent" ? "agent " + who.name : "person");
export class CameIn {
  private edits: { e: EditRecord; who: Author; kept: boolean }[] = [];
  private took = new Set<string>();
  add(e: EditRecord, who: Author) { this.edits.push({ e, who, kept: false }); this.took.delete(whoKey(who)); }
  /** Part of a version now: from here on that version's own older ones are the way back. */
  kept(has: (e: EditRecord) => boolean) { for (const it of this.edits) if (has(it.e)) it.kept = true; }
  taken(key: string) { this.took.add(key); }
  get any() { return this.edits.length > 0; }
  /** Of whoever came in last. Taken back already, with nothing of theirs left standing: those before them. */
  now(lists: Lists): Back | undefined {
    const seen = new Set<string>();
    for (const { who } of [...this.edits].reverse()) {
      const key = whoKey(who);
      if (seen.has(key)) continue;
      seen.add(key);
      const its = this.edits.filter((i) => whoKey(i.who) === key), fresh = its.filter((i) => !i.kept).map((i) => i.e);
      const back = goesBack(lists, fresh);
      if (back.count) return { who, key, is: "goes", ...back };
      if (!this.took.has(key)) return { who, key, is: "older" };
    }
  }
}

/** Whose, in a sentence. */
export const whose = (who: Author) => (who.kind === "agent" ? who.name : "your other device");
/** The button, and what stands above it. */
export const takeBackLabel = (who: Author) => "Take back what " + whose(who) + " did";
export function takeBackWords(b: Back): string {
  if (b.is === "older") return "What " + whose(b.who) + " did can't be taken back by itself any more. Earlier versions have the world as it was.";
  const n = b.count === 1 ? "1 change" : b.count + " changes";
  return "Take back " + n + " by " + whose(b.who) + ". Undo brings them back." + (b.stay ? " " + (b.stay === 1 ? "1 stays, since it was" : b.stay + " stay, since they were") + " changed or built on afterwards." : "");
}
