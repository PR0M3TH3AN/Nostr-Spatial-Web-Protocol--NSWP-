// The object list. A model keeps its groups as a path on each part, so the
// list is read from the model and never saved beside it. The desk, the wrist
// and an agent change nesting through the same functions.
import type { Draft, Model, Part } from "./studio-model.js";
import { limit } from "./studio-model.js";

export const deepest = 8;
export const rootKey = "model";
/** What a model is called until somebody names it. */
export const NEW_MODEL = "New model";
export type Row = {
  key: string;
  kind: "model" | "group" | "part";
  /** How far in it stands: the model is 0. */
  level: number;
  label: string;
  /** The groups it is in, from the outside in. A group's own number is last. */
  path: number[];
  members: number[];
  part?: Part;
};

type Branch = { id: number; path: number[]; items: (Branch | Part)[] };
const isBranch = (n: Branch | Part): n is Branch => "items" in n;

/** Every row from the top down. Groups stand where their first part stands. */
export function rows(model: Model, name = ""): Row[] {
  const top: Branch = { id: 0, path: [], items: [] }, groups = new Map<string, Branch>([["", top]]);
  for (const p of model.parts) {
    let at = top;
    const path: number[] = [];
    for (const id of p.path ?? []) {
      path.push(id);
      let next = groups.get(path.join());
      if (!next) {
        next = { id, path: [...path], items: [] };
        groups.set(path.join(), next);
        at.items.push(next);
      }
      at = next;
    }
    at.items.push(p);
  }
  const out: Row[] = [{ key: rootKey, kind: "model", level: 0, label: name || NEW_MODEL, path: [], members: model.parts.map(p => p.id) }];
  const walk = (b: Branch, level: number): number[] => b.items.flatMap(n => {
    if (!isBranch(n)) {
      out.push({ key: "p" + n.id, kind: "part", level, label: n.name, path: n.path ?? [], members: [n.id], part: n });
      return [n.id];
    }
    const row: Row = { key: "g" + n.path.join("."), kind: "group", level, label: "Group " + n.id, path: n.path, members: [] };
    out.push(row);
    return row.members = walk(n, level + 1);
  });
  walk(top, 1);
  return out;
}

/** The row that is selected now. */
export function chosenKey(d: Draft) {
  const path = d.part.path ?? [], depth = d.selection.depth;
  return !depth ? rootKey : depth > path.length ? "p" + d.part.id : "g" + path.slice(0, depth).join(".");
}

export function choose(d: Draft, row: Row) {
  const index = d.model.parts.findIndex(p => p.id === row.members[0]);
  if (index < 0) return;
  d.index = index;
  d.selection.extra = [];
  d.selection.depth = row.kind === "model" ? 0 : row.kind === "group" ? row.path.length : deepest + 1;
}

/** Adds a row to what is selected, or takes it out again. The newest one is the active one. */
export function also(d: Draft, row: Row) {
  if (row.kind === "model") return choose(d, row);
  const s = d.selection, now = s.depth ? d.members.map(p => p.id) : [];
  if (row.members.every(id => now.includes(id))) {
    const rest = now.filter(id => !row.members.includes(id));
    if (!rest.length) return;
    d.index = d.model.parts.findIndex(p => p.id === rest.at(-1));
    s.depth = deepest + 1;
    s.extra = rest;
    return;
  }
  choose(d, row);
  s.extra = now;
}

/** Moves a part or a whole group into another group, or out to the top with an empty path. */
export function nest(d: Draft, row: Row, into: readonly number[]) {
  if (row.kind === "model") throw Error("The whole model can't go into a group.");
  const own = row.kind === "group" ? row.path : [];
  if (own.length && own.every((id, i) => into[i] === id)) throw Error("A group can't go into itself.");
  const outer = row.kind === "group" ? row.path.length - 1 : row.path.length;
  const moved = new Set(row.members);
  d.change(m => {
    if (into.length && !m.parts.some(p => !moved.has(p.id) && into.every((id, i) => p.path?.[i] === id)))
      throw Error("That group isn't there any more.");
    for (const p of m.parts) {
      if (!moved.has(p.id)) continue;
      const path = [...into, ...(p.path ?? []).slice(outer)];
      if (path.length > deepest) throw Error("Use up to eight levels of groups.");
      if (path.length) p.path = path;
      else delete p.path;
    }
  });
  d.selection.depth = row.kind === "group" ? into.length + 1 : deepest + 1;
}

