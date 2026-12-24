/**
 * What a command did, as one record: plain JSON, in the form the streamed saves are to write. Pieces go by their lasting
 * names, never by their place in a list, and `was` tells how a piece stood before, so that a job can be taken back or
 * shown without opening an older version. In memory only: nothing here is saved.
 */
import type { Asset } from "./studio-assets.js";
import type { Studio } from "./voxel/studio.js";
import { items, sorts, type Content, type Names } from "./workshop-names.js";

/**
 * The lists a step can speak of, said once. Two of them the recipe can't hold as they are here: a `joint` is a pair of
 * places in the list of blocks there and a pair of names here, and a `model` is named by its hash. A `thing` is one copy:
 * its pose and its model's hash.
 */
export const whats = [...sorts, "model", "joint"] as const;
export type What = (typeof whats)[number];
export type RecordStep = ["add", What, string, Content] | ["set", What, string, Content, Content] | ["cut", What, string, Content];
/** `n`: from the same count as the pieces' names. `by`: the author's tag. `at`: seconds. `on`: the root of the saved version this began from, or "". */
export type EditRecord = { v: 1; n: string; by: string; at: number; on: string; job?: string; steps: RecordStep[] };

export type Lists = Record<What, Map<string, Content>>;
type Hold = { effect: number; as: "studioBody" | "studioFace"; thing: string };
/** A layout by names. `done`: the last record of each author in it. */
export type State = { rest: Studio; lists: Lists; holds: Hold[]; done: Record<string, number> };

export function read(s: Studio, names: Names, done: State["done"] = {}): State {
  const lists = Object.fromEntries(whats.map((w) => [w, new Map()])) as Lists, name = (piece: object) => names.of(piece)!;
  for (const i of items(s)) lists[i.sort].set(name(i.piece), i.content);
  for (const a of s.models ?? []) lists.model.set(a.hash, a.model as unknown as Content);
  for (const pair of s.joints ?? []) { const both = pair.map((i) => name(s.blocks[i])).sort(); lists.joint.set(both.join("+"), both as unknown as Content); }
  // Effects point at a copy by its place in the list.
  const holds = (s.effects ?? []).flatMap((e, effect) => (["studioBody", "studioFace"] as const).flatMap((as): Hold[] => {
    const pose = e[as] && s.models?.find((a) => a.hash === e[as]!.hash)?.poses[e[as]!.copy];
    return pose ? [{ effect, as, thing: name(pose) }] : [];
  }));
  return { rest: s, lists, holds, done };
}
/** The layout again, unchecked, in the order of the names. */
export function write({ rest, lists, holds }: State): Studio {
  const { blocks: _b, lights: _l, plants: _p, signs: _s, decals: _d, models: _m, joints: _j, ...settings } = rest;
  const all = <T>(w: What) => [...lists[w].values()] as unknown as T[], some = (key: string, list: unknown[]) => (list.length ? { [key]: list } : {});
  const at = new Map([...lists.block.keys()].map((n, i) => [n, i])), copies = new Map<string, number>(), models = new Map(all<Asset["model"]>("model").map((model, i) => { const hash = [...lists.model.keys()][i]; return [hash, { hash, model, poses: [] } as Asset]; }));
  for (const [name, { hash, ...pose }] of lists.thing) copies.set(name, models.get(hash as string)!.poses.push(pose as unknown as Asset["poses"][number]) - 1);
  const joints = all<[string, string]>("joint").map((pair) => pair.map((n) => at.get(n)!)).filter((pair) => !pair.includes(undefined!));
  const effects = rest.effects && [...rest.effects];
  for (const { effect, as, thing } of holds) {
    if (!copies.has(thing)) throw Error("That thing has physics or paint of its own. It can only be removed by hand.");
    effects![effect] = { ...effects![effect], [as]: { ...effects![effect][as], copy: copies.get(thing)! } };
  }
  return { ...settings, blocks: all("block"), lights: all("light"), ...some("plants", all("plant")), ...some("signs", all("sign")), ...some("decals", all("decal")), ...some("models", [...models.values()].filter((a) => a.poses.length)), ...some("joints", joints), ...(effects ? { effects } : {}) } as Studio;
}

/** One step, on lists of one's own. Something that has gone isn't brought back by changing it. */
export function put(lists: Lists, [op, what, name, value]: RecordStep) {
  if (op === "cut") lists[what].delete(name);
  else if (op === "add" || lists[what].has(name)) lists[what].set(name, value);
}
export const copied = (lists: Lists) => Object.fromEntries(whats.map((w) => [w, new Map(lists[w])])) as Lists;
export const numberOf = (n: string) => ({ tag: n.slice(0, n.lastIndexOf("-")), n: Number(n.slice(n.lastIndexOf("-") + 1)) });
/** Pure: the state after a record. An author's records come in the order of their numbers, so one that is in already changes nothing. */
export function applyRecord(state: State, r: EditRecord): State {
  const { tag, n } = numberOf(r.n);
  if (n <= (state.done[tag] ?? 0)) return state;
  const lists = copied(state.lists);
  for (const step of r.steps) put(lists, step);
  return { ...state, lists, done: { ...state.done, [tag]: n } };
}
