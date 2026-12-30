import { expect, it, vi } from "vitest";
import { toolPaths, toolStroke, toolbarInk } from "../src/tool-icons.js";
import { illustrated, priority } from "../src/wrist-art.js";
import type { Forge } from "../src/forge.js";
import { Wrist } from "../src/wrist.js";

function menu() {
  const editor = {
    panel: "terrain",
    previewEntrance: vi.fn(),
    inXR: true,
    exploring: false,
    mode: "off",
    pen: { enabled: false, reviews: { open: false }, finishing: false },
    blockout: { layer: "river" },
  };
  const wrist = new Wrist(editor as unknown as Forge);
  let selected = false;
  const row = (id: string, hidden = () => false) => ({ id, label: id, hidden, act() {} });
  const list = [
    ...wrist.navigation(),
    ...wrist.rows(
      row("fg-tab-terrain"),
      row("forge-view"),
      row("forge-add"),
      row("forge-bigger"),
      row("fg-plant-pine"),
      row("fg-land-forest"),
      row("fg-land-river"),
      row("fg-range-land"),
      row("fg-size-w", () => !selected),
      row("fg-explore"),
    ),
  ];
  const visible = () => list.filter((r) => !r.hidden?.());
  return {
    editor,
    wrist,
    select() {
      selected = true;
    },
    ids: () => visible().map((r) => r.id),
    press(id: string) {
      return visible()
        .find((r) => r.id === id)!
        .act();
    },
  };
}

it("the wrist starts with categories, shows only relevant settings and backs up one level", () => {
  const { editor, press, ids } = menu();
  expect(ids()).toEqual(["fg-quick-water", "fg-tab-terrain", "forge-view", "fg-explore"]);
  press("fg-tab-terrain");
  expect(ids()).toEqual(["fg-wrist-back", "fg-wrist-plants", "forge-add"]);
  editor.mode = "add";
  expect(ids()).toContain("forge-bigger");
  press("fg-wrist-plants");
  expect(ids()).toEqual(["fg-wrist-back", "fg-wrist-home", "fg-plant-pine"]);
  press("fg-wrist-back");
  expect(ids()).toContain("forge-add");
  press("fg-wrist-back");
  expect(ids()).toContain("forge-view");
  editor.inXR = false;
  expect(ids()).toContain("fg-plant-pine");
  expect(ids().filter((id) => id.startsWith("fg-wrist"))).toHaveLength(0);
});

it("an empty transform page stays hidden and an unrelated brush width stays out of water tools", () => {
  const { editor, wrist, press, ids, select } = menu();
  wrist.open();
  editor.panel = "build";
  expect(ids()).not.toContain("fg-wrist-position");
  select();
  press("fg-wrist-position");
  expect(ids()).toContain("fg-size-w");
  editor.panel = "nature";
  press("fg-wrist-water");
  expect(ids()).toEqual(["fg-wrist-back", "fg-wrist-home", "fg-land-river", "fg-range-land"]);
  editor.blockout.layer = "forest";
  expect(ids()).not.toContain("fg-range-land");
});

it("opens a page by its name, and one water's page holds nothing but its settings", () => {
  const { editor, wrist, press, ids } = menu();
  wrist.open();
  editor.panel = "nature";
  press("fg-wrist-water");
  expect(wrist.at).toBe("water");
  expect(ids()).toContain("fg-land-river");
  Object.assign(editor.blockout, { ownWater: { kind: "lake", x: 0, z: 0 } });
  expect(ids()).not.toContain("fg-land-river");
  // To the colour editor and back to the same page.
  editor.panel = "terrain";
  wrist.open("materials");
  expect(wrist.at).toBe("materials");
  editor.panel = "nature";
  wrist.open("water");
  expect(wrist.at).toBe("water");
  // A page of another panel is not opened here.
  wrist.open("materials");
  expect(wrist.at).toBeUndefined();
});

it("a drawing in review uses only the comment flow's own back controls", () => {
  const { editor, wrist, ids } = menu();
  editor.panel = "comments";
  editor.pen.enabled = editor.pen.finishing = true;
  wrist.open();
  expect(ids()).not.toContain("fg-wrist-back");
  expect(ids()).not.toContain("fg-explore");
  editor.pen.finishing = false;
  expect(ids()).toContain("fg-wrist-back");
});

