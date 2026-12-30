import type { UiAction } from "nswp-sdk/ui";
import type { Forge } from "./forge.js";
import { freeShapes } from "./new-kinds.js";
import { finishShape } from "./room-material.js";
import { roomLooks } from "./room-looks.js";
import { MOST_CUTS, shapeKinds, type FreeShape, type ShapeKind, type ShapeSide } from "./voxel/free-shapes.js";
import { asRound, changeCut, copyPiece, firstShape, placeOf, roundest } from "./voxel/shape-edit.js";
import type { Block } from "./voxel/studio.js";

// The rows of a piece that stands by itself: what it is, how round, how it leans, its cuts and what is on its sides. The same rows at a
// desk, on a phone and in a headset.

export const shapeNames: Record<ShapeKind, string> = { block: "Block", wedge: "Wedge", cylinder: "Cylinder", arch: "Arch" };
const sideNames: Record<ShapeSide, string> = { side: "Sides", top: "Top", bottom: "Bottom", in: "Inside", cut: "Cut face" };
/** The sides a shape has now. */
export const sidesOf = (s: FreeShape): ShapeSide[] => ["side", "top", "bottom", ...(s.kind === "arch" ? ["in" as const] : []), ...(s.cuts ? ["cut" as const] : [])];

/** Small and drawn once each. */
const drawn = new Map<string, HTMLCanvasElement>();
export function picture(key: string) {
  return () => {
    const known = drawn.get(key);
    if (known) return known;
    const canvas = document.createElement("canvas"), g = canvas.getContext("2d")!, light = "#ecdfc8", gold = "#e9ad63", dark = "#1b242e";
    canvas.width = canvas.height = 96;
    drawn.set(key, canvas);
    g.fillStyle = dark; g.fillRect(0, 0, 96, 96);
    const poly = (color: string, ...p: number[]) => { g.beginPath(); for (let i = 0; i < p.length; i += 2) g.lineTo(p[i]!, p[i + 1]!); g.closePath(); g.fillStyle = color; g.fill(); };
    const hole = (top: string) => {
      g.beginPath(); g.moveTo(30, 80); g.lineTo(30, 50);
      if (top === "round") g.arc(48, 50, 18, Math.PI, 0);
      else if (top === "pointed") { g.quadraticCurveTo(32, 36, 48, 26); g.quadraticCurveTo(64, 36, 66, 50); }
      else { g.lineTo(30, 34); g.lineTo(66, 34); }
      g.lineTo(66, 80); g.closePath(); g.fillStyle = dark; g.fill();
    };
    if (key === "block") { poly(light, 16, 40, 62, 40, 62, 80, 16, 80); poly(gold, 16, 40, 34, 24, 80, 24, 62, 40); poly("#b9a88b", 62, 40, 80, 24, 80, 64, 62, 80); }
    else if (key === "wedge") { poly(light, 10, 80, 72, 80, 72, 34); poly(gold, 10, 80, 72, 34, 86, 24, 26, 68); poly("#b9a88b", 72, 34, 86, 24, 86, 70, 72, 80); }
    else if (key === "cylinder") {
      g.fillStyle = light; g.fillRect(24, 28, 48, 46);
      for (const [y, color] of [[74, light], [28, gold]] as const) { g.beginPath(); g.ellipse(48, y, 24, 9, 0, 0, 7); g.fillStyle = color; g.fill(); }
    } else if (key === "band") {
      g.lineWidth = 12; g.strokeStyle = light; g.beginPath(); g.moveTo(24, 80); g.lineTo(24, 48); g.arc(48, 48, 24, Math.PI, 0); g.lineTo(72, 80); g.stroke();
    } else { poly(light, 14, 16, 82, 16, 82, 80, 14, 80); hole(key === "arch" || key === "wall" ? "round" : key); }
    return canvas;
  };
}

