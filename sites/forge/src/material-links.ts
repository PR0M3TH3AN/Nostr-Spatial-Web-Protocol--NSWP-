import type { UiAction } from "nswp-sdk/ui";
import type { Finishes, Slot } from "./environment.js";
import { isPath, piecesOf } from "./voxel/frame.js";
import { ownSkins } from "./voxel/skins.js";
import type { Block, Studio } from "./voxel/studio.js";

// One way into the shared material editor from everything that carries a
// material: brushes, selected walls, rooms, floors and paths, roads,
// sidewalks, ground paint and water. A slot is shared by everything that
// uses it, so each link says who else changes with it.
export type MaterialBack = { label: string; go: () => void };
export type MaterialEditor = { focus(slot: Slot, back?: MaterialBack, view?: "ground", set?: number): void };

const plural = (n: number, one: string, many = one + "s") => n + " " + (n === 1 ? one : many);

/** Every thing in the world that a person counts as one, a long path of several pieces too. */
function things(blocks: Block[]) {
  const seen = new Set<number>();
  return blocks.filter((b, i) => {
    if (seen.has(i)) return false;
    if (isPath(b)) for (const k of piecesOf(blocks, i)) seen.add(k);
    return true;
  });
}
/** Whether a change of the shared material shows on this piece. One with its own surface and color keeps both. */
const takes = (b: Block, slot: Slot) => (b.finish === slot && !((b.cladding || b.look) && b.tint !== undefined)) || ownSkins(b).some((k) => k.finish === slot);
type Sharing = Pick<Studio, "blocks" | "surface">;
/** How many pieces a change of a shared material shows on, and whether the ground has it too. */
export const sharedBy = (s: Sharing, slot: Slot) => ({ pieces: things(s.blocks).filter((b) => takes(b, slot)).length, ground: s.surface === slot });
/** The press that changes a shared material, with how many pieces it changes: "Change all 6 orange pieces ›". */
export function sharedWords(s: Sharing, slot: Slot) {
  const { pieces: n, ground } = sharedBy(s, slot), also = ground ? " and the ground" : "";
  return (n > 1 ? `Change all ${n} ${slot} pieces${also}` : n && ground ? `Change the ${slot} piece and the ground` : `Edit the ${slot} material`) + " ›";
}

/** Who uses a slot in this world, in plain words. */
export function materialUsers(s: Studio, slot: Slot) {
  const parts: string[] = [];
  if (slot === "gray" || slot === "orange") {
    const count = { room: 0, wall: 0, floor: 0, path: 0, shape: 0 };
    for (const b of things(s.blocks)) if (b.finish === slot) count[b.sketch?.width ? "path" : b.type]++;
    if (count.room) parts.push(plural(count.room, "room"));
    if (count.wall) parts.push(plural(count.wall, "wall"));
    if (count.floor) parts.push(plural(count.floor, "floor"));
    if (count.path) parts.push(plural(count.path, "path"));
    if (count.shape) parts.push(plural(count.shape, "shape"));
    if (s.surface === slot) parts.push("the flat terrain");
  } else if (slot === "sidewalk") {
    const n = s.marks?.filter((m) => m.kind === "road" && (m.road?.surface === "sidewalk" || (m.road?.walk ?? 0) > 0)).length ?? 0;
    if (n) parts.push(plural(n, "road stroke"));
  } else if (slot === "asphalt" || slot === "dirt" || slot === "gravel" || slot === "cobble") {
    const n = s.marks?.filter((m) => m.kind === "road" && m.road?.surface === slot).length ?? 0;
    if (n) parts.push(plural(n, "road stroke"));
  } else if (slot === "grass" || slot === "soil" || slot === "rock" || slot === "sand" || slot === "accent") {
    if (s.surface === "natural" && slot !== "accent") parts.push("the natural ground layers");
    const kind = slot === "accent" ? "mineral" : slot;
    const n = s.marks?.filter((m) => m.kind === kind).length ?? 0;
    if (n) parts.push(plural(n, "painted stroke"));
  } else if (slot === "water" || slot === "deep" || slot === "shore" || slot === "bed") {
    const n = s.marks?.filter((m) => m.kind === "pond" || m.kind === "river").length ?? 0;
    if (n || s.sea !== undefined) parts.push(s.sea !== undefined ? "the water level" : plural(n, "water stroke"));
  }
  const faces = s.blocks.reduce((n, b) => n + ownSkins(b).filter((k) => k.finish === slot).length, 0);
  if (faces) parts.push(plural(faces, "single wall face"));
  if (!parts.length) return "Not used in this world yet.";
  return "Used by " + parts.join(", ") + ". Changes apply to all of them.";
}

/** Take a slot back to the kit's own material. */
export function resetFinish(p: Finishes, slot: Slot) {
  delete p.finishes?.[slot];
  if (!Object.values(p.finishes ?? {}).some((v) => v.pattern === "image")) delete p.tile;
  if (p.finishes && !Object.keys(p.finishes).length) delete p.finishes;
}

type LinkOptions = {
  id: string;
  hidden: () => boolean;
  slot: () => Slot;
  /** What the link is on, for "Back to …". */
  owner: () => string;
  name: (slot: Slot) => string;
  color: (slot: Slot) => string;
  open: (slot: Slot, owner: string) => void;
  /** For a building piece: the link's own words. It has its own choices right above, so there is no second row to the shared material. */
  words?: (slot: Slot) => string;
  /** An optional way to take the material off this thing. */
  remove?: { label: string | (() => string); hidden: () => boolean; act: () => void | Promise<void> };
};
export function materialLink(add: (a: UiAction) => void, o: LinkOptions) {
  add({
    id: o.id,
    kind: "swatch",
    hidden: () => !!o.words || o.hidden(),
    label: () => "Material · " + o.name(o.slot()),
    color: () => o.color(o.slot()),
    act: () => o.open(o.slot(), o.owner()),
  });
  add({
    id: o.id + "-edit",
    hidden: o.hidden,
    label: () => o.words?.(o.slot()) ?? "Edit in material editor ›",
    act: () => o.open(o.slot(), o.owner()),
  });
  if (o.remove) {
    const r = o.remove;
    add({ id: o.id + "-remove", hidden: () => o.hidden() || r.hidden(), label: r.label, act: r.act });
  }
}