it("exploring hides authoring actions until returning to edit", () => {
  const { editor, ids } = menu();
  editor.exploring = true;
  expect(ids()).toEqual(["fg-explore"]);
});

it("a plant stays beside its controls with a direct path home", () => {
  const { editor, wrist } = menu();
  let draw = false, closed = 0;
  const rows = wrist.arrange(wrist.navigation(), [
    { id: "fg-tab-terrain", label: "Terrain", act() {} },
    { id: "fg-plant-pine", label: "Pine", on: () => draw, act() { draw = !draw; } },
    { id: "fg-size-terrain", label: "Size", act() {} },
  ], () => closed++);
  const get = (id: string) => rows.find(r => r.id === id && !r.hidden?.())!;
  expect(get("fg-tab-terrain").kind).toBe("tile");
  get("fg-tab-terrain").act();
  get("fg-wrist-plants").act();
  expect(closed).toBe(0);
  expect(get("fg-plant-pine").kind).toBe("tile");
  get("fg-plant-pine").act();
  expect(closed).toBe(0);
  get("fg-size-terrain").act();
  expect(closed).toBe(0);
  get("fg-wrist-home").act();
  expect(get("fg-tab-terrain")).toBeDefined();
  editor.inXR = false;
  expect(get("fg-tab-terrain").kind).toBeUndefined();
  expect(get("fg-tab-terrain").picture).toBeUndefined();
  get("fg-plant-pine").act();
  get("fg-plant-pine").act();
  expect(closed).toBe(0);
});

it("draws the desktop outlines on the wrist and reuses the raster between frames", () => {
  const stroke = vi.fn();
  const context = { translate() {}, scale() {}, stroke, lineWidth: 0, strokeStyle: "", lineJoin: "" };
  vi.stubGlobal("document", { createElement: () => ({ getContext: () => context }) });
  vi.stubGlobal("Path2D", class { constructor(public path: string) {} });
  try {
    const shortcuts = {
      "fg-tab-comments": "Comments", "fg-tab-hud": "HUD", "fg-tab-kits": "Kits", "fg-tab-studio": "Studio", "fg-tab-nature": "Nature",
      "fg-tab-entities": "Entities", "fg-tab-lighting": "Light", "fg-explore": "Explore",
      "forge-view": "View", "forge-walk": "Walk", "forge-add": "Raise", "forge-dig": "Dig",
      "fg-smooth": "Smooth", "fg-erode": "Erode", "fg-wrist-plants": "Plant",
      "fg-build-wall": "Wall", "fg-build-room": "Room", "fg-build-floor": "Floor",
      "fg-build-select": "Select", "fg-build-path": "Path", "fg-sign": "Signs", "fg-zones": "Volumes",
    } as const;
    for (const [id, key] of Object.entries(shortcuts)) {
      const tile = illustrated({ id, label: key, act() {} }, () => true);
      const image = tile.picture!();
      expect(stroke).toHaveBeenLastCalledWith(expect.objectContaining({ path: toolPaths[key] }));
      expect(tile.picture!()).toBe(image);
    }
    expect(stroke).toHaveBeenCalledTimes(Object.keys(shortcuts).length);
    expect(context).toMatchObject({ lineWidth: toolStroke, strokeStyle: toolbarInk, lineJoin: "round" });
  } finally {
    vi.unstubAllGlobals();
  }
});

it("the way back out of the color editor stands above its rows, below the wrist's own way back", () => {
  const rows = ["fg-mat-opacity", "fg-mat-users", "fg-mat-back", "fg-wrist-back"].sort((a, b) => priority(a) - priority(b));
  expect(rows.slice(0, 2)).toEqual(["fg-wrist-back", "fg-mat-back"]);
});

