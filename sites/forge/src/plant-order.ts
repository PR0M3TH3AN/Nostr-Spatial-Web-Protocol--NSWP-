import {quality} from "./quality-trials.js";
import * as T from "three";
import { x10Try } from "./address.js";
import { renderDefaults } from "./render-defaults.js";

export function plantOrderFor(trial:boolean,search:string,policy=renderDefaults.plantOrder){
  if(policy || !trial)return policy;
  const order=new URLSearchParams(search).getAll("plantOrder");
  return order.length===1 && order[0]==="near";
}
export const plantOrder=quality.plants>0 || plantOrderFor(x10Try,typeof location==="undefined"?"":location.search);

// Recheck a whole published batch before view compaction. The existing
// insertion sort has a half-metre dead band. Bound it to small groups to
// avoid quadratic swaps when turning around in a forest.
export function canOrderFoliage(mesh:T.InstancedMesh){
  const {detail,low,treeLoading}=mesh.userData;
  if(mesh.count<2 || mesh.count>32 || (detail!==0&&detail!==1) || low!==false || treeLoading)return false;
  const m=mesh.material;
  if(!(m instanceof T.MeshLambertMaterial) || m.transparent || m.opacity!==1 || m.alphaHash ||
      !m.depthTest || !m.depthWrite || !m.colorWrite || m.depthFunc!==T.LessEqualDepth ||
      m.stencilWrite || m.blending!==T.NormalBlending || !mesh.geometry.drawRange.count)return false;
  const fade=mesh.geometry.getAttribute("forgeFade"),level=mesh.geometry.getAttribute("forgeLevel");
  if(!fade||!level||fade.count<mesh.count||level.count<mesh.count)return false;
  for(let i=0;i<mesh.count;i++)if(fade.getX(i)!==0||level.getX(i)!==0)return false;
  return true;
}
