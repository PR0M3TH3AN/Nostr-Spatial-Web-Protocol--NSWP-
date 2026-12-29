import { ChrStudio } from "../src/character-commands.js";
import { ChrActor } from "../src/character-course.js";
import { it, expect } from "vitest";
import * as T from "three";
import { chrImport } from "../src/character-import.js";
import { ChrCompany } from "../src/character-company.js";
import { ChrBatch } from "../src/character-draw.js";
import { chrStep } from "../src/character-course.js";
import { chrExample } from "../src/character-examples.js";

function chrFile(mode = "blender") {
  const bones = chrExample("villager").rig.bones;
  const names =
    mode === "mixamo"
      ? [
          "Hips",
          "Spine2",
          "Head",
          "Accessory",
          ...["Right", "Left"].flatMap((s) => ["UpLeg", "Leg", "Foot"].map((b) => s + b)),
          ...["Right", "Left"].flatMap((s) => ["Arm", "ForeArm", "Hand"].map((b) => s + b)),
        ].map((s) => "mixamorig:" + s)
      : [
          "hips",
          "spine.003",
          "head",
          "strap",
          "thigh.R",
          "shin.R",
          "foot.R",
          "thigh.L",
          "shin.L",
          "foot.L",
          "upper_arm.R",
          "forearm.R",
          "hand.R",
          "upper_arm.L",
          "forearm.L",
          "hand.L",
        ];
  if (mode === "missing") names[5] = "";
  const vertices: number[] = [],
    normals: number[] = [],
    weights: number[] = [],
    joints: number[] = [],
    bind: number[] = [],
    indices: number[] = [];
  // Armature rotated a quarter turn, with horizontal arms in its rest pose.
  for (const i of [10, 13])
    for (const j of [1, 2]) {
      bones[i + j].rest.y = bones[i].rest.y;
      bones[i + j].rest.x = bones[i].rest.x + (i === 10 ? -1 : 1) * 0.26 * j;
    }
  const nodes = bones.map((b, i) => {
    const p = new T.Vector3().copy(b.rest),
      local = p.clone();
    if (b.parent >= 0) local.sub(bones[b.parent].rest);
    bind.push(...new T.Matrix4().makeTranslation(-p.x, -p.y, -p.z).toArray());
    for (const [x, z] of [
      [-0.04, -0.055],
      [0, 0.13],
      [0.04, -0.055],
    ]) {
      indices.push(indices.length);
      vertices.push(p.x + x, i === 6 || i === 9 ? 0 : p.y, p.z + z);
      normals.push(0, 1, 0);
      weights.push(mode === "weights" ? 0 : 255, 0, 0, 0);
      joints.push(mode === "outside" ? 120 : i, 0, 0, 0);
    }
    return { name: names[i], translation: local.toArray(), children: bones.flatMap((v, j) => (v.parent === i ? [j] : [])) };
  });
  const bufferViews: object[] = [],
    accessors: object[] = [],
    binary: number[] = [];
  function add(data: Float32Array | Uint16Array | Uint8Array, type: string, width: number, normalized = false) {
    const index = bufferViews.length;
    bufferViews.push({ buffer: 0, byteOffset: binary.length, byteLength: data.byteLength });
    accessors.push({
      bufferView: index,
      count: data.length / width,
      type,
      componentType: data instanceof Float32Array ? 5126 : data instanceof Uint16Array ? 5123 : 5121,
      normalized,
    });
    binary.push(...new Uint8Array(data.buffer));
    return index;
  }
  const primitive = {
    indices: add(new Uint16Array(indices), "SCALAR", 1),
    attributes: {
      POSITION: add(new Float32Array(vertices), "VEC3", 3),
      NORMAL: add(new Float32Array(normals), "VEC3", 3),
      WEIGHTS_0: add(new Uint8Array(weights), "VEC4", 4, true),
      JOINTS_0: add(new Uint8Array(joints), "VEC4", 4),
    },
  };
  const skin = { joints: bones.map((_, i) => i), inverseBindMatrices: add(new Float32Array(bind), "MAT4", 16) };
  if (mode === "loop") nodes[2].children = [0];
  const doc = {
    asset: { version: "2.0" },
    nodes: [
      ...nodes,
      { mesh: 0, skin: 0 },
      { rotation: [0, Math.SQRT1_2, 0, Math.SQRT1_2], children: mode === "loop" ? [16] : [0, 16] },
    ],
    meshes: [{ primitives: [primitive] }],
    skins: [skin],
    buffers: [{ byteLength: binary.length, uri: mode === "link" ? "other.bin" : undefined }],
    bufferViews,
    accessors,
    images: mode === "image" ? [{}] : [],
  };
  const text = new TextEncoder().encode(JSON.stringify(doc));
  const n = 4 * Math.ceil(text.length / 4);
  const out = new Uint8Array(28 + n + binary.length).fill(32),
    header = new DataView(out.buffer);
  [0x46546c67, 2, out.length, n, 0x4e4f534a].forEach((x, i) => header.setUint32(4 * i, x, true));
  out.set(text, 20);
  header.setUint32(20 + n, binary.length, true);
  header.setUint32(24 + n, 0x004e4942, true);
  out.set(binary, 28 + n);
  return out;
}
const who = [{ session: "me", head: { x: 0, y: 1.6, z: 4 } }],
  at = { x: 0, y: 0, z: 0, yaw: 0 };
