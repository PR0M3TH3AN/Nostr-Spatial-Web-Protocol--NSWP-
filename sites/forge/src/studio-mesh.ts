import { fibres } from "./studio-fibres.js";
import { buildingLayer } from "./studio-finishes.js";
import {cage, validateCage, type Cage} from "./studio-cage.js";
import type { Detail } from "./detail.js";
import * as T from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { bakeRows } from "./material-bake.js";
import type { FinishLayer } from "./environment.js";
import { finishOf, type Model, type Part, type Shape } from "./studio-model.js";
import { hiddenAtRest } from "./studio-frame.js";
import { meshOf, type SavedMesh } from "./studio-mesh-data.js";

// A small, shared tile for every enamel part. Use the same recipe evaluator as terrain.
// The second noise reveals flecks of metal through the green glaze.
export const enamel: FinishLayer = {
  color: 0x154d49,
  rough: 38,
  layers: [
    {
      noise: [5, 250, 31, 52, 45, 0, 24],
      ramp: [
        [0, 0x082024],
        [50, 0x17605d],
        [100, 0x408a7b],
      ],
      blend: "Normal",
      opacity: 100,
    },
    {
      noise: [0, 100, 53, 70, 0, 0, 40],
      ramp: [
        [0, 0x663f22],
        [100, 0xffd38c],
      ],
      blend: "Normal",
      opacity: 36,
      mask: [[0, 42, 93, 54, 12, 0, 25], 88, 6, 0],
    },
  ],
};
// The procedural enamel tile is identical for all versions and poses.
// Keep only immutable pixels. Each material still owns its GPU texture.
let enamelPixels: Uint8Array | undefined;
const side = 64;
export function* prepareEnamel() {
  if (enamelPixels) return;
  const raw = new Uint8Array(side * side * 8);
  for (let y = 0; y < side; y += 2) {
    bakeRows(enamel, raw, y, 2, side);
    yield;
  }
  const pixels = raw.slice(0, side * side * 4);
  const rgb = new T.Color();
  for (let i = 0; i < pixels.length; i += 4) {
    rgb.setRGB(pixels[i] / 255, pixels[i + 1] / 255, pixels[i + 2] / 255).convertLinearToSRGB();
    pixels[i] = Math.round(rgb.r * 255);
    pixels[i + 1] = Math.round(rgb.g * 255);
    pixels[i + 2] = Math.round(rgb.b * 255);
  }
  enamelPixels = pixels;
}
function glaze() {
  if (!enamelPixels) for (const _ of prepareEnamel()) { /* synchronous editor */ }
  const map = new T.DataTexture(enamelPixels!, side, side);
  map.colorSpace = T.SRGBColorSpace;
  map.generateMipmaps = true;
  map.minFilter = T.LinearMipmapLinearFilter;
  map.magFilter = T.LinearFilter;
  map.needsUpdate = true;
  return map;
}
// Keep one bounded texture pair per custom Studio material. Baking runs in
// short strips when a model becomes resident and only once per recipe change.
type Tile={albedo:Uint8Array;properties:Uint8Array};
const tiles=new WeakMap<FinishLayer,Tile>();
export function* prepareGlaze(f?:FinishLayer){
  if(!f){yield* prepareEnamel();return;}
  if(tiles.has(f))return;
  const raw=new Uint8Array(side*side*8);
  const base=new T.Color(f.color??0x808080), rgb=new T.Color();
  const offset=side*side*4;
  for(let y=0;y<side;y+=2){
    bakeRows(f,raw,y,2,side);
    for(let i=4*side*y;i<4*side*(y+2);i+=4){
      const blend=1-raw[i+3]/255;
      rgb.setRGB(raw[i]/255+blend*base.r,raw[i+1]/255+blend*base.g,raw[i+2]/255+blend*base.b).convertLinearToSRGB();
      raw[i]=Math.round(rgb.r*255);
      raw[i+1]=Math.round(rgb.g*255);
      raw[i+2]=Math.round(rgb.b*255);
      raw[i+3]=255;
      raw[offset+i+2]=raw[offset+i+3];
      raw[offset+i+3]=255;
    }
    yield;
  }
  tiles.set(f,{albedo:raw.slice(0,offset),properties:raw.slice(offset)});
}
function customGlaze(f:FinishLayer,m:T.MeshStandardMaterial) {
  if(!tiles.has(f))for(const _ of prepareGlaze(f)){/* Turntable */}
  const tile=tiles.get(f)!;
  m.map=new T.DataTexture(tile.albedo,side,side);
  m.map.colorSpace=T.SRGBColorSpace;
  m.roughnessMap=m.metalnessMap=m.bumpMap=new T.DataTexture(tile.properties,side,side);
  m.roughness=m.metalness=1;
  m.bumpScale=.002;
  for(const map of [m.map,m.roughnessMap]){
    map.minFilter=T.LinearMipmapLinearFilter;
    map.magFilter=T.LinearFilter;
    map.generateMipmaps=map.needsUpdate=true;
  }
  m.userData.enamelBase=f.color??0x808080;
}
function disposeSurface(m:T.MeshStandardMaterial){
  m.map?.dispose();
  m.roughnessMap?.dispose();
  m.dispose();
}
function surface(finish: Part["finish"],f?:FinishLayer) {
  const m = new T.MeshStandardMaterial({ name: finish, roughness: 0.52 });
  switch (finish) {
    case "Old brass":
      m.color.setHex(0x68401c);
      m.metalness = .52;
      m.roughness = .36;
      break;
    case "Glass":
      m.color.setHex(0xb3d1dc);
      m.transparent = true;
      m.depthWrite = false;
      m.opacity = .19;
      m.roughness = .13;
      m.side = T.DoubleSide;
      m.forceSinglePass = true;
      // Thin glint at grazing angles, with a clear view through the centre.
      m.onBeforeCompile = shader => {
        shader.fragmentShader = shader.fragmentShader.replace("#include <opaque_fragment>", `
          float glint = pow(1.0 - clamp(abs(dot(normal,normalize(vViewPosition))),0.0,1.0), 4.0);
          diffuseColor.a = mix(diffuseColor.a, .93, glint);
          outgoingLight += vec3(1.35,1.52,1.64) * glint;
          #include <opaque_fragment>
        `);
      };
      break;
    case "Oak": case "Walnut": case "Cloth": case "Linen": case "Embers":
      fibres(finish, m);
      break;
    case "Amber":
      m.color.setHex(0xfaba54);
      m.emissive.setHex(0xff9a22);
      break;
    case "Enamel":
      if(f){customGlaze(f,m);break;}
      m.map = glaze();
      m.roughness = 0.38;
      break;
    case "Brass":
      m.color.setHex(0xe6a858);
      m.metalness = 0.28;
      m.roughness = 0.32;
      break;
    case "Iron":
      m.color.setHex(0x35323a);
      break;
    case "Porcelain":
      m.color.setHex(0xf3e9cc);
      break;
    default: {
      const layer = buildingLayer(finish)!;
      customGlaze(layer, m);
      for (const map of [m.map!, m.roughnessMap!]) map.wrapS = map.wrapT = T.RepeatWrapping;
    }
  }
  return m;
}
/** One of the model's own materials. Its pictures are only named in the model, so they aren't drawn yet. */
function ownSurface(o: NonNullable<Model["materials"]>[number]) {
  const m = new T.MeshStandardMaterial({ name: o.name, color: o.color, roughness: o.rough / 1000, metalness: o.metal / 1000 });
  if (o.glow) m.emissive.setHex(o.color).multiplyScalar(o.glow / 1000);
  return m;
}
/** Stands a drawn part where the model has it. */
export function standPart(m: T.Object3D, p: Pick<Part, "x" | "y" | "z" | "width" | "height" | "depth" | "yaw" | "tilt" | "nudge">) {
  const [a, b, c] = p.tilt ?? [0, 0, 0], n = p.nudge ?? [0, 0, 0];
  m.position.set(p.x + n[0] / 10, p.y + n[1] / 10, p.z + n[2] / 10).multiplyScalar(0.001);
  m.scale.set(p.width, p.height, p.depth).multiplyScalar(0.001);
  m.rotation.set(a / 100 * Math.PI / 180, (p.yaw + b / 100) * Math.PI / 180, c / 100 * Math.PI / 180, "YXZ");
  m.updateMatrix();
}
const grained = (finish: string) => finish === "Oak" || finish === "Walnut" || finish === "Cloth" || finish === "Linen" || !!buildingLayer(finish as Part["finish"]);
/**
 * A full mesh in its part's own box, as every other shape is, with one group of triangles for each of its finishes
 * in the order of `slotsOf`.
 */
