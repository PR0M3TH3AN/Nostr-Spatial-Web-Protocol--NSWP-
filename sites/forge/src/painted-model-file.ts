// Static GLBs only. Keep the author's binary layout. In particular, moving a
// board must not re-encode its painted atlas, change its UVs or flatten PBR.
import { MODEL_BUDGET, readGlb } from "@nswp/core";
import type { BufferGeometry } from "three";

type View = { buffer: number; byteOffset?: number; byteLength: number; byteStride?: number };
type Accessor = {
  bufferView: number; byteOffset?: number; count: number; type: string; componentType: number;
  sparse?: unknown; normalized?: boolean; min?: number[]; max?: number[];
};
export type Primitive = {
  attributes: Record<string, number>; indices?: number; material?: number; mode?: number;
};
type MapRef = { index: number; texCoord?: number };
type Pbr = {
  baseColorTexture?: MapRef; metallicRoughnessTexture?: MapRef;
  baseColorFactor?: number[]; metallicFactor?: number; roughnessFactor?: number;
};
type Material = { name?: string; pbrMetallicRoughness?: Pbr; normalTexture?: MapRef; occlusionTexture?: MapRef; emissiveTexture?: MapRef };
type Document = {
  scene?: number; scenes: { nodes: number[] }[]; nodes: { mesh?: number; children?: number[] }[];
  meshes: { primitives: Primitive[] }[]; accessors: Accessor[]; bufferViews: View[];
  buffers: { byteLength: number }[]; materials?: Material[]; textures?: { source: number }[];
  images?: { bufferView: number; mimeType: string }[];
  skins?: unknown[]; animations?: unknown[]; extensionsUsed?: unknown[];
};
export type Finish = { color: number[]; metal: number; rough: number };
const widths: Record<string, number> = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 };
const sizes: Record<number, number> = { 5120: 1, 5121: 1, 5122: 2, 5123: 2, 5125: 4, 5126: 4 };
const aligned = (n: number) => Math.ceil(n / 4) * 4;
function check(ok: unknown, message = "This model has invalid geometry or file data."): asserts ok {
  if (!ok) throw Error(message);
}
const nat = (n: number) => Number.isSafeInteger(n) && n >= 0;
function layout(doc: Document, id: number) {
  const a = doc.accessors[id], v = doc.bufferViews[a.bufferView];
  const step = sizes[a.componentType], width = widths[a.type] * step;
  return { start: (v.byteOffset ?? 0) + (a.byteOffset ?? 0), stride: v.byteStride ?? width, step, width, a };
}

