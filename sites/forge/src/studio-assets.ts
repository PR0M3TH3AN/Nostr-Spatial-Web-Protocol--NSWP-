import {checkRegions,largeLimits} from "./regional-budget.js";
import { cage } from "./studio-cage.js";
import { sha256 } from "@noble/hashes/sha2.js";
import { bytesToHex } from "@noble/hashes/utils.js";
import { decodeDraft, type Model } from "./studio-model.js";
import { canonical } from "./voxel/canonical.js";

import {site,type Site} from "./fx-data.js";
import {track,type Track} from './timeline.js';
import {readFix,type Fix} from "./voxel/fastening.js";
/** `fix`: fastened to a building. Its numbers are then worked out from there (voxel/attach.ts). */
export type Pose = { fix?:Fix; solid?:number; track?:Track;channel?:number; liftMm?:number; x: number; z: number; y: number; yaw: number; scale: number };
export type Asset = { hash: string; model: Model; poses: Pose[] };
export function assetId(model: Model) {
  return bytesToHex(sha256(new TextEncoder().encode(canonical(model))));
}
function integer(n: number, low: number, high: number) {
  if (!Number.isSafeInteger(n) || n < low || n > high) throw Error("Place the model inside the landscape.");
  return n || 0;
}
// Conservative triangles per part, including cylinder caps and capsule poles.
const cost = { Box: 12, Cylinder: 96, Shade: 96, Cone: 48, Plane: 2, Sphere: 288, Capsule: 480, Ring: 432 };
export function modelTriangles(model:Model) {
  return model.parts.reduce((n, p) => n + (p.edits ? cage(p.shape,p.edits).faces.reduce((count,f)=>count+f.length-2,0) : cost[p.shape]), 0);
}
// A manifest preflight uses placeholder coordinates. The real poses are
// validated by layout() on each regional composition and the full revision.
export function readAssets(input: Asset[],half=32000,preflight=false): Asset[] {
  if (!Array.isArray(input) || !input.length || input.length > 8) throw Error("Use up to eight Studio versions per world.");
  let instances = 0,
    triangles = 0;
  const seen = new Set<string>();
  const assets=input.map((a) => {
    if (!a || !Array.isArray(a.poses) || !a.poses.length || a.poses.length>64)
      throw Error("Use up to 64 Studio objects per version.");
    const limit=half===320000?largeLimits.objects:64;
    if((instances+=a.poses.length)>limit)throw Error("Use up to "+limit+" Studio objects.");
    const model = decodeDraft(JSON.stringify(a.model));
    const hash = assetId(model);
    if (hash !== a.hash || seen.has(hash)) throw Error("Studio version mismatch.");
    seen.add(hash);
    triangles += modelTriangles(model) * a.poses.length;
    if (triangles > 160000) throw Error("Studio geometry budget reached. Simplify the model or use fewer copies.");
    const poses = a.poses.map((p) => ({
      ...(p.fix!==undefined?{fix:fastened(p,model)}:{}),
      ...(p.track?{track:track(p.track),channel:integer(p.channel??0,0,16)}:{}),
      ...(p.solid!==undefined ? {solid:integer(p.solid,0,1)}:{}),
      ...(p.liftMm!==undefined?{liftMm:integer(p.liftMm,-8000,24000)}:{}),
      x: integer(p.x, -half, half),
      y: integer(p.y, -8000, 24000),
      z: integer(p.z, -half, half),
      yaw: integer(p.yaw, 0, 359),
      scale: integer(p.scale, 25, 400),
    }));
    return { hash, model, poses };
  });
  if(instances>64){
    const poses=assets.flatMap(a=>a.poses);
    if(poses.filter(p=>p.track).length>64)throw Error("Use up to 64 animated Studio objects.");
    if(!preflight)checkRegions(poses,64,"Studio objects");
  }
  return assets;
}
function fastened(p:Pose,model:Model){
  if(p.track||p.liftMm!==undefined)throw Error("This piece is fastened to a building. Let it go first.");
  return readFix(p.fix!,model.fit);
}
export function putModel(existing: Asset[] | undefined, model: Model, pose: Pose) {
  const hash = assetId(model);
  const versions = existing ? [...existing] : [];
  const index = versions.findIndex((v) => v.hash === hash);
  if (index < 0) versions.push({ hash, model, poses: [pose] });
  else versions[index] = { hash, model, poses: [...versions[index].poses, pose] };
  return readAssets(versions,320000);
}

