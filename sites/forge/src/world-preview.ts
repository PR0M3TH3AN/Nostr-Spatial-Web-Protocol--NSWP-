import {skyFor} from "./open-sky.js";
// A low-resolution oblique illustration of a saved recipe. No session camera,
// moving objects, editor overlays, new WebGL context or image in the event.
import { isLow, tallness } from "./flora.js";
import { conifer } from "./landscape-biomes.js";
import { isSlot } from "./tree-slots.js";
import { resolveSky } from "./solar.js";
import { original, waters } from "./catalog.js";
import { pavements } from "./road-data.js";
import { groundColor, hasLayers } from "./terrain-rules.js";
import { adjustedStudio, fieldReader } from "./voxel/field.js";
import { isStrip, knots, rail, worldPoint, type Point } from "./voxel/sketch.js";
import { roofHeight, studio } from "./voxel/studio.js";
import type { Recipe } from "./voxel/recipe.js";

import type { Part } from "./studio-model.js";

export const previewTint: Record<Part["finish"], number> = {
  Brass: 0xb4884e, Enamel: 0x32675d, Amber: 0xf4b15d, Iron: 0x32363a, Porcelain: 0xefe8d4,
  Oak: 0x8b673e, Walnut: 0x563628, Plaster: 0xd6cabb, Steel: 0x79848b, Concrete: 0x898784,
  Rust: 0x9a5132, Cloth: 0x73847b, Brick: 0x9b5943, "Painted steel": 0x52605d,
  "Old brass": 0x694420, Glass: 0xb5cacc, Embers: 0xcd521d, Linen: 0xc8bca5,
};

const size = 192, n = 96;
const clamp = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v));
function noise(x:number,z:number,seed:number){
  const v = Math.imul(x,73856093)^Math.imul(z,19349663)^seed;
  return (Math.imul(v^(v>>>16),0x7feb352d)>>>0)/4294967296;
}
const hex = (rgb: number) => "#" + rgb.toString(16).padStart(6, "0");
function shade(rgb: number, light: number) {
  const channel = (shift: number) => clamp(Math.round(((rgb >> shift) & 255) * light), 0, 255);
  return hex(channel(16) * 65536 + channel(8) * 256 + channel(0));
}
const srgb = (v: number[]) => v.reduce((a, c) => a * 256 + Math.round(255 * Math.sqrt(c / 1000)), 0);

// Frame authored features rather than shrinking a small village to a speck
// in the centre of a large empty map. Keep the same north-up orientation.
export function previewFrame(r: Recipe) {
  const [west,,north,east,,south] = r.boundsMm;
  let left = east, right = west, back = south, front = north;
  const include = (x: number, z: number, pad = 0) => {
    left = Math.min(left, x - pad);
    right = Math.max(right, x + pad);
    back = Math.min(back, z - pad);
    front = Math.max(front, z + pad);
  };
  const s = r.studio;
  for (const e of r.edits) for (const [x,,z] of e.pointsMm) include(x,z,e.radiusMm);
  for (const m of s?.marks ?? []) for (const [x,z] of m.points) include(x,z,m.radius);
  for (const b of s?.blocks ?? [])
    for (const x of [b.x,b.x+b.w]) for (const z of [b.z,b.z+b.d]) include(...worldPoint(b,[x,z]));
  for (const p of s?.plants ?? []) include(p.x,p.z,1000);
  for (const p of s?.lights ?? []) include(p.x,p.z);
  for (const p of s?.effects ?? []) include(p.x,p.z);
  for (const a of s?.models ?? []) for (const p of a.poses) include(p.x,p.z);
  const span = right < left ? east-west : Math.min(east-west,Math.max(16000,1.19*(right-left),1.25*(front-back)));
  return {span, x:clamp((left+right-span)/2,west,east-span), z:clamp((back+front-span)/2,north,south-span)};
}

