import { named, patterns } from "./voxel/skins.js";
import { claddingColors, brickStart, shade, slideRange } from "./room-material.js";
import { ownLooks } from "./new-kinds.js";
import type { WorldKit } from "../../shared/world.js";
import type { Forge } from "./forge.js";
import type { Focus } from "./workspace.js";
import type { Block, Studio } from "./voxel/studio.js";
import { faces } from "./voxel/studio.js";
import { choices, construction, original } from "./catalog.js";
import { letGo } from "./list-keys.js";
import { brushName } from "./delete-chosen.js";
import { sharedWords } from "./material-links.js";
import { boxOfPath, isPath } from "./voxel/long-path.js";
import { drawnPiece } from "./transform-toolbar.js";
import { section, sectionStyle } from "./full-panel.js";

// The panel of the Build tools: Wall, Room, Floor and Path, and what was made with them. The owner, 27 December 2026: "Completely
// redesign every one of the panels for these tools in this build group." Open: the one, two or three values that make the piece.
// In dropdowns: exact size, material and drawing aids. Moving, scaling and turning are widgets in the scene, and Delete, Snap,
// Hints and Trace stand on the bars. Every value here runs the same registered action as before, so Undo and team edits follow.

export const pieces = ["wall", "room", "floor", "path"] as const;
export type Piece = (typeof pieces)[number];
export type Shown = { piece: Piece; chosen: boolean } | { piece?: undefined; chosen: false };

/** What the panel is about: the chosen piece, else the tool in hand. */
export function pieceShown(f: Pick<Forge, "panel" | "blockout">, focus?: Focus): Shown | undefined {
  const b = f.blockout, tool = b.tool as string | null;
  if (f.panel !== "build" || focus) return;
  const block = b.selectedBlock, name = block && brushName(block) as Piece;
  if (name && (tool === "select" || (drawnPiece(f) && tool === name))) return { piece: name, chosen: true };
  if ((pieces as readonly string[]).includes(tool ?? "")) return { piece: tool as Piece, chosen: false };
  if (tool === "select") return { chosen: false };
}

/** The two sides of a straight wall: how long and how thick it is. */
export const wallSides = (p: Pick<Block, "w" | "d">) => (p.w >= p.d ? { long: "w", thick: "d" } : { long: "d", thick: "w" }) as { long: "w" | "d"; thick: "w" | "d" };
const metres = (mm: number) => String(mm / 1000);
/** 6 × 5 × 3 m, for the closed dropdown. */
export const sizeNote = (p: Pick<Block, "w" | "d" | "h">) => [p.w, p.d, p.h].map(metres).join(" × ") + " m";
const css = (n: number) => "#" + n.toString(16).padStart(6, "0");
const coats = [["gray", "Gray"], ["orange", "Orange"], ["boards", "Boards"], ["stone", "Stone"], ["panels", "Panels"]] as const;
const coatColors: Record<string, number> = claddingColors;
const brushColor = (s: Studio, slot: "gray" | "orange") => css(s.paint?.finishes?.[slot]?.color ?? (s.paint ?? original)[slot]);