/** Puts these parts into one new group, inside the groups they already share. */
export function gather(d: Draft, ids: readonly number[]) {
  const set = new Set(ids), parts = d.model.parts.filter(p => set.has(p.id));
  if (parts.length < 2) throw Error("Choose two or more parts first.");
  const shared: number[] = [];
  for (let i = 0; ; i++) {
    const id = parts[0].path?.[i];
    if (id === undefined || parts.some(p => p.path?.[i] !== id)) break;
    // A group picked whole goes in whole, not inside itself.
    if (d.model.parts.every(p => p.path?.[i] !== id || set.has(p.id))) break;
    shared.push(id);
  }
  d.change(m => {
    const group = m.next++;
    for (const p of m.parts) {
      if (!set.has(p.id)) continue;
      const path = [...shared, group, ...(p.path ?? []).slice(shared.length)];
      if (path.length > deepest) throw Error("Use up to eight levels of groups.");
      p.path = path;
    }
    return m.parts.findIndex(p => set.has(p.id));
  });
  d.selection.depth = shared.length + 1;
  d.selection.marked = [];
  d.selection.extra = [];
}

/** A copy of all that is selected beside it, with groups of its own. */
export function duplicate(d: Draft) {
  const members = d.members, depth = d.selection.depth, one = depth > (d.part.path?.length ?? 0);
  if (d.model.parts.length + members.length > limit) throw Error("A model holds up to " + limit + " parts.");
  const ids = new Set(members.map(p => p.id));
  d.change(m => {
    const first = m.parts.length, groups = new Map<number, number>();
    for (const p of m.parts.slice()) {
      if (!ids.has(p.id)) continue;
      const copy = structuredClone(p);
      copy.id = m.next++;
      if (copy.recipe) copy.recipe[1].id = copy.id;
      // A part copied by itself stays in its group. A group gets its own copy of every group inside.
      if (!one) copy.path = copy.path?.map((id, i) => {
        if (i < depth - 1) return id;
        if (!groups.has(id)) groups.set(id, m.next++);
        return groups.get(id)!;
      });
      if (!copy.path) delete copy.path;
      copy.x += copy.x > 360 ? -40 : 40;
      m.parts.push(copy);
    }
    return first;
  });
  if (one && members.length > 1) d.selection.extra = d.model.parts.slice(-members.length).map(p => p.id);
  else d.selection.extra = [];
}

/** Takes away all that is selected. One part always stays. */
export function erase(d: Draft) {
  const ids = new Set(d.members.map(p => p.id));
  if (ids.size === d.model.parts.length) throw Error("A model keeps at least one part. Start a new model instead.");
  d.change(m => {
    if (ids.has(m.grip ?? -1)) delete m.grip;
    const at = m.parts.findIndex(p => ids.has(p.id));
    m.parts = m.parts.filter(p => !ids.has(p.id));
    return Math.min(at, m.parts.length - 1);
  });
  d.selection.depth = deepest + 1;
  d.selection.marked = [];
  d.selection.extra = [];
}

export function rename(d: Draft, words: string) {
  const name = words.trim().replace(/\s+/g, " ");
  if (!/^[A-Za-z0-9 -]{1,28}$/.test(name)) throw Error("Use up to 28 letters, numbers, spaces and hyphens.");
  d.change((_, p) => { p.name = name; });
}

/** Something to start from that isn't the lantern: one box of 10 cm on the stand. */
export const blank = (): Model => ({ version: 1, next: 2, parts: [
  { id: 1, name: "Box", shape: "Box", finish: "Porcelain", x: 0, y: 50, z: 0, width: 100, height: 100, depth: 100, yaw: 0 },
] });