function meshGeometry(p: Part, saved: SavedMesh) {
  const { surface: s } = meshOf(saved, finishOf(p)), g = new T.BufferGeometry(), slots = slotsOf(p);
  const position = s.position.slice(), normal = s.normal.slice();
  for (let i = 0; i < position.length; i++) { position[i] *= 1000 / saved.size[i % 3]!; normal[i] *= saved.size[i % 3]!; }
  g.setAttribute("position", new T.BufferAttribute(position, 3));
  g.setAttribute("normal", new T.BufferAttribute(normal, 3));
  g.setAttribute("uv", new T.BufferAttribute(s.uv ?? new Float32Array(position.length / 3 * 2), 2));
  if (painted(saved)) g.setAttribute("color", new T.BufferAttribute(s.color, 3, true));
  const lists = slots.map(() => [] as number[]), at = s.materials.map(name => lists[slots.indexOf(name)]!);
  for (let i = 0; i < s.index.length; i += 3) at[s.material[s.index[i]!]!]!.push(s.index[i]!, s.index[i + 1]!, s.index[i + 2]!);
  g.setIndex(lists.flat());
  if (slots.length > 1) { let from = 0; lists.forEach((l, i) => { if (l.length) g.addGroup(from, l.length, i); from += l.length; }); }
  if (!s.uv && slots.some(grained)) project(g, p);
  return g;
}
const slotsOf = (p: Part) => [finishOf(p), ...(p.mesh?.slots ?? [])];
const painted = (m: SavedMesh) => !!(m.colors || m.tint);
/** The mesh as a copy further off draws it: smoothed fewer times. */
function coarser(m: SavedMesh, levels: number): SavedMesh | undefined {
  if (!m.modifiers?.some(x => x[0] === "smooth")) return;
  return { ...m, modifiers: m.modifiers.flatMap(([kind, n]): NonNullable<SavedMesh["modifiers"]> => kind === "mirror" ? [[kind, n]] : n > levels ? [[kind, n - levels]] : []) };
}
/** One finish of a drawn part, with only its own corners. */
function pieceOf(g: T.BufferGeometry, slot: number) {
  const group = g.groups.find(x => x.materialIndex === slot);
  if (!group) return;
  const from = g.index!.array.slice(group.start, group.start + group.count), now = new Map<number, number>(), out = new T.BufferGeometry();
  const index = Array.from(from, i => now.get(i) ?? (now.set(i, now.size), now.size - 1));
  for (const [name, a] of Object.entries(g.attributes)) {
    const array = new (a.array.constructor as Float32ArrayConstructor)(now.size * a.itemSize);
    for (const [was, i] of now) for (let k = 0; k < a.itemSize; k++) array[i * a.itemSize + k] = a.array[was * a.itemSize + k]!;
    out.setAttribute(name, new T.BufferAttribute(array, a.itemSize, a.normalized));
  }
  return out.setIndex(index);
}
function geometry(shape: Exclude<Shape, "Mesh">, detail: Detail = 2, miniature = false): T.BufferGeometry {
  const sides = miniature ? 4 : [8, 12, 24][detail];
  switch (shape) {
    case "Box":
      return new T.BoxGeometry();
    case "Cylinder":
      return new T.CylinderGeometry(0.5, 0.5, 1, sides);
    case "Cone":
      return new T.ConeGeometry(0.5, 1, sides);
    case "Shade":
      return new T.CylinderGeometry(0.23, 0.5, 1, sides);
    case "Plane":
      return new T.PlaneGeometry();
    case "Capsule":
      return new T.CapsuleGeometry(0.5, 0.7, miniature ? 1 : [2, 3, 5][detail], miniature ? 4 : [8, 12, 20][detail]).scale(1, 1 / 1.7, 1);
    case "Sphere":
      return new T.SphereGeometry(0.5, miniature ? 4 : [8, 12, 16][detail], miniature ? 3 : [4, 6, 10][detail]);
    case "Ring":
      return new T.TorusGeometry(0.475, 0.025, [3, 4, 6][detail], miniature ? 6 : [12, 20, 36][detail]).scale(1, 1, 20);
  }
}
export function editedGeometry(data:Cage){
 const pos:number[]=[],uv:number[]=[],index:number[]=[];
 for(const face of data.faces){
   const i=pos.length/3;
   for(const slot of face)for(const n of data.points[slot])pos.push(n/1000);
   uv.push(0,0,1,0,1,1);
   index.push(i,i+1,i+2);
   if(face.length===4){
     uv.push(0,1);
     index.push(i,i+2,i+3);
   }
 }
 const g=new T.BufferGeometry();
 g.setAttribute("position",new T.Float32BufferAttribute(pos,3));
 g.setAttribute("uv",new T.Float32BufferAttribute(uv,2));
 g.setIndex(index);
 g.computeVertexNormals();
 return g;
}
// Blend adjacent faces of turned and sewn stock, leaving sharp seams
// and the rolled rim intact. Compute the crease angle at actual size.
function soften(g: T.BufferGeometry, data: Cage, p: Part) {
  const size = new T.Vector3(p.width, p.height, p.depth);
  const normal = g.attributes.normal;
  const points = data.points.map(() => [] as T.Vector3[]);
  let i = 0;
  const normals = data.faces.flat().map(id => {
    const n = new T.Vector3().fromBufferAttribute(normal, i++).divide(size).normalize();
    points[id].push(n);
    return n;
  });
  const sum = new T.Vector3();
  data.faces.flat().forEach((id,j) => {
    sum.set(0,0,0);
    for (const n of points[id]) if (normals[j].dot(n) > .48) sum.add(n);
    sum.multiply(size).normalize();
    normal.setXYZ(j,sum.x,sum.y,sum.z);
  });
}

