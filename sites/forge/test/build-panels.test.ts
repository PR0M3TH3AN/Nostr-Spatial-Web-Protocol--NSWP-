// The panels of the Build tools, the column of tools at the left, and the frame that the bigger editors share (piece-panel.ts, tool-rail.ts, full-panel.ts).
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { Handles } from "../src/handles.js";
import { contents, openGroups, ROW } from "../src/tool-rail.js";
import { piecePanel, pieceShown, sizeNote, wallSides } from "../src/piece-panel.js";
import { foldHeadings, fullPanel, section } from "../src/full-panel.js";
import { railGroups } from "../src/workspace.js";
import type { Block } from "../src/voxel/studio.js";

const heard: Record<string, (e: any) => void> = {};
/** As much of an element as the panels use. */
class Node {
  kids: Node[] = []; parentNode?: Node; own = ""; style: any = {}; dataset: any = {}; attrs = new Map<string, string>(); hidden = false; open = false; className = ""; value = ""; defaultValue = ""; type = ""; title = "";
  onclick?: () => void; onchange?: () => void; oninput?: () => void; ontoggle?: () => void; onkeydown?: (e: any) => void;
  constructor(readonly tag: string) {}
  get nodeName() { return this.tag.toUpperCase(); }
  get valueAsNumber() { return this.value === "" ? NaN : Number(this.value); }
  get textContent(): string { return this.own + this.kids.map((k) => k.textContent).join(""); } set textContent(t: string) { this.kids = []; this.own = t; }
  get nextSibling() { const all = this.parentNode?.kids ?? []; return all[all.indexOf(this) + 1] ?? null; }
  append(...of: (Node | string)[]) { for (const it of of) { const n = typeof it === "string" ? Object.assign(new Node("#text"), { own: it }) : it; n.remove(); n.parentNode = this; this.kids.push(n); } }
  prepend(n: Node) { n.remove(); n.parentNode = this; this.kids.unshift(n); }
  remove() { const all = this.parentNode?.kids; if (all) all.splice(all.indexOf(this), 1); this.parentNode = undefined; }
  replaceWith(n: Node) { const all = this.parentNode!.kids; n.parentNode = this.parentNode; all[all.indexOf(this)] = n; this.parentNode = undefined; }
  setAttribute(k: string, v: string) { this.attrs.set(k, v); } getAttribute(k: string) { return this.attrs.get(k) ?? null; }
  toggleAttribute(k: string, on: boolean) { if (on) this.attrs.set(k, ""); else this.attrs.delete(k); } hasAttribute(k: string) { return this.attrs.has(k); }
  attachShadow() { return this; } blur() {} addEventListener() {}
  all(): Node[] { return this.kids.flatMap((k) => [k, ...k.all()]); }
  querySelectorAll(tag: string) { return this.all().filter((k) => k.tag === tag); }
  by(id: string) { return this.all().find((k) => k.dataset.id === id); }
}
beforeEach(() => { vi.useFakeTimers(); vi.stubGlobal("document", { createElement: (t: string) => new Node(t), body: new Node("body") }); vi.stubGlobal("matchMedia", () => ({ matches: true })); vi.stubGlobal("addEventListener", (what: string, f: (e: any) => void) => { heard[what] = f; }); });
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });

const wall = { type: "wall", x: 0, y: 0, z: 0, w: 200, d: 6000, h: 3000, thickness: 200, finish: "orange" } as unknown as Block;
const room = { type: "room", x: 0, y: 0, z: 0, w: 6000, d: 5000, h: 3000, thickness: 200, finish: "gray" } as unknown as Block;
const path = { type: "floor", x: 0, y: 0, z: 0, w: 6000, d: 5000, h: 100, thickness: 200, finish: "gray", sketch: { width: 1600, points: [] } } as unknown as Block;
function desk(tool: string, selectedBlock?: Block) {
  const ran: [string, string | undefined][] = [], blockout = { tool, selectedBlock, drawing: false, height: 3000, thickness: 200, pathWidth: 1600, finish: "orange", snap: 500, free: false, door: "Auto", tracing: false,
    follow: true, steadyPath: true, guides: { value: 1 }, alignment: { mode: "Hints", reset() {} }, state: { blocks: selectedBlock ? [selectedBlock] : [] }, chosenPieces: selectedBlock ? [0] : [], profile: undefined };
  const f = { panel: "build", blockout, transformTool: "move", setTransformTool: vi.fn() } as any, host = new Node("aside");
  const panel = piecePanel({ controls: { run: (id: string, v?: string) => { ran.push([id, v]); return true; }, add() {} } } as any, f, host as any);
  const draw = () => { const at = panel.at()!, box = new Node("main"); box.append(panel.top(at) as any, panel.foot(at) as any); panel.mark(at, true); return box; };
  return { f, blockout, ran, host, panel, draw };
}

