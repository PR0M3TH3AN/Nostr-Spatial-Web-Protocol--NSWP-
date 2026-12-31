import { renderDefaults } from "./render-defaults.js";
import type { InstancedMesh, MeshLambertMaterial, WebGLProgramParametersWithUniforms } from "three";

/** Only the untextured, solid plant material. Never infer eligibility from
 * a camera distance. A nonzero LOD edge can start fading as either eye turns.
 * Recheck the entire live batch on publication, before any view compaction. */
export class OpaqueCrowns {
  /** Optional diagnostic listener, only on a real opaque colour draw. */
  onDraw?:()=>void;
  enabled=renderDefaults.opaqueCrowns;
  private solid?: MeshLambertMaterial;
  constructor(private readonly base:MeshLambertMaterial, private readonly prepare:(shader:WebGLProgramParametersWithUniforms)=>void){}
  select(mesh:InstancedMesh) {
    const m=this.base;
    if (mesh.material!==m && mesh.material!==this.solid) return;
    mesh.material=m;
    if (!this.enabled || !mesh.count || mesh.userData.low || m.transparent || m.opacity!==1 ||
        m.alphaTest || m.alphaHash || m.map || m.alphaMap || m.clippingPlanes?.length || !m.depthWrite) return;
    const g=mesh.geometry, level=g.getAttribute("forgeLevel"), fade=g.getAttribute("forgeFade");
    if (!level || !fade || level.count<mesh.count || fade.count<mesh.count) return;
    for(let i=0;i<mesh.count;i++)if(level.getX(i)!==0 || fade.getX(i)!==0)return;
    if(!this.solid){
      const solid=this.solid=m.clone();
      solid.onBeforeCompile=this.prepare;
      solid.onBeforeRender=(renderer,_scene,camera,g,o)=>{
        if(this.onDraw && g.drawRange.count && (o as InstancedMesh).count>0 &&
          (renderer.xr.isPresenting?renderer.xr.enabled && renderer.xr.getCamera().cameras.some(c=>c===camera):!renderer.getRenderTarget()))this.onDraw();
      };
      solid.customProgramCacheKey=()=>"forge-solid-crown";
      m.addEventListener("dispose",()=>solid.dispose());
    }
    mesh.material=this.solid;
  }
}
