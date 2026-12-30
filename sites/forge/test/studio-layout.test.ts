import { afterEach, expect, it, vi } from "vitest";
import type { UiAction, UiItemView } from "nswp-sdk/ui";
import * as T from "three";
import { IN_BROWSER, NOT_KEPT, REPLACE_KEPT, Workbench } from "../src/studio-bench.js";
import { layout } from "../src/studio-layout.js";
import { draftKey as DRAFT, finishes } from "../src/studio-model.js";
import { also, choose, gather, rows } from "../src/studio-tree.js";
import { studioIcons } from "../src/studio-icons.js";
import { studioKey } from "../src/studio-keys.js";

function fixture() {
  const said: string[] = [];
  const f = { panel: "studio", inXR: false, studioShell: true, headset: new EventTarget(), group: new T.Group(), view: { active: true },
    editorCamera: new T.PerspectiveCamera(), blockout: { state: { blocks: [], lights: [] } }, warning: (m: string) => { said.push(m); } };
  const kit = { scene: new T.Scene(), head: new T.Vector3(0, 1.6, 0), controls: { add() {}, say: (m: string) => { said.push(m); } } };
  const bench = new Workbench(f as never, kit as never), actions = new Map<string, UiAction>();
  bench.actions(a => actions.set(a.id, a));
  const of = <X>(v: X | (() => X)) => typeof v === "function" ? (v as () => X)() : v;
  const items = () => [...actions.values()].filter(a => !a.hidden?.()).map(a => ({ ...a, label: of(a.label), on: a.on ? a.on() : null, holds: a.holds?.() }) as unknown as UiItemView);
  const run = (id: string, value?: string) => actions.get("fg-studio-" + id)!.act(value as never);
  const look = () => layout(items(), bench.draft, bench.selectionSize);
  bench.frame();
  return { bench, d: bench.draft, items, run, look, said };
}
const tool = (l: ReturnType<typeof layout>, label: string) => l.shelf.flatMap(g => g.tools).find(t => t.label === label);

it("stands every working row in one place and leaves no step button at a desk", () => {
  const { look, items, run } = fixture();
  run("new-Box");
  for (const mode of ["Object", "Face", "Edge", "Vertex"]) {
    run("mesh-" + mode);
    const l = look(), all = [...l.shelf.flatMap(g => g.tools), ...l.menus.flatMap(m => m.parts.flat())].filter(t => t.item).map(t => t.id).concat(l.folds.flatMap(f => f.items.map(i => i.id)));
    expect(new Set(all).size, mode).toBe(all.length);
    expect(l.folds.find(f => f.key === "more")?.items.map(i => i.id) ?? [], mode).toEqual([]);
    for (const i of items().filter(i => all.includes(i.id))) expect(i.label, i.id).not.toMatch(/^(Nudge|Move [XYZ] |Turn (left|right)|.*[−+] ?\d+ ?(mm|cm|°)$)/);
    expect(l.modes.filter(m => m.on).map(m => m.id)).toEqual(["fg-studio-mesh-" + mode]);
  }
});

it("shows mesh tools in the face, edge and point modes and says what a waiting tool needs", () => {
  const { look, run } = fixture();
  run("new-Box");
  expect(look().shelf.map(g => g.title)).toEqual(["Add", "Edit", "Combine"]);
  expect(tool(look(), "Group")).toMatchObject({ why: expect.stringContaining("Ctrl") });
  run("mesh-Face");
  expect(look().shelf.map(g => g.title)).toEqual(["Mesh"]);
  expect(look().folds.map(f => f.key)).toEqual(["tool", "transform", "finish"]);
  run("mesh-Extrude");
  expect(look().folds[0]).toMatchObject({ key: "tool", title: "Extrude", open: true });
  run("mesh-Edge");
  expect(tool(look(), "Loop cut")).toBeDefined();
  // A round shape has no faces to open yet, so only the object mode is there.
  run("mesh-Object");
  run("new-Sphere");
  expect(look().modes.map(m => m.off)).toEqual([false, true, true, true]);
});