// Keep grain along the stock, even on a bevel. Project in local millimetres
// so a thin edge never squeezes an entire board's pattern into a few pixels.
function project(g: T.BufferGeometry, p: Part) {
  const { position, normal, uv } = g.attributes;
  const size = [p.width, p.height, p.depth];
  const wood = p.finish === "Oak" || p.finish === "Walnut";
  for (let i = 0; i < position.count; i++) {
    const n = [normal.getX(i), normal.getY(i), normal.getZ(i)].map((v, k) => Math.abs(v) / size[k]);
    const axis = n.indexOf(Math.max(...n));
    let u = (axis + 1) % 3, v = (axis + 2) % 3;
    if (wood ? size[u] < size[v] : u === 1 || v === 0) [u, v] = [v, u];
    const xyz = [position.getX(i), position.getY(i), position.getZ(i)];
    if (wood) {
      // The bottom 96 rows hold long grain. The remaining rows hold end grain.
      const end = axis === size.indexOf(Math.max(...size));
      const offset = (p.id * .381966) % 1;
      if (end) uv.setXY(i, .5 + (offset-.5)*.051 + xyz[u] * .72, .875 + xyz[v] * .17);
      else {
        const span = Math.min(.55, size[v] / 450);
        uv.setXY(i, xyz[u] * size[u] / 830 + offset, .375 + span * xyz[v] + (.63-span)*(offset-.5));
      }
    } else {
      const repeat = p.finish === "Cloth" || p.finish === "Linen" ? 108 : 950;
      uv.setXY(i, xyz[u] * size[u] / repeat + p.id * .31, xyz[v] * size[v] / repeat + p.id * .13);
    }
  }
  return g;
}

