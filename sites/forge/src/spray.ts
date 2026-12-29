import {rippleBuild} from "./ripple-shader.js";
import * as T from "three";
import { spriteFootprint } from "./sprite-footprint.js";
import { CELL, DRY, type ChannelPage, type Landscape } from "./landscape.js";
import { ribbonStations, type FallsFrom } from "./ribbons.js";
import type { Mark } from "./voxel/studio.js";
import { weatherTile } from "./weathering.js";

type Surface = (x: number, z: number, ceiling: number) => number;
const cap = 320;
type Cascade = { start: T.Vector3; end: T.Vector3; force: number; splash: boolean; rate:number; path:readonly T.Vector3[] };

// Inspect the *resolved* channel (after pool and sea clipping). A painted
// direction or grade alone doesn't imply a fall, e.g. inside a level pond.
// Sample solid impacts at build time only, even for very wide spillways.
// Channel pages are immutable once resolved. Keep only the bounded
// sequence of steep sites, never the changing model or ground hits.
const sites=new WeakMap<Landscape,{pages:ChannelPage[]; cells:number[]}>();
function steepSites(plan:Landscape,pages:ChannelPage[]){
  const prior=sites.get(plan);
  if(prior && prior.pages.length===pages.length && pages.every((p,i)=>p===prior.pages[i]))return prior.cells;
  const cells:number[]=[];
  // Round-robin over page cores. Halos provide up to eight upstream
  // probes, but never own a second emitter on a shared edge.
  const width=pages[0]?.width??0;
  for(let cell=0;cell<width*width*pages.length && cells.length<512;cell++){
    const page=pages[cell%pages.length],{levels,grade,flow,bank,side:N}=page;
    const order=(Math.floor(cell/pages.length)*40503)%(width*width);
    const i=order%width+page.halo+(Math.floor(order/width)+page.halo)*N;
    const index=(x:number,z:number)=>{
      const u=Math.floor((x-page.minX)/CELL),v=Math.floor((z-page.minZ)/CELL);
      return u<0||v<0||u>=N||v>=N?-1:u+v*N;
    };
    if (grade[i] < 72 || bank[i] > 168 || levels[i] === DRY) continue;
    const dx = flow[2*i] * CELL / 100, dz = flow[2*i+1] * CELL / 100;
    const x = (i % N + .5) * CELL+page.minX, z = (Math.floor(i/N) + .5) * CELL+page.minZ;
    const j = index(x+dx,z+dz);
    if (j < 0 || levels[j] === DRY || levels[i] - levels[j] < 80) continue;
    cells.push(i*pages.length+cell%pages.length);
  }
  sites.set(plan,{pages,cells});
  return cells;
}

function sources(plan: Landscape, surface: Surface, budget:number) {
  const falls:Cascade[]=[];
  if(budget<=0)return falls;
  const pages=[...plan.channels.values()].filter(p=>p.reach);
  const candidates=steepSites(plan,pages);
  for(let n=0;n<Math.min(candidates.length,budget);n++){
    const cell=candidates[n];
    const page=pages[cell%pages.length],{levels,flow,bank,side:N}=page;
    const i=Math.floor(cell/pages.length);
    const index=(x:number,z:number)=>{
      const u=Math.floor((x-page.minX)/CELL),v=Math.floor((z-page.minZ)/CELL);
      return u<0||v<0||u>=N||v>=N?-1:u+v*N;
    };
    const dx = flow[2*i] * CELL / 100, dz = flow[2*i+1] * CELL / 100;
    const x = (i % N + .5) * CELL+page.minX, z = (Math.floor(i/N) + .5) * CELL+page.minZ;
    const j = index(x+dx,z+dz);
    const ahead = plan.level(x+2*dx,z+2*dz);
    // A solid face or ledge intercepts the moving sheet before it
    // reaches still water. Exclude high ceilings and submerged beds.
    const hit = surface(x+dx,z+dz,levels[i]+100);
    const rock = Number.isFinite(hit) && hit <= levels[i]+100 && hit >= levels[j]-35;
    const base = rock ? Math.min(hit,levels[i]) : levels[j];
    const splash = rock || (ahead !== DRY && Math.abs(levels[j]-ahead) < 80);
    // Long, uninterrupted runs need occasional flying drops between impacts.
    if (!splash && (i % N + Math.floor(i/N)*3) % 5 !== 0) continue;
    let top = levels[i], steps = 0;
    for (let k=1; k<=8; k++) {
      const b = index(x-k*dx,z-k*dz);
      if (b < 0 || levels[b]-top < 40 || bank[b] > 186 ||
          flow[2*b]*dx + flow[2*b+1]*dz < CELL*45) break;
      top = levels[b];
      steps = k;
    }
    const drop = top-base;
    if (drop < (rock ? 170 : 425)) continue;
    const start = new T.Vector3(x-steps*dx,top,z-steps*dz).multiplyScalar(.001);
    const end = new T.Vector3(x+dx,base,z+dz).multiplyScalar(.001);
    const force = Math.min(1,drop/2800 + (rock ? .18 : 0));
    const owner = page.rivers[(page.reach?.[i] ?? 0)-1];
    falls.push({start,end,force,splash,rate:(owner?.falls?.rate??100)/100,path:[new T.Vector3(x,levels[i],z).multiplyScalar(.001)]});
  }
  return falls.sort((a,b) => Number(b.splash)-Number(a.splash) || b.force-a.force);
}