it("gives a finish to everything chosen, in one step, and says for how many", () => {
  const { look, run, d, items } = fixture();
  run("new");
  run("new-Box"); run("new-Sphere"); run("new-Cone"); run("new-Ring");
  const [a, b, c, e] = d.model.parts.slice(-4).map(p => p.id), all = () => d.model.parts.map(p => p.finish);
  const row = (label: string | number) => rows(d.model, d.name).find(r => r.label === label || r.kind === "part" && r.members[0] === label)!;
  const fold = () => look().folds.find(f => f.key === "finish")!, list = () => items().find(i => i.id === "fg-studio-pick-finish")!;
  const of = (name: string) => String(finishes.indexOf(name as never));
  const steps = d.past.length;
  // Two parts picked one after the other.
  choose(d, row(a)); also(d, row(b));
  expect(fold().title).toBe("Finish of 2 parts");
  run("pick-finish", of("Iron"));
  expect([a, b, c].map(i => d.model.parts.find(p => p.id === i)!.finish)).toEqual(["Iron", "Iron", "Brass"]);
  expect(d.members.map(p => p.id)).toEqual([a, b]);
  expect(d.past).toHaveLength(steps + 1);
  // A group.
  gather(d, [b, c]);
  expect(list().slider!.text!()).toBe("Mixed");
  run("pick-finish", of("Porcelain"));
  expect(d.members.map(p => [p.id, p.finish])).toEqual([[b, "Porcelain"], [c, "Porcelain"]]);
  // The whole model, and also the finish that the last picked part has already.
  choose(d, row(e)); choose(d, rows(d.model, d.name)[0]);
  expect(fold().title).toBe("Finish of " + d.model.parts.length + " parts");
  const before = all(), own = d.part.finish;
  expect(new Set(before).size).toBeGreaterThan(1);
  run("pick-finish", of(own));
  expect(new Set(all())).toEqual(new Set([own]));
  expect(d.selection.depth).toBe(0);
  d.history();
  expect(all()).toEqual(before);
  // The button for the next one and the enamel do the same.
  run("finish");
  expect(new Set(all()).size).toBe(1);
  run("surface-settings");
  run("surface-coat");
  expect(new Set(all())).toEqual(new Set(["Enamel"]));
  choose(d, row(a));
  expect(fold().title).toBe("Finish");
});

it("says in the face, edge and point modes that a finish is for the whole part, and changes no other", () => {
  const { look, run, d } = fixture(), fold = () => look().folds.find(f => f.key === "finish")!.title;
  run("new-Sphere"); run("new-Box");
  const [ball, box] = d.model.parts.slice(-2).map(p => p.id), row = (id: number) => rows(d.model, d.name).find(r => r.kind === "part" && r.members[0] === id)!;
  choose(d, row(ball)); also(d, row(box));
  expect(fold()).toBe("Finish of 2 parts");
  for (const mode of ["Face", "Edge", "Vertex"]) {
    run("mesh-" + mode);
    expect(fold(), mode).toBe("Finish of the whole box");
  }
  run("pick-finish", String(finishes.indexOf("Iron")));
  expect(d.model.parts.slice(-2).map(p => p.finish)).toEqual(["Brass", "Iron"]);
  run("mesh-Object");
  expect(fold()).toBe("Finish");
});

