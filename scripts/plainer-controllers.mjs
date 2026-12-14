#!/usr/bin/env node
// The kit's held controllers made plainer (the orchestrator, 2026-12-14, from the Cathedral's count in a headset: each
// controller's see-through shell was 2,400 triangles for each eye, drawn at 16% opacity). From the files as the kit
// first had them (their git blobs below, read from this repository's history), it writes
// packages/sdk/assets/hands/controller-<side>.glb again with:
// - the shell (`controller_mesh`) and the stick (`thumbstick`) simplified by meshoptimizer, to SHELL and STICK
//   triangles, keeping their own points (and the normals the file gives them), so their look and their rim are the
//   artist's: the most any surface moves is printed (about 1.5 mm on the shell, 0.4 mm on the stick);
// - each of the two with its edges as the full shape had them (three's EdgesGeometry at 35°, as held-hands.ts draws
//   every part's), a second primitive of lines in the same mesh: the outline drawn is the original's.
// Every other node, part, material and number is the file's own. Run it again and it writes the same bytes.
//
//   node scripts/plainer-controllers.mjs   (meshoptimizer is in node_modules through three's types)
import { execFileSync } from "node:child_process";
import { writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import * as THREE from "three";
import { MeshoptSimplifier } from "meshoptimizer";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const SOURCES = { left: "21de3d1925e5c1a470f2a468628c36d79fb75fa7", right: "96b491bd34e434e163bf6f90c683b50163e72af3" };
const SHELL = 800;
const STICK = 200;
const PLAINER = { controller_mesh: SHELL, thumbstick: STICK };
const EDGE_ANGLE = 35;

await MeshoptSimplifier.ready;

const TYPES = { 5126: Float32Array, 5123: Uint16Array, 5125: Uint32Array };
const COMPONENTS = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 };

function read(glb) {
  if (glb.readUInt32LE(0) !== 0x46546c67) throw new Error("not a glb");
  const jsonLength = glb.readUInt32LE(12);
  const json = JSON.parse(glb.subarray(20, 20 + jsonLength).toString("utf8"));
  const binStart = 20 + jsonLength + 8;
  const bin = glb.subarray(binStart, binStart + glb.readUInt32LE(20 + jsonLength));
  const data = json.accessors.map((a) => {
    const view = json.bufferViews[a.bufferView];
    if (view.byteStride) throw new Error("interleaved data: not handled");
    const T = TYPES[a.componentType];
    const at = (view.byteOffset ?? 0) + (a.byteOffset ?? 0);
    const n = a.count * COMPONENTS[a.type];
    const out = new T(n);
    for (let i = 0; i < n; i++) out[i] = T === Float32Array ? bin.readFloatLE(at + i * 4) : T === Uint16Array ? bin.readUInt16LE(at + i * 2) : bin.readUInt32LE(at + i * 4);
    return out;
  });
  return { json, data };
}

/** The glb again from its JSON and one typed array for each accessor, each in a buffer view of its own. */
function write(json, data) {
  const chunks = [];
  let length = 0;
  json.bufferViews = [];
  json.accessors.forEach((a, i) => {
    const d = data[i];
    const bytes = Buffer.from(d.buffer, d.byteOffset, d.byteLength);
    const view = { buffer: 0, byteLength: bytes.length, byteOffset: length };
    if (a.__target) view.target = a.__target;
    delete a.__target;
    a.bufferView = json.bufferViews.length;
    delete a.byteOffset;
    json.bufferViews.push(view);
    chunks.push(bytes);
    length += bytes.length;
    const pad = (4 - (length % 4)) % 4;
    if (pad) chunks.push(Buffer.alloc(pad)), (length += pad);
  });
  json.buffers = [{ byteLength: length }];
  let text = Buffer.from(JSON.stringify(json), "utf8");
  if (text.length % 4) text = Buffer.concat([text, Buffer.alloc(4 - (text.length % 4), 0x20)]);
  const bin = Buffer.concat(chunks);
  const head = Buffer.alloc(12);
  head.writeUInt32LE(0x46546c67, 0);
  head.writeUInt32LE(2, 4);
  head.writeUInt32LE(12 + 8 + text.length + 8 + bin.length, 8);
  const chunk = (n, type) => {
    const h = Buffer.alloc(8);
    h.writeUInt32LE(n, 0);
    h.writeUInt32LE(type, 4);
    return h;
  };
  return Buffer.concat([head, chunk(text.length, 0x4e4f534a), text, chunk(bin.length, 0x004e4942), bin]);
}

