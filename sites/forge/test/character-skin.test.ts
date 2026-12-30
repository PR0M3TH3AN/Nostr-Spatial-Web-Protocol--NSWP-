import * as T from "three";
import { it, expect } from "vitest";
import { chrExample } from "../src/character-examples.js";
import { ChrActor, chrStep } from "../src/character-course.js";
import { ChrBatch } from "../src/character-draw.js";
import type { ChrFigure, ChrLevel } from "../src/character-skin.js";
import { chrPoint } from "../../../packages/sdk/src/characters/index.js";

function chrFixture(): ChrFigure {
  const joints = chrExample("villager").rig.bones;
  for (const { rest } of joints) {
    rest.x *= -1;
    rest.z *= -1;
  }
  joints[2].rest.y += 0.15;
  joints[4].rest.y += 0.02;
  for (const name of ["eye0", "lid0", "jaw", "ear1", "finger0", "tailTip"]) {
    const parent = name === "tailTip" ? 3 : name === "finger0" ? 12 : 2;
    joints.push({ name, parent, limit: 1, rest: { ...joints[parent].rest, z: joints[parent].rest.z - 0.1 } });
  }
  const level = (): ChrLevel => ({
    position: new Float32Array([0, 1, 0, 0, 1.2, 0, 0.1, 1.2, -0.15]),
    normal: new Float32Array([0, 0, -1, 0, 0, -1, 0, 0, -1]),
    color: new Uint8Array(9).fill(240),
    surface: new Uint8Array(3),
    index: new Uint16Array([0, 1, 2]),
    joint: new Uint8Array([1, 2, 0, 0, 2, 0, 0, 0, 16, 0, 0, 0]),
    weight: new Uint8Array([128, 127, 0, 0, 255, 0, 0, 0, 255, 0, 0, 0]),
  });
  return {
    id: "villager",
    forward: "-Z",
    height: 2,
    joints,
    levels: [level(), level(), level()],
    materials: [{ roughness: 0.4 }],
  };
}
it("poses eight copies from model pivots and shares one draw per occupied level", () => {
  const f = chrFixture(),
    d = chrExample("villager");
  const actors = Array.from({ length: 8 }, (_, i) => new ChrActor(d, i, f));
  const batch = new ChrBatch(actors),
    skin = batch.skins[0];
  const samples: number[] = [];
  let blink = 0;
  for (let frame = 0; frame < 900; frame++) {
    const before = performance.now();
    batch.begin();
    for (let i = 0; i < actors.length; i++) {
      const a = actors[i];
      a.root.x = i;
      a.root.z = frame * (i + 1) * 0.002;
      a.input.look ??= chrPoint(10, 2, 1);
      a.input.grip = 1;
      a.input.jaw = 0.4;
      a.pose.step(a.root, chrStep, undefined, a.input);
      batch.bindings[i].solve();
      batch.draw(i, i % 3);
    }
    batch.finish();
    if (frame > 99) samples.push(performance.now() - before);
    blink = Math.max(blink, actors[0].pose.joints[17].turn.x);
  }
  console.log("Eight skinned copies, page update p95 ms", samples.sort((a, b) => a - b)[759]);
  expect(blink).toBeGreaterThan(0.8);
  expect(actors[0].pose.joints[16].turn.y).not.toBe(0);
  expect(actors[0].pose.joints[18].turn.x).toBeCloseTo(0.168);
  expect(actors[0].pose.joints[20].turn.x).toBeCloseTo(0.85);
  expect(actors[0].pose.rig.legs[0].upper).toBeGreaterThan(d.rig.legs[0].upper);
  expect(skin.meshes.map((m) => m.geometry.instanceCount)).toEqual([3, 3, 2]);
  expect(skin.meshes[0].geometry.attributes.chrRow.getX(1)).toBe(3);
  expect(skin.meshes[0].geometry.attributes.chrWeights.getX(0)).toBeCloseTo(128 / 255);
  for (const [i, a] of actors.entries()) {
    for (const [j, b] of f.joints.entries()) {
      const p = new T.Vector3().copy(b.rest).applyMatrix4(new T.Matrix4().fromArray(skin.data, 16 * (i * 32 + j)));
      expect(p.distanceTo(a.pose.joints[j].at)).toBeLessThan(0.00001);
    }
  }
  for (const material of [skin.meshes[0].material, skin.meshes[0].customDepthMaterial!]) {
    const shader = { ...(material === skin.meshes[0].material ? T.ShaderLib.phong : T.ShaderLib.depth), uniforms: {} };
    material.onBeforeCompile(shader as never, {} as T.WebGLRenderer);
    expect(shader.vertexShader).toContain("mat4 chrBlend=");
    expect(shader.vertexShader).toContain("chrBlend*vec4(transformed");
  }
  batch.dispose();
});
it("rejects broken weights and overflowing palettes", () => {
  const f = chrFixture(),
    d = chrExample("villager");
  f.levels[1].weight[1] = 4;
  expect(() => new ChrBatch([new ChrActor(d, 0, f)])).toThrow(/255/);
  expect(() => new ChrActor(d, 0, { ...f, joints: [...f.joints, ...f.joints] })).toThrow(/32/);
});
import { ChrCast } from "../src/character-cast.js";
it("changes levels at four and twelve metres and measures the supplied sole", () => {
  const f = chrFixture(),
    d = chrExample("villager");
  const foot = f.joints[6].rest;
  f.levels[0].joint[4] = 6;
  f.levels[0].position.set([foot.x, 0, foot.z - 0.18], 3);
  const actors = [3.99, 4, 11.99, 12, 39].map((z, i) => {
    const a = new ChrActor(d, i, f);
    a.root.z = z;
    expect(a.pose.rig.legs[0].halfDepth).toBeCloseTo(0.186);
    return a;
  });
  const cast = new ChrCast(actors.length, actors);
  cast.frame(chrPoint());
  expect([...cast.tiers]).toEqual([0, 1, 1, 2, 3]);
  expect(cast.batch.skins[0].meshes.map((m) => m.geometry.instanceCount)).toEqual([1, 2, 2]);
  cast.dispose();
});

it("keeps two independent rest pivots on one shared skin", () => {
  const f = chrFixture(),
    a = new ChrActor(chrExample("villager"), 0, f);
  const d = { ...a.draft, rig: structuredClone(a.draft.rig) };
  d.rig.bones[5].rest.z += 0.03;
  const b = new ChrActor(d),
    batch = new ChrBatch([a, b]);
  batch.begin();
  for (const [i, actor] of [a, b].entries()) {
    const r = actor.pose.rig;
    for (const [j, bone] of r.bones.entries())
      batch.bindings[i].matrices[j].makeTranslation(bone.rest.x, bone.rest.y, bone.rest.z);
    batch.draw(i, 0);
  }
  batch.finish();
  expect(batch.skins).toHaveLength(1);
  const data = batch.skins[0].data;
  const first = new T.Matrix4().fromArray(data, 16 * 5);
  const next = new T.Matrix4().fromArray(data, 16 * (32 + 5));
  expect(first.elements).toEqual(next.elements);
  batch.dispose();
});
