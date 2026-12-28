import { bodyBounds } from "./studio-bounds.js";
export { bodyBounds } from "./studio-bounds.js";
import {checkRegions,largeLimits} from "./regional-budget.js";
import { cage, type Cage } from "./studio-cage.js";
import { sha256 } from "@noble/hashes/sha2.js";
import { bytesToHex } from "@noble/hashes/utils.js";
import { finishOf, readDraft, type Model, type Part, type Shape } from "./studio-model.js";
import { meshOf } from "./studio-mesh-data.js";
import { canonical } from "./voxel/canonical.js";

import {site,type Site} from "./fx-data.js";
import {track,type Track} from './timeline.js';
export type Pose = { solid?:number; track?:Track;channel?:number; liftMm?:number; x: number; z: number; y: number; yaw: number; scale: number };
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
export function modelTriangles(model: Model, checked?: ReadonlyMap<Part, Cage>) {
  return model.parts.reduce((n, p) => {
    if (p.mesh) return n + meshOf(p.mesh, finishOf(p)).triangles;
    if (!p.edits) return n + cost[p.shape as Exclude<Shape, "Mesh">];
    const mesh = checked?.get(p) ?? cage(p.shape, p.edits);
    return mesh.faces.reduce((count, face) => count + face.length - 2, n);
  }, 0);
}
// Feature level of checked, immutable versions only. Never add it to a recipe
// or its hash. A structured clone loses this hint and can derive it again.
const levels = new WeakMap<Asset, { needs35: boolean; needs39: boolean }>();
const level = (asset: Asset) => levels.get(asset) ?? readDraft(JSON.stringify(asset.model));
export const needsStudio35 = (asset: Asset) => level(asset).needs35;
/** Full meshes, moving parts, points where things attach (studio-kit.ts, studio-mesh-data.ts). */
export const needsStudio39 = (asset: Asset) => level(asset).needs39;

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
    const { model, meshes, needs35, needs39 } = readDraft(JSON.stringify(a.model));
    const hash = assetId(model);
    if (hash !== a.hash || seen.has(hash)) throw Error("Studio version mismatch.");
    seen.add(hash);
    triangles += modelTriangles(model, meshes) * a.poses.length;
    if (triangles > 160000) throw Error("Studio geometry budget reached. Simplify the model or use fewer copies.");
    const poses = a.poses.map((p) => ({
      ...(p.track?{track:track(p.track),channel:integer(p.channel??0,0,16)}:{}),
      ...(p.solid!==undefined ? {solid:integer(p.solid,0,1)}:{}),
      ...(p.liftMm!==undefined?{liftMm:integer(p.liftMm,-8000,24000)}:{}),
      x: integer(p.x, -half, half),
      y: integer(p.y, -8000, 24000),
      z: integer(p.z, -half, half),
      yaw: integer(p.yaw, 0, 359),
      scale: integer(p.scale, 25, 400),
    }));
    const asset = { hash, model, poses };
    levels.set(asset, { needs35, needs39 });
    return asset;
  });
  if(instances>64){
    const poses=assets.flatMap(a=>a.poses);
    if(poses.filter(p=>p.track).length>64)throw Error("Use up to 64 animated Studio objects.");
    if(!preflight)checkRegions(poses,64,"Studio objects");
  }
  return assets;
}
export function putModel(existing: Asset[] | undefined, model: Model, pose: Pose) {
  const hash = assetId(model);
  const versions = existing ? [...existing] : [];
  const index = versions.findIndex((v) => v.hash === hash);
  if (index < 0) versions.push({ hash, model, poses: [pose] });
  else versions[index] = { hash, model, poses: [...versions[index].poses, pose] };
  return readAssets(versions,320000);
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
