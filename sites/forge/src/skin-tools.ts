import type { UiAction } from "nswp-sdk/ui";
import { baseColor, names, type appearance } from "./appearance-tools.js";
import { original } from "./catalog.js";
import type { Forge } from "./forge.js";
import { wallMaterials } from "./new-kinds.js";
import { sliderStep } from "./slider-steps.js";
import type { Host } from "./voxel/openings.js";
import { beside, isFlat, ownSkin, patternsOnWalls, placing, placingLimits, putSkin, skinOf, wallSlots, type Flat, type Placing, type Side, type Skin } from "./voxel/skins.js";
import type { Block, Studio } from "./voxel/studio.js";

const sides = ["both", "out", "in"] as const;
const sideNames = { both: "Both sides", out: "Outside", in: "Inside" };
const nobody: Block = { type: "room", x: 0, y: 0, z: 0, w: 3000, d: 3000, h: 2500, thickness: 200, finish: "gray" };
const cycle = <T>(all: readonly T[], v: T) => all[(all.indexOf(v) + 1) % all.length]!;

type Environment = Pick<ReturnType<typeof appearance>, "slider" | "link">;
export type SkinTools = {
  add: (row: UiAction) => void;
  change: (edit: (s: Studio) => void) => Promise<void>;
  environment: Environment;
  /** The wall that was chosen by pointing at it, or the entrance's where none was. */
  wall: () => Host;
  gone: () => boolean;
  /** Not a chosen room, or another tool. */
  hidden: () => boolean;
  refresh: () => void;
};

/** The rows for one wall, floor or ceiling: its material, where the pattern lies on it, and back to the room's own. */
export function skinTools(f: Forge, { add, change, environment, wall, gone, hidden: noRoom, refresh }: SkinTools) {
  const b = f.blockout;
  let flat: Flat | undefined, which: (typeof sides)[number] = "both";
  // A row's words may be read while it is hidden, with nothing chosen.
  const room = () => b.selectedBlock ?? nobody;
  const closed = () => !wallMaterials.open || noRoom();
  const on = (): Host | Flat => (flat === "ceiling" && !room().roof ? "floor" : (flat ?? wall()));
  const faces = (): (Side | undefined)[] => (isFlat(on()) ? [undefined] : which === "both" ? ["out", "in"] : [which]);
  const hidden = () => closed() || (!isFlat(on()) && gone());
  /** The first of the chosen faces that has a material of its own. The rows show its numbers. */
  const mine = () => { for (const side of faces()) { const k = skinOf(room(), on(), side); if (k) return k; } };
  const shown = () => mine() ?? ownSkin(room(), on(), faces()[0]);
  const plain = () => hidden() || !mine();
  /** One change of every chosen face, so one Undo. */
  const each = (edit: (k: Skin, s: Studio, p: Block, side?: Side) => Skin | undefined) => change((s) => {
    const p = s.blocks[b.pick!.index]!, at = on(), was = structuredClone(p);
    for (const side of faces()) putSkin(p, at, side, edit(ownSkin(was, at, side), s, p, side));
  });
  const place = (patch: Placing) => each((k) => {
    const { x, y, turn, scale, ...rest } = k;
    return { ...rest, ...placing({ x, y, turn, scale, ...patch }) };
  });
  add({
    id: "fg-skin-on", icon: "room", hidden: closed,
    label: () => { const at = on(); return "Material on · " + (isFlat(at) ? at : "wall " + (typeof at === "number" ? at + 1 : at) + (gone() ? " (taken out)" : "")); },
    act() { flat = cycle([undefined, "floor", ...(room().roof ? ["ceiling" as const] : [])], flat); refresh(); },
  });
  add({
    id: "fg-skin-side", icon: "look", hidden: () => hidden() || isFlat(on()),
    label: () => "Side · " + sideNames[which],
    act() { which = cycle(sides, which); refresh(); },
  });
  for (const slot of wallSlots) add({
    id: "fg-skin-use-" + slot, kind: "swatch", hidden,
    label: () => names[slot] + (mine()?.finish === slot ? " ✓" : ""),
    color: () => "#" + baseColor(b.state.paint ?? original, slot).toString(16).padStart(6, "0"),
    on: () => mine()?.finish === slot,
    // The pattern stays where it was put. A color that came along from the room doesn't: it would hide the new material.
    act: () => each(({ tint: _, ...k }) => ({ ...k, finish: slot })),
  });
  add({
    id: "fg-skin-pattern", icon: "panel", hidden,
    label: () => { const c = shown().cladding; return "Pattern · " + (c ? c[0]!.toUpperCase() + c.slice(1) : "Plain"); },
    act: () => {
      const next = cycle([undefined, ...patternsOnWalls], shown().cladding);
      return each(({ cladding: _, ...k }) => ({ ...k, ...(next ? { cladding: next } : {}) }));
    },
  });
  environment.link({ id: "fg-skin-link", hidden: plain, slot: () => shown().finish, owner: () => "wall material" });
  const metres = (n: number) => n / 1000 + " m";
  for (const [key, label, reach, step, words] of [
    ["x", "Move sideways", 5000, 50, metres], ["y", "Move up", 5000, 50, metres],
    ["turn", "Turn", 0, 5, (n: number) => n + "°"], ["scale", "Size", 0, 10, (n: number) => n + "%"],
  ] as const) {
    const id = "fg-skin-" + key, value = () => shown()[key] ?? (key === "scale" ? 100 : 0);
    const [low, high] = placingLimits[key];
    sliderStep.set(id, step);
    // Lining up can put a pattern far from its corner. The slider then goes on from there.
    environment.slider(id, label, hidden, value, (n) => place({ [key]: n }),
      () => (reach ? Math.min(high, Math.max(0, Math.ceil(value() / reach) * reach) + reach) : high),
      () => (reach ? Math.max(low, Math.min(0, Math.floor(value() / reach) * reach) - reach) : low), words);
  }
  add({
    id: "fg-skin-line", icon: "size", hidden,
    label: () => (isFlat(on()) ? "Line up with the room beside it" : "Line up with the wall beside it"),
    act: () => change((s) => {
      const index = b.pick!.index, p = s.blocks[index]!, at = on();
      let done = false;
      for (const side of faces()) {
        const all = beside(s, index, at, side), now = skinOf(p, at, side);
        if (!all.length) continue;
        // Lined up with one already: a second press takes the other end.
        const same = (q: Placing) => !!now && JSON.stringify(placing(now)) === JSON.stringify(placing(q));
        const next = all[(all.findIndex((n) => same(n.placing)) + 1) % all.length]!;
        const { x: _x, y: _y, turn: _t, scale: _s, ...look } = now ?? next.skin;
        putSkin(p, at, side, { ...look, on: at, ...(side ? { side } : {}), ...next.placing });
        done = true;
      }
      if (!done) throw Error(isFlat(at) ? "No room beside this one has a material of its own there." : "Give the wall beside it a material of its own first.");
    }),
  });
  add({ id: "fg-skin-reset", icon: "close", hidden: plain, label: "Back to the room's own", act: () => each(() => undefined) });
}
