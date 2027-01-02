import {quality} from "./quality-trials.js";
import * as T from "three";
import { designs, type Decal } from "./decal-data.js";
import type { Blockout } from "./blockout.js";
/** The kinds before the three newer cracks. A world with only these keeps a sheet of exactly these, as it always was. */
const FIRST = 9;
function atlas(count:number){
  const map=new T.CanvasTexture(decalSheet(count));
  map.colorSpace=T.SRGBColorSpace;
  return map;
}
export function decalSheet(count: number) {
  const c = document.createElement("canvas");
  c.width = count * 256;
  c.height = 256;
  const g = c.getContext("2d")!;
  let seed = 1000;
  const rand = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
  g.translate(128, 128);
  g.strokeStyle = "#1b1715";
  g.lineCap = "round";
  function line(x: number, y: number, a: number, n: number) {
    for (let i = 0; i < n; i++) {
      const dir = a + (rand() - 0.5) * 1.5,
        u = x + Math.cos(dir) * 7,
        v = y + Math.sin(dir) * 7;
      g.beginPath();
      g.moveTo(x, y);
      g.lineTo(u, v);
      g.lineWidth = 0.5 + (n - i) * 0.27;
      g.stroke();
      if (n > 6 && rand() < 0.18) line(u, v, a + (rand() < 0.5 ? -1 : 1), 4);
      x = u;
      y = v;
    }
  }
  for (let i = 0; i < 5; i++) line(0, 0, i * 1.26, 11 + Math.floor(4 * rand()));
  g.translate(256, 0);
  g.fillStyle = "#771313";
  for (let i = 0; i < 185; i++) {
    const a = rand() * 6.28,
      d = rand() ** 2 * 109,
      r = 1 + rand() * 19 * (1 - d / 110) ** 2;
    g.beginPath();
    g.ellipse(Math.cos(a) * d, Math.sin(a) * d, r * 1.6, r, a, 0, Math.PI * 2);
    g.fill();
  }
  g.translate(256, 0);
  const wash = g.createRadialGradient(0, 0, 12, 0, 0, 116);
  wash.addColorStop(0, "#292319bb");
  wash.addColorStop(1, "#352c2200");
  g.fillStyle = wash;
  g.fillRect(-120, -120, 240, 240);
  g.translate(256, 0);
  g.strokeStyle = "#37291fa6";
  for (let i = 0; i < 48; i++) {
    const y = rand() * 110 - 55;
    g.beginPath();
    g.moveTo(-rand() * 107, y);
    g.lineTo(rand() * 107, y + 25);
    g.lineWidth = rand() * 4;
    g.stroke();
  }
  for(const style of ["Impact","Lath","Pothole","Hazard"]){
    g.translate(256,0);
    g.save();
    if(style==="Hazard"){
      g.beginPath();g.rect(-120,-24,240,48);g.clip();
      g.fillStyle="#efae29";g.fillRect(-120,-24,240,48);
      g.rotate(.52);g.fillStyle="#191919";
      for(let i=-130;i<140;i+=38)g.fillRect(i,-140,19,280);
    }else{
      if(style==="Impact")for(let i=0;i<8;i++)line(0,0,i*.785,10);
      g.beginPath();
      for(let i=0;i<58;i++){
        const a=i*Math.PI/29,r=(style==="Impact"?46:92)+rand()*24;
        g.lineTo(Math.cos(a)*r,Math.sin(a)*r*.85);
      }
      g.closePath();g.strokeStyle="#e8dbc2";g.lineWidth=9;g.stroke();g.clip();
      g.fillStyle="#271f19";g.fill();
      if(style==="Lath"){
        for(let y=-98;y<120;y+=27){
          g.fillStyle="#956645";g.fillRect(-120,y,240,21);
          g.fillStyle="#664027";g.fillRect(-120,y+15,240,6);
          for(let i=0;i<14;i++)g.fillRect(rand()*240-120,y+rand()*17,rand()*35,1);
        }
      }else{
        for(let i=0;i<800;i++){
          const x=rand()*240-120,y=rand()*240-120;
          g.fillStyle=Math.hypot(x,y*1.2)>(style==="Impact"?31:73)?"#92877e":"#403832";
          g.fillRect(x,y,2+rand()*7,rand()*6);
        }
      }
    }
    g.restore();
  }
  g.translate(256, 0);
  const soot=g.createRadialGradient(0,0,14,0,0,122);
  soot.addColorStop(0,"#100d0bfa");soot.addColorStop(.57,"#211a14d2");soot.addColorStop(1,"#30291d00");
  g.fillStyle=soot;g.fillRect(-125,-125,250,250);
  for(let i=0;i<540;i++){
    const a=rand()*6.283,r=rand()**.63*113;
    g.fillStyle=rand()<.8?"#100c09a0":"#8c827553";
    g.fillRect(Math.cos(a)*r,Math.sin(a)*r,rand()*6+1,rand()*3+1);
  }
  if (count > FIRST) cracks(g, rand);
  return c;
}
/** Split, Hairline and Settling, each in the next square: one long break, thin forks, and steps as a wall that sinks breaks in. */
function cracks(g: CanvasRenderingContext2D, rand: () => number) {
  g.lineCap = g.lineJoin = "round";
  // From one point to another in short, crooked pieces, thin at the ends or from `wide` down to nothing.
  const run = (x0: number, y0: number, x1: number, y1: number, wide: number, sway: number, fork = 0, ends = true) => {
    const n = Math.max(2, Math.round(Math.hypot(x1 - x0, y1 - y0) / 6)), a = Math.atan2(y1 - y0, x1 - x0);
    let x = x0, y = y0, off = 0;
    for (let i = 1; i <= n; i++) {
      off = (off + (rand() - 0.5) * sway) * 0.93;
      const t = i / n, u = x0 + (x1 - x0) * t - Math.sin(a) * off, v = y0 + (y1 - y0) * t + Math.cos(a) * off;
      g.beginPath();
      g.moveTo(x, y);
      g.lineTo(u, v);
      g.lineWidth = 0.5 + wide * (ends ? Math.sin(Math.PI * t) ** 0.6 : 1 - t) * (0.55 + 0.6 * rand());
      g.stroke();
      if (rand() < fork) {
        const turn = a + (rand() < 0.5 ? -1 : 1) * (0.5 + 0.6 * rand()), far = 14 + 26 * rand();
        run(u, v, u + Math.cos(turn) * far, v + Math.sin(turn) * far, wide * 0.45, sway * 0.7, 0, false);
      }
      x = u;
      y = v;
    }
  };
  g.translate(256, 0);
  g.strokeStyle = "#1b1715e0";
  run(-14, -116, 12, 114, 2.8, 9, 0.16);
  g.translate(256, 0);
  g.strokeStyle = "#1f1a17b8";
  run(-112, -78, -8, -6, 1.1, 8, 0.1);
  run(-8, -6, 108, 26, 0.9, 8, 0.14, false);
  run(-8, -6, 34, 104, 1, 9, 0.12, false);
  run(-60, -42, -84, 52, 0.7, 7, 0, false);
  g.translate(256, 0);
  g.strokeStyle = "#1b1715d0";
  for (let i = 0, x = -108, y = -70; i < 5; i++) {
    const w = 34 + 16 * rand(), h = 22 + 12 * rand(), to = Math.min(108, x + w);
    run(x, y, to, y + 3, 1.7 - 0.2 * i, 4, 0.05, false);
    if (to < 108) run(to, y + 3, to + 3, y + h, 1.9 - 0.2 * i, 4, 0.04, false);
    x = to + 3;
    y += h;
  }
}
export class Stickers {
  kind: Decal["kind"] = "Crack";
  size = 1000;
  angle = 0;
  opacity=100;
  tint=0xffffff;
  // Separate transient ring. Rebuild the shared atlas batch only when its membership changes.
  private marks:Decal[]=[];
  private residue:Decal[]=[];
  get stains(){return this.residue.length}
  deposit(b:Blockout,marks:Decal[]){
    if(!marks.length)this.residue.length=0;
    this.residue.push(...marks);
    if(this.residue.length>24)this.residue.splice(0,this.residue.length-24);
    this.apply(b,false);
  }
  private timeout=0;
  transient(b:Blockout,d?:Decal){
    if(!d)this.marks.length=0;
    else{if(this.marks.length===24)this.marks.shift();this.marks.push(d);this.timeout=18;}
    this.apply(b,false);
  }
  tick(b:Blockout,dt:number){
    if(this.marks.length&&(this.timeout-=dt)<=0)this.transient(b);
  }
  erase = false;
  private mesh?: T.Mesh<T.BufferGeometry, T.MeshLambertMaterial>;
  private kinds = FIRST;
  private signature = "";
  private cache=quality.decals?new ProjectedMarks():undefined;
  constructor(private group: T.Group) {}
  place(b: Blockout, at: T.Vector3) {
    const list = [...(b.state.decals ?? [])];
    const x = Math.round(at.x * 1000),
      y = Math.round(at.y * 1000),
      z = Math.round(at.z * 1000);
    if (this.erase) {
      const i = list
        .slice()
        .reverse()
        .findIndex((d) => Math.hypot(d.x - x, d.z - z, d.soil ? (b.soil?.(d.x, d.z) ?? d.y) - y : d.y - y) < d.size * 0.68 + 90);
      if (i < 0) throw Error("Tap near the centre of a decal.");
      list.splice(list.length - 1 - i, 1);
      return list;
    }
    const soil = b.onSoil && b.faceNormal.y > 0.4 && Math.abs((b.soil?.(x, z) ?? NaN) - y) < 150;
    const normal = soil
      ? ([0, 1000, 0] as Decal["normal"])
      : (b.faceNormal.toArray().map((n) => Math.round(n * 1000) || 0) as Decal["normal"]);
    list.push({ kind: this.kind,tint:this.tint,opacity:this.opacity, size: this.size, angle: this.angle, x, y, z, normal, ...(soil ? { soil: true as const } : {}) });
    return list;
  }
  apply(b: Blockout, dirty: boolean) {
    const list = (b.state.decals ?? []).concat(this.residue,this.marks),
      marks=b.state.paint?.effects?.marks,
      sig = this.cache?undefined:JSON.stringify([list,marks]);
    if (sig === this.signature && (!dirty || !list.some((d) => d.soil))) return;
    if(sig!==undefined)this.signature = sig;
    if (!list.length) {
      this.cache?.clear();
      if (this.mesh) this.mesh.visible = false;
      return;
    }
    const kinds = list.some((d) => designs.indexOf(marks?.[d.kind] ?? d.kind) >= FIRST) ? designs.length : FIRST;
    if (this.mesh && this.kinds !== kinds) {
      this.mesh.material.map?.dispose();
      this.mesh.material.map = atlas(kinds);
    }
    this.kinds = kinds;
    const mesh = (this.mesh ??= new T.Mesh(
      new T.BufferGeometry(),
      new T.MeshLambertMaterial({
        map: atlas(kinds),vertexColors:true,
        transparent: true,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -2,
        polygonOffsetUnits: -3,
      }),
    ));
    if (!mesh.parent) this.group.add(mesh);
    mesh.name = "forge-decals";
    if(this.cache){
      this.cache.update(mesh,b,list,kinds,dirty);
      return;
    }
    mesh.geometry.dispose();
    mesh.geometry=project(b,list,kinds);
    mesh.visible=!!mesh.geometry.index?.count;
  }
}
function project(b:Blockout,list:Decal[],kinds:number){
    const marks=b.state.paint?.effects?.marks,g=new T.BufferGeometry();
    const xyz: number[] = [],
      rgba:number[]=[],
      uv: number[] = [],
      tri: number[] = [];
    for (const d of list) {
      const color=new T.Color(d.tint??0xffffff);
      const a = (d.angle * Math.PI) / 180,
        n = new T.Vector3(...d.normal).normalize();
      const q = new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 0, 1), n);
      const steps = d.soil ? Math.min(20, Math.ceil(d.size / 135)) : 1;
      const p = new T.Vector3(),
        base = xyz.length / 3,
        valid: boolean[] = [];
      const h = d.soil ? b.soil?.(d.x, d.z) : d.y;
      if (!Number.isFinite(h)) continue;
      for (let j = 0; j <= steps; j++)
        for (let i = 0; i <= steps; i++) {
          const u = i / steps,
            v = j / steps,
            x = (u - 0.5) * d.size,
            y = (v - 0.5) * d.size;
          p.set(x * Math.cos(a) - y * Math.sin(a), x * Math.sin(a) + y * Math.cos(a), 0).applyQuaternion(q);
          const px = d.x + p.x,
            pz = d.z + p.z;
          const height = d.soil ? b.soil?.(px, pz) : d.y + p.y;
          valid.push(Number.isFinite(height) && (!d.soil || Math.abs(height! - h!) <= d.size * 0.88));
          xyz.push(
            px / 1000 + n.x * 0.003,
            (Number.isFinite(height) ? height! : h!) / 1000 + n.y * 0.003,
            pz / 1000 + n.z * 0.003,
          );
          rgba.push(color.r,color.g,color.b,(d.opacity??100)/100);
          uv.push((designs.indexOf(marks?.[d.kind]??d.kind) + 0.01 + u * 0.98) / kinds, v);
          const k = valid.length - 1,
            l = k - steps - 1;
          if (i && j && valid[k] && valid[k - 1] && valid[l] && valid[l - 1])
            tri.push(base + l - 1, base + l, base + k, base + k, base + k - 1, base + l - 1);
        }
    }
    g.setAttribute("position", new T.Float32BufferAttribute(xyz, 3));
    g.setAttribute("uv", new T.Float32BufferAttribute(uv, 2));
    g.setAttribute("color",new T.Float32BufferAttribute(rgba,4));
    g.setIndex(tri);
    g.computeVertexNormals();
    return g;
}

