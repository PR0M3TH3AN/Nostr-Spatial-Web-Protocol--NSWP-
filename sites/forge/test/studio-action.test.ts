import { readFileSync } from "node:fs";
import * as T from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { expect, it, vi } from "vitest";
import { createPlayerHands } from "nswp-sdk/own-hands";
import type { UiAction } from "nswp-sdk/ui";
import { Workbench } from "../src/studio-bench.js";

// Keep the real wrist, finger chains and landmarks. Skip browser image decoding.
async function load(name: string) {
  const b = readFileSync(new URL(`../../../packages/sdk/assets/own-hands/${name}.glb`, import.meta.url));
  const length = b.readUInt32LE(12);
  const json = JSON.parse(b.subarray(20, 20 + length).toString());
  for (const key of ["images", "textures", "samplers", "materials"]) delete json[key];
  for (const mesh of json.meshes) for (const part of mesh.primitives) delete part.material;
  const text = JSON.stringify(json);
  const header = Buffer.from(text.padEnd((text.length + 3) & ~3));
  const file = Buffer.concat([b.subarray(0,20), header, b.subarray(20 + length)]);
  file.writeUInt32LE(file.length, 8);
  file.writeUInt32LE(header.length, 12);
  return (await new GLTFLoader().parseAsync(new Uint8Array(file).buffer, "")).scene;
}

function studio() {
  const camera = new T.PerspectiveCamera(65, 1.4, .01, 30);
  const rig = new T.Group().add(camera);
  const hands = createPlayerHands({ camera, rig, at: "", load });
  const f = { panel:"studio", inXR:false, studioShell:true, group:new T.Group(), view:{active:true},
    editorCamera:camera, blockout:{state:{blocks:[],lights:[]}}, warning:(s:string)=>{throw Error(s);} };
  const say = vi.fn();
  const kit = { playerHands:hands, drawnWith:{camera}, scene:new T.Scene().add(rig), head:new T.Vector3(), controls:{add(){},say} };
  const bench = new Workbench(f as never, kit as never);
  const rows = new Map<string,UiAction>();
  bench.actions(row => rows.set(row.id,row));
  function press(id:string, value?:string) {
    const row = rows.get("fg-studio-"+id)!;
    expect(row.hidden?.()).not.toBe(true);
    row.act(value);
    bench.frame();
    hands.present(undefined, .016);
  }
  bench.frame();
  press("held");
  return {f, bench, hands, camera, press, say};
}

it("scrubs the active part and real glove together without writing to the draft",async()=>{
  const {f, bench, hands, camera, press, say} = studio();
  const snapshot = JSON.stringify(bench.draft.model);
  const before = bench.view!.parts.meshes[0]!.matrix.clone();
  await hands.wear("work");
  press("action-open");
  await vi.waitFor(()=>expect(hands.shown).toBe(true));
  const preview = camera.getObjectByName("forge-studio-open-cover")!;
  const lip = preview.getObjectByName("cover-lip-" + bench.draft.part.id)!;
  const point = () => lip.getWorldPosition(new T.Vector3());
  const halfway = point();
  press("action-phase","0");
  const start = point();
  expect(halfway.distanceTo(start)).toBeGreaterThan(.04);
  press("action-phase","50");
  expect(point().distanceTo(halfway)).toBeLessThan(1e-6);
  press("action-fit");
  expect(say).toHaveBeenLastCalledWith(expect.stringMatching(/follow · Palm 0.0 mm · Pad 0.0 mm/));
  press("action-shift","120");
  expect(point().distanceTo(halfway)).toBeCloseTo(.02);
  press("action-side");
  press("action-fit");
  expect(say).toHaveBeenLastCalledWith(expect.stringMatching(/follow · Palm 0.0 mm · Pad 0.0 mm/));
  press("action-contact");
  expect(hands.visible("right")).toBe(false);
  press("action-clip");
  expect(point().distanceTo(start)).toBeCloseTo(.02);
  expect(JSON.stringify(bench.draft.model)).toBe(snapshot);
  expect(bench.view!.parts.meshes[0]!.matrix.equals(before)).toBe(true);
  press("action-open");
  expect(preview.parent).toBeNull();
  expect(bench.view!.pivot.visible).toBe(true);
  press("action-open");
  f.panel="world";
  bench.frame();
  expect(camera.getObjectByName("forge-studio-open-cover")).toBeUndefined();
  hands.dispose();
});

it("rejects moving the primary grip and cancels preview on edit",()=>{
  const { bench, hands, camera, press } = studio();
  const d = bench.draft;
  d.index = d.model.parts.findIndex(p => p.id === d.model.grip);
  bench.update();
  expect(()=>press("action-open")).toThrow(/other than the handle/);
  d.index = 0;
  bench.update();
  press("action-open");
  d.change((_model,part) => {part.y += 1;});
  bench.update();
  expect(camera.getObjectByName("forge-studio-open-cover")).toBeUndefined();
  expect(bench.view!.pivot.visible).toBe(true);
  hands.dispose();
});

it("keeps the authored target through a glove swap and releases at every phase", async () => {
  const { bench, hands, camera, press, say } = studio();
  await hands.wear("work");
  for (const phase of [0, 20, 55, 80, 100]) {
    press("action-open");
    press("action-phase", String(phase));
    const item = camera.getObjectByName("forge-studio-open-cover")!;
    if (phase === 55) {
      await vi.waitFor(() => expect(hands.shown).toBe(true));
      const lip = item.getObjectByName("cover-lip-" + bench.draft.part.id)!;
      const before = lip.getWorldPosition(new T.Vector3());
      await hands.wear("bulky");
      hands.present(undefined, .016);
      expect(hands.look).toBe("bulky");
      expect(lip.getWorldPosition(new T.Vector3()).distanceTo(before)).toBeLessThan(1e-6);
      press("action-fit");
      expect(say).toHaveBeenLastCalledWith(expect.stringMatching(/follow · Palm 0.0 mm · Pad 0.0 mm/));
    }
    press("action-open");
    expect(item.parent).toBeNull();
    expect(hands.shown).toBe(false);
  }
  hands.dispose();
});