export const pieceStyle = `
 :host([data-piece]) header b{display:none}
 :host([data-piece]) header{padding:6px 6px 6px 14px}
 :host([data-piece]) header strong{font-size:14px;font-weight:620}
 :host([data-piece]) header button{min-height:30px;width:30px;padding:0;text-align:center;background:transparent;font-size:17px;line-height:1;color:#bdbdbd}
 :host([data-piece]) main{padding:8px 10px 10px}
 :host([data-nothing]){display:none}
 .pp{display:block}
 .pp .val{padding:0 0 6px}
 .pp .num{display:flex;align-items:center;gap:4px;font-size:12px;color:#a9a9a9}
 .pp input[type=number]{appearance:textfield;-moz-appearance:textfield;box-sizing:border-box;width:58px;min-height:26px;height:26px;padding:0 7px;border-radius:6px;border:1px solid transparent;background:#161616;color:#f4f4f4;font-size:13px;text-align:right;font-variant-numeric:tabular-nums}
 .pp input[type=number]:hover{border-color:#555}
 .pp input::-webkit-inner-spin-button,.pp input::-webkit-outer-spin-button{appearance:none;margin:0}
 .pp .val input[type=range]{display:block;box-sizing:border-box;width:calc(100% - 8px);min-height:18px;height:18px;margin:2px 4px 0;padding:0;border:0;background:transparent;accent-color:#eee;cursor:ew-resize}
 .pp .line{display:flex;align-items:center;gap:8px;min-height:32px;padding:0 4px;font-size:13px;color:#e6e6e6}
 .pp .line>label{flex:1;margin:0;font-size:13px;color:inherit}
 .pp .line select{font:inherit;font-size:13px;color:#f4f4f4;background:#161616;border:1px solid transparent;border-radius:6px;min-height:28px;max-width:60%;padding:0 6px;cursor:pointer}
 .pp .line select:hover{border-color:#555}
 .pp button.switch{position:relative;flex:none;width:34px;min-width:34px;height:20px;min-height:20px;padding:0;border:0;border-radius:10px;background:#4a4a4a}
 .pp button.switch::after{content:"";position:absolute;left:3px;top:3px;width:14px;height:14px;border-radius:50%;background:#d8d8d8}
 .pp button.switch[aria-checked=true]{background:#e9e9e9}
 .pp button.switch[aria-checked=true]::after{left:17px;background:#1b1b1b}
 .pp .exact{display:flex;gap:6px}
 .pp .exact>div{flex:1 1 0;min-width:0}
 .pp .exact label{margin:0 0 3px;font-size:11.5px;color:#b9b9b9;white-space:nowrap}
 .pp .exact input[type=number]{width:100%;padding:0 6px;text-align:left}
 .pp .chips{display:flex;gap:6px;padding:4px 0 8px}
 .pp .chips button{flex:1 1 0;min-width:0;min-height:30px;height:30px;padding:0;border:2px solid #202020;border-radius:8px;box-shadow:0 0 0 1px #555}
 .pp .chips button:hover{box-shadow:0 0 0 1px #bbb}
 .pp .chips button[aria-pressed=true]{box-shadow:0 0 0 2px #fff}
 .pp input[type=color]{width:44px;min-height:26px;height:26px;padding:2px;border:1px solid #555;border-radius:6px;background:#161616;cursor:pointer}
 .pp .link{display:block;width:100%;min-height:30px;margin:2px 0 0;padding:0 4px;background:transparent;color:#d6d6d6;font-size:12.5px;text-align:left;border-radius:6px}
 .pp .link:hover{background:#2e2e2e;color:#fff}
 @media(pointer:coarse){.pp .line,.pp .chips button,.pp .link{min-height:44px;height:auto}.pp input[type=number]{height:40px;width:70px;font-size:16px}.pp .val input[type=range]{height:32px}.pp .line select{min-height:40px;font-size:16px}
   .pp button.switch{height:28px;width:48px;border-radius:14px}.pp button.switch::after{width:20px;height:20px;top:4px;left:4px}.pp button.switch[aria-checked=true]::after{left:24px}}
 ${sectionStyle}`;

