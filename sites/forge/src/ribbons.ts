import * as T from "three";
import { DRY, index, type Landscape } from "./landscape.js";
import { cascade, drop } from "./voxel/basins.js";
import type { Mark } from "./voxel/studio.js";
import { weatherTile } from "./weathering.js";

// Decorative strands live above the hydrological surface. Keep both ends
// of every painted strand even at the maximum number of landscape marks.
const segmentBudget = 4096;
const limit = (v: number) => Math.max(0, Math.min(1, v));

export function ribbonStations(mark: Mark, count: number) {
  const cap = Math.min(192, Math.floor(segmentBudget / count));
  const path = mark.points;
  const distance = [0];
  for (let i = 1; i < path.length; i++) {
    const [x,z,y] = path[i-1], [u,v,w] = path[i];
    distance.push(distance[i-1] + Math.hypot(x-u,z-v,y-w));
  }
  const length = distance[distance.length-1];
  if (!length) return [];
  const steps = Math.min(cap, Math.max(4, Math.ceil(length / 220)));
  const rows: T.Vector3[] = [];
  // Arc-length spacing makes controller sampling rate independent of
  // tessellation. Skip repeated samples, including a stationary first hit.
  let j = 1;
  for (let i = 0; i <= steps; i++) {
    const d = length * (i / steps);
    while (j < path.length-1 && (distance[j] < d || distance[j] === distance[j-1])) j++;
    const [x,z,y] = path[j-1], [u,v,w] = path[j];
    const f = (d-distance[j-1]) / (distance[j]-distance[j-1]);
    const run = Math.hypot(u-x,v-z);
    const t = drop(y-w,run) ? cascade(f,0,(y-w)/Math.max(1,run)) : f;
    rows.push(new T.Vector3(x+(u-x)*f,y+(w-y)*t,z+(v-z)*f).multiplyScalar(.001));
  }
  return rows;
}

function strands(marks: Mark[], plan?: Landscape) {
  const layers = marks.filter(m => m.kind === "river" && m.falls?.layer && m.points.length > 1);
  const position: number[] = [], flow: number[] = [], form: number[] = [], indices: number[] = [];
  for (const m of layers) {
    const rows = ribbonStations(m, layers.length);
    if (!rows.length) continue;
    const { style = "braid", rate = 100, seed = 0 } = m.falls!;
    const first = m.points[0];
    // Derive the phase from the stroke, never the position in the undo stack.
    const phase = ((Math.imul(first[0],97) ^ Math.imul(first[1],313) ^ Math.imul(seed,719)) & 2047) / 2048;
    const radius = Math.min(m.radius * .001, 32);
    let length = 0, travel = 0, tx = 1, tz = 0;
    const slopes = rows.map((p,i) => {
      const a = rows[Math.max(0,i-1)], b = rows[Math.min(i+1,rows.length-1)];
      return limit((a.y-b.y) / Math.max(.001,a.distanceTo(b)));
    });
    for (let i = 0; i < rows.length; i++) {
      const p = rows[i], a = rows[Math.max(0,i-1)], b = rows[Math.min(i+1,rows.length-1)];
      const u = i/(rows.length-1);
      const run = Math.hypot(b.x-a.x,b.z-a.z);
      if (run > .00001) {
        tx = (b.x-a.x)/run;
        tz = (b.z-a.z)/run;
      }
      const steep = slopes[i];
      const impact = limit(1.7*(slopes[Math.max(0,i-2)] - steep));
      const ds = p.distanceTo(a);
      length += ds;
      // Accumulate time along the path. Speeding up at a drop stretches
      // filaments without allowing clock drift at the crest or at a bend.
      travel += ds / (1.1 + steep*3.9);
      const wave = length * 1.82 + phase*6.28;
      const split = style === "braid" ? .47*Math.sin(wave*.41) : .21*Math.sin(wave*.7);
      const scale = (.91 + .07*Math.cos(wave) + .06*Math.sin(2.7*wave) + impact*.2) *
        (.54 + .46*limit(u*7)) * (1 - .26*limit((u-.91)*11));
      const base = position.length/3;
      for (let k=0; k<=4; k++) {
        const side = (k-2)*.5;
        const offset = radius * scale * side;
        const x = p.x + tz*offset, z = p.z - tx*offset;
        const cell = index(x*1000,z*1000);
        const h = plan?.levels[cell] ?? DRY;
        const wet = h !== DRY;
        const still = wet && !plan!.flow[2*cell] && !plan!.flow[2*cell+1];
        // A coarsely sampled steep channel can jump several decimetres per
        // cell. Keep the painted arc there, settle into quieter water only.
        const level = h*.001;
        const follow = wet && !still && Math.abs(p.y-level)<.18 ? (1-steep)*.7 : 0;
        const surface = p.y + (level-p.y)*follow;
        const crown = (.019 + .033*(1-side*side) + .011*Math.sin(wave*3+side*4));
        const fade = still ? limit((p.y-level+.08)*8) : 1;
        position.push(x+tx*steep*crown,surface+crown*(1-steep*.7),z+tz*steep*crown);
        flow.push(side, travel, rate/100, phase);
        form.push(split, style === "silk" ? 0 : style === "torrent" ? 1 : .5,
          Math.max(steep,impact), fade * limit(u*10) * limit((1-u)*9));
        if (i && k<4) {
          const id = base+k;
          indices.push(id-5,id,id+1,id-5,id+1,id-4);
        }
      }
    }
  }
  const geometry = new T.BufferGeometry();
  geometry.setAttribute("position", new T.Float32BufferAttribute(position,3));
  geometry.setAttribute("lane", new T.Float32BufferAttribute(flow,4));
  geometry.setAttribute("form", new T.Float32BufferAttribute(form,4));
  geometry.setIndex(indices);
  return geometry;
}

