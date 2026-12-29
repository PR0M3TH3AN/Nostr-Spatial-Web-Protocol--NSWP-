import { expect, it, vi } from "vitest";
import * as T from "three";
import { encodeNaddr, WORLD_KIND } from "@nswp/core";
import { Circuits } from "../src/circuits.js";
import { Volumes } from "../src/volumes.js";
import { bounds, drawZone, zones, type Zone } from "../src/zones.js";
import { newRecipe, stateRoot } from "../src/voxel/recipe.js";
import { studio } from "../src/voxel/studio.js";
import { applyEdit, difference } from "../src/collaboration.js";
import { publisher } from "../src/doors.js";
import { Overview } from "../src/overview.js";
import type { WorldKit } from "../../shared/world.js";
const zone = (kind: Zone["kind"], id = "123456789012") =>
  drawZone(kind, [-2, 4, -1], [2, 4, 1], 1, 4, "woodland", "land", id);
const address = encodeNaddr({ kind: WORLD_KIND, pubkey: publisher, identifier: "forge-afterlight" });
it("bounds rotated walls by player radius and height", () => {
  const within = bounds({ ...zone("boundary"), yaw: 90 });
  expect(within(0, 4, 1.8, 1.7)).toBe(true);
  expect(within(1.24, 4, 0, 1.7, 0.25)).toBe(true);
  expect(within(1.28, 4, 0, 1.7, 0.25)).toBe(false);
  expect(within(0, 7, 1, 1.7)).toBe(false);
  expect(within(0, 1, 1, 1.7)).toBe(false);
});
it("checks destination type, fields, limits and identifiers before accepting notes", () => {
  const v = zone("door");
  expect(zones([{ ...v, level: address }])![0].level).toBe(address);
  for (const level of [
    "https://invalid.test",
    "javascript:bad",
    "naddr1invalid",
    encodeNaddr({ kind: 1, pubkey: publisher, identifier: "text" }),
  ])
    expect(() => zones([{ ...v, level }])).toThrow();
  for (const list of [
    [v, v],
    [{ ...v, w: 0 }],
    [{ ...v, id: "x" }],
    [{ ...v, channel: 17 }],
    [{ ...v, field: "call" }],
    [{ ...v, yaw: 360 }],
    [{ ...v, kind: "sound" }],
    Array.from({ length: 5 }, (_, i) => zone("portal", "12345678901" + i)),
  ])
    expect(() => zones(list as Zone[])).toThrow();
});
it("round trips co-op volume creation and removal with original hashes", async () => {
  const a = studio(),
    b = { ...a, zones: [zone("trigger")] };
  const r = { ...newRecipe(1), studio: a };
  const next = applyEdit(r, difference(a, b));
  expect(next.studio?.zones).toEqual(b.zones);
  expect(await stateRoot(next)).not.toEqual(await stateRoot(r));
  expect(await stateRoot(applyEdit(next, difference(b, a)))).toEqual(await stateRoot(r));
});
function fixture() {
  const sound = vi.fn(),
    visitWorld = vi.fn(),
    note = vi.fn(),
    done = vi.fn();
  const kit = {
    sound,
    visitWorld,
    note,
    audio: { context: { state: "running", currentTime: 1 } },
    controls: { means: () => ({ on() {}, done }) },
  } as unknown as WorldKit;
  const group = new T.Group(),
    c = new Circuits(),
    v = new Volumes(group, kit, c);
  return { c, v, sound, visitWorld, note, group, done };
}
it("triggers once per entry, reaches the effects bus, hides markers and resets", () => {
  const { v, c, sound } = fixture();
  v.apply([zone("trigger"), { ...zone("sound", "333333333333"), x: 9000 }]);
  const changed = vi.fn();
  c.onSignal(changed);
  v.step(0, 4, 0);
  expect(changed).not.toHaveBeenCalled();
  v.play(true);
  expect(v.overlays.visible).toBe(false);
  v.step(-5, 4, 0);
  v.step(0, 4, 0);
  v.step(0, 4, 0);
  expect(c.active(4)).toBe(true);
  expect(changed).toHaveBeenCalledTimes(1);
  expect(sound).toHaveBeenCalledWith("land");
  v.step(5, 4, 0);
  expect(c.active(4)).toBe(false);
  v.play(false);
  expect(v.overlays.visible).toBe(true);
});
it("will not leave on spawn or edit, allows one crossing after re-entry", () => {
  const { v, visitWorld } = fixture();
  v.apply([zone("travel")]);
  v.play(true);
  v.step(0, 4, 0);
  v.step(0, 4, 0);
  v.step(5, 4, 0);
  expect(visitWorld).not.toHaveBeenCalled();
  v.step(0, 4, 0);
  v.step(0, 4, 0);
  expect(visitWorld).toHaveBeenCalledOnce();
  expect(visitWorld.mock.calls[0][0]).toBe("https://forge.bitblocks.network/woodland");
});
it("sends only a world naddr through the Airlock on a matching switch", () => {
  const { v, c, visitWorld } = fixture();
  v.apply([{ ...zone("travel"), level: address }]);
  v.play(true);
  c.send(2, true, "x", "start");
  expect(visitWorld).not.toHaveBeenCalled();
  c.send(4, true, "x", "start");
  expect(visitWorld).toHaveBeenCalledWith(undefined, "World door", address);
});
it("ordinary and water doors have collision and release their bindings", () => {
  const { v, c, visitWorld, done } = fixture();
  const p = zone("door");
  v.apply([p]);
  v.play(true);
  expect(v.clear(0, 4, 0, 1.6)).toBe(false);
  c.volume(p, "use");
  expect(visitWorld).toHaveBeenCalledOnce();
  v.apply([]);
  expect(done).toHaveBeenCalledOnce();
  expect(v.clear(0, 4, 0, 1.6)).toBe(true);
});
it("orbit remains anchored, limits tilt, and Fit resets it", () => {
  const group = new T.Group(),
    view = new Overview(group);
  const camera = new T.PerspectiveCamera(65, 1, 0.01, 100);
  view.fit(camera, false);
  const a = new T.Vector3(0.45, 0.1, -2),
    before = group.worldToLocal(a.clone());
  view.orbit(a, 0.5, 4);
  expect(group.localToWorld(before).distanceTo(a)).toBeLessThan(1e-6);
  expect(view.inclination).toBeLessThan(Math.PI / 2);
  view.fit(camera, false);
  expect(view.inclination).toBe(0);
});

