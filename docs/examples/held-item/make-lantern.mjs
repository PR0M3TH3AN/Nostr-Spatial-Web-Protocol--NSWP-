// A tiny model to make an item from (docs/making-an-item.md, "No model yet?"): a lantern 9 cm across and 22 cm tall,
// as a binary glTF file (.glb), written with nothing but Node. Copy it and change the shape.
//
//   node docs/examples/held-item/make-lantern.mjs        (writes lantern.glb beside this file)
//
// The way a held thing is laid out (protocol/17-items.md, "Where it is held from"): metres; +y up; its front toward
// -z; its origin the middle of its base. Two parts: a body, whose material is named `tint:body` so the person holding
// it may choose its colour, and a lid.
import { writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

/** A box from (x0, y0, z0) to (x1, y1, z1): its corners, its faces' normals, and its triangles. */
function box([x0, y0, z0], [x1, y1, z1]) {
  const faces = [
    [[1, 0, 0], [[x1, y0, z0], [x1, y1, z0], [x1, y1, z1], [x1, y0, z1]]],
    [[-1, 0, 0], [[x0, y0, z1], [x0, y1, z1], [x0, y1, z0], [x0, y0, z0]]],
    [[0, 1, 0], [[x0, y1, z0], [x0, y1, z1], [x1, y1, z1], [x1, y1, z0]]],
    [[0, -1, 0], [[x0, y0, z1], [x0, y0, z0], [x1, y0, z0], [x1, y0, z1]]],
    [[0, 0, 1], [[x1, y0, z1], [x1, y1, z1], [x0, y1, z1], [x0, y0, z1]]],
    [[0, 0, -1], [[x0, y0, z0], [x0, y1, z0], [x1, y1, z0], [x1, y0, z0]]],
  ];
  const positions = [];
  const normals = [];
  const indices = [];
  for (const [n, corners] of faces) {
    const at = positions.length / 3;
    for (const c of corners) positions.push(...c), normals.push(...n);
    indices.push(at, at + 1, at + 2, at, at + 2, at + 3);
  }
  return { positions, normals, indices };
}

const parts = [
  { name: "body", material: 0, ...box([-0.045, 0, -0.045], [0.045, 0.19, 0.045]) },
  { name: "lid", material: 1, ...box([-0.03, 0.19, -0.03], [0.03, 0.22, 0.03]) },
];

// One binary buffer: each part's positions, normals (float32) and indices (uint16), each view on a 4-byte boundary.
const chunks = [];
const views = [];
const accessors = [];
let offset = 0;
const add = (array, target, componentType, type, count, minmax) => {
  const bytes = Buffer.from(array.buffer);
  const pad = (4 - (bytes.length % 4)) % 4;
  views.push({ buffer: 0, byteOffset: offset, byteLength: bytes.length, target });
  chunks.push(bytes, Buffer.alloc(pad));
  offset += bytes.length + pad;
  accessors.push({ bufferView: views.length - 1, componentType, count, type, ...minmax });
  return accessors.length - 1;
};
const meshes = parts.map((p) => {
  const xs = [0, 1, 2].map((k) => p.positions.filter((_, i) => i % 3 === k));
  const pos = add(new Float32Array(p.positions), 34962, 5126, "VEC3", p.positions.length / 3, { min: xs.map((a) => Math.min(...a)), max: xs.map((a) => Math.max(...a)) });
  const nor = add(new Float32Array(p.normals), 34962, 5126, "VEC3", p.normals.length / 3);
  const idx = add(new Uint16Array(p.indices), 34963, 5123, "SCALAR", p.indices.length);
  return { name: p.name, primitives: [{ attributes: { POSITION: pos, NORMAL: nor }, indices: idx, material: p.material }] };
});
const bin = Buffer.concat(chunks);
const gltf = {
  asset: { version: "2.0", generator: "nswp docs/examples/held-item/make-lantern.mjs" },
  scene: 0,
  scenes: [{ nodes: [0, 1] }],
  nodes: [{ name: "body", mesh: 0 }, { name: "lid", mesh: 1 }],
  meshes,
  materials: [
    { name: "tint:body", pbrMetallicRoughness: { baseColorFactor: [0.85, 0.55, 0.2, 1], metallicFactor: 0.6, roughnessFactor: 0.4 } },
    { name: "lid", pbrMetallicRoughness: { baseColorFactor: [0.15, 0.15, 0.15, 1], metallicFactor: 0.8, roughnessFactor: 0.3 } },
  ],
  accessors,
  bufferViews: views,
  buffers: [{ byteLength: bin.length }],
};
let json = Buffer.from(JSON.stringify(gltf));
json = Buffer.concat([json, Buffer.alloc((4 - (json.length % 4)) % 4, 0x20)]);
const header = Buffer.alloc(12);
header.writeUInt32LE(0x46546c67, 0); // "glTF"
header.writeUInt32LE(2, 4);
header.writeUInt32LE(12 + 8 + json.length + 8 + bin.length, 8);
const chunk = (type, body) => {
  const head = Buffer.alloc(8);
  head.writeUInt32LE(body.length, 0);
  head.writeUInt32LE(type, 4);
  return Buffer.concat([head, body]);
};
const out = join(dirname(fileURLToPath(import.meta.url)), "lantern.glb");
writeFileSync(out, Buffer.concat([header, chunk(0x4e4f534a, json), chunk(0x004e4942, bin)]));
console.log(`wrote ${out}`);
