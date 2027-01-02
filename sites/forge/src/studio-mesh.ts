import { displayCages } from "./speed-exhibit.js";
import { speedTests } from "./speed-flag.js";
import { studioPacked } from "./studio-packed.js";
import { getStudioTransmission, studioTransmission } from "./studio-transmission.js";
import { fibres } from "./studio-fibres.js";
import { buildingLayer } from "./studio-finishes.js";
import {cage, validateCage, type Cage} from "./studio-cage.js";
import type { Detail } from "./detail.js";
import * as T from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { bakeRows } from "./material-bake.js";
import type { FinishLayer } from "./environment.js";
import { edgeRows, isFineThing, thingCoordinates } from "./surface-things.js";
import type { Model, Part } from "./studio-model.js";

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
    // Near by, paint and rust part along an edge that is worked out from these.
    if(f===buildingLayer("Painted steel"))edgeRows(f,raw.subarray(0,offset),raw.subarray(offset),y,2);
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
  // Fine finishes own the normal chunk, including their headset fast path.
  if (!isFineThing(m.name)) studioPacked(m);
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
function geometry(shape: Part["shape"], detail: Detail = 2, miniature = false): T.BufferGeometry {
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

// Opaque built-in finishes have the same shader inputs for every placed
// asset in one world. Sharing also lets Three sort these draws together.
// Never pool an authored glaze or reorder glass. Prepared batches hold a
// reference until discarded or transferred to the live scene.
export class PlacedFinishes {
  private entries = new Map<Part["finish"], {material:T.MeshStandardMaterial; owners:number}>();
  acquire(name:Part["finish"], glaze?:FinishLayer) {
    if(name==="Glass" || name==="Enamel")return surface(name,glaze);
    let entry=this.entries.get(name);
    if(!entry)this.entries.set(name,entry={material:surface(name),owners:0});
    entry.owners++;
    return entry.material;
  }
  release(name:Part["finish"], material:T.MeshStandardMaterial) {
    const entry=this.entries.get(name);
    if(entry && entry.material===material){
      if(--entry.owners)return;
      this.entries.delete(name);
    }
    disposeSurface(material);
  }
}

export class Parts {
  readonly group = new T.Group();
  readonly meshes: T.Mesh<T.BufferGeometry, T.MeshStandardMaterial>[] = [];
  private surfaces = new Map<Part["finish"], T.MeshStandardMaterial>();
  private reduced = new WeakMap<T.BufferGeometry,Cage>();
  private edited = new Map<string,T.BufferGeometry>();
  private shapes = new Map<Part["shape"], T.BufferGeometry>();
  private glazeKey="";
  /** `fine`: with the coordinates for what metals show from close by. */
  constructor(private readonly fine=false, private readonly pool?:PlacedFinishes) {}
  draw(model: Model) {
    const key=JSON.stringify(model.glaze??null);
    if(this.glazeKey!==key){
      const old=this.surfaces.get("Enamel");
      if(old)disposeSurface(old);
      this.surfaces.delete("Enamel");
      this.glazeKey=key;
    }
    while (this.meshes.length > model.parts.length) this.group.remove(this.meshes.pop()!);
    const active = new Set<string>();
    model.parts.forEach((p, i) => {
      if (!this.shapes.has(p.shape)) this.shapes.set(p.shape, geometry(p.shape));
      if (!this.surfaces.has(p.finish)) this.surfaces.set(p.finish, this.pool ? this.pool.acquire(p.finish,model.glaze) : surface(p.finish,model.glaze));
      const mat = this.surfaces.get(p.finish)!;
      let geo = this.shapes.get(p.shape)!;
      const mapped = p.shape === "Box" && (p.finish === "Oak" || p.finish === "Walnut" || p.finish === "Cloth" || p.finish === "Linen" || !!buildingLayer(p.finish));
      const fine = this.fine && isFineThing(p.finish);
      const curved = p.edits?.[0][0] === "Mesh" &&
        ["Glass","Old brass","Steel","Painted steel","Rust","Cloth","Linen","Porcelain","Enamel"].includes(p.finish);
      if (p.edits || mapped || fine) {
        const key = p.shape + JSON.stringify(p.edits) + (mapped || curved || fine ? JSON.stringify([p.id,p.width,p.height,p.depth,p.finish]) : "");
        active.add(key);
        if (!this.edited.has(key)) {
          const data = p.edits ? (speedTests ? displayCages.get(p) : undefined) ?? cage(p.shape,p.edits) : undefined;
          const g = data ? editedGeometry(data) : geo.clone();
          if (mapped) project(g,p);
          if (data && curved) soften(g,data,p);
          if (fine) thingCoordinates(g,p);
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
      m.userData.edited = !!p.edits || mapped;
      m.userData.chamfer = p.edits?.length === 1 && p.edits[0][0] === "Chamfer";
      m.userData.subdivided = this.reduced.has(geo);
      m.userData.stock = mapped && (m.userData.chamfer || m.userData.subdivided) ? p : undefined;
      m.userData.smooth = curved && m.userData.subdivided;
      m.userData.part = p.id;
      m.userData.fine = fine ? p : undefined;
      m.name = p.name + " " + p.id;
      m.position.set(p.x, p.y, p.z).multiplyScalar(0.001);
      m.scale.set(p.width, p.height, p.depth).multiplyScalar(0.001);
      m.rotation.y = (p.yaw * Math.PI) / 180;
      m.updateMatrix();
    });
    const enamelMaterial=this.surfaces.get("Enamel");
    if (enamelMaterial) studioTransmission(enamelMaterial, getStudioTransmission(model));
    for (const [key,g] of this.edited) if (!active.has(key)){
      g.dispose();
      this.edited.delete(key);
    }
  }
  get triangles() {
    return this.meshes.reduce((sum, m) => sum + (m.geometry.index?.count ?? m.geometry.attributes.position.count) / 3, 0);
  }
  private distant(m: Parts["meshes"][number], detail:Detail, tiny=false) {
    const parent=this.reduced.get(m.geometry);
    if (!parent && m.userData.edited && !m.userData.chamfer) return m.geometry.clone();
    const g=parent ? editedGeometry(parent) : geometry(m.userData.shape,detail,tiny);
    if (!tiny && m.userData.stock) project(g,m.userData.stock);
    // The first corner of each child survives. Keep its near normal so
    // a round cushion retains its lighting across the distance change.
    if (parent && m.userData.smooth) {
      const src=m.geometry.attributes.normal, dst=g.attributes.normal;
      for(let i=0;i<dst.count;i++) dst.setXYZ(i,src.getX(i*4),src.getY(i*4),src.getZ(i*4));
    }
    if (!tiny && m.userData.fine) thingCoordinates(g,m.userData.fine);
    return g;
  }
  // When a whole asset is only a few pixels wide, bake the finish into
  // vertex colors. Retain hand edits, lighting and the glow of lit parts.
  miniature() {
    const pieces = this.meshes.map(m => {
      const g = this.distant(m,0,true);
      const tint = m.material.map ? new T.Color(m.material.userData.enamelBase??enamel.color) : m.material.color;
      const colors = new Float32Array(g.attributes.position.count * 4);
      for (let i = 0; i < colors.length; i += 4) {
        tint.toArray(colors, i);
        colors[i + 3] = m.material.name === "Amber" ? 1 : 0;
      }
      g.setAttribute("color", new T.BufferAttribute(colors, 4));
      g.deleteAttribute("uv");
      g.deleteAttribute("fineUV");
      g.deleteAttribute("fineRim");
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
  compact(detail: Detail = 2) {
    const work = this.compactSteps(detail);
    let next = work.next();
    while (!next.done) next = work.next();
    return next.value;
  }
  *compactSteps(detail: Detail) {
    const out = new T.Group();
    // What was put on last mostly lies on top: a door on its cabinet. Drawn first, it hides what is behind it before that takes any work.
    const meshes = this.fine ? [...this.meshes].reverse() : this.meshes;
    for (const material of this.surfaces.values()) {
      const pieces: T.BufferGeometry[] = [];
      for (const m of meshes) {
        if (m.material !== material) continue;
        const g = detail === 2 ? m.geometry.clone() : this.distant(m,detail);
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
    for (const [name,m] of this.surfaces) {
      if(this.pool)this.pool.release(name,m); else disposeSurface(m);
    }
    this.surfaces.clear();
  }
}