it("while an agent builds it opens on Stop, whatever was open last, and on nothing else until they ask for their tools", () => {
  const { editor, wrist, press, ids } = menu(), guest = { building: true, standing: "building" };
  Object.assign(editor, { guest });
  const agent = wrist.rows(wrist.agent({ id: "fg-agent-stop", section: "comments", label: "Stop", act() {} })), stop = () => !agent[0]!.hidden?.();
  press("fg-tab-terrain");
  expect(ids()).toContain("forge-add");
  wrist.opens();
  expect(editor.panel).toBe("terrain");
  expect([ids(), stop(), wrist.focused, wrist.workspace()]).toEqual([["fg-wrist-tools"], true, true, undefined]);
  // Stopped: what comes after it stands in the same place.
  Object.assign(guest, { building: false, standing: "halted" });
  expect(ids()).toEqual(["fg-wrist-tools"]);
  press("fg-wrist-tools");
  expect(ids()).toContain("fg-tab-terrain");
  expect(stop()).toBe(true);
  // They went on to their tools: it doesn't stand in the way again. What comes after it does, once.
  wrist.opens();
  expect(ids()).toContain("fg-tab-terrain");
  for (const standing of ["done", "left", "back"]) {
    guest.standing = standing;
    wrist.opens();
    expect([standing, ids()]).toEqual([standing, ["fg-wrist-tools"]]);
    press("fg-wrist-tools");
    wrist.opens();
    expect([standing, ids().includes("fg-tab-terrain")]).toEqual([standing, true]);
  }
  // A comment of theirs that is being finished isn't covered up, and on foot Stop is there too.
  Object.assign(guest, { building: true, standing: "building" });
  editor.pen.finishing = true;
  wrist.opens();
  expect(ids()).not.toContain("fg-wrist-tools");
  editor.pen.finishing = false;
  editor.exploring = true;
  expect(stop()).toBe(true);
  Object.assign(guest, { building: false, standing: "" });
  wrist.opens();
  expect(ids()).toEqual(["fg-explore"]);
  // At a desk it stands with the comments.
  editor.exploring = editor.inXR = false;
  expect(stop()).toBe(false);
  editor.panel = "comments";
  expect(stop()).toBe(true);
});

it("opens the Studio's shapes and finishes at once, and says what is chosen", () => {
  const ran: string[] = [], bench = { nextShape: "Box", draft: { finish: "Enamel", members: [1] } };
  const editor = { panel: "studio", inXR: true, exploring: false, mode: "off", bench, pen: { enabled: false, reviews: { open: false } }, blockout: {} } as unknown as Forge;
  const wrist = new Wrist(editor), row = (id: string) => ({ id: "fg-studio-" + id, label: id, act() { ran.push(id); if (id === "shape-1") bench.nextShape = "Cylinder"; } });
  const list = [...wrist.navigation(), ...wrist.rows(...["title", "add", "shape-0", "shape-1", "finish-0", "finish-1", "save", "name", "sync", "open"].map(row))];
  wrist.open();
  const shown = () => list.filter((r) => !r.hidden?.()), ids = () => shown().map((r) => r.id.replace("fg-studio-", "")), label = (id: string) => { const l = shown().find((r) => r.id === id)?.label; return typeof l === "function" ? l() : l; };
  const press = (id: string) => shown().find((r) => r.id === id)!.act();
  // The name and the account's save stand on the first page, and none of the choices.
  expect(ids()).toEqual(expect.arrayContaining(["title", "name", "save", "sync", "add"]));
  expect(ids().filter((id) => /^(shape|finish)-|^open$/.test(id))).toEqual([]);
  expect([label("fg-wrist-shape"), label("fg-wrist-finish")]).toEqual(["Shape · Box ›", "Finish · Enamel ›"]);
  press("fg-wrist-shape");
  expect(ids().filter((id) => !id.startsWith("fg-wrist-"))).toEqual(["shape-0", "shape-1"]);
  // A shape is for the next part: chosen, it is back beside "Add part".
  press("fg-studio-shape-1");
  expect(ids()).toContain("add");
  expect(label("fg-wrist-shape")).toBe("Shape · Cylinder ›");
  bench.draft.finish = ""; bench.draft.members.push(2);
  expect(label("fg-wrist-finish")).toBe("Finish · Mixed · 2 parts ›");
  // One looks at a finish and tries the next.
  press("fg-wrist-finish");
  press("fg-studio-finish-1");
  expect(ids().filter((id) => !id.startsWith("fg-wrist-"))).toEqual(["finish-0", "finish-1"]);
  expect(ran).toEqual(["shape-1", "finish-1"]);
});