type Stamp={data:T.BufferGeometry; key:string};
const components={position:3,normal:3,uv:2,color:4} as const;

// Cache only the current authored and transient rings. Projecting a soil
// patch (up to 441 height queries) does not depend on its neighbours.
// Keep a single mesh, overwriting just the suffix whose order changed.
class ProjectedMarks{
  private stamps:Stamp[]=[];
  clear(){this.stamps.length=0;}
  update(mesh:T.Mesh,b:Blockout,list:Decal[],kinds:number,dirty:boolean){
    const marks=b.state.paint?.effects?.marks;
    const prior=new Map(this.stamps.map(s=>[s.key,s]));
    const next=list.map(d=>{
      const key=[kinds,marks?.[d.kind]??d.kind,d.x,d.y,d.z,d.size,d.angle,...d.normal,d.tint??0xffffff,
        d.opacity??100,!!d.soil].join(",");
      return (!(dirty&&d.soil)&&prior.get(key))||{key,data:project(b,[d],kinds)};
    });
    let prefix=0;
    while(prefix<next.length&&this.stamps[prefix]===next[prefix])prefix++;
    if(prefix===next.length&&prefix===this.stamps.length)return;
    this.stamps=next;
    let vertices=0,indices=0;
    const box=new T.Box3();
    for(const {data} of next){
      vertices+=data.attributes.position.count;
      indices+=data.index!.count;
      if(!data.boundingBox)data.computeBoundingBox();
      box.union(data.boundingBox!);
    }
    mesh.visible=indices>0;
    if(!indices)return;
    let g=mesh.geometry;
    if(!g.index||g.index.count<indices||g.attributes.position.count<vertices){
      g.dispose();g=mesh.geometry=new T.BufferGeometry();
      const capacity=T.MathUtils.ceilPowerOfTwo(vertices);
      for(const [name,size] of Object.entries(components)){
        g.setAttribute(name,new T.BufferAttribute(new Float32Array(capacity*size),size).setUsage(T.DynamicDrawUsage));
      }
      // 48 authored + 48 transient, at most 441 vertices each.
      g.setIndex(new T.BufferAttribute(new Uint16Array(T.MathUtils.ceilPowerOfTwo(indices)),1).setUsage(T.DynamicDrawUsage));
      prefix=0;
    }
    let v=0,i=0,first=0,start=0;
    for(const [n,{data}] of next.entries()){
      const count=data.index!.count;
      if(n<prefix){first+=data.attributes.position.count;start+=count;}
      else{
        for(const [name,size] of Object.entries(components)){
          g.attributes[name].array.set(data.attributes[name].array,v*size);
        }
        for(let j=0;j<count;j++)g.index!.array[i+j]=v+data.index!.array[j];
      }
      v+=data.attributes.position.count;i+=count;
    }
    const upload=(attr:T.BufferAttribute,from:number,to:number)=>{
      if(from>=to)return;
      // Several marks may arrive before the next draw. Preserve pending updates.
      const start=Math.min(from*attr.itemSize,attr.updateRanges[0]?.start??Infinity);
      attr.clearUpdateRanges();
      attr.addUpdateRange(start,to*attr.itemSize-start);
      attr.needsUpdate=true;
    };
    for(const name of Object.keys(components))upload(g.attributes[name] as T.BufferAttribute,first,v);
    upload(g.index!,start,i);
    g.setDrawRange(0,indices);
    // Exclude unused capacity and evicted marks from transparency sorting.
    g.boundingBox=box;
    g.boundingSphere=box.getBoundingSphere(new T.Sphere());
  }
}
