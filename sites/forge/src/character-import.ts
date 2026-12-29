// A deliberately small local GLB reader. No resource loader, image decoding,
// animation playback or evaluation of values from the file.
import * as T from "three";
import { chrChain, chrMotion, chrPoint, type ChrRig } from "../../../packages/sdk/src/characters/index.js";
import { chrFitSkin, type ChrFigure, type ChrLevel } from "./character-skin.js";
import type { ChrDraft } from "./character-commands.js";

export const chrFileMax = 4 * 1024 * 1024;
type ChrNode = {
  name?: string;
  children?: number[];
  matrix?: number[];
  translation?: number[];
  rotation?: number[];
  scale?: number[];
  mesh?: number;
  skin?: number;
};
type ChrDocument = {
  asset: { version: string };
  extensionsRequired?: string[];
  images?: unknown[];
  textures?: unknown[];
  buffers: { uri?: string; byteLength: number }[];
  bufferViews: { buffer: number; byteLength: number; byteOffset?: number; byteStride?: number; extensions?: unknown }[];
  accessors: {
    componentType: number;
    bufferView: number;
    count: number;
    byteOffset?: number;
    type: string;
    sparse?: unknown;
    normalized?: boolean;
  }[];
  nodes: ChrNode[];
  skins: { joints: number[]; inverseBindMatrices: number }[];
  meshes: {
    primitives: {
      mode?: number;
      indices?: number;
      attributes: Record<string, number>;
      material?: number;
      targets?: unknown[];
      extensions?: unknown;
    }[];
  }[];
  materials?: {
    alphaMode?: string;
    pbrMetallicRoughness?: {
      baseColorFactor?: number[];
      baseColorTexture?: unknown;
      roughnessFactor?: number;
      metallicFactor?: number;
    };
  }[];
};
function chrAssert(ok: unknown, reason = "The GLB is incomplete. Export a fresh binary glTF 2.0 file."): asserts ok {
  if (!ok) throw Error(reason);
}
const chrInt = (v: number) => Number.isSafeInteger(v) && v >= 0;
function chrTuple(v: number[], size: number) {
  chrAssert(
    Array.isArray(v) && v.length === size && v.every((n) => Number.isFinite(n) && Math.abs(n) < 1e6),
    "Use finite transforms and apply scale before export.",
  );
  return v;
}
function chrDocument(bytes: Uint8Array) {
  const data = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const u32 = (n: number) => data.getUint32(n, true);
  chrAssert(
    bytes.length >= 28 && u32(0) === 0x46546c67 && u32(4) === 2 && u32(8) === bytes.length && u32(16) === 0x4e4f534a,
    "Choose a binary .glb file exported as glTF 2.0.",
  );
  const end = 20 + u32(12);
  chrAssert(
    end <= 524308 && end + 8 <= bytes.length && end % 4 === 0,
    "Keep the GLB description under 512 KiB. Remove animation clips.",
  );
  chrAssert(u32(end + 4) === 0x004e4942 && u32(end) + end + 8 === bytes.length, "Embed one binary buffer inside the GLB.");
  const doc = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(bytes.subarray(20, end))) as ChrDocument;
  chrAssert(
    doc?.asset?.version === "2.0" &&
      doc.buffers?.length === 1 &&
      doc.buffers[0].uri === undefined &&
      chrInt(doc.buffers[0].byteLength) &&
      doc.buffers[0].byteLength <= u32(end),
    "Embed the mesh in a single GLB without links.",
  );
  chrAssert(!doc.extensionsRequired?.length, "Disable compression and required extensions before exporting.");
  chrAssert(
    !doc.images?.length && !doc.textures?.length,
    "Use solid material colours or vertex colours. Remove images and textures.",
  );
  chrAssert(Array.isArray(doc.bufferViews) && Array.isArray(doc.accessors));
  function attribute(id: number, shape: string, formats: number[], count?: number) {
    chrAssert(
      chrInt(id) && doc.accessors[id],
      "Include positions, normals, skin weights, joint indices and inverse bind matrices.",
    );
    const a = doc.accessors[id],
      t = a.componentType;
    const components = shape === "MAT4" ? 16 : shape === "VEC4" ? 4 : shape === "VEC3" ? 3 : 1;
    chrAssert(
      a.type === shape &&
        formats.includes(t) &&
        !a.sparse &&
        chrInt(a.bufferView) &&
        chrInt(a.count) &&
        a.count > 0 &&
        a.count <= 27000 &&
        (count === undefined || a.count === count),
      "Export ordinary, uncompressed mesh attributes with matching vertex counts.",
    );
    const b = doc.bufferViews[a.bufferView];
    chrAssert(b && b.buffer === 0 && !b.extensions, "Store all mesh data uncompressed inside the GLB.");
    const size = t === 5121 ? 1 : t === 5123 ? 2 : 4;
    const start = b.byteOffset ?? 0,
      offset = a.byteOffset ?? 0,
      stride = b.byteStride ?? size * components;
    chrAssert(
      chrInt(start) &&
        chrInt(offset) &&
        chrInt(stride) &&
        stride >= size * components &&
        stride <= 252 &&
        chrInt(b.byteLength) &&
        start + b.byteLength <= doc.buffers[0].byteLength &&
        offset + (a.count - 1) * stride + size * components <= b.byteLength,
    );
    const base = end + 8 + start + offset;
    const normalized = !!a.normalized;
    chrAssert(!normalized || t === 5121 || t === 5123);
    return {
      count: a.count,
      normalized,
      read(i: number, j = 0) {
        const n = base + i * stride + j * size;
        const v =
          t === 5126
            ? data.getFloat32(n, true)
            : t === 5125
              ? u32(n)
              : t === 5123
                ? data.getUint16(n, true)
                : data.getUint8(n);
        chrAssert(Number.isFinite(v), "Remove invalid numbers in the mesh or skeleton.");
        return normalized ? v / (t === 5121 ? 255 : 65535) : v;
      },
    };
  }
  return { doc, attribute };
}
const chrAliases: Record<string, string[]> = {
  hip: ["upleg", "upperleg", "thigh", "femur"],
  knee: ["leg", "lowerleg", "calf", "shin", "knee"],
  foot: ["foot", "ankle"],
  shoulder: ["upperarm", "arm", "humerus"],
  elbow: ["forearm", "lowerarm", "elbow"],
  hand: ["hand", "wrist"],
};
function chrSkeleton(doc: ChrDocument, attribute: ReturnType<typeof chrDocument>["attribute"]) {
  const nodes = doc.nodes;
  chrAssert(
    Array.isArray(nodes) && nodes.length > 0 && nodes.length <= 512,
    "Keep up to 512 nodes. Export only the character and its armature.",
  );
  chrAssert(doc.skins?.length === 1, "Export one character with one armature and Skinning enabled.");
  const skin = doc.skins[0],
    ids = skin.joints;
  chrAssert(
    Array.isArray(ids) &&
      ids.length > 0 &&
      ids.length <= 256 &&
      new Set(ids).size === ids.length &&
      ids.every((i) => chrInt(i) && nodes[i]),
    "Export up to 256 distinct joints on one skeleton.",
  );
  const parents = new Int16Array(nodes.length).fill(-1);
  for (const [i, node] of nodes.entries()) {
    chrAssert(node && (!node.children || Array.isArray(node.children)));
    for (const child of node.children ?? []) {
      chrAssert(chrInt(child) && child < nodes.length && parents[child] === -1, "Give each joint a single parent.");
      parents[child] = i;
    }
  }
  const worlds: T.Matrix4[] = [],
    visiting = new Set<number>();
  function world(i: number): T.Matrix4 {
    if (worlds[i]) return worlds[i];
    chrAssert(!visiting.has(i), "Break the loop in the skeleton.");
    visiting.add(i);
    const n = nodes[i],
      m = new T.Matrix4();
    if (n.matrix) m.fromArray(chrTuple(n.matrix, 16));
    else
      m.compose(
        new T.Vector3().fromArray(chrTuple(n.translation ?? [0, 0, 0], 3)),
        new T.Quaternion().fromArray(chrTuple(n.rotation ?? [0, 0, 0, 1], 4)).normalize(),
        new T.Vector3().fromArray(chrTuple(n.scale ?? [1, 1, 1], 3)),
      );
    if (parents[i] >= 0) m.premultiply(world(parents[i]));
    visiting.delete(i);
    chrAssert(
      m.elements.every(Number.isFinite) && m.determinant() > 1e-12,
      "Apply scale and remove mirrored or collapsed transforms before export.",
    );
    return (worlds[i] = m);
  }
  for (let i = 0; i < nodes.length; i++) world(i);
  const names = ids.map((i) =>
    String(nodes[i].name ?? "")
      .split(":")
      .pop()!
      .toLowerCase()
      .replace(/^(mixamorig\d*|def[-_])/, "")
      .replace(/[^a-z0-9]/g, ""),
  );
  function find(label: string, aliases: string[], side?: number) {
    const options =
      side === undefined
        ? aliases
        : aliases.flatMap((a) => (side === 0 ? ["right", "r"] : ["left", "l"]).flatMap((s) => [s + a, a + s]));
    for (const option of options) {
      const k = names.indexOf(option);
      if (k < 0) continue;
      chrAssert(names.lastIndexOf(option) === k, "Keep one " + label + " joint. Remove duplicate control bones.");
      return k;
    }
    throw Error("Missing " + label + ". Name it " + options[0] + " and export deform bones.");
  }
  const inverse = attribute(skin.inverseBindMatrices, "MAT4", [5126], ids.length);
  const binds = ids.map((_, i) => {
    const m = new T.Matrix4().fromArray(Array.from({ length: 16 }, (_, k) => inverse.read(i, k)));
    chrAssert(m.determinant() > 1e-12 && Math.abs(m.elements[15] - 1) < 1e-5, "Apply scale and export a valid bind pose.");
    return m;
  });
  const root = find("pelvis", ["hips", "pelvis", "hip", "spine"]),
    chest = find("chest", [
      "upperchest",
      "chest",
      "spine003",
      "spine2",
      "spine02",
      "spine002",
      "spine1",
      "spine01",
      "spine001",
      "spine",
    ]),
    head = find("head", ["head", "spine006"]);
  const chosen = [root, chest, head, -1];
  for (const part of [
    ["hip", "knee", "foot"],
    ["shoulder", "elbow", "hand"],
  ])
    for (const side of [0, 1])
      for (const role of part) chosen.push(find((side === 0 ? "right " : "left ") + role, chrAliases[role], side));
  chrAssert(new Set(chosen).size === chosen.length, "Give the hips and chest separate bones.");
  // Recover the common rest frame from the skin, even for a rotated armature.
  const mesh = world(ids[root]).clone().multiply(binds[root]);
  const pivots = binds.map((m) => new T.Vector3().setFromMatrixPosition(mesh.clone().multiply(m.clone().invert())));
  const side = pivots[chosen[7]].clone().sub(pivots[chosen[4]]);
  chrAssert(Math.hypot(side.x, side.z) > 0.01, "Stand the model upright with separate left and right thighs.");
  const orient = new T.Matrix4().makeRotationY(Math.atan2(side.z, side.x));
  const center = pivots[chosen[4]].clone().lerp(pivots[chosen[7]], 0.5);
  orient.multiply(new T.Matrix4().makeTranslation(-center.x, 0, -pivots[root].z));
  mesh.premultiply(orient);
  const joints = chosen.map((i) => pivots[Math.max(0, i)].clone().applyMatrix4(orient));
  const slots = new Map<number, number>();
  for (let i = 0; i < chosen.length; i++) if (i !== 3) slots.set(ids[chosen[i]], i);
  function ancestor(i: number) {
    while (i >= 0 && !slots.has(i)) i = parents[i];
    return slots.get(i);
  }
  for (const index of [4, 7, 10, 13]) {
    chrAssert(
      ancestor(parents[ids[chosen[index + 1]]]) === index && ancestor(parents[ids[chosen[index + 2]]]) === index + 1,
      "Connect each thigh, shin and foot, and each upper arm, forearm and hand in order.",
    );
  }
  // Extra spine segments follow the chest, including Blender's numbered
  // deform joints between hips and upper chest. Fingers follow the hand.
  const remap = ids.map(
    (id, i) => slots.get(id) ?? (/^spine[0-9]*$/.test(names[i]) ? 1 : ancestor(id)) ?? (names[i] === "root" ? 0 : undefined),
  );
  return { mesh, joints, remap };
}

