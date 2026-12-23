import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createControls, type Controls } from "../src/ui/model.js";

/**
 * The arch and the world's tile on the arm, pressed in a world made with another engine (`NSWP.armTiles`): what each
 * press does to the menu, as in the kit's own worlds (console.ts `openMenu`; arm-aside.test.ts). In a real Godot world:
 * trials/godot-arm.mjs, steps D, E and H.
 */
const at = vi.hoisted(() => ({ controls: null as Controls | null }));
vi.mock("../src/engine-menu.js", async (real) => ({ ...(await real<object>()), engineParts: () => (at.controls ? { controls: at.controls, sounds: {}, presenting: true } : null) }));

describe("the arch and the world's tile, pressed in another engine's world", () => {
  beforeEach(() => {
    const context = new Proxy({ measureText: (s: string) => ({ width: s.length * 8 }) } as Record<string | symbol, unknown>, {
      get: (t, k) => (k in t ? t[k] : /^create(Linear|Radial|Conic)Gradient$/.test(String(k)) ? () => ({ addColorStop() {} }) : () => {}),
      set: () => true,
    });
    vi.stubGlobal("document", { createElement: () => ({ getContext: () => context }), documentElement: {}, addEventListener() {} });
    vi.stubGlobal("Path2D", class {});
    vi.stubGlobal("localStorage", { getItem: () => null, setItem() {}, removeItem() {} });
    const controls = createControls({ title: "A Godot world" });
    controls.addSection({ id: "travel", label: "Travel", icon: "door" });
    controls.add({ id: "grove", section: "travel", icon: "door", label: "The Grove", act: () => {} });
    controls.addSection({ id: "loadout", label: "Loadout", icon: "bag" });
    controls.add({ id: "rifle", section: "loadout", icon: "check", label: "Rifle", act: () => {} });
    controls.worldMenu({ name: "The Range", icon: "trophy", tabs: ["loadout"] });
    at.controls = controls;
  });
  afterEach(() => {
    at.controls = null;
    vi.unstubAllGlobals();
  });

  it("the arch leaves the world's own tab for BitPortal's menu first, and puts that away at the next press", async () => {
    const { armTiles, engineConsole } = await import("../src/engine-console.js");
    const press = (what: "open" | "world") => {
      const { open } = JSON.parse(armTiles(JSON.stringify({ press: what }))) as { open: boolean };
      const { rows } = JSON.parse(engineConsole("{}")) as { rows?: { id: string }[] };
      return !open ? "shut" : rows?.some((r) => r.id === "act:rifle") ? "the world's tab" : "BitPortal's menu";
    };
    expect(["open", "open", "world", "open", "open", "open", "world", "world"].map((p) => press(p as "open"))).toEqual([
      "BitPortal's menu",
      "shut",
      "the world's tab",
      "BitPortal's menu",
      "shut",
      "BitPortal's menu",
      "the world's tab",
      "shut",
    ]);
  });
});
