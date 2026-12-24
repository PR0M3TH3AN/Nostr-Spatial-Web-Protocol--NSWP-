import { expect, it, vi } from "vitest";
import { carefulRow } from "nswp-sdk/three";
import type { UiAction } from "nswp-sdk/ui";
import type { Forge } from "../src/forge.js";
import { chosen, deletePiece, deleteRow, deleteWall, restoreWall, deleteWords } from "../src/delete-chosen.js";
import { Group, MeshBasicMaterial, Scene, Vector3 } from "three";
import { Blockout } from "../src/blockout.js";
import { layout, studio, type Block, type Studio } from "../src/voxel/studio.js";

const block = (type: Block["type"], x: number, z: number, w: number, d: number): Block => ({ type, x, y: 4000, z, w, d, h: 3000, thickness: 200, finish: "gray" });
const decal = (x: number, y: number, z: number) => ({ kind: "Crack", x, y, z, size: 500, angle: 0, normal: [0, 0, 1] }) as never;
const world = (): Studio => ({ ...studio(), blocks: [block("wall", 0, 0, 6000, 200), block("wall", 0, 9000, 6000, 200), block("room", 10000, 0, 6000, 6000)] });
const forge = (state: Studio, more: object = {}) => ({ blockout: { state, tool: "select", ...more }, displays: { selected: "" }, fx: { selected: -1 }, panel: "build" }) as unknown as Forge;

it("takes out one wall with what hangs on it, and leaves the rest", () => {
  const s = world();
  s.decals = [decal(3000, 5000, 210), decal(3000, 5000, 9210), decal(3000, 5000, 4000), { ...(decal(3000, 4000, 210) as object), soil: true } as never];
  deletePiece(s, 0);
  expect(s.blocks.map((b) => [b.type, b.z])).toEqual([["wall", 9000], ["room", 0]]);
  expect(s.decals!.map((d) => [d.z, !!d.soil])).toEqual([[9210, false], [4000, false], [210, true]]);
});

it("leaves on a neighbour what also touches it", () => {
  const s = world();
  s.blocks[1] = block("wall", 0, 200, 6000, 200);
  s.decals = [decal(3000, 5000, 200)];
  deletePiece(s, 0);
  expect(s.decals).toHaveLength(1);
});

it("takes a room's own signs, not what stands inside it", () => {
  const s = world();
  s.signs = [{ id: "wall", x: 13000, y: 5500, z: 220 }, { id: "inside", x: 13000, y: 4200, z: 3000 }] as never;
  deletePiece(s, 2);
  expect(s.signs!.map((p) => p.id)).toEqual(["inside"]);
});

it("deletes a turned wall's sign where the wall really stands", () => {
  const s = world();
  s.blocks[0] = { ...s.blocks[0], frame: { angle: 9000, x: 3000, z: 100 } };
  s.signs = [{ id: "on", x: 3000 - 110, y: 5500, z: 2500 }, { id: "where it stood unturned", x: 5500, y: 5500, z: 210 }] as never;
  deletePiece(s, 0);
  expect(s.signs!.map((p) => p.id)).toEqual(["where it stood unturned"]);
});

