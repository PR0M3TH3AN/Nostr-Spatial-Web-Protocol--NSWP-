/**
 * The characters of a level when two changed them without knowing of each other, each on a device of their own: whom each of them
 * placed, changed or took away. As with the paint (effect-join.ts), what the later one did goes onto what is there by now.
 */
import { chrLimit, type ChrAnchor } from "./character-level-data.js";
import { text } from "./workshop-names.js";

const alike = (a: unknown, b: unknown) => a === b || text(a) === text(b);
/** Settings that only fit together: a place is one thing, and with a floor of its own. */
const parts = [["x", "y", "z"], ["turn"], ["size"], ["mode"], ["ring"], ["who"]] as const;

/** `now` with what somebody changed from `was` to `is`. A level has room for so many: those that don't fit any more stay out. */
export function joinCast(was: readonly ChrAnchor[] = [], is: readonly ChrAnchor[] = [], now: readonly ChrAnchor[] = []): ChrAnchor[] | undefined {
  const before = new Map(was.map((a) => [a.id, a])), after = new Map(is.map((a) => [a.id, a]));
  // One that somebody took away isn't brought back by changing it.
  const out = now.filter((a) => !before.has(a.id) || after.has(a.id)).map((a) => {
    const from = before.get(a.id), to = after.get(a.id);
    if (!from || !to || alike(from, to)) return a;
    const next: Record<string, unknown> = { ...a };
    for (const keys of parts) if (keys.some((k) => from[k] !== to[k])) for (const k of keys) next[k] = to[k];
    return next as ChrAnchor;
  });
  for (const a of is) {
    if (before.has(a.id) || out.length >= chrLimit) continue;
    const there = out.find((b) => b.id === a.id);
    if (there && alike(there, a)) continue;
    let id = a.id;
    while (out.some((b) => b.id === id)) id = (id % 2147483647) + 1;
    out.push({ ...a, id });
  }
  return out.length ? out : undefined;
}