export function piecePanel(kit: Pick<WorldKit, "controls">, f: Forge, host: HTMLElement) {
  const c = kit.controls, b = f.blockout;
  const el = <K extends keyof HTMLElementTagNameMap>(tag: K, cls = "", text = "") => { const e = document.createElement(tag); if (cls) e.className = cls; if (text) e.textContent = text; return e; };
  /** Runs the action; the panel is drawn again with what became of it, also when it was refused. */
  const run = (id: string, value?: string) => { c.run(id, value); setTimeout(() => c.add(), 350); };
  function number(id: string, name: string, value: number, unit: string, commit: (v: number) => void) {
    const box = el("span", "num"), input = el("input");
    input.type = "number"; input.step = "any"; input.inputMode = "decimal";
    input.value = input.defaultValue = String(value);
    input.id = "pp-" + id; input.dataset.id = id;
    input.setAttribute("aria-label", name + (unit === "°" ? ", degrees" : unit === "%" ? ", percent" : ", metres"));
    const done = () => { const v = input.valueAsNumber; if (Number.isFinite(v) && v !== value) commit(v); else input.value = String(value); };
    input.onchange = done;
    input.onkeydown = (e) => { if (e.code === "Enter" || e.code === "NumpadEnter") input.blur(); else if (e.code === "Escape") { input.value = String(value); input.blur(); e.stopPropagation(); } };
    box.append(input, unit);
    return { box, input };
  }
  /** A name at the left, its value at the right to type in, and its track under both. */
  function value(o: { id: string; name: string; mm: number; min: number; max: number; step: number; unit?: "m" | "°" | "%"; set(mm: number): void }) {
    const { unit = "m" } = o, per = unit === "m" ? 1000 : 1, spoken = unit === "m" ? " metres" : unit === "°" ? " degrees" : " percent";
    const row = el("div", "val"), head = el("div", "line"), label = el("label", "", o.name), track = el("input"), top = Math.max(o.max, o.mm);
    const { box, input } = number(o.id, o.name, o.mm / per, unit, (v) => o.set(Math.round(v * per)));
    label.htmlFor = input.id;
    track.type = "range"; track.min = String(o.min); track.max = String(top); track.step = String(o.step); track.value = String(o.mm);
    track.dataset.id = o.id + "-track";
    track.setAttribute("aria-label", o.name);
    const said = () => { input.value = String(track.valueAsNumber / per); track.setAttribute("aria-valuetext", input.value + spoken); };
    track.setAttribute("aria-valuetext", o.mm / per + spoken);
    track.oninput = said;
    track.onchange = () => o.set(track.valueAsNumber); // It keeps the keyboard, so the next arrow press goes on (inspector.ts).
    head.append(label, box);
    row.append(head, track);
    return row;
  }
  function toggle(id: string, name: string, on: boolean, act: () => void) {
    const row = el("div", "line"), label = el("label", "", name), knob = el("button", "switch");
    knob.type = "button"; knob.id = "pp-" + id; knob.dataset.id = id; label.htmlFor = knob.id;
    knob.setAttribute("role", "switch"); knob.setAttribute("aria-checked", String(on)); knob.setAttribute("aria-label", name);
    knob.onclick = () => { knob.blur(); act(); };
    row.append(label, knob);
    return row;
  }
  function choose(id: string, name: string, options: readonly (readonly [string, string])[], at: string, act: (value: string) => void) {
    const row = el("div", "line"), label = el("label", "", name), list = letGo(el("select"));
    list.id = "pp-" + id; list.dataset.id = id; label.htmlFor = list.id; list.setAttribute("aria-label", name);
    for (const [v, words] of options) { const o = el("option", "", words); o.value = v; o.selected = v === at; list.append(o); }
    list.value = at;
    list.onchange = () => act(list.value);
    row.append(label, list);
    return row;
  }
  function chips(list: readonly { id: string; name: string; color: string; on: boolean; act(): void }[]) {
    const box = el("div", "chips");
    for (const it of list) {
      const button = el("button");
      button.type = "button"; button.dataset.id = it.id; button.setAttribute("aria-pressed", String(it.on));
      button.style.background = it.color;
      button.title = it.name; button.setAttribute("aria-label", it.name);
      button.onclick = () => { button.blur(); if (!it.on) it.act(); };
      box.append(button);
    }
    return box;
  }
  const link = (id: string, words: string, act: () => void) => { const e = el("button", "link", words); e.type = "button"; e.dataset.id = id; e.onclick = () => { e.blur(); act(); }; return e; };

  // A room needs its door, so its walls and those of the next wall start at 2.5 m. A wall that stands can be cut lower.
  const height = (mm: number, set: (mm: number) => void, min = 2500) => value({ id: "height", name: "Height", mm, min: Math.min(min, mm), max: 12000, step: 50, set });
  const thickness = (mm: number, set: (mm: number) => void) => value({ id: "thickness", name: "Thickness", mm, min: 100, max: 500, step: 10, set });
  const width = (mm: number, set: (mm: number) => void) => value({ id: "width", name: "Width", mm, min: 400, max: 6000, step: 50, set });

  /** Always open. What is set on a chosen piece also goes for the next one drawn. */
  function main(at: Shown): HTMLElement[] {
    const p = at.chosen ? b.selectedBlock : undefined, drawing = b.tool !== "select", tell = () => c.add();
    if (!at.piece) return [];
    if (p) {
      const size = (axis: "w" | "d" | "h") => (mm: number) => run("fg-size-" + axis, metres(mm));
      if (at.piece === "wall") {
        const { thick } = wallSides(p);
        return [height(p.h, (mm) => { if (drawing) b.height = Math.max(2500, mm); size("h")(mm); }, 500),
          ...(p.sketch ? [] : [thickness(p[thick], (mm) => { if (drawing) b.thickness = mm; size(thick)(mm); })])];
      }
      if (at.piece === "floor") return [thickness(p.h, (mm) => { if (drawing) b.thickness = mm; size("h")(mm); })];
      if (at.piece === "path") return [width(p.sketch!.width!, (mm) => run("fg-path-width", metres(mm))), ...(drawing ? hand() : []), link("fg-path-refit", "Fit to the ground", () => run("fg-path-refit"))];
      return [height(p.h, (mm) => { if (drawing) b.height = Math.max(2500, mm); size("h")(mm); }),
        // The walls, windows and the roof belong to Select. The room stays chosen.
        ...(drawing ? [link("fg-room-more", "Doors, windows and roof ›", () => f.setTransformTool(f.transformTool))] : [])];
    }
    const next = { height: height(b.height, (mm) => { b.height = Math.min(12500, Math.max(2500, mm)); tell(); }), thickness: thickness(b.thickness, (mm) => { b.thickness = Math.min(500, Math.max(100, mm)); tell(); }) };
    if (at.piece === "floor") return [next.thickness];
    if (at.piece === "path") return [width(b.pathWidth, (mm) => run("fg-path-width", metres(mm))), ...hand()];
    if (at.piece === "wall") return [next.height, next.thickness];
    return [next.height, next.thickness, ...(b.tracing ? [] : [choose("fg-entrance", "Door side", [["Auto", "Automatic"], ...faces.map((x) => [x, x.replace("-", "−")] as const)], b.door, (v) => { b.door = v as typeof b.door; tell(); })])];
  }
  const hand = () => [toggle("fg-path-follow", "Follow the ground", b.follow, () => run("fg-path-follow")), toggle("fg-path-steady", "Smooth the line", b.steadyPath, () => run("fg-path-steady"))];

  function exact(p: Block) {
    const { el: box, body } = section("Size and angle", false, sizeNote(isPath(p) ? { ...p, ...boxOfPath(b.state.blocks, b.chosenPieces) } : p)), grid = el("div", "exact");
    for (const [id, name, v, unit] of [["fg-size-w", "Width", p.w / 1000, "m"], ["fg-size-d", "Depth", p.d / 1000, "m"], ["fg-size-h", "Height", p.h / 1000, "m"], ["fg-angle", "Angle", (p.frame?.angle ?? 0) / 100, "°"]] as const) {
      // A drawn outline has its own corners: only its height and angle are numbers.
      if (p.sketch && (id === "fg-size-w" || id === "fg-size-d")) continue;
      const { input } = number(id, name, v, unit, (n) => run(id, String(n))), label = el("label", "", name + (unit === "°" ? " °" : "")), cell = el("div");
      label.htmlFor = input.id;
      cell.append(label, input);
      grid.append(cell);
    }
    body.append(grid);
    return box;
  }
  function color(id: string, name: string, now: string) {
    const row = el("div", "line"), label = el("label", "", name), pick = el("input");
    pick.type = "color"; pick.id = "pp-" + id; pick.dataset.id = id; label.htmlFor = pick.id;
    pick.value = now;
    pick.onchange = () => { pick.blur(); run(id, pick.value); };
    row.append(label, pick);
    return row;
  }
  /** A pattern of its own on the chosen piece: which one, and how it lies. */
  function pattern(p: Block): HTMLElement[] {
    if (!ownLooks.open) return [];
    const { look } = p, tint = p.tint ?? parseInt(brushColor(b.state, p.finish as "gray").slice(1), 16);
    const which = choose("fg-coat-pattern", "Pattern", [["none", "None"], ["brick", "Brick"], ...patterns.filter((k) => k !== "brick").map((k) => [k, named(k)] as const)], look?.pattern ?? "none", (v) => run("fg-coat-pattern-" + v));
    if (!look) return [which];
    // The rows behind these are sliders that count from their lower end (appearance-tools.ts).
    const lies = ([["scale", "Size", "%", 0, 5], ["turn", "Turn", "°", 0, 5], ["x", "Move across", "m", 5000, 50], ["y", at(p), "m", 5000, 50]] as const).map(([key, name, unit, reach, step]) => {
      const mm = look[key] ?? (key === "scale" ? 100 : 0), { low, high } = slideRange(key, reach, () => mm);
      // Most patterns are wanted between a tenth and four times their size. A larger one is typed.
      return value({ id: "fg-coat-" + key, name, mm, unit, min: low(), max: key === "scale" ? 400 : high(), step, set: (n) => run("fg-coat-" + key, String(Math.min(high(), Math.max(low(), n)) - low())) });
    });
    return [which, color("fg-coat-joint", look.pattern === "brick" ? "Joint color" : "Second color", css(look.joint ?? shade(tint))), ...lies];
  }
  const at = (p: Block) => (p.type === "floor" ? "Move along" : "Move up");
  function material(at: Shown) {
    const p = at.chosen ? b.selectedBlock : undefined, s = b.state, now = p ? (p.look ? undefined : p.cladding ?? p.finish) : b.finish,
      { el: box, body } = section("Material", false, p?.look ? named(p.look.pattern) : coats.find(([k]) => k === now)?.[1] ?? "");
    if (p) {
      body.append(chips([...coats.map(([k, name]) => ({ id: "fg-coat-" + k, name, on: now === k, color: k === "gray" || k === "orange" ? brushColor(s, k) : css(coatColors[k]!), act: () => run("fg-coat-" + k) })), ...(ownLooks.open ? [{ id: "fg-coat-brick", name: "Brick", on: p.look?.pattern === "brick", color: css(brickStart.tint), act: () => run("fg-coat-pattern-brick") }] : [])]));
      body.append(color("fg-coat-tint", "Color", p.tint === undefined ? brushColor(s, p.finish as "gray") : css(p.tint)), ...pattern(p));
      if (p.tint !== undefined && !p.cladding) body.append(link("fg-pin-tint", "Use the material’s own color", () => run("fg-pin-tint")));
      // Everything above changes this piece only. The material it shares with others is a press of its own that says so. Boards, stone
      // and panels are the piece's own.
      if (!p.cladding) body.append(link("fg-coat-link-edit", sharedWords(s, p.finish), () => c.run("fg-coat-link-edit")));
    } else {
      body.append(chips((["gray", "orange"] as const).map((k) => ({ id: "fg-finish-" + k, name: k === "gray" ? "Gray" : "Orange", on: b.finish === k, color: brushColor(s, k), act: () => { b.finish = k; c.add(); } }))),
        link("fg-coat-link-new-edit", sharedWords(s, b.finish), () => c.run("fg-coat-link-new-edit")));
    }
    return box;
  }
  function aids(at: Shown) {
    const { el: box, body } = section("Drawing aids", false, b.free ? "Free" : "Grid " + metres(b.snap) + " m");
    body.append(choose("fg-snap", "Grid", [["0", "Off"], ...choices.snap.map((mm) => [String(mm), metres(mm) + " m"] as const)], b.free ? "0" : String(b.snap), (v) => { b.free = v === "0"; if (!b.free) b.snap = Number(v); c.add(); }),
      choose("fg-align", "Line up with others", [["Hints", "Show lines"], ["Magnet", "Snap to them"], ["Off", "Off"]], b.alignment.mode, (v) => { b.alignment.mode = v as typeof b.alignment.mode; b.alignment.reset(); c.add(); }),
      toggle("fg-guides", "Measurements", !!b.guides.value, () => run("fg-guides")));
    if (!at.chosen && at.piece !== "path") {
      const same = construction.findIndex(({ settings: s }) => b.snap === s.snap && b.height === s.height && b.thickness === s.thickness && b.finish === s.finish);
      body.append(choose("fg-preset", "Start from", [...(same < 0 ? [["-1", "My settings"] as const] : []), ["0", "Standard"], ["1", "Fine"]], String(same), (v) => { if (Number(v) < 0) return; b.profile = undefined; Object.assign(b, construction[Number(v)]!.settings); c.add(); }));
    }
    return box;
  }
  const wrap = (parts: HTMLElement[]) => { const box = el("div", "pp"); box.append(...parts); return box; };
  return {
    at: (focus?: Focus) => pieceShown(f, focus),
    title: (at: Shown) => (at.piece ? at.piece[0]!.toUpperCase() + at.piece.slice(1) : "Select"),
    top: (at: Shown) => wrap(main(at)),
    foot: (at: Shown) => wrap([...(at.chosen ? [exact(b.selectedBlock!)] : []), ...(at.piece ? [material(at)] : []), aids(at)]),
    /** `at` undefined: another panel is drawn. */
    mark(at: Shown | undefined, wide: boolean) {
      host.toggleAttribute("data-piece", !!at);
      // With Select in hand and nothing chosen there is nothing to set, so nothing stands in the way.
      host.toggleAttribute("data-nothing", !!at && !at.piece && wide);
    },
  };
}
