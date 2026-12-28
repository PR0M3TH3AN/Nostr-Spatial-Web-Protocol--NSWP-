import { expect, it } from "vitest";
import type { UiAction, UiItemView } from "nswp-sdk/ui";
import * as T from "three";
import { Workbench } from "../src/studio-bench.js";
import { layout } from "../src/studio-layout.js";
import { studioIcons } from "../src/studio-icons.js";
import { studioKey } from "../src/studio-keys.js";

function fixture() {
  const said: string[] = [];
  const f = { panel: "studio", inXR: false, studioShell: true, headset: new EventTarget(), group: new T.Group(), view: { active: true },
    editorCamera: new T.PerspectiveCamera(), blockout: { state: { blocks: [], lights: [] } }, warning: (m: string) => { said.push(m); } };
  const kit = { scene: new T.Scene(), head: new T.Vector3(0, 1.6, 0), controls: { add() {} } };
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
  expect(look().folds.map(f => f.key)).toEqual(["transform", "finish"]);
  run("mesh-Extrude");
  expect(look().folds[0]).toMatchObject({ key: "tool", title: "Extrude", open: true });
  run("mesh-Edge");
  expect(tool(look(), "Loop cut")).toBeDefined();
  // A round shape has no faces to open yet, so only the object mode is there.
  run("mesh-Object");
  run("new-Sphere");
  expect(look().modes.map(m => m.off)).toEqual([false, true, true, true]);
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
  expect(key("KeyG", { ctrlKey: true })).toEqual({ rows: ["fg-studio-group-make"] });
  expect(key("KeyG", { ctrlKey: true, shiftKey: true })).toEqual({ rows: ["fg-studio-group-split"] });
  expect(key("KeyD", { shiftKey: true })).toEqual({ rows: ["fg-studio-copy"] });
  expect(key("Numpad1")).toEqual({ rows: ["fg-studio-look-front"] });
  for (const left of ["KeyV", "KeyH", "KeyZ", "KeyC"]) expect(key(left)).toBeUndefined();
});
