import * as T from "three";
import { closeKinds, groundSide } from "./ground-kinds.js";

export type GroundMode="off"|"bumps"|"depth";

// The same on every device, and it doesn't fade when a picture is late (Decision 525).
export const groundGain=(out:T.Vector2,mode:GroundMode)=>out.set(+(mode!=="off"),+(mode==="depth"));

// Natural ground and the worn grid belong to one builder. They share the
// worker and upload, including across a change of surface.
export class GroundDetail {
  mode:GroundMode="depth";
  readonly uniforms={
    groundSheet:{value:null as T.DataArrayTexture|null},
    groundGain:{value:new T.Vector2()},
  };
  private job?:Worker;
  private staged?:T.DataArrayTexture;
  private arrived?:number;
  private layer=0;
  private frame=-1;
  private refs=0;
  failed=false;
  get ready(){return this.layer===closeKinds.length;}
  get settled(){return this.ready && this.arrived===undefined;}
  retain(){this.refs++;}
  release(){
    if(--this.refs>0)return;
    this.job?.terminate();
    this.job=undefined;
    this.uniforms.groundSheet.value?.dispose();
    this.staged?.dispose();
    this.staged=undefined;
    this.arrived=undefined;
    this.uniforms.groundSheet.value=null;
    this.layer=0;
    this.frame=-1;
    this.uniforms.groundGain.value.set(0,0);
  }
  private start(){
    const fail=()=>{
      this.job?.terminate();
      this.job=undefined;
      this.failed=true;
    };
    try{
      const job=this.job=new Worker(new URL("./material-worker.js",document.baseURI),{type:"module"});
      job.onerror=e=>{e.preventDefault();if(job===this.job)fail();};
      job.onmessageerror=()=>{if(job===this.job)fail();};
      job.onmessage=({data}:MessageEvent<Uint8Array<ArrayBuffer>>)=>{
        if(job!==this.job)return;
        if(!(data instanceof Uint8Array)||data.length!==groundSide**2*4*closeKinds.length)return fail();
        job.terminate();
        this.job=undefined;
        const tex=this.staged=new T.DataArrayTexture(data,groundSide,groundSide,closeKinds.length);
        tex.wrapS=tex.wrapT=T.RepeatWrapping;
        tex.magFilter=T.LinearFilter;
        tex.minFilter=T.LinearMipmapLinearFilter;
        tex.generateMipmaps=true;
      };
      job.postMessage("close-ground");
    }catch{fail();}
  }
  draw(renderer:T.WebGLRenderer){
    const target=renderer.getRenderTarget() as {isXRRenderTarget?:boolean}|null;
    if(target && !target.isXRRenderTarget)return;
    const frame=renderer.info.render.frame;
    if(frame===this.frame)return;
    this.frame=frame;
    const gain=this.uniforms.groundGain.value;
    groundGain(gain,this.mode);
    if(!gain.x)return;
    if(this.ready){
      if(this.arrived!==undefined){
        const t=T.MathUtils.smoothstep(performance.now()-this.arrived,0,320);
        gain.multiplyScalar(t);
        if(t===1)this.arrived=undefined;
      }
      return;
    }
    gain.set(0,0);
    if(this.staged){
      // Keep an incomplete array out of live draws. Three allocates the
      // full mip chain up front, then takes one slice per picture.
      const tex=this.staged;
      tex.addLayerUpdate(this.layer++);
      tex.needsUpdate=true;
      renderer.initTexture(tex);
      if(this.ready){
        this.uniforms.groundSheet.value=tex;
        this.arrived=performance.now();
        this.staged=undefined;
      }
    }else if(!this.job&&!this.failed)this.start();
  }
}