it("shows the distance before a tool is pressed, and starts it so that the first press works", () => {
  const { look, run, d, said, items } = fixture();
  const field = () => look().folds.find(f => f.key === "tool")?.items.find(i => i.id === "fg-studio-mesh-step")?.slider?.text!();
  const shape = (width: number, height: number, depth: number) => { run("mesh-Object"); run("new-Box"); d.change((_, p) => { Object.assign(p, { width, height, depth }); }); run("mesh-Face"); };
  shape(60, 60, 60);
  expect(look().folds[0]).toMatchObject({ key: "tool", title: "Extrude, Inset, Bevel", open: true });
  expect(field()).toBe("15 mm");
  run("mesh-Bevel");
  expect(d.part.edits![0].slice(0, 3)).toEqual(["Bevel", 0, 15]);
  expect(look().folds[0].title).toBe("Bevel");
  // Again: what still fits on the smaller face.
  run("mesh-Bevel");
  expect(d.part.edits).toHaveLength(2);
  // A shelf board, 20 mm thick, and a strip. Every face of them takes each tool at the first press.
  for (const size of [[600, 20, 300], [40, 8, 200]] as const) for (const kind of ["Inset", "Bevel", "Extrude"]) for (let face = 0; face < 6; face++) {
    shape(...size);
    for (let i = 0; i < face; i++) run("mesh-next");
    expect(field()).toBe(Math.min(...size) / 4 + " mm");
    run("mesh-" + kind);
    expect(d.part.edits, kind + " " + face).toHaveLength(1);
    d.remove();
  }
  // Set before the press, it is what the press takes.
  shape(60, 60, 60);
  run("mesh-step", "7");
  expect(field()).toBe("8 mm");
  run("mesh-Inset");
  expect(d.part.edits![0].slice(0, 3)).toEqual(["Inset", 0, 8]);
  // Extruding goes on by the same distance.
  shape(60, 60, 60);
  run("mesh-step", "29"); run("mesh-Extrude"); run("mesh-Extrude");
  expect(d.part.edits!.map(e => e[2])).toEqual([30, 30]);
  // On something it can't fit, the start value takes its place.
  shape(200, 20, 200);
  expect(field()).toBe("5 mm");
  expect(said).toEqual([]);
  expect(items().find(i => i.id === "fg-studio-mesh-step")!.label).toBe("Distance");
});

it("offers Bevel all edges only in a build that has it", async () => {
  const { bench, items, run } = fixture();
  run("new-Box"); run("mesh-Face");
  expect(tool(layout(items(), bench.draft, ""), "Bevel all edges")).toBeDefined();
  vi.stubGlobal("__roomFittings", false);
  vi.resetModules();
  const plain = await import("../src/studio-layout.js");
  expect(tool(plain.layout(items(), bench.draft, ""), "Bevel all edges")).toBeUndefined();
  expect(tool(plain.layout(items(), bench.draft, ""), "Bevel")).toBeDefined();
});

it("doesn't call the fire on a part paint", () => {
  const { look, run, items, bench } = fixture(), row = () => items().find(i => i.id === "fg-studio-surface-paint")!.label;
  run("new-Box");
  Object.assign((bench as unknown as { f: object }).f, { bench });
  expect(row()).toBe("Add fire or sparks");
  run("surface-paint");
  expect([bench.stamp, row()]).toEqual(["Fire", "Stop adding fire"]);
  for (const i of look().folds.find(f => f.key === "finish")!.items) expect(i.label, i.id).not.toMatch(/paint|stamp|particle/i);
});

it("draws each tool with an icon of its own", () => {
  const { look, run } = fixture();
  run("new-Box");
  const icons = look().shelf.flatMap(g => g.tools.map(t => t.icon));
  run("mesh-Face");
  icons.push(...look().shelf.flatMap(g => g.tools.map(t => t.icon)));
  for (const i of icons) expect(studioIcons[i], i).toBeTruthy();
  expect(new Set(icons.filter(i => i !== "delete")).size).toBe(icons.filter(i => i !== "delete").length);
});