// Keep original bind-space samples at reduced distances. Each cell uses a
// single original vertex, including its complete skin and material.
function chrReduce(level: ChrLevel, height: number, budget: number): ChrLevel {
  if (level.index.length <= budget * 3) return level;
  const p = level.position;
  for (let divisions = 54; divisions >= 3; divisions = Math.floor(divisions * 0.8)) {
    const cell = new Map<string, number>(),
      map = new Uint16Array(p.length / 3);
    const scale = divisions / height;
    for (let i = 0; i < map.length; i++) {
      const key =
        Math.round(p[i * 3] * scale) + "/" + Math.round(p[i * 3 + 1] * scale) + "/" + Math.round(p[i * 3 + 2] * scale);
      if (!cell.has(key)) cell.set(key, i);
      map[i] = cell.get(key)!;
    }
    const index: number[] = [];
    for (let i = 0; i < level.index.length; i += 3) {
      const a = map[level.index[i]],
        b = map[level.index[i + 1]],
        c = map[level.index[i + 2]];
      if (a !== b && b !== c && a !== c) index.push(a, b, c);
    }
    if (index.length > 0 && index.length <= budget * 3) return { ...level, index: new Uint16Array(index) };
  }
  throw Error("Simplify the mesh to get a clear distant view.");
}
function chrReadGlb(bytes: Uint8Array, id: string): ChrDraft {
  const { doc, attribute } = chrDocument(bytes);
  const { mesh, joints, remap } = chrSkeleton(doc, attribute);
  const normalMatrix = new T.Matrix3().getNormalMatrix(mesh);
  const position: number[] = [],
    normal: number[] = [],
    index: number[] = [],
    joint: number[] = [],
    weight: number[] = [],
    color: number[] = [],
    surface: number[] = [];
  const materials: { roughness: number; metalness: number }[] = [];
  const v = new T.Vector3();
  let floor = Infinity,
    top = -Infinity;
  for (const n of doc.nodes) {
    if (n.mesh === undefined) continue;
    chrAssert(
      n.skin === 0 && chrInt(n.mesh) && Array.isArray(doc.meshes?.[n.mesh]?.primitives),
      "Bind every visible mesh to the same skeleton before export.",
    );
    for (const p of doc.meshes[n.mesh].primitives) {
      chrAssert(
        (p.mode ?? 4) === 4 &&
          !p.extensions &&
          !p.targets?.length &&
          p.attributes &&
          p.attributes.JOINTS_1 === undefined &&
          p.attributes.WEIGHTS_1 === undefined,
        "Export triangles with up to four weights per vertex. Disable shape keys and compression.",
      );
      const a = p.attributes,
        start = position.length / 3,
        xyz = attribute(a.POSITION, "VEC3", [5126]),
        count = xyz.count;
      chrAssert(start + count <= 27000 && materials.length < 32, "Use at most 27,000 vertices and 32 mesh sections.");
      const normals = attribute(a.NORMAL, "VEC3", [5126], count),
        bones = attribute(a.JOINTS_0, "VEC4", [5121, 5123], count),
        weights = attribute(a.WEIGHTS_0, "VEC4", [5121, 5123, 5126], count);
      chrAssert(!bones.normalized, "Export unscaled joint indices.");
      const colors =
        a.COLOR_0 === undefined
          ? undefined
          : attribute(a.COLOR_0, doc.accessors[a.COLOR_0]?.type === "VEC4" ? "VEC4" : "VEC3", [5121, 5123, 5126], count);
      const triangles = p.indices === undefined ? undefined : attribute(p.indices, "SCALAR", [5121, 5123, 5125]);
      const length = triangles?.count ?? count;
      chrAssert(
        !triangles?.normalized && length % 3 === 0 && length + index.length <= 27000,
        "Use at most 9,000 triangles. Decimate a copy of the model and export it again.",
      );
      for (let i = 0; i < length; i++) {
        const j = triangles ? triangles.read(i) : i;
        chrAssert(j < count, "A triangle points outside the mesh. Re-export the model.");
        index.push(start + j);
      }
      const mat = p.material === undefined ? {} : doc.materials?.[p.material];
      chrAssert(
        mat && (!mat.alphaMode || mat.alphaMode === "OPAQUE") && !mat.pbrMetallicRoughness?.baseColorTexture,
        "Use opaque material colours without textures.",
      );
      const finish = mat.pbrMetallicRoughness,
        base = chrTuple(finish?.baseColorFactor ?? [1, 1, 1, 1], 4);
      const roughness = finish?.roughnessFactor ?? 0.7,
        metalness = finish?.metallicFactor ?? 0;
      chrAssert(
        [roughness, metalness, ...base].every((f) => Number.isFinite(f) && f >= 0 && f <= 1),
        "Keep material colours and finishes between 0 and 1.",
      );
      materials.push({ roughness, metalness });
      for (let i = 0; i < count; i++) {
        v.set(xyz.read(i), xyz.read(i, 1), xyz.read(i, 2)).applyMatrix4(mesh);
        chrAssert(
          Number.isFinite(v.lengthSq()) && Math.abs(v.x) <= 3 && Math.abs(v.z) <= 3,
          "Centre the model and apply scale in metres.",
        );
        floor = Math.min(floor, v.y);
        top = Math.max(top, v.y);
        position.push(v.x, v.y, v.z);
        v.set(normals.read(i), normals.read(i, 1), normals.read(i, 2)).applyNormalMatrix(normalMatrix);
        chrAssert(v.lengthSq() > 0.9, "Recalculate normals before export.");
        normal.push(v.x, v.y, v.z);
        surface.push(materials.length - 1);
        for (let k = 0; k < 3; k++) {
          const value = colors ? colors.read(i, k) : 1;
          chrAssert(value >= 0 && value <= 1, "Use linear vertex colours between 0 and 1.");
          color.push(Math.round(255 * base[k] * value));
        }
        const group = new Map<number, number>();
        let sum = 0;
        for (let k = 0; k < 4; k++) {
          const amount = weights.read(i, k),
            bone = remap[bones.read(i, k)];
          if (!amount) continue;
          chrAssert(bone !== undefined && amount >= 0 && amount <= 1, "Bind all vertices to the body or its child bones.");
          group.set(bone, (group.get(bone) ?? 0) + amount);
          sum += amount;
        }
        chrAssert(Math.abs(sum - 1) < 0.025, "Normalise weights on every vertex in Blender.");
        const sorted = [...group].sort((a, b) => b[1] - a[1]);
        let left = 255;
        for (let k = 0; k < 4; k++) {
          joint.push(sorted[k]?.[0] ?? 0);
          const q = Math.round((255 * (sorted[k]?.[1] ?? 0)) / sum);
          weight.push(q);
          left -= q;
        }
        weight[weight.length - 4] += left;
      }
    }
  }
  const height = top - floor;
  chrAssert(
    index.length && height >= 0.45 && height <= 3,
    "Export an upright person between 0.45 and 3 metres tall. Apply scale.",
  );
  for (let k = 1; k < position.length; k += 3) position[k] -= floor;
  for (const p of joints) p.y -= floor;
  chrAssert(
    joints.every((p) => Number.isFinite(p.lengthSq()) && p.length() < 5),
    "Keep the skeleton inside the character and apply scale.",
  );
  const point = (i: number) => chrPoint(joints[i].x, joints[i].y, joints[i].z);
  const rig: ChrRig = {
    bones: ["pelvis", "chest", "head", "tail"].map((name, i) => ({
      name,
      parent: [-1, 0, 1, 0][i],
      limit: 1.25,
      rest: point(i === 3 ? 0 : i),
    })),
    arms: [],
    legs: [],
    parts: {},
    confidence: 100,
    notes: [],
  };
  chrAssert(
    joints[2].y > joints[1].y && joints[1].y > joints[0].y && joints[2].y < height + 0.1,
    "Export an upright rest pose with the head above the chest and hips.",
  );
  for (const i of [4, 7, 10, 13]) {
    const arm = i >= 10;
    if (!arm)
      chrAssert(
        joints[i].y > joints[i + 1].y &&
          joints[i + 1].y > joints[i + 2].y &&
          joints[i + 2].y >= 0 &&
          joints[i + 2].y < height * 0.25,
        "Place both feet on the ground in the rest pose.",
      );
    chrChain(
      rig,
      arm,
      point(i),
      point(i + 1),
      point(i + 2),
      arm ? chrPoint(i === 10 ? -0.55 : 0.55, -1, -0.55) : chrPoint(0, 0, 1),
      0,
      0.08,
    );
  }
  const near: ChrLevel = {
    position: new Float32Array(position),
    normal: new Float32Array(normal),
    color: new Uint8Array(color),
    surface: new Uint8Array(surface),
    index: new Uint16Array(index),
    joint: new Uint8Array(joint),
    weight: new Uint8Array(weight),
  };
  const figure: ChrFigure = {
    id,
    joints: structuredClone(rig.bones),
    height,
    levels: [near, chrReduce(near, height, 3000), chrReduce(near, height, 800)],
    materials,
    forward: "+Z",
  };
  chrFitSkin(rig, figure);
  for (const l of rig.legs)
    chrAssert(
      l.roll && l.roll.up[32] > 0 && l.upper > 0.05 && l.lower > 0.05,
      "Weight both soles to their feet and separate the knees from the ankles.",
    );
  const motion = chrMotion();
  motion.dials.rate = 0.8;
  return { figure, model: { version: 1, parts: [], next: 1 }, motion, rig, pins: {}, labels: {}, scale: 1 };
}
export function chrImport(data: Uint8Array | number[], id: string) {
  chrAssert((data instanceof Uint8Array || Array.isArray(data)) && data.length <= chrFileMax, "Choose a GLB up to 4 MiB.");
  if (Array.isArray(data))
    chrAssert(
      data.every((n) => chrInt(n) && n <= 255),
      "Give the bytes of a GLB file.",
    );
  try {
    return chrReadGlb(data instanceof Uint8Array ? data : Uint8Array.from(data), id);
  } catch (e) {
    if (e instanceof Error && e.constructor === Error) throw e;
    throw Error("The GLB is incomplete. Re-export an upright skinned mesh from Blender.");
  }
}