// A strand has no excavated bed or water-plan cells. Trace its own curve
// downhill, sampling ledges and level water, with a share of the same 512
// probes as the main rivers. Prefer landings over in-flight drops.
function strandSources(plan:Landscape|undefined, surface:Surface, marks:Mark[], paths?:ReadonlyMap<Mark,T.Vector3[]>) {
  const layers = marks.filter(m => m.kind==="river" && m.falls?.layer && m.points.length>1);
  const lanes: Cascade[] = [];
  let probes=0;
  const allotment=Math.max(1,Math.floor(160/layers.length));
  for(const m of layers) {
    if(probes>=160)break;
    const rows=paths?.get(m) ?? ribbonStations(m,layers.length);
    let used=0;
    // Inspect downstream first, so the foot is always sampled.
    for(let i=rows.length-1;i>0 && probes<160 && used<allotment;i--){
      const p=rows[i], prev=rows[i-1], next=rows[i+1];
      if(prev.y-p.y<.29*prev.distanceTo(p))continue;
      const landing=!next || p.y-next.y<.29*p.distanceTo(next);
      if(!landing && i%3!==0)continue;
      // Keep trajectories short enough to follow bends.
      let top=prev;
      for(let k=i-2;k>=0;k--){
        const b=rows[k];
        if(b.y-top.y<.25*b.distanceTo(top) || b.distanceTo(p)>3.5)break;
        top=b;
      }
      if(top.y-p.y<.17)continue;
      const x=p.x*1000,z=p.z*1000;
      const level=(plan?.level(x,z)??DRY)*.001;
      if(level>prev.y+.08)continue;
      const hit=surface(x,z,(prev.y+.12)*1000)*.001;
      probes++;
      used++;
      const rock=Number.isFinite(hit) && hit>=Math.max(level,p.y-.06) && hit<=prev.y+.12;
      const base=Math.max(p.y,level,rock ? hit : -Infinity);
      const drop=top.y-base;
      if(drop<(rock ? .17 : .425))continue;
      const splash=(rock && hit>p.y+.02) || (landing && (rock || level>=p.y-.15 || hit>=p.y-.2));
      if(!splash && !landing && i%6!==0)continue;
      const end=new T.Vector3(p.x,base,p.z);
      lanes.push({start:top,end,splash,force:Math.min(1,drop/2.8),rate:(m.falls!.rate??100)/100,path:rows});
    }
  }
  return {lanes,probes};
}

// Four independent alpha stamps packed into a single mipmapped texel.
// Draw a broken ribbon for moving water and a fan of beads for impacts.
// The local +Y axis follows particle motion, even on the way back down.
let sheet: T.DataTexture | undefined;
function sprayStamps() {
  if (sheet) return sheet;
  const size=64, pixels=new Uint8Array(size*size*4);
  for(let variant=0; variant<4; variant++){
    const fan=variant>=2;
    function dab(cx:number,cy:number,rx:number,ry:number,opacity:number){
      for(let y=Math.max(0,Math.floor(cy-ry));y<=Math.min(size-1,cy+ry);y++)
        for(let x=Math.max(0,Math.floor(cx-rx));x<=Math.min(size-1,cx+rx);x++){
          const d=((x-cx)/rx)**2+((y-cy)/ry)**2;
          const i=(x+y*size)*4+variant;
          pixels[i]=Math.max(pixels[i],Math.round(255*opacity*Math.max(0,1-d)**.65));
        }
    }
    dab(32,30,24,26,.17);
    const sign=variant%2 ? -1 : 1;
    for(let i=0;i<=24;i++){
      const t=i/24, y=9+40*t, bend=sign*3*Math.sin(6*t);
      dab(32+bend,y,(fan?8:10)*(1-.65*t),5,.93);
      if(i<20){
        dab(32+sign*(6+19*t*t),y-3,4-3*t,3,.83);
        dab(32-sign*(4+(fan?22:12)*t),y+2,5-4*t,4,.72);
      }
    }
    for(let i=0;i<14;i++){
      const a=i*2.4+variant, r=17+(7*i)%10;
      dab(32+r*Math.cos(a),32+r*Math.sin(a),1.3+i%3,2+i%4,.95);
    }
  }
  sheet=new T.DataTexture(pixels,size,size);
  sheet.generateMipmaps=true;
  sheet.minFilter=T.LinearMipmapLinearFilter;
  sheet.magFilter=T.LinearFilter;
  sheet.needsUpdate=true;
  return sheet;
}