// In addition to the kit's admission check, bound the expanded scene and all
// accessor reads before handing the file to the renderer. Keep unsupported
// features out of the edit path instead of silently baking them away.
function validate(doc: Document, binary: Uint8Array) {
  check(doc.buffers.length === 1 && nat(doc.buffers[0].byteLength) && aligned(doc.buffers[0].byteLength) === binary.length);
  check(!doc.skins?.length && !doc.animations?.length && !doc.extensionsUsed?.length,
    "Use a static GLB without animation, rigs or extensions.");
  check(doc.scenes.length === 1 && (doc.scene ?? 0) === 0 && doc.nodes.length <= 512);
  const seen = new Set<number>(), meshes = new Set<number>();
  function visit(id: number, depth: number) {
    check(nat(id) && depth <= 32 && !seen.has(id) && doc.nodes[id]);
    seen.add(id);
    const node = doc.nodes[id];
    if (node.mesh !== undefined) {
      check(nat(node.mesh) && doc.meshes[node.mesh] && !meshes.has(node.mesh),
        "Make linked mesh copies independent before editing.");
      meshes.add(node.mesh);
    }
    for (const child of node.children ?? []) visit(child, depth + 1);
  }
  for (const root of doc.scenes[0].nodes) visit(root, 0);
  check(seen.size === doc.nodes.length && meshes.size === doc.meshes.length);
  check(doc.bufferViews.length <= 512 && doc.accessors.length <= 512);
  const used = new Uint8Array(binary.length);
  for (const v of doc.bufferViews) {
    const offset = v.byteOffset ?? 0;
    check(v.buffer === 0 && nat(offset) && nat(v.byteLength) && offset + v.byteLength <= doc.buffers[0].byteLength);
    check(!used.subarray(offset, offset + v.byteLength).includes(1), "Use separate data for each buffer view.");
    used.fill(1, offset, offset + v.byteLength);
  }
  used.fill(0);
  for (const [id, a] of doc.accessors.entries()) {
    check(nat(a.bufferView) && doc.bufferViews[a.bufferView] && !a.sparse && nat(a.count) && a.count > 0 && a.count <= 60000);
    const v = doc.bufferViews[a.bufferView], { start, stride, step, width } = layout(doc, id);
    check(nat(a.byteOffset ?? 0) && nat(stride) && stride >= width && stride <= 252 && !(start % step) && !(stride % step));
    check((a.byteOffset ?? 0) + stride * (a.count - 1) + width <= v.byteLength);
    for (let i = 0, pos = start; i < a.count; i++, pos += stride) {
      for (let k = pos; k < pos + width; k++) {
        check(!used[k], "Overlapping attributes cannot be edited independently.");
        used[k] = 1;
      }
    }
  }
  const unique = new Set<number>(), colors = new Set<number>();
  const data = new DataView(binary.buffer, binary.byteOffset, binary.length);
  let points = 0;
  for (const mesh of doc.meshes) for (const p of mesh.primitives) {
    const position = doc.accessors[p.attributes.POSITION];
    check((p.mode ?? 4) === 4 && position && (points += position.count) <= 60000, "Use a triangle mesh within the Studio budget.");
    if (p.material !== undefined) check(nat(p.material) && doc.materials?.[p.material]);
    for (const [kind, id] of Object.entries(p.attributes)) {
      const a = doc.accessors[id];
      check(nat(id) && a && a.count === position.count);
      if (kind === "POSITION" || kind === "NORMAL" || kind === "TANGENT") {
        check(!unique.has(id) && a.componentType === 5126 && !a.normalized && a.type === (kind === "TANGENT" ? "VEC4" : "VEC3"),
          "Use independent floating-point positions, normals and tangents for each mesh.");
        unique.add(id);
      } else {
        check((/^TEXCOORD_[0-3]$/.test(kind) && a.type === "VEC2") ||
          (kind === "COLOR_0" && (a.type === "VEC3" || a.type === "VEC4")), "Unsupported vertex attributes.");
        if(kind==="COLOR_0") colors.add(id);
      }
    }
    if (p.indices === undefined) check(position.count % 3 === 0);
    else {
      check(nat(p.indices) && doc.accessors[p.indices]);
      const { start, stride, step, a } = layout(doc, p.indices);
      check(a.type === "SCALAR" && [5121,5123,5125].includes(a.componentType) && !a.normalized && stride === step && a.count % 3 === 0);
      for (let i = 0, pos = start; i < a.count; i++, pos += stride) {
        const index = step === 1 ? data.getUint8(pos) : step === 2 ? data.getUint16(pos, true) : data.getUint32(pos, true);
        check(index < position.count, "A triangle points outside its mesh.");
      }
    }
  }
  for(const id of colors) check(!unique.has(id), "Colors must be stored separately from editable positions.");
  check((doc.images?.length ?? 0) <= 8 && (doc.textures?.length ?? 0) <= 16, "Use up to eight embedded images.");
  for (const image of doc.images ?? []) {
    const v = doc.bufferViews[image.bufferView];
    check(nat(image.bufferView) && v && !v.byteStride && !doc.accessors.some(a => a.bufferView === image.bufferView));
    check(["image/png","image/jpeg","image/webp"].includes(image.mimeType));
  }
  for (const t of doc.textures ?? []) check(nat(t.source) && doc.images?.[t.source]);
  for (const m of doc.materials ?? []) {
    const p=m.pbrMetallicRoughness;
    const factor=(n:number)=>Number.isFinite(n)&&n>=0&&n<=1;
    check(factor(p?.roughnessFactor??1) && factor(p?.metallicFactor??1));
    if (p?.baseColorFactor!==undefined)
      check(Array.isArray(p.baseColorFactor) && p.baseColorFactor.length===4 && p.baseColorFactor.every(factor));
    for (const ref of maps(m)) if (ref) check(nat(ref.index) && doc.textures?.[ref.index] &&
      nat(ref.texCoord??0) && (ref.texCoord??0)<=3);
  }
}
function maps(m: Material) {
  const p = m.pbrMetallicRoughness;
  return [p?.baseColorTexture, p?.metallicRoughnessTexture, m.normalTexture, m.occlusionTexture, m.emissiveTexture];
}