const bounds = (p) => {
  const min = [Infinity, Infinity, Infinity];
  const max = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < p.length; i += 3) for (let c = 0; c < 3; c++) (min[c] = Math.min(min[c], p[i + c])), (max[c] = Math.max(max[c], p[i + c]));
  return { min, max };
};

for (const [side, blob] of Object.entries(SOURCES)) {
  const glb = execFileSync("git", ["cat-file", "blob", blob], { cwd: ROOT, maxBuffer: 1 << 26 });
  const { json, data } = read(glb);
  for (const [name, target] of Object.entries(PLAINER)) {
    const node = json.nodes.find((n) => n.name === name);
    const mesh = json.meshes[node.mesh];
    if (mesh.primitives.length !== 1) throw new Error(`${name}: one primitive expected`);
    const prim = mesh.primitives[0];
    const position = data[prim.attributes.POSITION];
    const normal = data[prim.attributes.NORMAL];
    const index = Uint32Array.from(data[prim.indices]);
    // The outline of the full shape, before anything is taken away.
    const full = new THREE.BufferGeometry();
    full.setAttribute("position", new THREE.BufferAttribute(position, 3));
    full.setIndex(new THREE.BufferAttribute(index, 1));
    const edges = new THREE.EdgesGeometry(full, EDGE_ANGLE).getAttribute("position").array;
    // Fewer triangles on the same points, their normals weighed so the rim's light stays where it was.
    const [kept, error] = MeshoptSimplifier.simplifyWithAttributes(index, position, 3, normal, 3, [0.5, 0.5, 0.5], null, target * 3, 0.05, ["Permissive"]);
    // Only the points still used, in the order they are first drawn: the indices are rewritten in place, `remap` takes
    // each old point to its new place (or to 0xffffffff, gone).
    const compact = kept;
    const [remap, count] = MeshoptSimplifier.compactMesh(compact);
    const newPosition = new Float32Array(count * 3);
    const newNormal = new Float32Array(count * 3);
    for (let v = 0; v < remap.length; v++) {
      const to = remap[v];
      if (to === 0xffffffff) continue;
      for (let c = 0; c < 3; c++) (newPosition[to * 3 + c] = position[v * 3 + c]), (newNormal[to * 3 + c] = normal[v * 3 + c]);
    }
    const scale = Math.max(...node.scale);
    console.log(`${side} ${name}: ${index.length / 3} → ${compact.length / 3} triangles, ${position.length / 3} → ${count} points; the most a surface moves ${(error * MeshoptSimplifier.getScale(position, 3) * scale * 1000).toFixed(2)} mm; ${edges.length / 6} edges kept`);
    const add = (array, type, target, extra = {}) => {
      json.accessors.push({ componentType: array instanceof Float32Array ? 5126 : array instanceof Uint16Array ? 5123 : 5125, count: array.length / COMPONENTS[type], type, __target: target, ...extra });
      data.push(array);
      return json.accessors.length - 1;
    };
    prim.attributes = { POSITION: add(newPosition, "VEC3", 34962, bounds(newPosition)), NORMAL: add(newNormal, "VEC3", 34962) };
    prim.indices = add(count > 65535 ? compact : Uint16Array.from(compact), "SCALAR", 34963);
    mesh.primitives.push({ mode: 1, attributes: { POSITION: add(Float32Array.from(edges), "VEC3", 34962, bounds(edges)) }, material: prim.material, extras: { nswp: "edges of the full shape" } });
  }
  // The accessors no longer used (the two parts' full shapes) go; the rest are renumbered.
  const used = new Set();
  for (const m of json.meshes) for (const p of m.primitives) for (const a of [...Object.values(p.attributes), p.indices]) if (a !== undefined) used.add(a);
  const renumber = new Map();
  const accessors = [];
  const kept = [];
  json.accessors.forEach((a, i) => {
    if (!used.has(i)) return;
    renumber.set(i, accessors.length);
    if (a.__target === undefined) a.__target = json.bufferViews[a.bufferView]?.target;
    accessors.push(a);
    kept.push(data[i]);
  });
  json.accessors = accessors;
  for (const m of json.meshes)
    for (const p of m.primitives) {
      for (const k of Object.keys(p.attributes)) p.attributes[k] = renumber.get(p.attributes[k]);
      if (p.indices !== undefined) p.indices = renumber.get(p.indices);
    }
  json.asset.extras = { ...(json.asset.extras ?? {}), nswp: `shell and stick made plainer by scripts/plainer-controllers.mjs from git blob ${blob}` };
  const out = join(ROOT, "packages", "sdk", "assets", "hands", `controller-${side}.glb`);
  const bytes = write(json, kept);
  writeFileSync(out, bytes);
  console.log(`${side}: ${glb.length} → ${bytes.length} bytes`);
}
