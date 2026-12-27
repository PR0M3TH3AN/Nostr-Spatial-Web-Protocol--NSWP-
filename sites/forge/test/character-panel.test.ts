import * as T from "three";
import { it, expect, vi, afterEach } from "vitest";
import { createControls } from "../../../packages/sdk/src/ui/model.js";
import type { WorldKit } from "../../shared/world.js";
import { chrPanel } from "../src/character-panel.js";
import { chrOpen } from "../src/character-open.js";
import type { Forge } from "../src/forge.js";
import { chrExample } from "../src/character-examples.js";

function chrKit() {
  const node = (): unknown => ({
    dataset: {},
    setAttribute() {},
    attachShadow: node,
    append() {},
    replaceChildren() {},
    remove() {},
  });
  vi.stubGlobal("document", { body: node(), createElement: node });
  vi.stubGlobal("addEventListener", () => {});
  const controls = createControls({ title: "Character yard" });
  const kit = { controls, scene: new T.Scene(), head: new T.Vector3(0, 1.6, 4) } as WorldKit;
  const press = async (id: string) => {
    expect(controls.run(id), id).toBe(true);
    await Promise.resolve();
    await Promise.resolve();
  };
  return { kit, controls, press };
}
afterEach(() => vi.unstubAllGlobals());
it("the six kit tiles and large wrist targets dispatch the same controls", async () => {
  const { kit, controls, press } = chrKit();
  const panel = chrPanel(kit);
  panel.update(0.02);
  await press("fg-studio-characters");
  expect(panel.opened).toBe(true);
  const page = controls.view().sections.find((s) => s.id === "characters")!;
  expect(page.items.filter((item) => item.kind === "tile")).toHaveLength(6);
  const g = new Proxy({}, { get: () => () => {} }) as CanvasRenderingContext2D;
  const wrist = page.workspace!()!.draw(g, page, null, 0, () => ({ left: 0, wide: 0 }));
  expect(wrist.rows.slice(0, 6).every((b) => b.w > 200 && b.h > 160 && b.y + b.h < wrist.viewport.h)).toBe(true);
  await press(wrist.rows[3].id.slice(4));
  panel.update(0.03);
  expect(panel.company.members[0].name).toBe("dog");
  await press("chr-mode-follow");
  expect(panel.company.members[0].owner).toBe("local");
  await press("chr-undo");
  expect(panel.company.members[0].mode).toBe("stay");
  await press("chr-back");
  await press("chr-select-0");
  await press("chr-remove");
  expect(panel.company.members).toHaveLength(0);
});
it("brings a Studio draft to life through the registered press and keeps the existing menu", async () => {
  const { kit, controls, press } = chrKit();
  controls.addSection({ id: "forge", label: "Editor" });
  controls.worldMenu({ name: "Forge", tabs: ["forge"] });
  const model = chrExample("dog").model;
  const before = structuredClone(model);
  const f = {
    group: new T.Group(),
    groundOffset: 0,
    blockout: { state: {}, bodyClear: () => true },
    reviewWorld: () => "one",
    view: { active: true },
    bench: { active: true, draft: { model } },
    recipe: () => ({}),
    footing: () => 0,
    closeStudio: vi.fn(),
  } as unknown as Forge;
  const update = chrOpen(kit, f);
  expect(controls.has("chr-put-dog")).toBe(false);
  await press("fg-studio-life");
  await vi.waitFor(() => expect(f.closeStudio).toHaveBeenCalledOnce());
  update(0.02);
  expect(controls.worldTile?.tabs).toEqual(["forge", "characters"]);
  await press("chr-keep");
  await press("chr-mode-roam");
  expect(model).toEqual(before);
  f.reviewWorld = () => "two";
  update(0.02);
  expect(controls.run("chr-mode-roam")).toBe(false);
});

it("asks once before applying a mode to several copies and undoes them together", async () => {
  const { kit, press } = chrKit();
  const panel = chrPanel(kit);
  panel.update(0.02);
  await press("chr-put-dog");
  await press("chr-back");
  await press("chr-put-dog");
  await press("chr-mode-roam");
  expect(panel.company.members.map((m) => m.mode)).toEqual(["stay", "stay"]);
  expect(
    kit.controls
      .view()
      .sections.find((s) => s.id === "characters")
      ?.items.find((v) => v.id === "chr-all")?.label,
  ).toBe("Both");
  await press("chr-all");
  expect(panel.company.members.map((m) => m.mode)).toEqual(["roam", "roam"]);
  await press("chr-undo");
  expect(panel.company.members.map((m) => m.mode)).toEqual(["stay", "stay"]);
});
