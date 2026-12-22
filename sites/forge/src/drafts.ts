import type { Entry } from "./library.js";

/** A drawing kept on this device that no list shows. `roots`: every state of it kept here that isn't in a list. */
export interface Draft { root: string; roots: string[]; strokes: number; placed: number; seed: number; side: number; newer: boolean }
type State = { root: string; tokens: string[]; strokes: number; placed: number; size: number; seed: number; side: number; newer: boolean };

const parts = ["blocks", "plants", "entities", "effects", "signs", "marks", "models", "zones"] as const;
/** What one kept state says of itself. Read without checking it: one from a newer Forge must be found too. */
function stateOf(root: string, text: string, reads: number): State | undefined {
  let r;
  try { r = JSON.parse(text); } catch { return; }
  if (!r || typeof r !== "object" || !Array.isArray(r.boundsMm) || !Array.isArray(r.edits)) return;
  const base = JSON.stringify([r.seed, r.boundsMm[0], r.boundsMm[3], r.district ?? null]), tokens: string[] = [];
  let placed = 0;
  if (r.edits.length) tokens.push(base + "e" + JSON.stringify(r.edits[0]));
  for (const k of parts) {
    const list = r.studio?.[k];
    if (!Array.isArray(list) || !list.length) continue;
    placed += list.length;
    tokens.push(base + k + JSON.stringify(list[0]));
  }
  if (!tokens.length) return;
  return { root, tokens, strokes: r.edits.length, placed, size: text.length, seed: Number(r.seed) || 0,
    side: Math.round((r.boundsMm[3] - r.boundsMm[0]) / 1000) || 0, newer: r.format > reads };
}
const further = (a: State, b: State) => a.strokes - b.strokes || a.placed - b.placed || a.size - b.size;

/**
 * Every stroke keeps its own state, so states that began the same way are one drawing, and only the furthest is told.
 * A drawing whose furthest state is in a list, or is the one on screen, is not lost.
 */
export async function unsaved(roots: string[], body: (root: string) => Promise<string | null>, listed: Pick<Entry, "root">[], onScreen: string | null, reads: number): Promise<Draft[]> {
  const known = new Set(listed.map((r) => r.root)), groups = new Set<State[]>(), at = new Map<string, State[]>();
  for (const root of roots) {
    const text = await body(root), state = text && stateOf(root, text, reads);
    // A large world takes a moment to read: the page draws between two of them.
    await new Promise((go) => setTimeout(go));
    if (!state) continue;
    const mine: State[] = [state];
    for (const t of state.tokens) {
      const old = at.get(t);
      if (old && groups.delete(old)) mine.push(...old);
    }
    groups.add(mine);
    for (const s of mine) for (const t of s.tokens) at.set(t, mine);
  }
  const lost: State[][] = [];
  for (const g of groups) {
    g.sort((a, b) => further(b, a) || a.root.localeCompare(b.root));
    if (!known.has(g[0].root) && !g.some((s) => s.root === onScreen)) lost.push(g);
  }
  return lost.sort((a, b) => further(b[0], a[0])).map((g) => ({
    root: g[0].root, roots: g.map((s) => s.root).filter((r) => !known.has(r)),
    strokes: g[0].strokes, placed: g[0].placed, seed: g[0].seed, side: g[0].side, newer: g[0].newer,
  }));
}
