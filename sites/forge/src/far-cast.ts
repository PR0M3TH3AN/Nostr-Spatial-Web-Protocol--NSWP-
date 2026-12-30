import type { ChrPoint } from "../../../packages/sdk/src/characters/index.js";
import type { ChrActor } from "./character-course.js";
import type { ChrBatch } from "./character-draw.js";
import { farMix, farPhase } from "./far-sheet.js";
import { bearingWeight } from "./far-layout.js";
import { FarPool } from "./far-pool.js";
import { fadeGeometry, fadeMaterial } from "./far-surface.js";

type Playback = {
  entry: ReturnType<FarPool["request"]>;
  x:number; z:number; travel:number; offset:number; phase:number;
  mix:number; align:number; wasPicture:boolean; resume:number;
};
export class FarCast extends FarPool {
  private states:Playback[]=[];
  private serial=0;
  constructor(private batch: ChrBatch, actors: ChrActor[]) {
    // The company holds 24 actors, the comparison can have more. Reserve
    // the nine bounded slots once so adding a design never resizes the atlas.
    super(batch.group,true,9,Math.max(24,actors.length));
    this.bind(batch,actors);
  }
  bind(batch:ChrBatch, actors:ChrActor[]) {
    const previous=new Map(this.states.map((s,i)=>[this.batch.bindings[i].actor,s]));
    this.batch=batch;
    batch.group.add(this.surface.mesh);
    this.surface.mesh.geometry.instanceCount=0;
    const keys=actors.map(a=>a.figureData ? a.figureData.id+JSON.stringify([a.draft.rig,a.draft.motion]) : "");
    this.retain(new Set(keys.filter(Boolean)));
    for (const skin of batch.skins) {
      if (skin.meshes[0].geometry.hasAttribute("forgeFade")) continue;
      for(const m of new Set(skin.meshes.map(mesh=>mesh.material)))fadeMaterial(m);
      const depth=skin.meshes[0].customDepthMaterial;
      if (depth) fadeMaterial(depth);
      for (const mesh of skin.meshes) fadeGeometry(mesh.geometry,mesh.geometry.attributes.chrRow.count);
    }
    this.states=actors.map((a,i)=>{
      const state=previous.get(a) ?? {
        x:NaN,z:NaN,travel:0,offset:this.serial++*.61803398875,
        mix:0,phase:0,align:0,wasPicture:false,resume:1,entry:undefined,
      };
      state.entry=keys[i] ? this.request(keys[i],{draft:a.draft}) : undefined;
      return state;
    });
    return this;
  }
  // The batch can outlive the pictures. Leave every instance fully opaque.
  detach() {
    for (const skin of this.batch.skins) for (const mesh of skin.meshes) {
      const attr=mesh.geometry.attributes.forgeFade;
      attr.array.fill(0);
      attr.needsUpdate=true;
    }
    this.dispose();
  }
  place(i:number, eye:ChrPoint, paused=false) {
    const state=this.states[i], binding=this.batch.bindings[i];
    const actor=binding.actor, p=actor.root;
    const step=Math.hypot(p.x-state.x,p.z-state.z);
    if (step<1) state.travel+=step;
    state.x=p.x;
    state.z=p.z;
    const frame=state.entry?.frame;
    state.wasPicture=state.mix===1;
    state.mix=state.align=0;
    // The trigger is momentary. Keep the rig through the layer's release,
    // including automatic pulses and holds with a delayed onset.
    if (binding.frame || actor.gesturePending || actor.input.reach || actor.input.greet ||
        actor.pose.layers.some(l=>l.b.when==="greeting" && (l.elapsed>0 || l.weight>0))) {
      state.resume=0;
      return 0;
    }
    if (!frame || !this.enabled) return 0;
    if (!paused) state.resume=Math.min(1,state.resume+1/16);
    const d=Math.hypot(p.x-eye.x,p.z-eye.z);
    const end=Math.max(30,5*Math.abs(p.y-eye.y));
    const mix=farMix(d,end)*Math.max(0,2*state.resume-1)*bearingWeight(frame,eye.x-p.x,eye.z-p.z,p.yaw);
    state.align=farMix(d,.8*end)*Math.min(1,2*state.resume);
    state.phase=farPhase(state.travel,frame.stride,state.offset);
    if (mix) this.surface.add(frame,p,p.yaw,state.phase,mix);
    return state.mix=mix;
  }
  refresh(i:number) { return this.states[i].wasPicture; }
  // Ease the last mesh tier into the same gait as the photographs before
  // the dissolve begins. Only the renderer's row changes. The walker's
  // feet, interaction pose, contact tests and clocks are never overwritten.
  fade(i:number,tier:number) {
    const skin=this.batch.bindings[i].skin;
    if (!skin) return;
    const g=skin.meshes[Math.min(2,tier)].geometry;
    const attr=g.attributes.forgeFade;
    attr.setX(g.instanceCount-1,this.states[i].mix);
    attr.needsUpdate=true;
    const state=this.states[i], walk=state.entry?.frame?.walk;
    if (!state.align || !walk) return;
    const p=this.batch.bindings[i].actor.root;
    const c=Math.cos(p.yaw), s=Math.sin(p.yaw);
    const width=walk.length/8, row=g.attributes.chrRow.getX(g.instanceCount-1)*skin.data.length/g.attributes.chrRow.count;
    const k=Math.floor(state.phase), f=state.phase-k;
    const a=k*width, b=((k+1)%8)*width;
    for (let j=0;j<width;j+=4) {
      const x=walk[a+j]*(1-f)+walk[b+j]*f;
      const y=walk[a+j+1]*(1-f)+walk[b+j+1]*f;
      const z=walk[a+j+2]*(1-f)+walk[b+j+2]*f;
      const t=(j&15)===12;
      const at=row+j, data=skin.data;
      data[at]+=state.align*(c*x+s*z+(t?p.x:0)-data[at]);
      data[at+1]+=state.align*(y+(t?p.y:0)-data[at+1]);
      data[at+2]+=state.align*(c*z-s*x+(t?p.z:0)-data[at+2]);
    }
  }
  finish() {
    this.surface.finish();
    const count=this.surface.mesh.geometry.instanceCount;
    if (count) {
      this.batch.draws++;
      this.batch.triangles+=2*count;
    }
  }
}
