import * as T from "three";
import type { Blockout } from "./blockout.js";
import type { EditorPreview } from "./editor-preview.js";
import { viewCentre } from "./editor-eye.js";
import { original } from "./catalog.js";
import { carries } from "./light-programs.js";
import { W,H,SITES,probeAt,spacing,type Solve,type Grid,type RGB } from "./probe-grid.js";
import type { solve } from "./probe-solve.js";
declare const __lightVersion:string;

// Both calls use an explicit LOD to keep gradients defined in the partial
// cascade overlap. The final half cell is a guard band between the slabs.
export const probeUniforms = `
uniform highp sampler3D fgProbes;
uniform vec4 fgProbeOrigin;
uniform int fgProbeMode;
// Each level occupies its own slab. One extra nearest read only when
// walls are present. Never read through a floor at the cascade overlap.
vec4 fgSample(vec3 local,int level){
  vec3 size=vec3(${W}.,${H}.,${W}.);
  vec3 grid=(.5+local)*size-.5;
  vec3 receiver=grid;
  receiver.y=min(grid.y+.5,floor(grid.y)+1.);
  ivec3 dims=textureSize(fgProbes,0);
  float start=float(level)*size.z;
  if(dims.z==${W*4}){
    vec3 cell=floor(grid);
    vec3 split=texelFetch(fgProbes,ivec3(cell)+ivec3(0,0,${W*2}+${W}*level),0).rgb*255.;
    if(any(greaterThan(split,vec3(254.))))return vec4(0.);
    vec3 side=step(split-1.,fract(grid)*252.);
    receiver=mix(receiver,cell+side,greaterThan(split,vec3(.5)));
  }
  return textureLod(fgProbes,(receiver+vec3(.5,.5,.5+start))/vec3(dims),0.);
}
`;
export const probeLight = `
if(fgProbeMode>0){
  vec3 q=(roomP-fgProbeOrigin.xyz)/(fgProbeOrigin.w*vec3(${W}.,${H}.,${W}.));
  vec3 qa=abs(q);
  float edge=max(max(qa.x,qa.z),qa.y);
  float nearWeight=1.-smoothstep(.28,.41,edge);
  float inRange=1.-smoothstep(1.25,1.64,edge);
  // An air sample exactly level with flat ground is invalid. Bias the
  // receiver toward free space by half a sample in each cascade. Stop
  // at the divider of the ORIGINAL cube before filtering, so the bias
  // cannot step through a floor into another room.
  vec4 radiance=vec4(0.);
  if(nearWeight>0.)radiance+=nearWeight*fgSample(q,0);
  if(nearWeight<1.&&inRange>0.)radiance+=(1.-nearWeight)*fgSample(q*.25,1);
  float skyWeight=clamp((radiance.a-.216)*1.275,0.,1.);
  // The packed RGB is already attenuated by missing (solid) texels.
  // Shelter from sky is only applied where the ordinary roof mask is open.
  float visible=smoothstep(0.,.21,radiance.a)*inRange;
  vec3 spill=radiance.rgb*diffuseColor.rgb*openness*inRange;
  reflectedLight.indirectDiffuse*=1.-visible*daylight*(.1+.55*(1.-skyWeight));
  reflectedLight.indirectDiffuse+=spill;
  if(fgProbeMode==2){
    vec3 tint=mix(vec3(.9,.29,.05),vec3(.025,.72,.42),nearWeight);
    reflectedLight.indirectDiffuse=mix(vec3(.045),tint,visible);
    reflectedLight.directDiffuse=vec3(0.);
  }else if(fgProbeMode==3){
    reflectedLight.indirectDiffuse=spill;
    reflectedLight.directDiffuse=vec3(0.);
  }else if(fgProbeMode==4){
    reflectedLight.indirectDiffuse=vec3(0.);
  }
}
`;
const rgb=(t:T.Color,power=1):RGB=>[t.r*power,t.g*power,t.b*power];
const cell=(x:number,p:number)=>Math.round(x/p)*p;
const equal=(a:RGB,b:RGB)=>a.every((v,i)=>v===b[i]);