export class Ribbons {
  private readonly mesh: T.Mesh<T.BufferGeometry,T.ShaderMaterial>;
  constructor(group:T.Group, clock:{value:number}, sunlight:T.Vector4, stream:T.Vector4, tint=new T.Color(.17,.44,.52)) {
    this.mesh = new T.Mesh(new T.BufferGeometry(),new T.ShaderMaterial({
      transparent:true, depthWrite:false, side:T.DoubleSide, forceSinglePass:true,
      uniforms:{
        clockS:clock, stream:{value:stream}, sunlight:{value:sunlight},
        waterTint:{value:tint}, grain:{value:weatherTile()},
      },
      vertexShader:`
        uniform float clockS;
        uniform vec4 stream, sunlight;
        attribute vec4 lane, form;
        varying vec4 ribbon, shape;
        varying float light;
        void main(){
          float phase = lane.w;
          float t = clockS*stream.z*lane.z;
          ribbon = vec4(lane.x,phase+.28*(lane.y-t),phase+.49*(lane.y-t*.84),phase);
          shape = form;
          light = sunlight.w<0. ? 1. : clamp((sunlight.y+.17)*3.,.12,1.);
          gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.);
        }`,
      fragmentShader:`
        uniform sampler2D grain;
        uniform vec3 waterTint;
        varying vec4 ribbon, shape;
        varying float light;
        void main(){
          float side = ribbon.x;
          float style = shape.y;
          float braid = 1.-abs(2.*style-1.);
          float race = shape.z;
          vec2 coarse = texture2D(grain,vec2(side*.38+ribbon.w,ribbon.y)).rg;
          float drift = .18*(coarse.r-.5);
          vec2 fine = texture2D(grain,vec2(side*.91+drift+ribbon.w,ribbon.z)).rg;
          float foam = smoothstep(.25,.79,.5*coarse.r+.36*fine.r+.14*fine.g);
          float border = abs(side) + .25*(coarse.r-.5) + .12*(fine.g-.5);
          float edge = 1.-smoothstep(.64,.97,border);
          float notch = abs(side-shape.x+drift);
          float fork = smoothstep(.02,.23,notch);
          float veil = mix(1.,fork,braid*.94);
          float froth = clamp(.14+.18*race+.19*style+foam*(.41+.24*style),0.,1.);
          vec3 c = mix(waterTint,vec3(.92,.98,1.),froth);
          float alpha = (.25+.47*foam+.19*style+.13*race)*edge*veil*shape.w;
          gl_FragColor = vec4(c*light, min(.97,alpha));
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    }));
    this.mesh.name = "forge-ribbons";
    this.mesh.renderOrder = .5; // after the water, before the airborne spray
    this.mesh.visible = false;
    group.add(this.mesh);
  }

  rebuild(marks:Mark[],plan:Landscape|undefined) {
    if (!this.mesh.visible && !marks.some(m=>m.falls?.layer)) return;
    const next = strands(marks,plan);
    this.mesh.geometry.dispose();
    this.mesh.geometry = next;
    this.mesh.visible = !!next.index?.count;
  }
}