it("names what is chosen, and nothing where nothing is", () => {
  const s = world(), name = (more: object) => chosen(forge(s, more))?.name;
  expect(name({})).toBeUndefined();
  expect(name({ selectedBlock: s.blocks[0] })).toBe("wall");
  expect(name({ selectedBlock: s.blocks[2] })).toBe("room");
  expect(name({ selectedBlock: { ...s.blocks[1], sketch: { points: [], width: 900 } } })).toBe("path");
  expect(name({ selectedLight: {} })).toBe("light");
  expect(name({ tool: "zone", zoneSelection: "gone" })).toBeUndefined();
  expect(name({ tool: "land", pickedRock: {} })).toBe("rock");
  const cut = { wall: "+Z", offset: 0, width: 1000, sill: 900, height: 1200 }, room = { ...s.blocks[2], openings: [cut] };
  expect(name({ selectedBlock: room, pick: { index: 2 } })).toBe("room");
  expect(name({ selectedBlock: room, pick: { index: 2 }, wallTarget: { index: 2, wall: "+Z", cut: 0 } })).toBe("window");
  expect(name({ selectedBlock: room, pick: { index: 2 }, wallTarget: { index: 2, wall: "+Z", cut: -1 } })).toBe("wall");
  // The bin on the wrist has no word of its own: it stands beside it.
  const at = { selectedBlock: room, pick: { index: 2 } }, words = (more: object) => deleteWords(forge(s, { ...at, ...more }));
  expect([words({}), words({ wallTarget: { index: 2, wall: "+Z", cut: -1 } }), words({ wallTarget: { index: 2, wall: "+Z", cut: 0 } }), words({ selectedBlock: undefined })])
    .toEqual(["Delete: the whole room", "Delete: only this wall", "Delete: this window", undefined]);
  const one = chosen(forge(s, { selectedBlock: s.blocks[2], pick: { index: 2 }, wallTarget: { index: 2, wall: "+X", cut: 0 } }));
  expect(one).toEqual({ name: "wall", row: "fg-room-wall-delete" });
  expect(name({ selectedBlock: { ...s.blocks[2], gone: ["+X"] }, pick: { index: 2 }, wallTarget: { index: 2, wall: "+X", cut: 0 } })).toBeUndefined();
  expect(chosen({ ...forge(s, { selectedBlock: s.blocks[0] }), playing: true } as unknown as Forge)).toBeUndefined();
});

it("runs that thing's own removal once and says how to get it back", async () => {
  const s = world(), f = forge(s, { selectedBlock: s.blocks[0] }), say = vi.fn();
  const own = vi.fn(async () => { (f.blockout as { state: Studio }).state = layout({ ...s, blocks: s.blocks.slice(1) }); });
  const row = deleteRow(f, [{ id: "fg-build-delete", act: own } as unknown as UiAction], vi.fn(), say);
  // Never pressed by a near miss in a headset.
  expect(carefulRow({ label: "Wall", careful: row.careful! })).toBe(true);
  expect((row.label as () => string)()).toBe("Delete wall");
  await row.act();
  expect(own).toHaveBeenCalledTimes(1);
  expect(say).toHaveBeenCalledWith("Wall deleted · Undo brings it back");
  // One wall of a room: its own row, never the room's.
  own.mockClear();
  const room = forge(world(), { selectedBlock: s.blocks[2], pick: { index: 2 }, wallTarget: { index: 2, wall: "+X", cut: 0 } }), one = vi.fn(async () => {});
  await deleteRow(room, [{ id: "fg-build-delete", act: own }, { id: "fg-room-wall-delete", act: one }] as unknown as UiAction[], vi.fn(), say).act();
  expect([own.mock.calls.length, one.mock.calls.length]).toEqual([0, 1]);
  // One the world refused says nothing of its own: the refusal has its words.
  say.mockClear(); const kept = deleteRow(f, [{ id: "fg-build-delete", act: async () => {} } as unknown as UiAction], vi.fn(), say);
  await kept.act();
  expect(say).not.toHaveBeenCalled();
});

it("takes one wall out of a room with its windows and signs, and puts it back plain", () => {
  const s = world(), cut = (wall: "+Z" | "-Z") => ({ wall, offset: 0, width: 1000, sill: 900, height: 1200 });
  s.blocks[2].openings = [cut("+Z"), cut("-Z")];
  s.signs = [{ id: "front", x: 13000, y: 5500, z: 5780 }, { id: "back", x: 13000, y: 5500, z: 220 }, { id: "corner", x: 15900, y: 5500, z: 5900 }, { id: "inside", x: 13000, y: 4200, z: 3000 }] as never;
  deleteWall(s, 2, "+Z");
  expect(s.blocks[2]).toMatchObject({ gone: ["+Z"], openings: [cut("-Z")] });
  expect(s.signs!.map((p) => p.id)).toEqual(["back", "corner", "inside"]);
  expect(layout({ ...s, signs: undefined }).blocks[2].gone).toEqual(["+Z"]);
  deleteWall(s, 2, "-Z");
  expect(s.blocks[2]).toMatchObject({ gone: ["-Z", "+Z"] });
  expect("openings" in s.blocks[2]).toBe(false);
  deleteWall(s, 2, "+X");
  // The last one stays: that is the room.
  expect(() => deleteWall(s, 2, "-X")).toThrow("Keep at least one wall, or delete the room.");
  for (const wall of ["+X", "+Z", "-Z"] as const) restoreWall(s, 2, wall);
  expect("gone" in s.blocks[2]).toBe(false);
  s.blocks[2].loft = { rise: 3000 } as never;
  expect(() => deleteWall(s, 2, "+X")).toThrow("upper floor");
});