type Change = (id: string, label: string, hide: () => boolean, get: () => number, put: (n: number) => Promise<void> | void, max?: number | (() => number), min?: number | (() => number), format?: (n: number) => string) => void;
export function shapeRows(f: Forge, add: (row: UiAction) => void, slider: Change) {
  const b = f.blockout, refresh = () => f.refreshActions(), metres = (mm: number) => mm / 1000 + " m";
  /** The shape the rows are about. With the tool in hand that is the one just drawn. */
  const at = () => (freeShapes.open && (b.tool === "select" || b.tool === "shape") && !b.drawing ? b.selectedBlock : undefined), form = () => at()?.shape;
  const edit = (change: (s: FreeShape, b: Block) => FreeShape) => f.editShape((p) => asRound(p, { ...p, shape: change(p.shape!, p) }));
  const none = () => !form(), not = (kind: ShapeKind) => () => form()?.kind !== kind;
  const making = () => b.tool === "shape";
  for (const kind of shapeKinds) add({
    id: "fg-shape-kind-" + kind, label: shapeNames[kind], kind: "tile", picture: picture(kind),
    hidden: () => !making() && none(), on: () => (making() ? b.shapeKind : form()?.kind) === kind,
    act() {
      if (making()) { b.shapeKind = kind; return refresh(); }
      if (form()?.kind !== kind) return edit((s, p) => ({ ...firstShape(kind, p), ...(s.lean ? { lean: s.lean } : {}) }));
    },
  });
  slider("fg-shape-height", "Height", () => !making() || !!form(), () => b.shapeHeight, (n) => { b.shapeHeight = Math.round(n / 50) * 50; refresh(); }, 12000, 100, metres);
  for (const [top, label] of [["round", "Round"], ["pointed", "Pointed"], ["flat", "Flat"]] as const) add({
    id: "fg-shape-top-" + top, label, kind: "tile", picture: picture(top), hidden: not("arch"), on: () => form()?.crown === top,
    act: () => edit(({ rise, ...s }) => ({ ...s, crown: top, ...(top === "flat" ? {} : { rise: Math.min(rise ?? Infinity, roundest({ ...s, crown: top })) }) })),
  });
  for (const [id, label] of [["wall", "Filled above"], ["band", "Band"]] as const) add({
    id: "fg-shape-over-" + id, label, kind: "tile", picture: picture(id), hidden: not("arch"), on: () => !!form()?.fill === (id === "wall"),
    act: () => edit(({ fill: _, ...s }) => ({ ...s, ...(id === "wall" ? { fill: true as const } : {}) })),
  });
  const span = (i: 0 | 1, id: string, label: string, most: () => number) => slider(id, label, not("arch"), () => form()!.open![i], (n) => edit((s) => {
    const open = [...s.open!] as [number, number], was = roundest(s);
    open[i] = Math.min(most(), Math.round(n / 50) * 50);
    // As round as it was: a half circle stays one.
    return { ...s, open, ...(s.rise === undefined ? {} : { rise: Math.max(50, Math.min(open[1], Math.round(s.rise / was * roundest({ ...s, open })))) }) };
  }), most, 100, metres);
  span(0, "fg-shape-open-w", "Opening width", () => at()!.w - 100);
  span(1, "fg-shape-open-h", "Opening height", () => at()!.h - 50);
  slider("fg-shape-curve", "How round", () => form()?.rise === undefined, () => Math.min(100, Math.round(form()!.rise! / roundest(form()!) * 100)),
    (n) => edit((s) => ({ ...s, rise: Math.max(50, Math.round(roundest(s) * n / 100)) })), 100, 5);
  slider("fg-shape-sides", "Number of sides", () => form()?.sides === undefined, () => form()!.sides!, (n) => edit((s) => ({ ...s, sides: n })), 64, 3, String);
  slider("fg-shape-taper", "Width at the top", not("cylinder"), () => form()!.taper ?? 100, (n) => edit((s) => ({ ...s, taper: n })), 100, 0);
  add({
    id: "fg-shape-column", label: "Foot and head", hidden: not("cylinder"), on: () => !!(form()?.base || form()?.cap),
    act: () => edit(({ base, cap, shaft: _, ...s }, p) => { const n = Math.min(400, Math.floor((p.h - 100) / 2), Math.max(50, Math.round(p.h * .08 / 50) * 50)); return base || cap ? s : { ...s, base: n, cap: n }; }),
  });
  for (const [i, id, label] of [[0, "x", "Lean forward"], [1, "z", "Lean sideways"]] as const) {
    const now = () => { const n = (form()?.lean?.[i] ?? 0) / 100; return n > 180 ? n - 360 : n; };
    add({
      id: "fg-shape-lean-" + id, kind: "field", fits: "number", holds: () => String(now()), label: () => label + " · " + now() + "°", hidden: none,
      act(value) {
        const n = Math.round(Number(value) * 100);
        if (!value?.trim() || !Number.isSafeInteger(n)) return f.refuse("Enter an angle in degrees.");
        return edit((s) => { const lean = [...(s.lean ?? [0, 0])] as [number, number]; lean[i] = ((n % 36000) + 36000) % 36000; return { ...s, lean }; });
      },
    });
  }
  for (const [act, label] of [["lay", "Lay it on"], ["cut", "Cut"]] as const) add({
    id: "fg-shape-" + act, label, icon: act === "cut" ? "dig" : "pin", hidden: () => none() || act === "cut" && (form()!.cuts?.length ?? 0) >= MOST_CUTS, on: () => b.shapeAct === act,
    act() {
      const next = b.shapeAct === act ? undefined : act, pick = b.pick;
      // Both are done with a press on the world, which Select takes.
      if (b.tool !== "select") { f.setMode("off", "select"); b.pick = pick; b.highlight(); }
      b.shapeAct = next;
      refresh();
    },
  });
  const uncut = () => !form()?.cuts;
  add({ id: "fg-shape-cut-other", label: "Keep the other side", icon: "repeat", hidden: uncut, act: () => f.editShape((p) => changeCut(p, "other")) });
  add({ id: "fg-shape-cut-remove", label: "Take the last cut back", icon: "close", hidden: uncut, act: () => f.editShape((p) => changeCut(p, "remove")) });
  add({
    id: "fg-shape-copy", label: "Copy", icon: "size", hidden: () => !freeShapes.open || !b.building || !at() || !!at()!.sketch?.width,
    act: () => copyChosen(f),
  });
  const has = (side: ShapeSide) => !!form() && sidesOf(form()!).includes(side), side = () => (b.shapeSide && has(b.shapeSide) ? b.shapeSide : undefined);
  add({ id: "fg-shape-side-all", label: "All sides", hidden: none, on: () => !side(), act() { b.shapeSide = undefined; refresh(); } });
  for (const [key, label] of Object.entries(sideNames) as [ShapeSide, string][]) add({
    id: "fg-shape-side-" + key, label, hidden: () => !has(key), on: () => side() === key, act() { b.shapeSide = key; refresh(); },
  });
  const chosen = () => (side() ? [side()!] : form() ? [...sidesOf(form()!), ...(form()!.cuts ? [] : ["cut" as const])] : []);
  for (const [name, look] of Object.entries(roomLooks)) add({
    id: "fg-shape-look-" + name.toLowerCase().replace(" ", "-"), label: name, hidden: none,
    on: () => { const k = form()?.skins?.find((s) => s.on === chosen()[0]); return !!k && k.finish === look.finish && (k.cladding ?? "plain") === look.pattern && k.tint === look.tint; },
    act: () => f.editShape((p) => chosen().reduce((q, on) => finishShape(q, on, look), p)),
  });
  add({ id: "fg-shape-look-none", label: "Material of the piece", hidden: () => !form()?.skins?.some((k) => chosen().includes(k.on)), act: () => f.editShape((p) => chosen().reduce((q, on) => finishShape(q, on, { reset: true }), p)) });
}

/** A second one of the chosen piece, which is then the chosen one. Copied again it goes as far once more, and the first time beside it. */
export async function copyChosen(f: Forge, by?: { x?: number; y?: number; z?: number }) {
  const b = f.blockout, i = b.pick?.index, p = b.selectedBlock;
  if (i === undefined || !p) return f.refuse("Choose a piece first.");
  try {
    const next = structuredClone(b.state), way = by ?? (b.copied?.at === placeOf(i, p) ? b.copied.by : { x: Math.ceil((p.w + 200) / b.interval) * b.interval }), to = copyPiece(next, i, way), n = f.refused.n;
    // Copy and Ctrl+D both leave Select ready to work on the duplicate.
    if (!by && p.shape && b.building && (b.tool === "shape" || b.shapeAct)) f.setMode("off", "select");
    await f.change(next);
    if (f.refused.n !== n || b.state.blocks.length !== next.blocks.length) return;
    b.pick = { light: false, index: to };
    b.copied = { at: placeOf(to, next.blocks[to]!), by: way };
    b.highlight();
    f.refreshActions();
  } catch (e) { f.refuse((e as Error).message); }
}
