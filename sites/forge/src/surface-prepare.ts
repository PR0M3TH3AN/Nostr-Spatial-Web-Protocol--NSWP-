import * as T from "three";

export type Drawn = { renderer:T.WebGLRenderer; scene:T.Scene; camera:T.Camera };
type Linked = {
  program?:WebGLProgram;
  usedTimes?:number;
  getUniforms():unknown;
};
function frame(renderer:T.WebGLRenderer) {
  return new Promise<void>(done => {
    const session=renderer.xr.getSession();
    if(!session){window.requestAnimationFrame(()=>done());return;}
    // A session can close while its next frame is pending.
    const finish=()=>{
      session.removeEventListener?.("end",finish);
      done();
    };
    session.addEventListener?.("end",finish);
    session.requestAnimationFrame(finish);
  });
}

// Get driver reflection data into the context cache before Three builds its
// setters. Three's getUniforms() itself is synchronous and includes attributes.
// Never replace context methods or mutate Three's private uniform tables.
function* reflection(gl:WebGLRenderingContext, program:WebGLProgram) {
  if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error("Surface program did not link.");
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

  async stage(source:(()=>T.DataArrayTexture|undefined) | null, valid:()=>boolean,
    publish:()=>void, include?:(material:T.Material)=>boolean) {
    const {renderer,scene,camera}=this.view!;
    const held:T.Material[]=[];
    this.steps.length=0;
    let layer=0,picture=0;
    const record=(task:string,start:number)=>{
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
    try {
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
        upload();
      }
      await frame(renderer);
      if(!valid())return;
      picture++;
      const start=performance.now();
      publish();
      record("publish",start);
      await frame(renderer);
      await frame(renderer);
    } finally {
      for(const material of held)material.dispose();
    }
  }
}