export function openFile(input: Uint8Array) {
  const read = readGlb(input);
  if (!read.ok) throw Error(read.why === "outside" ? "Embed the images and geometry in one GLB." :
    read.why === "too-big" || read.why === "over-budget" ? "Model exceeds the Forge item budget." : "Choose a self-contained GLB.");
  check(!read.count.morphs, "Export a static pose before editing.");
  const bytes = new Uint8Array(input), view = new DataView(bytes.buffer), at = 20 + view.getUint32(12, true);
  check(at + 8 <= bytes.length && !(at % 4) && view.getUint32(8,true) === bytes.length &&
    view.getUint32(at+4,true) === 0x004e4942 && view.getUint32(at,true) === bytes.length - at - 8);
  const doc: Document = JSON.parse(new TextDecoder().decode(bytes.subarray(20,at)), (key,value) => {
    if(typeof value==="number")check(Number.isFinite(value));
    check(key !== "extensions" && key !== "uri" && key !== "__proto__", "Use a self-contained standard GLB without extensions.");
    return value;
  });
  const binary = bytes.subarray(at+8);
  validate(doc, binary);
  // glTF permits an omitted material. Materialise its standard defaults only
  // in the editable copy, allocating a single slot shared by unassigned faces.
  const bare=doc.meshes.flatMap(mesh=>mesh.primitives).filter(p=>p.material===undefined);
  if (bare.length && (doc.materials?.length??0)<MODEL_BUDGET.materials) {
    const slot=(doc.materials??=[]).push({name:"Standard"})-1;
    for(const primitive of bare)primitive.material=slot;
  }
  function paintSource(material: number) {
    const ref = doc.materials?.[material]?.pbrMetallicRoughness?.baseColorTexture;
    check(ref && !ref.texCoord, "Paint needs an embedded color image on the first UV set.");
    const source = doc.textures![ref.index].source, image = doc.images![source];
    check(doc.materials!.flatMap(maps).filter(t => t && doc.textures![t.index].source === source).length === 1 &&
      doc.images!.filter(i => i.bufferView === image.bufferView).length === 1 &&
      doc.meshes.flatMap(m => m.primitives).filter(p => p.material === material).length === 1,
      "Make this image independent before painting. It is shared.");
    return source;
  }
  function write(changed: Map<Primitive, BufferGeometry>, finishes: Map<number, Finish>, images: Map<number,Uint8Array>) {
    if (!changed.size && !finishes.size && !images.size) return bytes.slice();
    const out = structuredClone(doc), bin = binary.slice(), data = new DataView(bin.buffer);
    for (const [p, geometry] of changed) {
      for (const kind of ["POSITION","NORMAL","TANGENT"]) {
        const id = p.attributes[kind];
        if (id === undefined) continue;
        const { start, stride, a } = layout(out,id), attr = geometry.getAttribute(kind.toLowerCase());
        const lo = Array(attr.itemSize).fill(Infinity), hi = Array(attr.itemSize).fill(-Infinity);
        for (let i = 0; i < a.count; i++) for (let k = 0; k < attr.itemSize; k++) {
          const value = attr.getComponent(i,k);
          check(Number.isFinite(value));
          data.setFloat32(start + stride*i + 4*k,value,true);
          lo[k] = Math.min(lo[k],value);
          hi[k] = Math.max(hi[k],value);
        }
        if (kind === "POSITION" || a.min) a.min = lo;
        if (kind === "POSITION" || a.max) a.max = hi;
      }
    }
    for (const [id, finish] of finishes) {
      const pbr = out.materials![id].pbrMetallicRoughness ??= {};
      pbr.baseColorFactor = [...finish.color,pbr.baseColorFactor?.[3] ?? 1];
      pbr.metallicFactor = finish.metal;
      pbr.roughnessFactor = finish.rough;
    }
    let payload = bin;
    for (const [id, png] of images) {
      const img = out.images![id], v = out.bufferViews[img.bufferView], start = v.byteOffset ?? 0;
      const end = aligned(start + v.byteLength), delta = aligned(start + png.length) - end;
      check(!out.bufferViews.some(other => (other.byteOffset ?? 0) > start && other.byteOffset! < end));
      check(payload.length + delta <= MODEL_BUDGET.bytes, "Edited texture is too large for a Forge item.");
      const buffer = new Uint8Array(payload.length + delta);
      buffer.set(payload.subarray(0,start));
      buffer.set(png,start);
      buffer.set(payload.subarray(end), end + delta);
      for (const other of out.bufferViews) if ((other.byteOffset ?? 0) > start) other.byteOffset! += delta;
      img.mimeType = "image/png";
      v.byteLength = png.length;
      out.buffers[0].byteLength = buffer.length;
      payload = buffer;
    }
    const json = new TextEncoder().encode(JSON.stringify(out)), n = aligned(json.length);
    const result = new Uint8Array(28+n+payload.length), header = new DataView(result.buffer);
    for (const [offset, word] of [[0,0x46546c67],[4,2],[8,result.length],[12,n],[16,0x4e4f534a],[20+n,payload.length],[24+n,0x004e4942]])
      header.setUint32(offset,word,true);
    result.fill(32,20,20+n);
    result.set(json,20);
    result.set(payload,28+n);
    check(readGlb(result).ok, "Edited model exceeds the Forge item budget.");
    return result;
  }
  return { bytes, doc, count: read.count, paintSource, write };
}