/** The box around a model, in its own millimetres. */
export function modelBounds(model: Model) {
  const min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
  for (const p of model.parts) {
    const angle = p.yaw * Math.PI / 180;
    if(p.edits){
      const cos = Math.cos(angle), sin = Math.sin(angle);
      for(const [x,y,z] of cage(p.shape,p.edits).points){
        const point=[p.x+(p.width*x*cos+p.depth*z*sin)/1000,p.y+p.height*y/1000,p.z+(-p.width*x*sin+p.depth*z*cos)/1000];
        point.forEach((n,i)=>{min[i]=Math.min(min[i],n);max[i]=Math.max(max[i],n)});
      }
      continue;
    }
    const c = Math.abs(Math.cos(angle)), s = Math.abs(Math.sin(angle));
    const w = p.width, d = p.shape === "Plane" ? 0 : p.depth;
    const round = p.shape !== "Box" && p.shape !== "Plane" && p.shape !== "Ring";
    const span = (x: number, z: number) => round ? Math.hypot(x, z) : x + z;
    const extents = [span(w*c, d*s), p.height, span(w*s, d*c)];
    [p.x,p.y,p.z].forEach((value,i) => {
      min[i] = Math.min(min[i], value - extents[i]/2);
      max[i] = Math.max(max[i], value + extents[i]/2);
    });
  }
  return {min,max};
}
// A single oriented box per loose copy. Use the authored dimensions at every
// LOD and in workers. A thin plane still needs a stable contact thickness.
export function bodyBounds(model: Model, scale: number) {
  const {min,max} = modelBounds(model);
  const [x,y,z] = max.map((v,i) => (v + min[i]) * scale / 200);
  const [w,h,d] = max.map((v,i) => Math.max(100, Math.ceil((v-min[i])*scale/100 - 1e-6)));
  if (Math.max(w,h,d) > 4000) throw Error("Scale the loose Studio model down to four metres per side.");
  return {x,y,z,w,h,d};
}

// Never accept a separate, potentially misleading collision box from a recipe.
export function fitBodies(effects: Site[], assets?: Asset[]) {
  const used = new Set<Pose>();
  for (const body of effects) {
    const ref = body.studioBody;
    if (!ref) continue;
    const asset = assets?.find(a => a.hash === ref.hash);
    const p = asset?.poses[ref.copy];
    if (!asset || !p || used.has(p)) throw Error("Missing or duplicate Studio body.");
    if (p.fix) throw Error("This piece is fastened to a building. Let it go first.");
    if (p.track || p.solid) throw Error("Disable the Studio timeline and fixed collision before enabling physics.");
    used.add(p);
    const {x,y,z,w,h,d} = bodyBounds(asset.model, p.scale);
    const angle = p.yaw * Math.PI / 180, c = Math.cos(angle), s = Math.sin(angle);
    body.x = integer(Math.round(p.x + x*c + z*s), -320000, 320000);
    body.y = integer(Math.round(p.y + (p.liftMm ?? 0) + y), -8000, 24000);
    body.z = integer(Math.round(p.z + z*c - x*s), -320000, 320000);
    Object.assign(body, {w,h,d,yaw:p.yaw});
  }
}

// Store stamp positions in normalized local coordinates. Materialize the
// existing face-bound paint recipe only once when a copy enters the world.
export function studioStamps(models:Asset[],model:Model):Site[]{
  const hash=assetId(model), asset=models.find(a=>a.hash===hash)!;
  const copy=asset.poses.length-1, scale=asset.poses[copy].scale/100;
  return model.parts.flatMap(p=>{
    if(!p.stamp)return [];
    const [burst,a,b,c,angle]=p.stamp;
    const yaw=angle*Math.PI/1800;
    return [{...site("Paint"),w:100,h:100,d:100,burst,studioFace:{hash,copy,part:p.id},
      x:Math.round(a*p.width*scale/1000+(angle<0?0:30*Math.sin(yaw))),
      y:Math.round(b*p.height*scale/1000+(angle<0?30:0)),
      z:Math.round(c*p.depth*scale/1000+(angle<0?0:30*Math.cos(yaw))),
      ...(angle<0?{}:{wallAngle:angle})}];
  });
}