it("treats overlapping sensors on one channel as a union, and ignores spawn exits", () => {
  const { v, c } = fixture();
  v.apply([zone("trigger"), { ...zone("trigger", "888888888888"), x: 3000 }]);
  const changed = vi.fn();
  c.onSignal(changed);
  v.play(true);
  v.step(-1, 4, 0);
  v.step(-4, 4, 0);
  expect(changed).not.toHaveBeenCalled();
  for (const x of [-1, 1.5, 4, 6]) v.step(x, 4, 0);
  expect(changed.mock.calls.map(([s]) => s.on)).toEqual([true, false]);
});
it("routes trigger events to travel through the Director, prioritizing explicit doors", () => {
  const { v, c, visitWorld, group } = fixture();
  const door = { ...zone("portal", "444444444444"), level: "emberwick", x: 14000 };
  v.apply([zone("trigger"), { ...zone("travel", "666666666666"), x: 9000 }, door]);
  expect(group.getObjectByName("Door frames")).toBeDefined();
  v.play(true);
  v.step(-5, 4, 0);
  v.step(0, 4, 0);
  expect(visitWorld.mock.calls[0][0]).toMatch(/woodland$/);
  c.volume(door, "use");
  expect(visitWorld.mock.calls[1][0]).toMatch(/emberwick$/);
  v.apply([]);
  expect(group.getObjectByName("Door frames")).toBeUndefined();
});
it("advances the kit playlist on the selected signal and debounces repeats", () => {
  const nextMusic = vi.fn(() => true),
    c = new Circuits();
  const stopPlaylist = vi.fn();
  const kit = { nextMusic, stopPlaylist, note: vi.fn(), audio: { context: { state: "running", currentTime: 1 } } } as unknown as WorldKit;
  const v = new Volumes(new T.Group(), kit, c);
  v.apply([{ ...zone("sound"), cue: "next track" }]);
  v.play(true);
  c.send(4, true);
  c.send(4, true);
  expect(nextMusic).toHaveBeenCalledOnce();
  stopPlaylist.mockClear();
  v.play(false);
  expect(stopPlaylist).toHaveBeenCalledOnce();
  c.send(4, true);
  expect(nextMusic).toHaveBeenCalledOnce();
});

it("previews both authored door types only in play, respecting rotation, floor and replacement", () => {
  const { v, visitWorld } = fixture();
  const wood = { ...zone("door"), yaw: 90 };
  v.apply([wood, zone("trigger", "333333333333")]);
  expect(v.panels()).toBeUndefined();
  v.play(true);
  expect(v.panels()).toHaveLength(1);
  const first = v.panels()![0]!;
  const at = first.frame.localToWorld(new T.Vector3(0, 0, first.useOnly!.faceOffset));
  expect(at.y).toBeCloseTo(wood.y / 1000);
  expect(at.x).toBeCloseTo((wood.x + 0.59 * wood.d) / 1000);
  expect(at.z).toBeCloseTo(wood.z / 1000);
  v.apply([zone("portal")]);
  expect(first.pane?.parent).toBeNull();
  expect(v.panels()![0]!.key).not.toBe(first.key);
  expect(v.panels()![0]!.useOnly!.faceOffset).toBe(0);
  expect(visitWorld).not.toHaveBeenCalled();
  v.play(false);
  expect(v.panels()).toBeUndefined();
});

it("keeps a use-only BitPortal mesh separate from invisible level transitions",async()=>{
  const {v,c,visitWorld,group}=fixture();
  const door={...zone("bitportal"),level:address};
  const trigger={...zone("travel","333333333333"),x:9000,channel:2};
  const {formatNeeded}=await import("../src/voxel/recipe.js");
  expect(formatNeeded({...studio(),zones:[trigger]})).toBe(0);
  expect(formatNeeded({...studio(),zones:[trigger,door]})).toBe(4);
  v.apply(zones([door,trigger])!);
  v.play(true);
  expect(group.getObjectByName("BitPortal door")).toBeTruthy();
  expect(v.clear(0,4,0,1.6)).toBe(false);
  expect(v.clear(9,4,0,1.6)).toBe(true);
  v.step(-5,4,0);
  v.step(0,4,0);
  expect(visitWorld).not.toHaveBeenCalled();
  c.volume(door,"use");
  expect(visitWorld).toHaveBeenCalledWith(undefined,"World door",address);
  v.step(9,4,0);
  expect(visitWorld.mock.calls[1][0]).toBe("https://forge.bitblocks.network/woodland");
});
it("shows sound volumes only while editing zones",()=>{
  const {v,group}=fixture();
  v.apply([zone("sound"),zone("trigger","333333333333")]);
  const marks=group.getObjectByName("Forge editing volumes")!.children.find(p=>p instanceof T.InstancedMesh)!;
  expect(marks.count).toBe(1);
  v.showSounds(true);
  expect(marks.count).toBe(2);
  v.showSounds(false);
  expect(marks.count).toBe(1);
});
