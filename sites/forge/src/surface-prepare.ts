import * as T from "three";

export type Drawn = { renderer:T.WebGLRenderer; scene:T.Scene; camera:T.Camera };
type Linked = {
  program?:WebGLProgram;
  usedTimes?:number;
  getUniforms():unknown;
};
export function frame(renderer:T.WebGLRenderer) {
  return new Promise<void>(done => {
    const session=renderer.xr.getSession();
    if(!session){
      // A headset gives the page itself no more pictures once VR has begun. One asked for just before would come when VR is over.
      const xr=renderer.xr as Partial<Pick<T.WebXRManager,"addEventListener"|"removeEventListener">>;
      const go=()=>{xr.removeEventListener?.("sessionstart",go);done();};
      xr.addEventListener?.("sessionstart",go);
      window.requestAnimationFrame(go);
      return;
    }
    // A session can close while its next frame is pending.
    const finish=()=>{
      session.removeEventListener?.("end",finish);
      done();
    };
    session.addEventListener?.("end",finish);
    session.requestAnimationFrame(finish);
  });
}

const away=(r?:T.WebGLRenderer)=>r?.xr.getSession()?.visibilityState==="hidden"
  || !r?.xr.getSession() && typeof document!=="undefined" && document.visibilityState==="hidden";
/** The graphics chip turned a program down. What is drawn with it would be gone, so nobody may go on without this preparation. */
export class Refused extends Error {}
/** How long a preparation may stand still, and how long all of it may take, ms. One program of a lit wall takes a headset seconds. */
export const patience={still:10_000,whole:60_000};

// Get driver reflection data into the context cache before Three builds its
// setters. Three's getUniforms() itself is synchronous and includes attributes.
// Never replace context methods or mutate Three's private uniform tables.
function* reflection(gl:WebGLRenderingContext, program:WebGLProgram) {
  if(!gl.getProgramParameter(program,gl.LINK_STATUS)){
    // A chip that is away for a moment answers no to everything. That is no word on this program.
    if(gl.isContextLost?.())throw Error("The graphics were interrupted. Try again.");
    throw new Refused("Surface program did not link.");
  }
  yield "link status";
  gl.getProgramInfoLog(program);
  yield "program log";
  const count=gl.getProgramParameter(program,gl.ACTIVE_UNIFORMS);
  for(let i=0;i<count;i++){
    const info=gl.getActiveUniform(program,i);
    if(info)gl.getUniformLocation(program,info.name);
    if(i%32===31 && i+1<count)yield "uniforms "+(i+1);
  }
  yield "uniforms "+count;
  const inputs=gl.getProgramParameter(program,gl.ACTIVE_ATTRIBUTES);
  for(let i=0;i<inputs;i++){
    const info=gl.getActiveAttrib(program,i);
    if(info)gl.getAttribLocation(program,info.name);
  }
  yield "attributes";
}

// Detached copies keep each program alive until its first live frame.
export class SurfacePreparation {
  protected view?: Drawn;
  private meshes = new Map<T.Material,T.Object3D>();
  private copies = new WeakMap<T.Material,T.Material>();
  readonly steps: {task:string;ms:number;frame:number}[]=[];
  protected get patience() { return patience; }
  /** What is prepared, each material with something that draws it. */
  protected drawn():Iterable<[T.Material,T.Object3D]> { return this.meshes; }
  protected dress(copy:T.Material, live:T.Material) {
    copy.customProgramCacheKey=live.customProgramCacheKey;
    copy.onBeforeCompile=live.onBeforeCompile;
    // Not every kind of material hands these on when it is copied.
    if(live.defines)copy.defines={...live.defines};
  }
  get available() { return !!this.view; }
  source(m:T.Material) { return this.copies.get(m) ?? m; }
  warming(m:T.Material) { return this.copies.has(m); }
  forget(material:T.Material){this.meshes.delete(material);}

  remember(material:T.Material, renderer:T.WebGLRenderer, scene:T.Scene, camera:T.Camera, mesh:T.Object3D) {
    if(!mesh || !scene?.isScene)return;
    const target=renderer.getRenderTarget() as {isXRRenderTarget?:boolean}|null;
    if(target && !target.isXRRenderTarget)return;
    if(this.meshes.get(material)!==mesh)this.meshes.set(material,mesh);
    if(!this.view)this.view={renderer,scene,camera};
    else {
      this.view.renderer=renderer;
      this.view.scene=scene;
      this.view.camera=camera;
    }
  }

