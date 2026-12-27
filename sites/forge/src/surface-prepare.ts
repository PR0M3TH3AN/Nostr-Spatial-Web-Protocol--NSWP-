import * as T from "three";

type View = { renderer:T.WebGLRenderer; scene:T.Scene; camera:T.Camera };
function frame(renderer:T.WebGLRenderer) {
  return new Promise<void>(done => {
    const clock=renderer.xr.getSession() ?? window;
    clock.requestAnimationFrame(()=>done());
  });
}

// Use the same lighting, vertex attributes and program key as the next live
// draw. Nothing is added to the scene. The old materials can still be drawn
// while the driver links the new ones. Each proxy keeps a reference until
// the live material has had a frame to acquire the shared WebGL program.
export class SurfacePreparation {
  private view?: View;
  private meshes = new Map<T.Material,T.Object3D>();
  private copies = new WeakMap<T.Material,T.Material>();
  readonly steps: {task:string;ms:number}[]=[];
  get available() { return !!this.view; }
  source(m:T.Material) { return this.copies.get(m) ?? m; }
  warming(m:T.Material) { return this.copies.has(m); }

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

  async stage(sheet:T.DataArrayTexture | null, valid:()=>boolean, publish:()=>void, include?:(material:T.Material)=>boolean) {
    const {renderer,scene,camera}=this.view!;
    const held:T.Material[]=[];
    this.steps.length=0;
    let installed=false;
    try {
      for(const [live,object] of this.meshes) {
        if(include && !include(live))continue;
        await frame(renderer);
        if(!valid())return;
        const start=performance.now();
        const copy=live.clone();
        copy.customProgramCacheKey=live.customProgramCacheKey;
        copy.onBeforeCompile=live.onBeforeCompile;
        this.copies.set(copy,live);
        held.push(copy);
        // Inherit the real geometry and instancing flags without copying buffers.
        const proxy=Object.create(object,{material:{value:copy},children:{value:[]}});
        const compiled=renderer.compileAsync(proxy,camera,scene);
        this.steps.push({task:copy.customProgramCacheKey(),ms:performance.now()-start});
        await compiled;
        if(!valid())return;
        // Three defers active-uniform and attribute discovery until use,
        // even after KHR_parallel_shader_compile reports completion.
        await frame(renderer);
        if(!valid())return;
        const linked=performance.now();
        const properties=renderer.properties.get(copy) as {currentProgram?:{getUniforms():unknown}};
        properties.currentProgram?.getUniforms();
        this.steps.push({task:"locations",ms:performance.now()-linked});
      }
      // DataArrayTexture's layer updates send subarrays without CPU copies.
      // Keep mip allocation/filter settings constant across all updates.
      for(let i=0;sheet && i<sheet.image.depth;i++){
        await frame(renderer);
        if(!valid())return;
        const start=performance.now();
        sheet.addLayerUpdate(i);
        sheet.needsUpdate=true;
        renderer.initTexture(sheet);
        this.steps.push({task:"upload "+i,ms:performance.now()-start});
      }
      await frame(renderer);
      if(!valid())return;
      publish();
      installed=true;
      await frame(renderer);
      await frame(renderer);
    } finally {
      for(const material of held)material.dispose();
      if(!installed)sheet?.dispose();
    }
  }
}
