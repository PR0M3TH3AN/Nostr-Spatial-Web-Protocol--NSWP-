import { expect, it, vi } from "vitest";
import { carefulRow } from "nswp-sdk/three";
import type { UiAction } from "nswp-sdk/ui";
import type { Forge } from "../src/forge.js";
import { chosen, deletePiece, deleteRow } from "../src/delete-chosen.js";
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
  const one = chosen(forge(s, { selectedBlock: s.blocks[2], pick: { index: 2 }, wallTarget: { index: 2, wall: "+X", cut: 0 } }));
  expect([one?.name, one?.row, !!one?.no]).toEqual(["wall", undefined, true]);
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
  // One wall of a room: said in words, and nothing goes, least of all the room.
  say.mockClear(); own.mockClear();
  const room = forge(world(), { selectedBlock: s.blocks[2], pick: { index: 2 }, wallTarget: { index: 2, wall: "+X", cut: 0 } }), change = vi.fn();
  await deleteRow(room, [{ id: "fg-build-delete", act: own } as unknown as UiAction], change, say).act();
  expect([own.mock.calls.length, change.mock.calls.length, say.mock.calls.length]).toEqual([0, 0, 1]);
  // One the world refused says nothing of its own: the refusal has its words.
  say.mockClear(); const kept = deleteRow(f, [{ id: "fg-build-delete", act: async () => {} } as unknown as UiAction], vi.fn(), say);
  await kept.act();
  expect(say).not.toHaveBeenCalled();
});