// One level back on a subdivided quad surface. Each family of four
// starts at its old corners and shares a centre, in winding order.
// Keep small details, subsequent edits and irregular topology intact.
function parentQuads({points,faces}: Cage): Cage | undefined {
  if (faces.length < 128 || faces.length % 4) return;
  const parents: number[][] = [];
  for (let i=0; i<faces.length; i+=4) {
    const ring=faces.slice(i,i+4);
    if (ring.some((f,j)=>f.length!==4 || f[2]!==ring[0][2] || f[1]!==ring[(j+1)%4][3])) return;
    parents.push(ring.map(f=>f[0]));
  }
  const result={points,faces:parents};
  try { validateCage(result); } catch { return; }
  return result;
}

export class Parts {
  readonly group = new T.Group();
  /** One for each part, in the model's order. A full mesh with several finishes has a list of them. */
  readonly meshes: T.Mesh<T.BufferGeometry, T.MeshStandardMaterial | T.MeshStandardMaterial[]>[] = [];
  private surfaces = new Map<string, T.MeshStandardMaterial>();
  private reduced = new WeakMap<T.BufferGeometry,Cage>();
  private edited = new Map<string,T.BufferGeometry>();
  private shapes = new Map<Part["shape"], T.BufferGeometry>();
  private glazeKey="";
  draw(model: Model) {
    const key=JSON.stringify(model.glaze??null);
    if(this.glazeKey!==key){
      const old=this.surfaces.get("Enamel");
      if(old)disposeSurface(old);
      this.surfaces.delete("Enamel");
      this.glazeKey=key;
    }
    while (this.meshes.length > model.parts.length) this.group.remove(this.meshes.pop()!);
    const active = new Set<string>(), own = new Set<string>();
    const material = (finish: string, colored = false) => {
      const o = finish[0] === "#" ? model.materials!.find(x => x.id === Number(finish.slice(1)))! : undefined;
      const key = (o ? "#" + JSON.stringify(o) : finish) + (colored ? "*" : "");
      if (o) own.add(key);
      let m = this.surfaces.get(key);
      if (!m) {
        m = o ? ownSurface(o) : surface(finish as Part["finish"], model.glaze);
        if (colored) m.vertexColors = true;
        this.surfaces.set(key, m);
      }
      return m;
    };
    const fullMesh = (p: Part) => {
      const key = "Mesh" + JSON.stringify([p.mesh, finishOf(p), slotsOf(p).some(grained) && [p.id, p.width, p.height, p.depth]]);
      active.add(key);
      if (!this.edited.has(key)) this.edited.set(key, meshGeometry(p, p.mesh!));
      return this.edited.get(key)!;
    };
    model.parts.forEach((p, i) => {
      if (p.shape !== "Mesh" && !this.shapes.has(p.shape)) this.shapes.set(p.shape, geometry(p.shape));
      const slots = slotsOf(p).map(f => material(f, p.mesh && painted(p.mesh))), mat = slots.length > 1 ? slots : slots[0]!;
      let geo = p.mesh ? fullMesh(p) : this.shapes.get(p.shape)!;
      const mapped = p.shape === "Box" && p.material === undefined && grained(p.finish);
      const curved = p.edits?.[0][0] === "Mesh" &&
        ["Glass","Old brass","Steel","Cloth","Linen","Porcelain","Enamel"].includes(p.finish);
      if (p.edits || mapped) {
        const key = p.shape + JSON.stringify(p.edits) + (mapped || curved ? JSON.stringify([p.id,p.width,p.height,p.depth,p.finish]) : "");
        active.add(key);
        if (!this.edited.has(key)) {
          const data = p.edits ? cage(p.shape,p.edits) : undefined;
          const g = data ? editedGeometry(data) : geo.clone();
          if (mapped) project(g,p);
          if (data && curved) soften(g,data,p);
          if (data && p.edits?.length===1 && p.edits[0][0]==="Mesh") {
            const parent=parentQuads(data);
            if (parent) this.reduced.set(g,parent);
          }
          this.edited.set(key, g);
        }
        geo = this.edited.get(key)!;
      }
      let m = this.meshes[i];
      if (!m) {
        m = new T.Mesh(geo, mat);
        this.meshes.push(m);
        this.group.add(m);
      }
      m.material = mat;
      m.geometry = geo;
      m.userData.shape = p.shape;
      m.userData.full = p.mesh && p;
      m.userData.hidden = hiddenAtRest(model, p);
      m.userData.edited = !!p.edits || mapped;
      m.userData.chamfer = p.edits?.length === 1 && p.edits[0][0] === "Chamfer";
      m.userData.subdivided = this.reduced.has(geo) || !!p.mesh?.modifiers?.some(x => x[0] === "smooth");
      m.userData.stock = mapped && (m.userData.chamfer || m.userData.subdivided) ? p : undefined;
      m.userData.smooth = curved && m.userData.subdivided;
      m.userData.part = p.id;
      m.name = p.name + " " + p.id;
      standPart(m, p);
    });
    for (const [key, m] of this.surfaces) if (key[0] === "#" && !own.has(key)) {
      disposeSurface(m);
      this.surfaces.delete(key);
    }
    for (const [key,g] of this.edited) if (!active.has(key)){
      g.dispose();
      this.edited.delete(key);
    }
  }
  get triangles() {
    return this.meshes.reduce((sum, m) => sum + (m.geometry.index?.count ?? m.geometry.attributes.position.count) / 3, 0);
  }
  private distant(m: Parts["meshes"][number], detail:Detail, tiny=false) {
    const full = m.userData.full as Part | undefined;
    if (full) {
      const saved = coarser(full.mesh!, detail && !tiny ? 1 : 3);
      return saved ? meshGeometry(full, saved) : m.geometry.clone();
    }
    const parent=this.reduced.get(m.geometry);
    if (!parent && m.userData.edited && !m.userData.chamfer) return m.geometry.clone();
    const g=parent ? editedGeometry(parent) : geometry(m.userData.shape as Exclude<Shape, "Mesh">,detail,tiny);
    if (!tiny && m.userData.stock) project(g,m.userData.stock);
    // The first corner of each child survives. Keep its near normal so
    // a round cushion retains its lighting across the distance change.
    if (parent && m.userData.smooth) {
      const src=m.geometry.attributes.normal, dst=g.attributes.normal;
      for(let i=0;i<dst.count;i++) dst.setXYZ(i,src.getX(i*4),src.getY(i*4),src.getZ(i*4));
    }
    return g;
  }
  // When a whole asset is only a few pixels wide, bake the finish into
  // vertex colors. Retain hand edits, lighting and the glow of lit parts.
  miniature() {
    const pieces = this.meshes.filter(m => !m.userData.hidden).map(m => {
      const g = this.distant(m,0,true), over = g.attributes.color;
      const list = [m.material].flat(), slot = new Uint8Array(g.attributes.position.count);
      for (const { start, count, materialIndex } of g.groups) for (let i = start; i < start + count; i++) slot[g.index!.getX(i)] = materialIndex ?? 0;
      const tints = list.map(material => material.map ? new T.Color(material.userData.enamelBase??enamel.color) : material.color);
      const colors = new Float32Array(g.attributes.position.count * 4);
      for (let i = 0; i < colors.length; i += 4) {
        const k = list.length > 1 ? slot[i / 4] : 0;
        tints[k].toArray(colors, i);
        if (over) for (let c = 0; c < 3; c++) colors[i + c] *= over.getComponent(i / 4, c);
        colors[i + 3] = list[k].name === "Amber" ? 1 : 0;
      }
      g.clearGroups();
      g.setAttribute("color", new T.BufferAttribute(colors, 4));
      g.deleteAttribute("uv");
      return g.applyMatrix4(m.matrix);
    });
    const combined = mergeGeometries(pieces);
    for (const piece of pieces) piece.dispose();
    if (!combined) throw Error("Could not combine miniature.");
    const material = new T.MeshLambertMaterial({ vertexColors: true });
    material.onBeforeCompile = shader => {
      shader.uniforms.amber = { value: new T.Color(0xff9a22) };
      shader.fragmentShader = "uniform vec3 amber;\n" + shader.fragmentShader.replace(
        "#include <color_fragment>",
        "#include <color_fragment>\n totalEmissiveRadiance += amber * diffuseColor.a; diffuseColor.a = 1.0;"
      );
    };
    return { geometry: combined, material };
  }
  // Merge by finish for placement. Never include preview pose, helpers, lights or scene objects.
  compact(detail: Detail = 2, only?: (part: number) => boolean) {
    const work = this.compactSteps(detail, only);
    let next = work.next();
    while (!next.done) next = work.next();
    return next.value;
  }
  /** `only`: parts by their number. Without it every part that shows at rest. */
  *compactSteps(detail: Detail, only?: (part: number) => boolean) {
    const out = new T.Group();
    for (const material of this.surfaces.values()) {
      const pieces: T.BufferGeometry[] = [];
      for (const m of this.meshes) {
        if (only ? !only(m.userData.part) : m.userData.hidden) continue;
        const several = Array.isArray(m.material), slot = several ? (m.material as T.Material[]).indexOf(material) : 0;
        if (several ? slot < 0 : m.material !== material) continue;
        const near = detail === 2 ? m.geometry : this.distant(m,detail);
        const g = several ? pieceOf(near, slot) : detail === 2 ? near.clone() : near;
        if (several && near !== m.geometry) near.dispose();
        if (!g) continue;
        pieces.push(g.applyMatrix4(m.matrix));
        if (pieces.length % 3 === 0) yield;
      }
      if (!pieces.length) continue;
      const g = mergeGeometries(pieces);
      for (const p of pieces) p.dispose();
      if (!g) throw Error("Could not combine parts.");
      out.add(new T.Mesh(g, material));
      yield;
    }
    return out;
  }
  dispose() {
    for (const g of this.edited.values()) g.dispose();
    for (const g of this.shapes.values()) g.dispose();
    for (const m of this.surfaces.values()) {
      disposeSurface(m);
    }
  }
}
