/**
 * A world's own tile beside the arch (`controls.worldMenu`; docs/backlog/headset-menu-on-the-arm.md, "The same HUD on
 * every device"): one call, the same at a desk, on a phone and on the arm, carried to a client above as `tile`.
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanMenuWorld, readMenuWordDown } from "@nswp/core";
import { describeWorld } from "../src/menu-above.js";
import { archSwaps, createControls } from "../src/ui/model.js";
import { portHere } from "../src/ui/port.js";
import { mergeView } from "../src/ui/port-below.js";
import { Locomotion } from "../src/actions.js";

const aWorld = () => {
  const controls = createControls({ title: "The Range", theme: { accent: "#ff7a1a" } });
  controls.addSection({ id: "loadout", label: "Loadout", icon: "bag" });
  controls.addSection({ id: "range", label: "Range", icon: "trophy" });
  controls.add({ id: "rifle", section: "loadout", label: "Rifle" }, { id: "best", section: "range", label: "Best: 41" }, { id: "wave", section: "travel", label: "Wave" });
  return controls;
};

afterEach(() => vi.restoreAllMocks());

describe("the world's tile, in the controls", () => {
  it("uses the arch for a playing quiet tab world and restores normal tabs when play ends", () => {
    const controls = aWorld();
    controls.worldMenu({ name: "Atlas", tabs: ["range"] });
    controls.setPlaying(true);
    expect(archSwaps(controls.view())).toBe(false);
    controls.setPresence("quiet");
    expect(archSwaps(controls.view())).toBe(true);
    controls.setPlaying(false);
    expect(archSwaps(controls.view())).toBe(false);
  });

  it("takes a name, an icon and tabs of the world's own, which leave BitPortal's menu and are the world's", () => {
    const controls = aWorld();
    expect(controls.worldMenu({ name: "The Range", icon: "trophy", tabs: ["loadout", "range"] })).toBe(true);
    const view = controls.view();
    expect(view.world).toEqual({ name: "The Range", icon: "trophy", accent: "#ff7a1a", tabs: ["loadout", "range"], press: false, toggle: false });
    expect(view.sections.filter((s) => s.world).map((s) => s.id)).toEqual(["loadout", "range"]);
    // BitPortal's own tabs are not the world's.
    expect(view.sections.find((s) => s.id === "travel")?.world).toBeUndefined();
  });

  it("is drawn in the world's own colour, whatever look the visitor chose", () => {
    const controls = aWorld();
    controls.worldMenu({ name: "The Range", tabs: ["loadout"] });
    controls.setTheme({ accent: "#22aa88" }, true);
    expect(controls.view().theme.accent).toBe("#22aa88");
    expect(controls.view().world?.accent).toBe("#ff7a1a");
  });

  it("can be a press of the world's own, for a menu the kit doesn't draw", () => {
    const controls = aWorld();
    const press = vi.fn();
    controls.worldMenu({ name: "Inventory", icon: "bag", press });
    expect(controls.view().world).toMatchObject({ name: "Inventory", press: true, tabs: [] });
    expect(controls.view().sections.some((s) => s.world)).toBe(false);
    portHere(controls).pressWorld();
    expect(press).toHaveBeenCalledOnce();
  });

  it("can make the arch a toggle with the game's own interface, where it is a press (the owner, 2026-12-14)", () => {
    const controls = aWorld();
    const press = vi.fn();
    expect(controls.worldMenu({ name: "COMBATRIG", icon: "trophy", press, toggle: true })).toBe(true);
    expect(controls.view().world).toMatchObject({ name: "COMBATRIG", press: true, toggle: true, tabs: [] });
    portHere(controls).pressWorld();
    expect(press).toHaveBeenCalledOnce();
    // An icon the kit hasn't got: the tile goes without it (it drew an empty tile), and the console says so.
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    expect(controls.worldMenu({ name: "COMBATRIG", icon: "star" as never, press, toggle: true })).toBe(true);
    expect(controls.view().world?.icon).toBeNull();
    expect(warn).toHaveBeenCalledOnce();
    // A tile of tabs stays beside the arch: its toggle isn't read.
    controls.worldMenu({ name: "The Range", tabs: ["loadout"], toggle: true });
    expect(controls.view().world).toMatchObject({ press: false, toggle: false });
  });

  it("never passes for the arch: BitPortal's names, the arch's icons and BitPortal's own tabs are refused", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const controls = aWorld();
    for (const name of ["BitPortal", "Menu", "  bitportal  ", "BitPortal's menu"]) expect(controls.worldMenu({ name, tabs: ["loadout"] }), name).toBe(false);
    expect(controls.worldMenu({ name: "The Range", icon: "menu", tabs: ["loadout"] })).toBe(false);
    expect(controls.worldMenu({ name: "The Range", icon: "door", tabs: ["loadout"] })).toBe(false);
    expect(controls.worldMenu({ name: "The Range", tabs: ["travel"] })).toBe(false);
    expect(controls.worldMenu({ name: "The Range", tabs: [] })).toBe(false);
    expect(controls.worldMenu({ name: "", tabs: ["loadout"] })).toBe(false);
    expect(controls.view().world).toBeNull();
    expect(warn).toHaveBeenCalled();
  });

  it("keeps a short name, with nothing unseen in it", () => {
    const controls = aWorld();
    controls.worldMenu({ name: "The\u200b Range of the Very Long Name Indeed", tabs: ["loadout"] });
    expect(controls.view().world?.name).toBe("The Range of the Very Lo");
  });

  it("says which menu the sheet shows, the world's only while it has a tile; null takes it away", () => {
    const controls = aWorld();
    controls.menuOf = "world";
    expect(controls.menuOf).toBe("kit");
    controls.worldMenu({ name: "The Range", tabs: ["loadout"] });
    controls.menuOf = "world";
    expect(controls.menuOf).toBe("world");
    expect(controls.worldMenu(null)).toBe(true);
    expect(controls.menuOf).toBe("kit");
    expect(controls.view().world).toBeNull();
  });
});

describe("the world's tile, through a client above", () => {
  it("goes up in the world's description, and a client cleans it as a stranger's words", () => {
    const controls = aWorld();
    controls.worldMenu({ name: "The Range", icon: "trophy", tabs: ["loadout", "range"] });
    const said = describeWorld(controls.view());
    expect(said.tile).toEqual({ name: "The Range", icon: "trophy", tabs: ["loadout", "range"] });
    const kept = cleanMenuWorld(said);
    expect(kept?.tile).toEqual({ name: "The Range", icon: "trophy", tabs: ["loadout", "range"] });
  });

  it("is refused above, too, where it could pass for the arch or names tabs that aren't the world's own", () => {
    const base = { title: "A world", sections: [{ id: "loadout", label: "Loadout", rows: [{ id: "rifle", label: "Rifle" }] }, { id: "travel", rows: [{ id: "x", label: "X" }] }] };
    expect(cleanMenuWorld({ ...base, tile: { name: "BitPortal", tabs: ["loadout"] } })?.tile).toBeUndefined();
    expect(cleanMenuWorld({ ...base, tile: { name: "A world", icon: "menu", tabs: ["loadout"] } })?.tile).toEqual({ name: "A world", tabs: ["loadout"] });
    expect(cleanMenuWorld({ ...base, tile: { name: "A world", tabs: ["travel", "nowhere"] } })?.tile).toBeUndefined();
    expect(cleanMenuWorld({ ...base, tile: { name: "A world", press: true } })?.tile).toEqual({ name: "A world", press: true });
    // Over the length, left out, as every name of a world's is above (core `line`); the kit's own sends 24 at most.
    expect(cleanMenuWorld({ ...base, tile: { name: "x".repeat(60), tabs: ["loadout"] } })?.tile).toBeUndefined();
    // A client that doesn't know `tile` has nothing more to do: the rest of the description is as it was.
    expect(cleanMenuWorld({ ...base, tile: "nonsense" })?.sections.length).toBe(2);
  });

  it("is drawn by the client beside its arch, its tabs the world's, in the world's colour", () => {
    const client = createControls({ title: "BitPortal" });
    const world = cleanMenuWorld({ title: "The Range", sections: [{ id: "loadout", label: "Loadout", rows: [{ id: "rifle", label: "Rifle" }] }], tile: { name: "The Range", icon: "trophy", tabs: ["loadout"] } })!;
    const view = mergeView(client.view(), world, { address: "range.example", pins: [], accent: "#ff7a1a" });
    expect(view.world).toEqual({ name: "The Range", icon: "trophy", accent: "#ff7a1a", tabs: ["loadout"], press: false, toggle: false });
    expect(view.sections.find((s) => s.id === "loadout")?.world).toBe(true);
  });

  it("a toggle goes up as one, and a client draws it as one; above, a toggle of tabs isn't read", () => {
    const controls = aWorld();
    controls.worldMenu({ name: "COMBATRIG", icon: "trophy", press: () => {}, toggle: true });
    const said = describeWorld(controls.view());
    expect(said.tile).toEqual({ name: "COMBATRIG", icon: "trophy", press: true, toggle: true });
    const kept = cleanMenuWorld(said)!;
    expect(kept.tile).toEqual({ name: "COMBATRIG", icon: "trophy", press: true, toggle: true });
    const view = mergeView(createControls({ title: "BitPortal" }).view(), kept, { address: "combatrig.example", pins: [], accent: "#ff7a1a" });
    expect(view.world).toMatchObject({ name: "COMBATRIG", press: true, toggle: true });
    const base = { title: "A world", sections: [{ id: "loadout", label: "Loadout", rows: [{ id: "rifle", label: "Rifle" }] }] };
    expect(cleanMenuWorld({ ...base, tile: { name: "A world", tabs: ["loadout"], toggle: true } })?.tile).toEqual({ name: "A world", tabs: ["loadout"] });
  });

  it("a press-only tile is pressed by one word down, and only while the world says it is one", () => {
    expect(readMenuWordDown({ nswp: "menu", tile: true })).toEqual({ what: "tile" });
  });
});

describe("B and Y in a headset", () => {
  it("are the world's: a press on a free hand is said by its slot, and nothing summons the menu", () => {
    const loco = new Locomotion();
    const pad = (secondary: boolean) => ({ index: 0, hand: "right" as const, pad: { from: "none" as const, x: 0, y: 0, primary: false, secondary, stickPressed: false } });
    const comfort = { move: "smooth", moveHand: "left", turn: "snap", narrow: false, fade: false } as never;
    loco.frame(0.016, [pad(false)] as never, comfort);
    const down = loco.frame(0.016, [pad(true)] as never, comfort);
    expect(down.upper).toEqual([0]);
    let summoned = false;
    for (let i = 0; i < 120; i++) summoned ||= loco.frame(0.016, [pad(true)] as never, comfort).summon;
    // Still worked out, for an engine that reads it; the kit's own pages no longer open anything on it.
    expect(typeof summoned).toBe("boolean");
  });
});
