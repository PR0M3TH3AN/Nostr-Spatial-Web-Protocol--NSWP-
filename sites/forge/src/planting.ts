import { detailAt, type Detail } from "./detail.js";
import {oak,oakAtlas} from "./oak.js";
import {oakStyle,design,plantHeight,type Growth} from "./growth.js";
import {windGLSL,type Wind} from "./wind.js";
import {small} from "./landscape.js";
import * as T from "three";
import { MAX_GRASS, MAX_TREES, type Plant } from "./voxel/studio.js";
import type { Ground } from "./voxel/sketch.js";
import type { Paint } from "./catalog.js";

export type Seed = Plant["kind"] | "erase";
export const spacing = { oak: 2.5, pine: 1.8, fern: .62, grass: 0.64, erase: 0.85 };
type V = [number, number, number];

// Original templates remain unchanged for worlds saved before styled oaks.
export function template(kind: Plant["kind"],form?:Growth,detail:Detail=2) {
  if(kind==="oak"&&form?.style)return oak(form,detail);
  const points: number[] = [],
    colors: number[] = [],
    indices: number[] = [];
  const vert = ([x, y, z]: V, c: T.Color) => {
    points.push(x, y, z);
    colors.push(c.r, c.g, c.b);
    return points.length / 3 - 1;
  };
  let state = form?.seed??359;
  const branches=form?.density??4;
  const twist=(form?.twist??0)*Math.PI/180;
  const random = () => (state = (Math.imul(1664525, state) + 1013904223) >>> 0) / 4294967296;
  const ring = (axis: V[], widths: number[], n: number, hex: number, rough: number) => {
    // Sample the same rings. Advance the random stream for every skipped
    // point too, so later branches and hand-shaped roots never move.
    const full = n;
    n = detail === 2 ? full : Math.max(3, Math.round(full * (detail ? .72 : .46)));
    const base = points.length / 3;
    for (let k = 0; k < axis.length; k++) {
      const [x, y, z] = axis[k];
      for (let source = 0, j = 0; source < full; source++) {
        if (source !== Math.floor(j * full / n)) {
          random(); random(); random();
          continue;
        }
        const a = (source * 2 * Math.PI) / full + 0.19 * k,
          r = widths[k] * (1 + rough * (random() - 0.5));
        const shade = (0.5 + (0.63 * k) / (axis.length - 1)) * (0.94 + 0.12 * random());
        const i = vert(
          [x + Math.cos(a) * r, y + rough * r * (random() - 0.5), z + Math.sin(a) * r],
          new T.Color(hex).multiplyScalar(shade),
        );
        if (k) {
          const l = base + n * k + ((j + 1) % n);
          if (widths[k - 1]) indices.push(i - n, i, l - n);
          if (widths[k]) indices.push(i, l, l - n);
        }
        j++;
      }
    }
  };
  const pine = kind === "pine";
  if(kind==="fern"){
    for(let i=0;i<branches*2+1;i++){
      const a=i*(2.4+twist*.3),l=.29+random()*.30,h=.21+random()*.22;
      const leaf=(t:number,w:number):V=>[Math.cos(a)*l*t-Math.sin(a)*w,h*(2.6*t-1.8*t*t)-.04,Math.sin(a)*l*t+Math.cos(a)*w];
      const steps=detail===2?6:detail?3:2;
      for(let j=0;j<steps;j++){
        const t=j/steps, w=.105*(1-t*.7), color=new T.Color(0x28532c).lerp(new T.Color(0xa8cb5b),t);
        const base=vert(leaf(t,0),color);
        vert(leaf(t+.66/steps,w),color);vert(leaf(t+.66/steps,-w),color);
        vert(leaf(t+1/steps+1/30,0),color);
        indices.push(base,base+1,base+3,base,base+3,base+2);
      }
    }
  } else if (kind === "grass") {
    for (let i = 0; i < branches*(detail===2?6:detail?4:2); i++) {
      const a = random() * Math.PI * 2,
        x = (random() - 0.5) * 1.1,
        z = (random() - 0.5) * 1.1;
      const width=detail===2?.044:detail?.056:.084;
      const dx = width * Math.cos(a),
        dz = width * Math.sin(a),
        h = 0.16 + random() * 0.24;
      const shade = new T.Color(0x567134),
        tip = new T.Color(i % 5 ? 0xc1ce68 : 0xf5da89);
      const start = vert([x - dx, -0.07, z - dz], shade);
      vert([x + dx, -0.07, z + dz], shade);
      vert([x + dz * (.132/width), h, z - dx * (.132/width)], tip);
      indices.push(start, start + 1, start + 2);
    }
  } else {
    ring(
      [
        [0, -0.3, 0],
        [0, 0.48, 0],
        [0.07, 1.7, 0.02],
        [0, pine ? 4 : 2.9, 0],
      ],
      [0.26, 0.15, 0.12, 0.05],
      6,
      0x996347,
      0.15,
    );
    if (pine) {
      for (let j = 0; j < branches; j++) {
        const step=j*3/(branches-1);
        const y = 1.62 + step * 0.62,
          r = 1.32 - 0.21 * step;
        ring(
          [
            [0, y - 0.15, 0],
            [0, y, 0],
            [0, y + 0.39, 0],
            [0.06+twist*.16, y + 1.75, 0],
          ],
          [0, r, r * 0.66, 0],
          9,
          [0x286353, 0x38775b, 0x598958, 0x84ab6e][Math.round(step)],
          0.36,
        );
        // Staggered, creased branch fans grow from the same tier at both
        // distances. Keep the original far silhouette and RNG sequence.
        if (detail) {
          const count = detail === 2 ? 6 : 3;
          for (let i = 0; i < count; i++) {
            const a = i * Math.PI * 2 / count + j * 1.83 + twist;
            const length = r * (1.06 + .25 * Math.sin(a * 5 + j));
            const dx = Math.cos(a), dz = Math.sin(a);
            const c = new T.Color([0x24574a,0x336954,0x4f825d,0x719867][Math.round(step)])
              .multiplyScalar(.91 + .23 * Math.cos(a * 3));
            const fan = (d: number, h: number, w: number) =>
              vert([length * (dx*d - dz*w), y + h*r, length * (dz*d + dx*w)], c);
            const root = fan(.18,.84,0), left = fan(.89,-.18,-.26),
              ridge = fan(.81,.22,0), right = fan(.89,-.18,.26), tip = fan(1.2,-.31,0);
            indices.push(root,ridge,left,root,right,ridge,left,ridge,tip,ridge,right,tip);
          }
        }
      }
    } else
      for (let j = 0; j <= branches; j++) {
        const a = j * 6.28/branches + 0.2 + twist*j*.23,
          x = j === branches ? 0 : Math.cos(a) * 0.89,
          z = j === branches ? 0 : Math.sin(a) * 0.89,
          y = j === branches ? 3.74 : 2.6 + random() * 0.56;
        if (j < branches)
          ring(
            [
              [0, 1.24, 0],
              [x * 0.9, y, z * 0.9],
            ],
            [0.093, 0.04],
            4,
            0x936040,
            0.15,
          );
        ring(
          [
            [x, y - 0.83, z],
            [x, y - 0.36, z],
            [x, y + 0.28, z],
            [x, y + 0.75, z],
            [x + 0.08, y + 1, z],
          ],
          [0, 0.85, 1.08, 0.72, 0],
          7,
          [0x8ea949, 0x699648, 0x779649, 0x98b953, 0xb1c959][j===branches?4:j%4],
          0.38,
        );
      }
  }
  // A low, tapered fan of buttress roots. Only one root needs individual
  // art direction, the others keep the seeded shape.
  if(form?.roots && kind!=="grass"&&kind!=="fern"){
    for(let j=1;j<=5;j++){
      const custom=j===(form.root??1);
      const a=j*1.257+random()*.32,b=a+(custom?(form.bend??0)*Math.PI/180:0);
      const length=(.75+.48*random())*form.roots/100*(custom?(form.reach??100)/100:1);
      ring([[0,.54,0],[.4*length*Math.cos(a),.12,.4*length*Math.sin(a)],[length*Math.cos(b),-.14,length*Math.sin(b)]],
        [.135,.13,0],5,0x835436,.2);
    }
  }
  if(form){
    const color=new T.Color(),hsl={h:0,s:0,l:0};
    for(let i=0;i<points.length;i+=3){
      const height=points[i+1]*(form.height??100)/100;
      const spread=(form.spread??100)/100;
      points[i]=points[i]*spread+Math.max(0,height)*(form.lean??0)/100;
      points[i+1]=height;
      points[i+2]*=spread;
      if(form.hue&&colors[i+1]>=colors[i]){
        color.fromArray(colors,i).getHSL(hsl);
        color.setHSL(hsl.h+form.hue/360,hsl.s,hsl.l).toArray(colors,i);
      }
    }
  }
  const g = new T.BufferGeometry();
  g.setAttribute("position", new T.Float32BufferAttribute(points, 3));
  g.setAttribute("color", new T.Float32BufferAttribute(colors, 3));
  // Flex per template vertex. Roots stay fixed and the upper crown bends
  // more than the trunk. A short frond responds faster than a trunk.
  const low=kind==="fern"||kind==="grass";
  const flex=new Float32Array(points.length/3*2);
  for(let i=0;i<flex.length/2;i++){
    const t=Math.max(0,Math.min(1,points[i*3+1]/(low?.38:4.8)));
    flex[i*2]=t*t*(low?.19:.52);
    flex[i*2+1]=low?1:0;
  }
  g.setAttribute("forgeFlex",new T.BufferAttribute(flex,2));
  g.setIndex(indices);
  g.computeVertexNormals();
  return g;
}
interface Instance {
  kind: Plant["kind"];
  key: string;
  form?: Growth;
  matrix: T.Matrix4;
  tint: T.Color;
  size: number;
  distance: number;
  detail: Detail;
}
export class Planting {
  readonly batches = new Map<string, T.InstancedMesh>();
  private material = new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide, flatShading: true });
  private instances: Instance[] = [];
  private oaks: Instance[] = [];
  private pool: Instance[] = [];
  private changedKeys = new Set<string>();
  private activeKeys = new Set<string>();
  private wood?: T.MeshLambertMaterial;
  private natural?: T.MeshLambertMaterial;
  private head = new T.Vector3(0, 1.6, 0);
  private last = new T.Vector3(Infinity, 0, 0);

  private scale = new T.Vector3();
  // A nearby crown must never fill both eyes when walking through a
  // non-colliding tree. Narrow it around the trunk as the visitor approaches.
  private eye = { value: new T.Vector2(100, 100) };
  private viewed = false;
  private simple = false;
  get lowPoly() { return this.simple; }
  set lowPoly(value: boolean) {
    if (this.simple === value) return;
    this.simple = value;
    if (this.lifted.size) this.last.x = Infinity;
    else if (this.selectDetail()) this.draw(true);
  }
  viewer(x: number, z: number, overview: boolean, y = 1.6, local?: T.Vector3) {
    this.eye.value.set(overview ? 100 : x, overview ? 100 : z);
    if (!this.instances.length) return;
    // Both eyes use the same local head position. This also accounts for the
    // model's orientation and scale when grabbing the table or zooming in.
    if (local) this.head.copy(local);
    else this.group.worldToLocal(this.head.set(x, y, z));
    if (this.lifted.size || (this.viewed && this.head.distanceToSquared(this.last) < 0.04)) return;
    this.viewed = true;
    if (this.selectDetail()) this.draw(true);
  }
  private selectDetail() {
    this.last.copy(this.head);
    for (const p of this.oaks) {
      const m = p.matrix.elements;
      const range = Math.hypot(m[12] - this.head.x, m[13] + 2.5 * p.size - this.head.y, m[14] - this.head.z);
      // Small hysteresis around thresholds and the nearest-tree quota.
      p.distance = (range / p.size) * (p.detail === 2 ? 0.86 : p.detail === 1 ? 0.94 : 1);
    }
    this.oaks.sort((a, b) => a.distance - b.distance);
    this.changedKeys.clear();
    for (const p of this.instances) {
      if (p.form?.style) continue;
      const low = p.kind === "fern" || p.kind === "grass";
      const m = p.matrix.elements;
      const dx = m[12] - this.head.x, dz = m[14] - this.head.z;
      const dy = m[13] + (low ? .18 : 2.4) * p.size - this.head.y;
      const next = this.simple && !low ? 0 : this.viewed ? detailAt(dx*dx + dy*dy + dz*dz, p.detail,
        (low ? 5 : 14) * p.size, (low ? 13 : 32) * p.size) : 2;
      if (next !== p.detail) {
        p.detail = next;
        this.changedKeys.add(p.key);
      }
    }
    for (let rank = 0; rank < this.oaks.length; rank++) {
      const p = this.oaks[rank];
      const d = this.simple ? 0 : rank < 5 && p.distance < 13 ? 2 : rank < 24 && p.distance < 25 ? 1 : 0;
      if (p.detail !== d) {
        p.detail = d;
        this.changedKeys.add(p.key);
      }
    }
    return this.changedKeys.size > 0;
  }
  trees=0;
  brush=0;
  // Measured only at sound update frequency, from visible instances.
  proximity(x:number,z:number){
    this.trees=this.brush=0;
    for(const [kind,mesh] of this.batches){
      const tree=kind.startsWith("pine")||kind.startsWith("oak");
      const a=mesh.instanceMatrix.array;
      for(let i=0;i<mesh.count;i++){
        if(a[i*16+13]<-999)continue;
        const dx=a[i*16+12]-x,dz=a[i*16+14]-z;
        const d2=dx*dx+dz*dz;
        if(tree)this.trees=Math.max(this.trees,1-d2/100);
        this.brush=Math.max(this.brush,1-d2/(tree?49:12));
      }
    }
  }
  // The visible plants stay in their existing batches during a stroke.
  // Only changed columns need a new height. The accepted recipe is untouched.
  private readonly lifted = new Map<T.InstancedMesh,Map<number,number>>();
  preview(columns: Set<number>, support: (x:number,z:number)=>number) {
    for(const mesh of this.batches.values()){
      const data=mesh.instanceMatrix.array;
      let changed=false;
      for(let i=0;i<mesh.count;i++){
        const at=16*i, x=Math.round(data[at+12]*1000), z=Math.round(data[at+14]*1000);
        if(!columns.has(Math.min(3,Math.floor(x/8000))*8+Math.min(3,Math.floor(z/8000))))continue;
        const y=support(x,z);
        // Unsupported roots are clipped by the vertex shader until soil returns.
        const next=Number.isFinite(y)?y/1000:-1000;
        if(Math.abs(next-data[at+13])<.0001)continue;
        let saved=this.lifted.get(mesh);
        if(!saved)this.lifted.set(mesh,saved=new Map());
        if(!saved.has(at))saved.set(at,data[at+13]);
        data[at+13]=next;
        changed=true;
      }
      if(changed){
        mesh.instanceMatrix.clearUpdateRanges();
        mesh.frustumCulled=false;
        mesh.instanceMatrix.needsUpdate=true;
      }
    }
  }
  restore(){
    for(const [mesh,saved] of this.lifted){
      for(const [at,y] of saved)mesh.instanceMatrix.array[at+13]=y;
      mesh.instanceMatrix.needsUpdate=true;
      mesh.frustumCulled=true;
    }
    this.lifted.clear();
  }
  constructor(private group: T.Group,wind:Wind) {
    this.material.onBeforeCompile=shader=>{
      shader.uniforms.forgePlantEye=this.eye;
      shader.uniforms.forgeWind=wind.vector;
      shader.uniforms.forgeWindClock=wind.clock;
      shader.vertexShader=windGLSL+"attribute vec2 forgeFlex; uniform vec2 forgePlantEye;\n"+shader.vertexShader.replace(
        "#include <begin_vertex>",`#include <begin_vertex>
        if(instanceMatrix[3].y < -999.){gl_Position=vec4(2.,2.,2.,1.);return;}
        float clearance=length(forgePlantEye-instanceMatrix[3].xz);
        float radius=length(instanceMatrix[0].xyz);
        float thin=smoothstep(.14,.42+radius*1.46,clearance);
        transformed.xz*=mix(.05,1.,max(thin,step(.99,forgeFlex.y)));
        if(forgeWind.z>0. && forgeFlex.x>0.){
          vec2 root=instanceMatrix[3].xz;
          float power=forgeWindAt(root);
          float phase=forgeWindClock*mix(2.2,5.8,step(.99,forgeFlex.y))+dot(root,vec2(.67,.31))+position.y*.41;
          vec2 across=vec2(-forgeWind.y,forgeWind.x);
          vec2 bend=forgeFlex.x*power*(forgeWind.xy*(.71+.29*sin(phase))+across*(.16*sin(phase*1.41)));
          if(forgeFlex.y>0. && forgeFlex.y<.99) bend+=across*.028*power*sin(phase*3.6);
          // Undo the instance yaw so that every plant leans downwind.
          transformed.xz+=vec2(dot(instanceMatrix[0].xz,bend),dot(instanceMatrix[2].xz,bend))/radius;
        }
        `);
    };
  }
  apply(
    plants: Plant[] | undefined,
    ground: Ground | undefined,
    paint: Paint,
    clear: (x: number, y: number, z: number, head: number) => boolean,
  ) {
    this.restore();
    this.instances.length = this.oaks.length = 0;
    this.activeKeys.clear();
    for (const p of plants ?? []) {
      const x = p.x / 1000,
        z = p.z / 1000,
        y = (ground?.(p.x, p.z) ?? 0) / 1000;
      const grass = small(p);
      if (!Number.isFinite(y) || y + plantHeight(p, paint.garden) > 24 || !clear(x, y, z, grass ? 0.25 : 2)) continue;
      let form = design(p, paint.garden);
      if (p.kind === "oak" && oakStyle(form)) form = { ...form, style: oakStyle(form) };
      const detailed = p.kind === "oak" && !!form?.style;
      const fixed = detailed && !!form?.fixed;
      const hash = (Math.imul(p.x, 73856093) ^ Math.imul(p.z, 19349663)) >>> 0;
      // Four reusable silhouettes for a painted population. Fixed specimens
      // have a single exact pose for comparison or art direction.
      if (detailed && !fixed) form = { ...form, seed: ((form?.seed ?? 359) + ((hash >>> 12) % 4) * 223) % 1000 };
      const key = form && Object.keys(form).length ? p.kind + JSON.stringify(form) : p.kind;
      this.activeKeys.add(key);
      const size = ((fixed ? 1 : 0.78 + (0.37 * ((hash >>> 8) % 101)) / 100) * (p.scale ?? 100)) / 100;
      const slot = this.instances.length;
      const instance = (this.pool[slot] ??= {
        kind: p.kind,
        key,
        matrix: new T.Matrix4(),
        tint: new T.Color(),
        size: 1,
        distance: 0,
        detail: 0,
      });
      const matrix = instance.matrix.makeRotationY(fixed ? 0 : (hash % 628) / 100).scale(this.scale.setScalar(size));
      matrix.setPosition(x, y, z);
      const [r, g, b] = paint.grass;
      instance.tint
        .setRGB(0.48 + r * 0.00155, 0.53 + g * 0.001, 0.55 + b * 0.002)
        .multiplyScalar(fixed ? 1 : 0.84 + (0.24 * (hash % 31)) / 30);
      instance.detail = instance.key === key ? instance.detail : 0;
      instance.kind = p.kind;
      instance.form = form;
      instance.key = key;
      instance.size = (size * Math.max(form?.height ?? 100, form?.spread ?? 100)) / 100;
      this.instances.push(instance);
      if (detailed) this.oaks.push(instance);
    }
    this.selectDetail();
    this.draw();
  }
  private oakMaterial(textured: boolean) {
    if (textured && this.natural) return this.natural;
    if (!textured && this.wood) return this.wood;
    const material = this.material.clone();
    material.onBeforeCompile = this.material.onBeforeCompile;
    material.flatShading = false;
    if (textured) {
      material.map = oakAtlas();
      material.alphaTest = 0.44;
      this.natural = material;
    } else this.wood = material;
    return material;
  }
  private draw(partial = false) {
    // Crossing a grass threshold must not re-upload the entire forest.
    for (const mesh of this.batches.values()) {
      if (!partial || this.changedKeys.has(mesh.userData.formKey)) mesh.count = 0;
    }
    for (const p of this.instances) {
      if (partial && !this.changedKeys.has(p.key)) continue;
      const style = p.form?.style;
      const key = style || p.detail !== 2 ? p.key + "@" + p.detail : p.key;
      let mesh = this.batches.get(key);
      if (!mesh) {
        const grass = p.kind === "grass" || p.kind === "fern";
        const material = style && style > 1 ? this.oakMaterial(style === 3 && p.detail > 0) : this.material;
        mesh = new T.InstancedMesh(template(p.kind, p.form, p.detail), material, grass ? MAX_GRASS : MAX_TREES);
        mesh.castShadow = !grass;
        mesh.receiveShadow = true;
        mesh.name = "forge-" + p.kind;
        mesh.userData.formKey = p.key;
        mesh.userData.detail = p.detail;
        mesh.count = 0;
        this.group.add(mesh);
        this.batches.set(key, mesh);
      }
      mesh.setMatrixAt(mesh.count, p.matrix);
      mesh.setColorAt(mesh.count++, p.tint);
    }
    for (const [key, mesh] of this.batches) {
      if (partial && !this.changedKeys.has(mesh.userData.formKey)) continue;
      mesh.visible = mesh.count > 0;
      if (!mesh.visible) {
        if (key.includes("{") && !this.activeKeys.has(key.split("@")[0])) {
          this.batches.delete(key);
          this.group.remove(mesh);
          mesh.dispose();
          mesh.geometry.dispose();
        }
        continue;
      }
      for (const attr of [mesh.instanceMatrix, mesh.instanceColor!]) {
        attr.clearUpdateRanges();
        attr.addUpdateRange(0, mesh.count * attr.itemSize);
        attr.needsUpdate = true;
      }
      mesh.computeBoundingSphere();
      mesh.boundingSphere!.radius += 1.6; // Leave room for the largest crown in a gust.
    }
  }
}