// State and mesh versions are checked separately. This check includes
// animated lights and temporary structural edits that keep the same recipe.
function sameScene(a:Solve,b:Solve) {
  return a.x===b.x && a.y===b.y && a.z===b.z && a.pitch===b.pitch &&
    equal(a.sun,b.sun) && equal(a.sky,b.sky) && equal(a.axis,b.axis) && equal(a.terrain,b.terrain) &&
    a.lamps.length===b.lamps.length && a.lamps.every((l,i)=>{
      const o=b.lamps[i];
      return l.x===o.x && l.y===o.y && l.z===o.z && l.range===o.range && l.cone===o.cone && equal(l.rgb,o.rgb);
    }) && a.shapes.length===b.shapes.length && a.shapes.every((s,i)=>{
      const o=b.shapes[i];
      return s.x===o.x && s.y===o.y && s.z===o.z && s.w===o.w && s.h===o.h && s.d===o.d &&
        s.c===o.c && s.s===o.s && equal(s.tint,o.tint);
    });
}

export class LightingProbes {
  /** Whether somebody looks at the probe view: only then do the walls carry it. */
  asked=false;
  readonly mode={value:0};
  readonly origin={value:new T.Vector4(0,0,0,1)};
  readonly texture={value:null as T.Data3DTexture|null};
  private dots?: T.InstancedMesh;
  private worker?:Worker;
  private failed=false;
  private revision?:object;
  private land=-1;
  private meshes=-1;
  private pending?:Solve;
  private ready?:Solve;
  private collect?:Solve;
  private cursor=0;
  private next=0;
  private drawn=0;
  private live=0;
  private workerMs=0;
  private guide="";
  private eye=new T.Vector3();
  private forward=new T.Vector3();
  private inverse=new T.Matrix4();
  private color=new T.Color();
  private transform=new T.Matrix4();
  private pause=false;

  bind(shader:T.WebGLProgramParametersWithUniforms) {
    Object.assign(shader.uniforms,{fgProbes:this.texture,fgProbeOrigin:this.origin,fgProbeMode:this.mode});
  }

  // The plain grid has no coat, contact field or indoor dimming.
  // Preserve its existing lighting exactly with the preview disabled.
  bindGrid(shader:T.WebGLProgramParametersWithUniforms) {
    // Handed over with either program (Shade.hand).
    this.bind(shader);
    if(!carries(shader,"probes"))return;
    shader.vertexShader="varying vec3 roomP;\n"+shader.vertexShader.replace(
      "#include <begin_vertex>","#include <begin_vertex>\nroomP=position;");
    shader.fragmentShader=probeUniforms+"varying vec3 roomP;\n"+shader.fragmentShader.replace(
      "#include <aomap_fragment>","float openness=1.,daylight=1.;"+probeLight+"\n#include <aomap_fragment>");
  }

  end(){
    this.mode.value=0;
    if(this.dots)this.dots.visible=false;
  }
  private release() {
    this.end();
    this.worker?.terminate();
    this.worker=undefined;
    this.texture.value?.dispose();
    this.texture.value=null;
    if(this.dots){
      this.dots.removeFromParent();
      this.dots.geometry.dispose();
      (this.dots.material as T.Material).dispose();
      this.dots.dispose();
      this.dots=undefined;
    }
    this.ready=this.collect=this.pending=undefined;
    this.revision=undefined;
    this.next=this.drawn=0;
    this.failed=false;
    this.pause=false;
  }
  private fail=()=>{
    this.release();
    this.failed=true;
  };