  /** Fails when it stands still for too long: a picture or a program that never comes would leave it waiting for good. */
  async stage(source:(()=>T.DataArrayTexture|undefined) | null, wanted:()=>boolean,
    publish:()=>void, include?:(material:T.Material)=>boolean) {
    const held:T.Material[]=[],began=performance.now();
    let start=began,moved=began,last=began,over=false,failed=true,timer:ReturnType<typeof setInterval>|undefined;
    const late=new Promise<never>((_,fail)=>{
      timer=setInterval(()=>{
        const now=performance.now();
        // A headset that is off, a hidden tab or a sleeping device makes no pictures: that time doesn't count.
        const gap=now-last;
        last=now;
        if(gap>2500 || away(this.view?.renderer)){start+=gap;moved=Math.min(now,moved+gap);}
        const {still,whole}=this.patience;
        if(now-moved>still || now-start>whole)fail(Error("It took too long to prepare. Try again."));
      },500);
    });
    try {
      await Promise.race([late,this.work(source,()=>!over && wanted(),()=>{publish();clearInterval(timer);},held,()=>{moved=performance.now();},include)]);
      failed=false;
    } finally {
      over=true;
      clearInterval(timer);
      // Given up: the walls are about to be drawn all the same. The finished programs stay until they have been, or
      // every one of them would be made again in that one picture.
      const renderer=this.view?.renderer;
      if(failed && renderer)void frame(renderer).then(()=>frame(renderer)).then(()=>frame(renderer)).then(()=>{for(const m of held)m.dispose();});
      else for(const material of held)material.dispose();
    }
  }

  /** All is ready to be drawn. Asked once a picture until it says yes. */
  protected may(){return true;}

  private async work(source:(()=>T.DataArrayTexture|undefined) | null, valid:()=>boolean,
    publish:()=>void, held:T.Material[], moves:()=>void, include?:(material:T.Material)=>boolean) {
    const {renderer,scene,camera}=this.view!;
    this.steps.length=0;
    let layer=0,picture=0;
    const record=(task:string,start:number)=>{
      moves();
      this.steps.push({task,ms:performance.now()-start,frame:picture});
    };
    // Worker and linker start together. Send at most one layer alongside
    // short reflection work, with a separate frame for Three's final setters.
    const upload=()=>{
      const sheet=source?.();
      if(!sheet || layer>=sheet.image.depth)return;
      const start=performance.now();
      sheet.addLayerUpdate(layer);
      sheet.needsUpdate=true;
      renderer.initTexture(sheet);
      record("upload "+layer++,start);
    };
    for(const [live,object] of this.drawn()) {
      if(include && !include(live))continue;
      await frame(renderer);
      if(!valid())return;
      picture++;
      const start=performance.now();
      const copy=live.clone();
      this.dress(copy,live);
      this.copies.set(copy,live);
      held.push(copy);
      const proxy=Object.create(object,{material:{value:copy},children:{value:[]}});
      const compiled=renderer.compileAsync(proxy,camera,scene);
      record(copy.customProgramCacheKey(),start);
      await compiled;
      if(!valid())return;
      const {currentProgram:linked}=renderer.properties.get(copy) as {currentProgram?:Linked};
      if(linked?.program && (linked.usedTimes ?? 1)===1){
        const parts=reflection(renderer.getContext(),linked.program);
        let done=false;
        while(!done){
          await frame(renderer);
          if(!valid())return;
          picture++;
          const begin=performance.now();
          do {
            const query=performance.now(),step=parts.next();
            if(step.done){done=true;break;}
            record(step.value,query);
            if(step.value==="link status" || step.value==="program log")break;
          } while(performance.now()-begin<1.25);
          if(performance.now()-begin<2)upload();
        }
      }
      await frame(renderer);
      if(!valid())return;
      picture++;
      const startLocations=performance.now();
      linked?.getUniforms();
      record("locations",startLocations);
    }
    while(source && layer<(source()?.image.depth ?? Infinity)){
      await frame(renderer);
      if(!valid())return;
      picture++;
      // Waiting for the pictures, which have a time of their own.
      moves();
      upload();
    }
    await frame(renderer);
    while(valid() && !this.may()){moves();await frame(renderer);}
    if(!valid())return;
    picture++;
    const start=performance.now();
    publish();
    record("publish",start);
    await frame(renderer);
    await frame(renderer);
  }
}