export function worldPreview(r: Recipe) {
  const s = adjustedStudio(r);
  const paint = s?.paint ?? original;
  const frame = previewFrame(r);
  const map = new OffscreenCanvas(n,n);
  const layer = map.getContext("2d", {willReadFrequently:true})!;
  const units = n/frame.span;
  const col = (x:number) => (x-frame.x)*units;
  const row = (z:number) => (z-frame.z)*units;
  const colors = {
    grass:paint.finishes?.grass?.tint ?? srgb(paint.grass),
    rock:paint.finishes?.rock?.tint ?? srgb(paint.rock),
    soil:paint.finishes?.soil?.tint ?? srgb(paint.soil ?? [343,183,98]),
    sand:paint.finishes?.sand?.tint ?? 0xdeb972, mineral:0x8e9398
  };
  const water = paint.finishes?.water?.tint ?? waters[paint.water ?? "Lagoon"][0];
  // Paint small, independent masks, so clearing trees cannot remove a
  // river, and painting a road over grass cannot erase the underlying sea.
  const mask = (kind:"ground"|"forest"|"water"|"road") => {
    layer.clearRect(0,0,n,n);
    layer.lineCap = layer.lineJoin = "round";
    for (const m of s?.marks ?? []) {
      const k = m.kind;
      if (k === "region") continue;
      const group = k==="road" || k==="unroad" ? "road" :
        k==="forest" || k==="clear" ? "forest" :
        k==="pond" || k==="river" || k==="drain" ? "water" : "ground";
      if (kind !== group || k==="grow" || k==="shrink") continue;
      layer.globalCompositeOperation = ["clear","unroad","restore","drain"].includes(k) ? "destination-out" : "source-over";
      layer.strokeStyle = hex(k==="road" ? pavements[m.road!.surface] : k in colors ? colors[k as keyof typeof colors] : 0xffffff);
      layer.lineWidth = Math.max(1.6,m.radius*2*units);
      layer.beginPath();
      for (let i=0;i<m.points.length;i++) {
        const [x,z] = m.points[i];
        if (!i || m.facing) layer.moveTo(col(x),row(z));
        layer.lineTo(col(x)+.01,row(z));
      }
      layer.stroke();
    }
    return layer.getImageData(0,0,n,n).data;
  };
  const ground = mask("ground"), forest = mask("forest"), rivers = mask("water"), roads = mask("road");
  // Use the full recipe for heights, even where streaming has evicted a
  // chunk. The map has a fixed sample count for both 64 m and 320 m worlds.
  const top = fieldReader(r).top;
  const sea = s?.sea ?? -Infinity;
  const heights = new Float32Array(n*n);
  const wet = new Uint8Array(n*n);
  for (let j=0;j<n;j++) for (let i=0;i<n;i++) {
    const a = i+j*n, h = top(Math.round(frame.x+(i+.5)/units),Math.round(frame.z+(j+.5)/units));
    wet[a] = Number(h < sea || rivers[4*a+3] > 90);
    heights[a] = Number.isFinite(h) ? Math.max(h,sea) : r.boundsMm[1];
  }
  const canvas = new OffscreenCanvas(size,size);
  const g = canvas.getContext("2d")!;
  const lit=skyFor(s??studio());
  const day = lit.atmosphere ? resolveSky(lit,lit.climate?.channel ? undefined : lit.climate) : undefined;
  // Match the atmosphere while keeping silhouettes legible in small night cards.
  const light = day ? clamp(.4+.42*Math.sqrt(day.fillPower+day.sunPower),.45,1.1) : 1;
  const sky = g.createLinearGradient(0,0,0,size);
  sky.addColorStop(0,hex(day?.zenith.getHex() ?? s?.sky ?? 0x91b6cb));
  sky.addColorStop(.34,day ? hex(day.horizon.getHex()) : "#d6e3e6");
  sky.addColorStop(1,"#263342");
  g.fillStyle = sky;
  g.fillRect(0,0,size,size);
  const width = 1.97, depth = 1.46;
  const scale = Math.min(.007,145/frame.span);
  // Fit the actual relief, including peaks near the back edge. A tall
  // feature must not vanish above the image in an otherwise empty save.
  const base = r.terrain.baseMm;
  let lift=-Infinity;
  for(let i=0;i<heights.length;i++) lift=Math.max(lift,(heights[i]-base)*scale-Math.floor(i/n)*depth);
  const offset=clamp(lift-12,0,14);
  const project = (i:number,j:number,h:number):Point => [
    96+(i-48)*(width-.22+j*.004),
    33+offset+depth*j-(h-base)*scale
  ];
  function polygon(path:Point[],color:string) {
    g.beginPath();
    for(const p of path) g.lineTo(...p);
    g.closePath();
    g.fillStyle=color;
    g.fill();
  }
  const objects: (()=>void)[][] = Array.from({length:n},()=>[]);
  function tree(i:number,j:number,pine:boolean, factor:number) {
    if(i<0||j<0||i>=n||j>=n)return;
    const a = Math.floor(j)*n+Math.floor(i);
    if(wet[a] || roads[a*4+3]>80)return;
    objects[Math.floor(j)].push(()=>{
      const [u,v]=project(i,j,heights[a]);
      const h=clamp(scale*(pine?5600:4200)*factor,3,37), w=h*(pine?.22:.43);
      g.fillStyle="#13242150";
      g.beginPath();g.ellipse(u+w*.5,v,w*1.6,w*.43,0,0,Math.PI*2);g.fill();
      g.fillStyle="#493429";g.fillRect(u-h*.04,v-h*.48,Math.max(1,h*.08),h*.48);
      if(pine){
        for(const d of [.16,.38]) {
          const tip=v-h*(.78+d*.55),base=v-h*d;
          polygon([[u,tip],[u-w,base],[u+w,base]],shade(0x214e42,light));
          polygon([[u,tip],[u-w,base],[u,base-h*.07]],shade(0x467757,light));
        }
      } else {
        g.fillStyle=shade(0x406339,light);
        g.beginPath();g.arc(u,v-.64*h,w,0,2*Math.PI);g.fill();
        g.fillStyle=shade(0x88a94e,light);
        g.beginPath();g.arc(u-w*.27,v-.75*h,w*.72,0,2*Math.PI);g.fill();
      }
    });
  }
  for(const p of s?.plants ?? []) if(!isLow(p.kind))
    tree(col(p.x),row(p.z),conifer(p.kind,s?.paint?.garden),tallness(p.kind)*(isSlot(p.kind)?(s?.paint?.garden?.[p.kind]?.height??100)/100:1)*(p.scale??100)/100);
  for(let j=1;j<n;j+=3)for(let i=1;i<n;i+=3) {
    if(forest[4*(j*n+i)+3]<90)continue;
    const t=noise(i,j,r.seed);
    tree(i+noise(i,j,r.seed+100)*2.5-1,j+noise(j,i,r.seed)*2.5-1,t>.37,.52+.5*t);
  }
  for (const b of s?.blocks ?? []) {
    const {x,z,w,d,y,h}=b;
    const strip=b.sketch && isStrip(b);
    const ring:Point[]=b.sketch ? (strip ? rail(b) : knots(b)) : [[x,z],[x+w,z],[x+w,z+d],[x,z+d]];
    const plan=ring.map(p=>worldPoint(b,p));
    const front=Math.max(...plan.map(([,z])=>row(z)));
    objects[clamp(Math.floor(front),0,n-1)].push(()=>{
      const at=(h:number)=>plan.map(([x,z])=>project(col(x),row(z),h));
      const tint=b.tint ?? paint[b.finish];
      const floor=at(y-(b.base??0)), top=at(y+h);
      if(strip){
        g.lineJoin="round";
        g.strokeStyle=shade(tint,light);
        g.lineWidth=Math.max(1.4,(b.sketch!.width ?? b.thickness)*width*units);
        g.beginPath();for(const p of top)g.lineTo(...p);g.stroke();
        return;
      }
      for(let k=0;k<top.length;k++){
        const l=(k+1)%top.length;
        polygon([floor[k],floor[l],top[l],top[k]],shade(tint,(k%2?.52:.76)*light));
      }
      if(b.type==="room" && !b.sketch && !b.frame) {
        const [left,foot]=floor[3], right=floor[2][0], center=(left+right)/2;
        const bottom=project(col(x),row(z+d),y)[1];
        const height=bottom-top[3][1], width=right-left;
        const door=width*.19;
        if(height>3 && width>5){
          if(!b.door||b.door==="+Z") {
            g.fillStyle=shade(0x433026,light);
            g.fillRect(center-door/2,bottom-height*.68,door,height*.68);
            g.fillStyle="#27222b";
            g.fillRect(center-door/2,bottom-height*.68,door,1);
          }
          if(b.windows) {
            for (const dx of [-.31,.31]){
              const u=center+dx*width, v=bottom-height*.64;
              g.fillStyle=light<.9?"#ffbe66":"#2e454e";
              g.fillRect(u-door*.4,v,door*.8,height*.32);
              g.fillStyle="#ffffff64";
              g.fillRect(u-.5,v,1,height*.32);
            }
          }
          g.fillStyle="#151a2855";
          g.fillRect(left,top[3][1],width,1.4);
          g.fillRect(left,foot-1,width,1);
        }
      }
      polygon(top,shade(tint,light));
      if(b.roof){
        const ridge=at(y+h+roofHeight(b));
        const mid=ridge.reduce(([u,v],p)=>[u+p[0]/ridge.length,v+p[1]/ridge.length],[0,0]);
        for(let k=0;k<top.length;k++){
          const l=(k+1)%top.length;
          polygon([top[k],top[l],mid],shade(paint.orange,(k%2?.7:1.06)*light));
        }
      }
    });
  }
  for(const asset of s?.models ?? [])for(const p of asset.poses){
    const j=row(p.z);
    objects[clamp(Math.floor(j),0,n-1)].push(()=>{
      for(const part of asset.model.parts) {
        const q=p.scale/100;
        const [x,y]=project(col(p.x+part.x*q),j,p.y+(p.liftMm??0)+part.y*q);
        g.fillStyle=shade(previewTint[part.finish],light);
        const w=Math.max(1.5,part.width*q*units*width), h=Math.max(1.5,part.height*q*scale);
        g.fillRect(x-w*.5,y-h*.5,w,h);
      }
    });
  }
  for(const p of [...(s?.lights??[]),...(s?.effects??[]).filter(e=>e.kind==="Lamp"||e.burst==="Fire"&&e.kind==="Emitter")]){
    const i=col(p.x), j=row(p.z);
    objects[clamp(Math.floor(j),0,n-1)].push(()=>{
      const [x,y]=project(i,j,p.y);
      const glow=g.createRadialGradient(x,y,0,x,y,9);
      glow.addColorStop(0,"#fff5ce");glow.addColorStop(.28,"#ffa94da0");glow.addColorStop(1,"#f9792500");
      g.fillStyle=glow;g.fillRect(x-9,y-9,18,18);
    });
  }
  const rgb=(data:Uint8ClampedArray,k:number)=>data[k]*65536+data[k+1]*256+data[k+2];
  for(let j=0;j<n;j++){
    for(let i=0;i<n;i++){
      const a=i+j*n, k=4*a, h=heights[a];
      const [x,y]=project(i,j,h);
      const dx=(heights[a+Number(i<n-1)]-heights[a-Number(i>0)])*units/2;
      const dz=(heights[a+(j<n-1?n:0)]-heights[a-(j>0?n:0)])*units/2;
      const slope=Math.sqrt(dx*dx+dz*dz);
      const normal=(.92+.64*dx+.37*dz)/Math.sqrt(1+slope*slope);
      const color=roads[k+3]>80 ? rgb(roads,k) : wet[a] ? water : ground[k+3]>80 ? rgb(ground,k)
        : hasLayers(paint) && s?.surface==="natural" ? groundColor(paint,Math.atan(slope)*180/Math.PI,h)
        : h>(paint.geology?.snow??25000) ? 0xe6eef0 : slope>.6 ? colors.rock
        : s?.surface==="gray"||s?.surface==="orange" ? paint[s.surface] : colors.grass;
      const drop=Math.max(0,h-heights[j<n-1?a+n:a])*scale;
      g.fillStyle=shade(color,light*(.59+clamp(normal,0,1.2)*.5+(noise(i,j,r.seed)-.5)*.08));
      g.fillRect(Math.floor(x),Math.floor(y),3,Math.ceil(drop)+3);
    }
    for(const draw of objects[j])draw();
  }
  return canvas;
}