// One instanced draw for all falls. Particle trajectories stay in recipe
// space. Only the final quad faces the eye, including at tabletop scale.
export class Spray {
  private readonly geometry = new T.InstancedBufferGeometry();
  private readonly origin = new T.InstancedBufferAttribute(new Float32Array(3*cap),3);
  private readonly travel = new T.InstancedBufferAttribute(new Float32Array(3*cap),3);
  private readonly settings = new T.InstancedBufferAttribute(new Float32Array(4*cap),4);
  /** How fast each drop's own river runs. */
  private readonly pace = new T.InstancedBufferAttribute(new Float32Array(cap),1);
  /** The paths the drops belong to, and how many drops each has. */
  private lanes:{path:readonly T.Vector3[]; count:number}[] = [];
  private readonly from:FallsFrom;
  private readonly mesh: T.Mesh;
  private readonly load = {value:0};
  set pressure(p:number){this.load.value=T.MathUtils.clamp(p,0,1);}
  constructor(group: T.Group, clock: {value:number}, _sunlight?: T.Vector4, stream = new T.Vector4(0,0,1,0), ambient = new T.Color(1,1,1), from?:FallsFrom) {
    const plain = new T.Color();
    this.from = from ?? (()=>({tint:plain,current:stream}));
    const g = this.geometry;
    spriteFootprint(g);
    g.setAttribute("origin",this.origin);
    g.setAttribute("travel",this.travel);
    g.setAttribute("settings",this.settings);
    g.setAttribute("pace",this.pace);
    g.instanceCount = 0;
    this.mesh = new T.Mesh(g,new T.ShaderMaterial({
      transparent:true, depthWrite:false,
      uniforms:{ pressure:this.load, clockS:clock, stamps:{value:sprayStamps()}, ambientTint:{value:ambient}, grain:{value:weatherTile()} },
      vertexShader:`
        uniform float clockS, pressure;
        uniform vec3 ambientTint;
        attribute float pace;
        attribute vec3 origin, travel;
        attribute vec4 settings;
        varying vec2 local, billow;
        varying vec3 tint;
        varying float alpha, mist;
        varying vec4 stamp;
        void main() {
          float t = fract(clockS*pace*settings.x + settings.y);
          float impact = step(-.1,travel.y);
          vec2 pick = settings.y < .5 ? vec2(1.,0.) : vec2(0.,1.);
          stamp = vec4(pick*(1.-impact),pick*impact);
          float arc = settings.z;
          mist = float(arc < 0.);
          arc = max(0.,arc);
          vec3 p = origin + travel*t;
          p.y += 4.*arc*t*(1.-t);
          vec4 eye = modelViewMatrix*vec4(p,1.);
          // The entire billboard has one depth. Clip a fully faded drop
          // before stretching it, so distant spray costs no fragment work.
          if(-eye.z>=34. || -eye.z<=.04){
            gl_Position=vec4(0.,0.,2.,1.);
            return;
          }
          // Keep nearby trajectories intact. Thin distant droplets by
          // stable instance rank and ease them out before clipping.
          float trim = pressure*smoothstep(5.,20.,-eye.z)*mix(.45,.24,mist);
          float rank = fract(float(gl_InstanceID)*.618034);
          float keep = 1.-smoothstep(1.-trim,1.09-trim,rank);
          alpha = mix(.78,.32,mist)*smoothstep(.0,.15,t)*(1.-smoothstep(.58,1.,t));
          alpha *= smoothstep(.04,.36,-eye.z)*(1.-smoothstep(18.,34.,-eye.z))*keep*(1.+.55*trim);
          if(alpha<.001){gl_Position=vec4(0.,0.,2.,1.);return;}
          vec3 tangent = travel + vec3(0.,4.*arc*(1.-2.*t),0.);
          float scale = length(modelViewMatrix[0].xyz);
          vec2 motion = (mat3(modelViewMatrix)*tangent).xy;
          float speed = length(motion);
          vec2 axis = speed > .00001 ? motion/speed : vec2(0.,1.);
          float size = min(settings.w*scale*mix(1.,.55+t,mist),max(0.,-eye.z)*.28);
          float stretch = min(4.,speed*settings.x*.55/max(.0001,scale))*(1.-mist);
          eye.xy += size*(vec2(axis.y,-axis.x)*position.x + axis*position.y*(1.+stretch));
          local = position.xy*2.;
          billow = local*.33 + vec2(settings.y,t*.32);
          tint = vec3(.83,.95,1.)*ambientTint;
          gl_Position = projectionMatrix*eye;
        }`,
      fragmentShader:`
        uniform sampler2D grain, stamps;
        varying vec2 local, billow;
        varying vec3 tint;
        varying float alpha, mist;
        varying vec4 stamp;
        void main() {
          float mask;
          if(mist>.5) {
            mask=(1.-smoothstep(.07,1.,dot(local,local)))*smoothstep(.08,.77,texture2D(grain,billow).r);
          } else {
            mask=dot(texture2D(stamps,local*.5+.5),stamp);
          }
          gl_FragColor = vec4(tint,mask*alpha);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    }));
    this.mesh.name = "forge-spray";
    this.mesh.visible = false;
    this.mesh.renderOrder = 1;
    group.add(this.mesh);
  }
  private landings:Cascade[]=[];
  get impacts(){return this.mesh.visible?this.landings:[];}
  hide(){this.mesh.visible=false;}
  rebuild(plan: Landscape | undefined, surface: Surface, marks:Mark[]=[], paths?:ReadonlyMap<Mark,T.Vector3[]>) {
    const g = this.geometry;
    this.mesh.visible = false;
    g.instanceCount = 0;
    this.lanes = [];
    const {lanes,probes}=strandSources(plan,surface,marks,paths);
    const falls = plan?.wet ? lanes.concat(sources(plan,surface,512-probes)) : lanes;
    if(rippleBuild)this.landings=falls.filter(f=>f.splash);
    if (!falls.length) return;
    const bounds = new T.Box3();
    let seed = 3524;
    const random = () => ((seed = (Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
    const perLane = Math.max(1,Math.floor(cap/Math.min(falls.length,cap)));
    for (const {start,end,force,splash,rate,path} of falls) {
      if (g.instanceCount >= cap) break;
      const phase = perLane < 4 ? Math.floor(random()*15) : 0;
      bounds.expandByPoint(start).expandByPoint(end);
      const drop = start.y-end.y, dx = end.x-start.x, dz = end.z-start.z;
      const drift = Math.min(.24,.6/Math.max(.01,Math.hypot(dx,dz)));
      const count = Math.min(perLane,Math.ceil((splash ? 32 : 8)*(.35+force)));
      this.lanes.push({path,count});
      for (let n=0; n<count; n++) {
        const id = g.instanceCount++, jitter = () => random()-.5;
        const x = jitter()*.28, z = jitter()*.28;
        if (!splash || (n+phase)%3===0) {
          this.origin.setXYZ(id,start.x+x,start.y+.05,start.z+z);
          this.travel.setXYZ(id,dx+x*.5,-drop,dz+z*.5);
          // Accelerate away from the lip and through the landing.
          this.settings.setXYZW(id,rate*(.85+.3*random())/Math.sqrt(.2*drop),random(),drop*(.13+.11*random()),.039+.048*random());
        } else {
          this.origin.setXYZ(id,end.x+x,end.y+.04,end.z+z);
          if (drop>1.15 && (n+phase)%5===1) {
            this.travel.setXYZ(id,jitter()*1.4+dx*drift,.26+random()*.68,jitter()*1.4+dz*drift);
            this.settings.setXYZW(id,rate*(.52+.35*random()),random(),-1,.68+force*.76);
          } else {
            const height = .06+force*(.08+.46*random());
            this.travel.setXYZ(id,jitter()*(.38+force),-.05,jitter()*(.38+force));
            this.settings.setXYZW(id,rate/Math.sqrt(.816*height),random(),height,.064+.082*random());
          }
        }
      }
    }
    for (const a of [this.origin,this.travel,this.settings]) a.needsUpdate = true;
    g.boundingSphere = bounds.getBoundingSphere(new T.Sphere());
    g.boundingSphere.radius += 3; // lateral scatter, mist travel and billboard extent
    this.mesh.visible = true;
    this.dress();
  }
  /** Gives each drop the speed of its own river. Nothing is built again. */
  dress() {
    let i = 0, changed = false;
    for (const {path,count} of this.lanes) {
      const speed = Math.fround(this.from(path).current.z);
      if (this.pace.array[i] !== speed) changed = true;
      this.pace.array.fill(speed,i,i+count);
      i += count;
    }
    if (changed) this.pace.needsUpdate = true;
  }
}