it("keeps the world's keys out of the Studio and gives each its modeling tool", () => {
  const key = (code: string, more = {}) => studioKey({ code, shiftKey: false, ctrlKey: false, metaKey: false, altKey: false, ...more });
  expect(key("Digit2")).toEqual({ rows: ["fg-studio-mesh-Face"] });
  expect(key("Digit4")).toEqual({ rows: ["fg-studio-mesh-Vertex"] });
  expect(key("KeyE")).toEqual({ rows: ["fg-studio-mesh-Extrude"] });
  expect(key("KeyX")).toEqual({ rows: ["fg-studio-delete", "fg-studio-mesh-delete"] });
  expect(key("Delete")).toEqual(key("KeyX"));
  expect(key("KeyG")).toEqual({ widget: "move" });
  // M moves, as its button says. Merging points has a key of its own.
  expect(key("KeyM")).toEqual({ widget: "move" });
  expect(key("KeyM", { shiftKey: true })).toEqual({ rows: ["fg-studio-mesh-merge"] });
  expect(key("KeyG", { ctrlKey: true })).toEqual({ rows: ["fg-studio-group-make"] });
  expect(key("KeyG", { ctrlKey: true, shiftKey: true })).toEqual({ rows: ["fg-studio-group-split"] });
  expect(key("KeyD", { shiftKey: true })).toEqual({ rows: ["fg-studio-copy"] });
  expect(key("Numpad1")).toEqual({ rows: ["fg-studio-look-front"] });
  for (const left of ["KeyV", "KeyH", "KeyZ", "KeyC"]) expect(key(left)).toBeUndefined();
});

afterEach(() => { vi.unstubAllGlobals(); vi.useRealTimers(); });
function browser() {
  const kept = new Map<string, string>();
  vi.stubGlobal("localStorage", { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => void kept.set(k, v) });
  vi.useFakeTimers({ toFake: ["performance"] });
}
const saveRow = (look: () => ReturnType<typeof layout>) => look().menus[0].parts.flat().find(t => t.id === "fg-studio-save")!.label;

it("says whether this very model is kept, through edits and undo", () => {
  browser();
  const { bench, d, run } = fixture();
  expect(bench.kept).toBe("");
  run("new");
  expect(bench.kept).toBe(NOT_KEPT);
  run("save");
  expect([bench.kept, bench.safeToRefresh]).toEqual([IN_BROWSER, true]);
  run("new-Box");
  expect([bench.kept, bench.safeToRefresh]).toEqual([NOT_KEPT, false]);
  d.history();
  expect(bench.kept).toBe(IN_BROWSER);
  run("new-Sphere");
  run("load");
  expect(bench.kept).toBe(IN_BROWSER);
});
it("replaces another kept model only by a row that says so, and not by the second half of a double press", () => {
  browser();
  const { bench, d, run, look, said } = fixture(), raw = () => localStorage.getItem(DRAFT);
  run("new"); run("save");
  const first = raw();
  // The same model, edited: its own newer version needs no question.
  run("new-Box"); run("save");
  const own = raw();
  expect(own).not.toBe(first);
  run("new"); run("new-Cone");
  expect(saveRow(look)).toBe("Keep in this browser");
  run("save"); run("save");
  expect([raw(), saveRow(look)]).toEqual([own, REPLACE_KEPT]);
  expect(said.at(-1)).toContain(REPLACE_KEPT);
  vi.advanceTimersByTime(800);
  run("save");
  expect(raw()).toBe(JSON.stringify(d.model));
  expect([bench.kept, saveRow(look)]).toEqual([IN_BROWSER, "Keep in this browser"]);
});
it("asks again for a model that undo brought back over the one opened from this browser", () => {
  browser();
  const { run, d, look } = fixture();
  run("new"); run("save");
  const kept = localStorage.getItem(DRAFT);
  run("new"); run("new-Cone"); run("load");
  d.history();
  run("save");
  expect([localStorage.getItem(DRAFT), saveRow(look)]).toEqual([kept, REPLACE_KEPT]);
});
it("counts the account's copy until the next edit or another name", () => {
  browser();
  const { bench, d, run } = fixture(), words = "Saved to your account at 21:04";
  run("new");
  // Nobody is signed in here, on either side.
  Object.assign(bench, { onAccount: { model: d.model, raw: JSON.stringify(d.model), name: d.name, who: null, words } });
  expect([bench.kept, bench.safeToRefresh]).toEqual([words, true]);
  run("new-Box");
  expect([bench.kept, bench.safeToRefresh]).toEqual([NOT_KEPT, false]);
  d.history();
  expect(bench.kept).toBe(words);
  bench.call("Reading lamp");
  expect(bench.kept).toBe(NOT_KEPT);
});