it("pointing at a chosen room chooses the wall there, and once more the room", () => {
  const b = new Blockout(new Scene(), new Group(), new MeshBasicMaterial()), room = block("room", 0, 0, 6000, 6000);
  b.apply(layout({ ...studio(), blocks: [room, block("room", 12000, 0, 6000, 6000)] }));
  b.tool = "select";
  // From the front, level (no drag is possible along such a ray), and from above, where a press can also move the room.
  for (const from of [new Vector3(1, 6, -5), new Vector3(1, 9, -5)]) {
    const press = (x: number, y: number) => {
      const to = new Vector3(x, y, 0), at = b.aim(from.clone(), to.sub(from).normalize(), null, false)!.clone();
      b.begin(at);
      if (b.drawing) b.apply(b.finishDrag());
    };
    b.pick = null; b.wallTarget = undefined;
    press(1, 6);
    expect([b.pick, b.wallTarget]).toEqual([{ index: 0, light: false }, undefined]);
    press(1, 6);
    expect(b.wallTarget).toMatchObject({ index: 0, wall: "-Z" });
    expect(chosen({ blockout: b, displays: {}, fx: {}, panel: "build" } as unknown as Forge)?.name).toBe("wall");
    press(1, 6);
    expect(b.wallTarget).toBeUndefined();
    expect(chosen({ blockout: b, displays: {}, fx: {}, panel: "build" } as unknown as Forge)?.name).toBe("room");
  }
  expect(b.state.blocks[0]).toMatchObject({ x: 0, z: 0 });
});

it("a press on a wall's resize dot chooses that wall, and a pull still moves it", () => {
  const b = new Blockout(new Scene(), new Group(), new MeshBasicMaterial());
  b.apply(layout({ ...studio(), blocks: [block("room", 0, 0, 6000, 6000)] }));
  b.tool = "select";
  b.pick = { index: 0, light: false }; b.apply(b.state);
  const down = new Vector3(0, -1, 0), press = (x: number, z: number, to?: [number, number]) => {
    const aim = (u: number, v: number) => b.aim(new Vector3(u, 40, v), down, null, false)!.clone();
    b.begin(aim(x, z));
    if (to) b.move(aim(...to));
    b.apply(b.finishDrag());
  };
  press(3, 6);
  expect(b.wallTarget).toMatchObject({ index: 0, wall: "+Z" });
  press(6, 3);
  expect(b.wallTarget).toMatchObject({ index: 0, wall: "+X" });
  const marks = b as unknown as { pane: { visible: boolean; material: { color: { getHex(): number } } } }, color = () => marks.pane.visible && marks.pane.material.color.getHex();
  expect([b.chosenWords, color()]).toEqual(["One wall chosen · Delete takes only this wall", 0x91ffcf]);
  // Taken out, it stays marked, in red.
  const whole = b.state;
  b.apply({ ...whole, blocks: [{ ...whole.blocks[0], gone: ["+X"] }] });
  b.highlight();
  expect(color()).toBe(0xff9d8f);
  b.apply(whole);
  press(6, 3);
  expect([b.wallTarget, b.chosenWords, color()]).toEqual([undefined, "room", false]);
  press(6, 3, [7, 3]);
  expect([b.wallTarget, b.state.blocks[0].w]).toEqual([undefined, 7000]);
});