  private submit(input:Solve){
    try {
      if(!this.worker){
        const url=new URL("./light-worker.js",document.baseURI);
        if(typeof __lightVersion!=="undefined")url.searchParams.set("v",__lightVersion);
        const worker=this.worker=new Worker(url,{type:"module"});
        worker.onerror=worker.onmessageerror=()=>{if(this.worker===worker)this.fail();};
        worker.onmessage=({data}:MessageEvent<ReturnType<typeof solve>>)=>{
          if(worker!==this.worker || !this.pending)return;
          const result=this.pending;
          this.pending=undefined;
          if(this.pause)return;
          const depth=(result.shapes.length?4:2)*W;
          if(data?.data?.length!==4*depth*W*H || !Number.isFinite(data.workerMs))return this.fail();
          if(this.texture.value&&this.texture.value.image.depth!==depth){
            this.texture.value.dispose();
            this.texture.value=null;
          }
          const texture=this.texture.value??=new T.Data3DTexture(data.data,W,H,depth);
          texture.minFilter=texture.magFilter=T.LinearFilter;
          texture.image.data=data.data;
          texture.needsUpdate=true;
          this.live=data.live;
          this.workerMs=Math.round(data.workerMs);
          this.ready=result;
          this.origin.value.set(result.x,result.y,result.z,result.pitch);
          this.guide="";
        };
      }
      this.pending=input;
      this.worker.postMessage(input,[input.heights.buffer]);
    }catch{this.fail();}
  }

  private markers(group:T.Group,mode:string){
    const field=this.texture.value?.image.data;
    if(!field||!this.ready)return;
    if(!this.dots){
      const mesh=this.dots=new T.InstancedMesh(new T.IcosahedronGeometry(1),new T.MeshBasicMaterial({toneMapped:false}),2*SITES);
      mesh.name="forge-light-probes";
      mesh.frustumCulled=false;
      mesh.raycast=()=>{};
      group.add(mesh);
    }
    const mesh=this.dots;
    mesh.visible=true;
    if(this.guide===mode)return;
    this.guide=mode;
    mesh.count=0;
    for(let i=0;i<2*SITES;i++){
      const off=i*4,valid=field[off+3]>0;
      if(!valid&&mode!=="validity")continue;
      const {x,y,z,pitch}=probeAt(this.ready,i);
      if(mode==="validity")this.color.setHex(valid?0x67e1a9:0xff6655);
      else this.color.setRGB(.01+field[off]/120,.01+field[off+1]/120,.01+field[off+2]/120);
      const r=pitch*.065;
      mesh.setMatrixAt(mesh.count,this.transform.makeScale(r,r,r).setPosition(x,y,z));
      mesh.setColorAt(mesh.count++,this.color);
    }
    mesh.instanceMatrix.needsUpdate=true;
    if(mesh.instanceColor)mesh.instanceColor.needsUpdate=true;
  }

  private scene(b:Blockout,group:T.Group,g:Grid):Solve{
    const paint=b.state.paint??original;
    const input:Solve={...g,heights:new Float32Array(2*W*W),
      terrain:paint.finishes?.grass?.color!==undefined?rgb(this.color.setHex(paint.finishes.grass.color)):
        [paint.grass[0]/1000,paint.grass[1]/1000,paint.grass[2]/1000],
      shapes:[],lamps:[],sky:[0,0,0],sun:[0,0,0],axis:[0,1,0]};
    // All nearby dividers travel together. The worker indexes them before tracing.
    const reach=g.pitch*W*2;
    for(const {p,half,cos,sin,tint} of b.coatings.shade.contacts.sources){
      if(Math.abs(p.x-g.x)>reach+half.x+half.z || Math.abs(p.z-g.z)>reach+half.z+half.x)continue;
      input.shapes.push({x:p.x,y:p.y,z:p.z,w:half.x,h:half.y,d:half.z,c:cos,s:sin,tint:rgb(this.color.setHex(tint))});
    }
    const scale=group.scale.x;
    const lamp=(o:T.Object3D)=>{
      if(!(o instanceof T.PointLight||o instanceof T.SpotLight)||!o.visible||!o.intensity||input.lamps.length>=6)return;
      const {x,y,z}=o.position;
      input.lamps.push({x,y,z,rgb:rgb(o.color,o.intensity/(scale*scale)),range:o.distance/scale||Infinity,
        cone:o instanceof T.SpotLight?Math.cos(o.angle):undefined});
    };
    for(const o of group.children){
      if(o instanceof T.HemisphereLight)input.sky=rgb(o.color,o.intensity);
      else if(o instanceof T.DirectionalLight){
        input.sun=rgb(o.color,o.intensity);
        input.axis=o.position.clone().sub(o.target.position).normalize().toArray();
      }else if(o.name==="forge-effects"){
        for(const f of o.children)lamp(f);
      }else lamp(o);
    }
    return input;
  }