it("is about the chosen piece, else the tool in hand, else nothing", () => {
  const at = (tool: string, block?: Block, more: object = {}) => pieceShown({ panel: "build", blockout: { tool, selectedBlock: block, drawing: false }, ...more } as any);
  expect(at("wall")).toEqual({ piece: "wall", chosen: false });
  expect(at("wall", wall)).toEqual({ piece: "wall", chosen: true });
  // Another kind is still chosen while a wall is about to be drawn: the panel is the wall tool's.
  expect(at("wall", room)).toEqual({ piece: "wall", chosen: false });
  expect(at("select", path)).toEqual({ piece: "path", chosen: true });
  expect(at("select")).toEqual({ chosen: false });
  expect(at("land")).toBeUndefined();
  expect(at("wall", undefined, { panel: "terrain" })).toBeUndefined();
  expect(pieceShown({ panel: "build", blockout: { tool: "wall" } } as any, "Surfaces")).toBeUndefined();
});
it("shows two values for a wall, and keeps size, material and drawing aids shut", () => {
  const { draw } = desk("select", wall), box = draw(), drops = box.querySelectorAll("details");
  expect(drops.map((d) => [d.dataset.section, d.open])).toEqual([["Size and angle", false], ["Material", false], ["Drawing aids", false]]);
  const open = box.all().filter((n) => n.tag === "input" && !drops.some((d) => d.all().includes(n)));
  expect(open.map((n) => n.dataset.id)).toEqual(["height", "height-track", "thickness", "thickness-track"]);
  expect(box.all().some((n) => n.tag === "button" && /delete|move|turn|size/i.test(n.textContent))).toBe(false);
});
it("sets a chosen wall by its thin side, and a typed value counts once", () => {
  const { draw, ran } = desk("select", wall), field = draw().by("thickness")!;
  field.value = "0.3"; field.onchange!(); 
  expect(ran).toEqual([["fg-size-w", "0.3"]]);
  field.value = "0.2"; field.onchange!(); // What it is already.
  field.value = ""; field.onchange!();
  expect(ran.length).toBe(1);
  expect(field.value).toBe("0.2");
  expect(wallSides(wall)).toEqual({ long: "d", thick: "w" });
  expect(sizeNote(room)).toBe("6 × 5 × 3 m");
});
it("the next piece takes what the just drawn one was given", () => {
  const { draw, ran, blockout } = desk("wall", wall), track = draw().by("height-track")!;
  track.value = "4000"; track.oninput!(); track.onchange!();
  expect(ran).toEqual([["fg-size-h", "4"]]);
  expect(blockout.height).toBe(4000);
});
it("a tool's own values stay within what a piece can have", () => {
  const { draw, blockout, ran } = desk("wall"), box = draw(), height = box.by("height")!, thick = box.by("thickness")!;
  height.value = "900"; height.onchange!(); expect(blockout.height).toBe(12500);
  thick.value = "0.01"; thick.onchange!(); expect(blockout.thickness).toBe(100);
  expect(ran).toEqual([]);
  expect(box.querySelectorAll("details").map((d) => d.dataset.section)).toEqual(["Material", "Drawing aids"]);
});
it("in Build a wall goes as thick as the tool allows, and the field says that it is the most", () => {
  const { draw, blockout } = desk("wall");
  Object.assign(blockout, { building: true, thickest: 3000 });
  const thick = draw().by("thickness")!;
  thick.value = "5"; thick.onchange!(); expect(blockout.thickness).toBe(3000);
  const box = draw(); expect(box.by("thickness-track")).toMatchObject({ max: "3000", value: "3000" });
  expect(box.by("thickness")!.parentNode!.textContent).toBe("m, the most");
  Object.assign(blockout, { thickest: 500, thickness: 200 });
  expect(draw().by("thickness")!.parentNode!.textContent).toBe("m");
  const chosen = desk("select", wall); Object.assign(chosen.blockout, { building: true, thickest: 500 });
  expect(chosen.draw().by("thickness-track")).toMatchObject({ max: "3000" });
});
it("a room just drawn leads on to its doors, windows and roof, and stays chosen", () => {
  const { draw, f } = desk("room", room);
  draw().by("fg-room-more")!.onclick!();
  expect(f.setTransformTool).toHaveBeenCalledWith("move");
});
it("stands out of the way with Select in hand and nothing chosen", () => {
  const { draw, host, panel } = desk("select");
  draw(); expect(host.hasAttribute("data-nothing")).toBe(true);
  panel.mark(undefined, true); expect(host.hasAttribute("data-nothing")).toBe(false); expect(host.hasAttribute("data-piece")).toBe(false);
});
it("a dropdown stays as it was left when the panel is drawn again", () => {
  const first = section("Test only") as any; expect(first.el.open).toBe(false);
  first.el.open = true; first.el.ontoggle();
  expect((section("Test only") as any).el.open).toBe(true);
});
it("puts what stands under a heading into a dropdown, and leaves the other headings", () => {
  const main = new Node("main"), add = (tag: string, words: string) => { const n = new Node(tag); n.own = words; main.append(n); };
  add("h3", "Brush"); add("button", "a"); add("h3", "Transform"); add("label", "Angle"); add("form", "field"); add("h3", "Settings"); add("button", "b");
  foldHeadings(main as any, ["Transform"]);
  expect(main.kids.map((k) => k.tag)).toEqual(["h3", "button", "details", "h3", "button"]);
  expect(main.kids[2]!.textContent).toBe("TransformAnglefield");
});
it("one full-size panel at a time; Escape and Done close it", () => {
  const f = { refreshActions: vi.fn(), fullPanel: undefined as any }, shut: string[] = [];
  const a = fullPanel(f as any, { title: "Particles", onClose: () => shut.push("a") }), escapeA = heard.keydown!, b = fullPanel(f as any, { title: "Terrain material", onClose: () => shut.push("b") }), escapeB = heard.keydown!;
  a.open(); expect(a.shown).toBe(true); expect(f.fullPanel).toBe(a);
  b.open(); expect([a.shown, b.shown]).toEqual([false, true]); expect(f.fullPanel).toBe(b); expect(shut).toEqual(["a"]);
  const e = { code: "Escape", defaultPrevented: false, preventDefault: vi.fn(), stopPropagation: vi.fn() };
  escapeA(e); expect(e.preventDefault).not.toHaveBeenCalled();
  escapeB(e); expect(b.shown).toBe(false); expect(f.fullPanel).toBeUndefined(); expect(shut).toEqual(["a", "b"]);
  b.close(); expect(shut.length).toBe(2);
});
it("the tools at the left open as many groups as fit, the newest first and always that one", () => {
  const sizes = { Build: 4, Terrain: 9, Finish: 2, Scene: 8 };
  expect(openGroups(["Build", "Terrain", "Finish", "Scene"], sizes, 6)).toEqual(["Build", "Finish"]);
  expect(openGroups(["Terrain", "Build"], sizes, 6)).toEqual(["Terrain"]);
  expect(openGroups(["Build", "Terrain", "Finish", "Scene"], sizes, 40)).toEqual(["Build", "Terrain", "Finish", "Scene"]);
  expect(openGroups([], sizes, 40)).toEqual([]);
  expect(ROW).toBeGreaterThanOrEqual(28);
});
it("Particles has a place of its own among the tools, and Studio stands in the top bar", () => {
  const tools = railGroups.flatMap(([, keys]) => [...keys]) as string[];
  expect(tools).toContain("Particles");
  expect(tools).not.toContain("Studio");
});
it("draws a plain wall that is chosen with Move before any bead was ever shown", () => {
  const h = new Handles();
  expect(() => h.show(wall, 1, true, "move")).not.toThrow();
  expect(h.mesh.visible).toBe(false);
  h.show(wall, 1, true, "scale"); expect(h.mesh.visible).toBe(true);
});
it("a shut group says what is in it", () => {
  const of = (name: string) => contents(railGroups.find(([n]) => n === name)![1]);
  expect([of("Scene"), of("Finish"), of("Terrain")]).toEqual(["Sky, Light …", "Surfaces …", "Raise, Plant …"]);
});