it.each(["blender", "mixamo"])("walks a rotated %s T-pose with the same named joints and GPU palette", (name) => {
  const room = new ChrCompany();
  const result = room.run(
    [
      { do: "import", glb: chrFile(name), at },
      { do: "keep", id: 1 },
      { do: "mode", id: 1, mode: "roam" },
    ],
    "me",
    who,
  );
  expect(result).toMatchObject({ ok: true });
  const a = room.actors[0],
    b = new ChrBatch([a]);
  expect(a.figureData?.joints[4].rest.x).toBeLessThan(0);
  expect(a.figureData?.joints[13].rest.x).toBeGreaterThan(0);
  expect(a.pose.rig.arms[0].upper).toBeCloseTo(0.26);
  let swings = 0,
    raised = false;
  for (let i = 0; i < 400; i++) {
    room.advance(who);
    a.pose.step(a.root, chrStep, undefined, a.input);
    b.begin();
    b.bindings[0].solve();
    b.draw(0, 0);
    b.finish();
    if (!a.pose.walk.feet[0].planted && !raised) swings++;
    raised = !a.pose.walk.feet[0].planted;
  }
  expect(swings).toBeGreaterThan(2);
  expect(b.skins).toHaveLength(1);
  expect(b.skins[0].data.every(Number.isFinite)).toBe(true);
  expect(a.pose.joints[12].at.y).toBeLessThan(a.pose.joints[10].at.y - 0.25);
  b.dispose();
  expect(room.undo()).toBe(true);
  expect(room.actors).toHaveLength(0);
});
it.each([
  ["missing", "right knee"],
  ["link", "without links"],
  ["loop", "loop"],
  ["image", "textures"],
  ["weights", "Normalise"],
  ["outside", "Bind all"],
])("rejects %s without placing anything", (mode, word) => {
  const room = new ChrCompany();
  const result = room.run([{ do: "import", glb: Array.from(chrFile(mode)), at }], "me", who);
  expect(result).toMatchObject({ ok: false, error: expect.stringContaining(word), nothingChanged: true });
  expect(room.actors).toHaveLength(0);
  expect(room.undo()).toBe(false);
});
it("rejects truncated GLBs", () => expect(() => chrImport(chrFile().slice(0, -3), "bad")).toThrow(/binary/));
it("centres a skinned stride on the hips even with the feet trailing at rest", () => {
  const d = chrImport(chrFile(), "trailing");
  for (const i of [4, 7]) d.rig.bones[i].rest.z += 0.09;
  const studio = new ChrStudio(d);
  expect(studio.run([{ do: "move", bone: "hip0", at: d.rig.bones[4].rest, mirror: true }]).ok).toBe(true);
  const a = new ChrActor(studio.current),
    w = a.pose.walk;
  let n = 0,
    low = Infinity,
    high = -Infinity;
  for (let k = 0; k < 510; k++) {
    a.root.z += a.speed * chrStep;
    a.pose.step(a.root, chrStep);
    if (k > 210 && w.feet[0].contact) {
      n++;
      const distance = w.feet[0].at.z - a.pose.joints[4].at.z;
      low = Math.min(low, distance);
      high = Math.max(high, distance);
    }
  }
  expect(n).toBeGreaterThan(120);
  expect(high).toBeGreaterThan(0.22);
  expect(low).toBeLessThan(-0.22);
});
it("places one decoded model in the first clear spot", () => {
  const room = new ChrCompany();
  const result = room.run([{ do: "import", glb: chrFile(), at: [{ ...at, z: 4 }, at] }], "me", who);
  expect(result.ok).toBe(true);
  expect(room.members.map((m) => m.at)).toEqual([at]);
});