  // Resolve the height proxy from the displayed meshes in small batches.
  // The worker receives a bounded scene with no recipe or mesh transfers.
  private prepare(b:Blockout) {
    const input=this.collect!;
    const deadline=performance.now()+.45;
    for(let n=0;n<32;n++){
      const i=this.cursor;
      const {x,z}=probeAt(input,(i%W)+Math.floor(i/W)*W*H);
      const h=b.state.motion?.ground===false ? undefined : b.soil?.(x*1000,z*1000);
      input.heights[i]=(h??NaN)/1000;
      if(++this.cursor===input.heights.length){
        this.collect=undefined;
        this.submit(input);
        break;
      }
      if(performance.now()>deadline)break;
    }
  }

  render(p:EditorPreview,b:Blockout,group:T.Group,camera:T.Camera,playing:boolean,studio:boolean,focus?:{x:number;z:number},meshes=0){
    const view=p.lighting;
    this.asked=!(view==="off" || p.mode!=="game" || studio || !group.visible);
    if(!this.asked){
      if(this.revision||this.failed)this.release();
      return;
    }
    if(this.failed){p.lightReadout="Lighting worker unavailable";return;}
    if(b.state!==this.revision || b.terrainRevision!==this.land){
      // Never combine a new wall with an old solution, even when frozen.
      if(this.pending){this.worker?.terminate();this.worker=undefined;}
      this.ready=this.pending=this.collect=undefined;
      this.revision=b.state;
      this.land=b.terrainRevision;
      this.next=0;
    }
    this.pause=!!this.ready&&!playing&&p.lightFrozen&&this.drawn===p.lightStep&&!this.pending&&!this.collect;
    const now=performance.now();
    if(!this.pause&&!this.pending&&!this.collect&&(now>=this.next||p.lightStep!==this.drawn)){
      const pressure=b.water.pressure;
      const pitch=spacing(group.scale.x,pressure,playing?0:p.lightPitch);
      this.next=now+(pressure>.5?1100:450);
      const force=this.drawn!==p.lightStep || this.meshes!==meshes;
      this.drawn=p.lightStep;
      this.meshes=meshes;
      viewCentre(camera,this.eye,this.forward);
      this.inverse.copy(group.matrixWorld).invert();
      const eye=this.eye.applyMatrix4(this.inverse);
      const dir=this.forward.transformDirection(this.inverse);
      const overview=!playing&&group.scale.x<.5;
      if(overview&&focus){eye.x=focus.x;eye.z=focus.z;}
      else if(overview&&dir.y<-.02)eye.addScaledVector(dir,Math.max(0,-eye.y/dir.y));
      else eye.addScaledVector(dir,pitch*1.5);
      if(overview)eye.y=(b.soil?.(eye.x*1000,eye.z*1000)||0)/1000+pitch;
      const grid={x:cell(eye.x,pitch),y:cell(eye.y,pitch),z:cell(eye.z,pitch),pitch};
      this.collect=this.scene(b,group,grid);
      if(!force&&this.ready&&sameScene(this.collect,this.ready))this.collect=undefined;
      this.cursor=0;
    }
    if(this.collect&&!this.pause)this.prepare(b);
    if(!this.ready){
      if(this.collect||this.pending)p.lightReadout="Sampling lighting…";
      return;
    }
    const near=this.ready.pitch;
    const reading=near+" / "+near*4+" m · "+this.live+" lit / "+(2*SITES)+" · worker "+this.workerMs+" ms"+(this.pause?" · frozen":"");
    p.lightReadout=reading;
    this.mode.value=playing?1:view==="resolution"?2:view==="indirect"?3:view==="direct"?4:1;
    if(!playing&&(view==="probes"||view==="validity"))this.markers(group,view);
  }
}

export function updateProbes(p:EditorPreview,b:Blockout,group:T.Group,camera:T.Camera,playing:boolean,studio:boolean,focus?:{x:number;z:number},meshes=0){
  b.coatings.shade.probes.render(p,b,group,camera,playing,studio,focus,meshes);
}
