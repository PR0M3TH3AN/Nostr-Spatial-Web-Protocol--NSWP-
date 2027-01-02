import { readFileSync } from "node:fs";
import * as T from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { createHeldLamps } from "nswp-sdk/three";
import { it, expect, vi } from "vitest";
import type { WorldKit } from "../../shared/world.js";
import type { Forge } from "../src/forge.js";
import { practiceLights } from "../src/practice-lights.js";
import { fittedPracticeModel } from "../src/practice-hands.js";

async function rifle() {
  const file = readFileSync(new URL("../../items/models/c94fb049bf2d98b32bd497f7359dc45927a9ccf958847f2440a44f6c17c5629d.glb", import.meta.url));
  // Read the real nodes and clips offline without a browser image decoder.
  const bytes = file.readUInt32LE(12);
  const gltf = JSON.parse(file.subarray(20, 20 + bytes).toString());
  for (const key of ["images", "textures", "samplers", "materials"]) delete gltf[key];
  for (const mesh of gltf.meshes) for (const primitive of mesh.primitives) delete primitive.material;
  const json = JSON.stringify(gltf);
  const header = Buffer.from(json.padEnd((json.length + 3) & ~3));
  const bare = Buffer.concat([file.subarray(0,20), header, file.subarray(20 + bytes)]);
  bare.writeUInt32LE(bare.length, 8);
  bare.writeUInt32LE(header.length, 12);
  const { scene } = await new GLTFLoader().parseAsync(new Uint8Array(bare).buffer, "");
  return fittedPracticeModel(scene);
}

function setup() {
  const lamps = createHeldLamps({lights: true});
  const tap = vi.fn();
  const rows = new Map<string, {act(): void}>();
  const controls = {
    say: vi.fn(),
    add(row?: {id: string; act(): void}) { if (row) rows.set(row.id, row); },
    remove(id: string) { rows.delete(id); },
  };
  const upper = { pressed: false };
  const source = { handedness: "left", gamepad: { axes: [], buttons: Array(5).fill({pressed:false}).concat(upper) } };
  const session = { inputSources: [source], visibilityState: "visible" };
  const xr = { isPresenting: true, getSession: () => session, getControllerGrip: () => ({visible:true}) };
  const inputs = {} as {aux?: {vr:string}};
  const forge = {displays: {inputs}} as unknown as Forge;
  let menu = false;
  const kit = {lamps, controls, drawnWith: {renderer: {xr}}, editingBlocked: () => menu} as unknown as WorldKit;
  const lights = practiceLights(kit, forge, tap);
  return { lamps, lights, tap, rows, upper, inputs, session, block(on:boolean) {menu = on;} };
}

it("binds the cached model only in hand, follows both lenses, and leaves a Bag lamp alone", async () => {
  const { lamps, lights, rows, tap } = setup();
  const model = await rifle();
  const bag = new T.Group(), lamp = new T.Group();
  lamp.name = "flashlight";
  bag.add(lamp);
  lamps.hold("", bag);
  lamps.set("", {lamp:true});
  lights.update(model, -1, false);
  expect(lights.key("KeyO")).toBe(false);
  lights.update(model, -1, true);
  expect(rows.size).toBe(2);
  expect(lights.key("KeyF")).toBe(false);
  expect(lights.key("KeyT")).toBe(false);
  expect(lights.key("KeyO")).toBe(true);
  expect(lights.key("KeyP")).toBe(true);
  expect(tap.mock.calls).toEqual([["lamp"], ["laser"]]);
  model.position.x = 2;
  model.rotation.y = Math.PI / 2;
  lamps.update();
  for (const [lens, name] of [[lamps.lamps[1]!, "flashlight"], [lamps.lasers[0]!, "laser"]] as const) {
    expect(lens.on).toBe(true);
    expect(lens.at.distanceTo(model.getObjectByName(name)!.getWorldPosition(new T.Vector3()))).toBeLessThan(.0001);
    expect(lens.way.x).toBeCloseTo(-1);
    expect(model.getObjectByName(name + "-lit")!.visible).toBe(true);
  }
  lights.clear();
  expect(rows.size).toBe(0);
  expect(lamps.lamps).toHaveLength(1);
  expect(lamps.lamps[0]!.model).toBe(bag);
  expect(lamps.lamps[0]!.on).toBe(true);
  expect(lamps.lasers).toHaveLength(0);
  lights.update(model, -1, true);
  expect(lamps.lasers[0]!.on).toBe(false);
  rows.get("forge-practice-rifle-laser")!.act();
  expect(lamps.lasers[0]!.on).toBe(true);
});

it("cycles the free hand's unclaimed upper button and waits out menu presses", async () => {
  const { lamps, lights, upper, inputs, block } = setup();
  const model = await rifle();
  const step = (pressed:boolean) => {
    upper.pressed = pressed;
    lights.update(model, 0, false, "right");
    return [lamps.lamps[0]!.on, lamps.lasers[0]!.on];
  };
  expect(step(true)).toEqual([false,false]);
  step(false);
  expect(step(true)).toEqual([true,false]);
  expect(step(true)).toEqual([true,false]);
  step(false);
  block(true);
  step(true);
  block(false);
  expect(step(true)).toEqual([true,false]);
  step(false);
  inputs.aux = {vr:"Y"};
  expect(step(true)).toEqual([true,false]);
  delete inputs.aux;
  step(false);
  expect(step(true)).toEqual([false,true]);
  step(false);
  expect(step(true)).toEqual([true,true]);
  step(false);
  expect(step(true)).toEqual([false,false]);
});
