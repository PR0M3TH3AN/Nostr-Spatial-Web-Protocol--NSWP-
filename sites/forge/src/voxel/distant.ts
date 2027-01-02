// Render-only worker output. Soil, collision and brush support always index
// the untouched full-resolution prefix. The other ranges share its vertices.
import { MeshoptSimplifier as reducer } from "three/examples/jsm/libs/meshopt_simplifier.module.js";
import { checkedCut, cutStats, gridCut, lockRidges, type CutStats } from "./terrain-cuts.js";
import { triangleBands } from "../triangle-bands.js";
import { strokeBox } from "./field.js";
import type { ChunkMesh } from "./mc.js";
import type { Recipe,Stroke } from "./recipe.js";
import type { Patch } from "./residency.js";

const ready = reducer.supported ? reducer.ready.then(() => true, () => false) : Promise.resolve(false);

// Landscape layers are part of the sampled hills. Leave local sculpts and
// their normal/seam halo on the previous path, even after a remote edit.
const extents=new WeakMap<Stroke,ReturnType<typeof strokeBox>>();
export function speedHeightfield(r:Recipe,p:Patch){
  if(p.volume || p.cells || r.edits.length>512)return false;
  const halo=p.span*1000/16;
  for(const s of r.edits)if(!s.profile?.pitchMm){
    let b=extents.get(s);
    if(!b)extents.set(s,b=strokeBox(s));
    if(b[0]<=(p.x+p.span)*1000+halo && b[3]>=p.x*1000-halo &&
       b[2]<=(p.z+p.span)*1000+halo && b[5]>=p.z*1000-halo)return false;
  }
  return true;
}

export type Levels = { landTrial?:number; cuts?:CutStats; reducedTerrain?: true; speedTerrain?:true; bands?: Float32Array; indices: ChunkMesh["indices"]; horizon?: number; errors?: [number,number]; cutVertices?: [number,number] };
export async function terrainLevels(m: ChunkMesh, paint: Uint8Array, span=8, wide=true, reduced=false, speed=false, nativeFallback=false, landTrial=0): Promise<Levels> {
  const cuts=landTrial && wide && reduced && speed ? cutStats() : undefined;
  const start=cuts ? performance.now() : 0;
  const levels = await reduceLevels(m,paint,span,wide,wide && reduced,wide && reduced && speed,nativeFallback,landTrial,cuts);
  if(cuts && cuts.attempts){
    cuts.workerMs=performance.now()-start;
    cuts.cutBytes=levels.indices.byteLength-m.indices.byteLength;
    levels.cuts=cuts;
    levels.landTrial=landTrial;
  }
  if (m.indices.length >= 1152) levels.bands = triangleBands(m.positions,m.indices);
  return levels;
}
async function reduceLevels(m: ChunkMesh, paint: Uint8Array, span: number, wide: boolean, reduced=false, speed=false, nativeFallback=false, landTrial=0, cuts?:CutStats): Promise<Levels> {
  const { indices, positions, normals, wear } = m;
  if (indices.length < 600 || indices.length > 60000 || !(await ready)) return { indices };
  try {
    if(speed)for(let i=0;i<wear.length;i++)if(wear[i]||paint[i*8+5]){speed=false;break;}
    // Full-size XR can only use the aggressive tiers for verified heightfields.
    // Preserve ordinary LOD on all other patches instead of forcing the
    // renderer to choose between an unverified cut and the entire mesh.
    if(nativeFallback && !speed)reduced=false;
    const locks = new Uint8Array(wear.length);
    for (let i = 0; i < locks.length; i++) {
      // Keep contact points at chunk faces, weathering, and paint marks.
      // LockBorder also covers open mesh boundaries away from those planes.
      if (
        positions[i * 3] % span === 0 ||
        // A heightfield spans one entire column. Only X and Z can be
        // seams. Locking Y as well pins every interior vertex at sea level.
        (positions[i * 3 + 1] % span === 0 && (!speed || normals[i * 3 + 1] !== 1)) ||
        positions[i * 3 + 2] % span === 0 ||
        wear[i] ||
        paint[i * 8 + 5] ||
        paint[i * 8 + 6] > 32
      )
        locks[i] = 1;
    }
    // Reduce directly from the source each time so errors do not accumulate.
    // Keep each cut's actual error in model metres. Flat adaptive patches
    // can shed more triangles and switch sooner than a crag at the same range.
    // The reduced-eye trial keeps the same two slots and full prefix.
    // Prefer shape over normal variation on distant heightfields. Never
    // release border, paint, wear or relief locks to reach the target.
    const reduce = (fraction:number, limit:number, pinned:Uint8Array=locks, normal=reduced ? .035 : .08) => {
      const [next, error] = reducer.simplifyWithAttributes(
        indices, positions, 3, normals, 3, [normal,normal,normal], pinned,
        Math.floor(indices.length * fraction / 3) * 3, limit,
        ["LockBorder", "ErrorAbsolute"],
      );
      return error <= limit && next.length ? { next, error } : undefined;
    };
    const trial=speed && cuts;
    // Compare each tier with the reference cut using its original locks
    // and normal weighting. Never keep a heavier trial over a valid one.
    const reference=trial?locks.slice():undefined;
    if(trial){
      for(let i=0;i<locks.length;i++)if(positions[i*3+1]%span===0)reference![i]=1;
      lockRidges(m,locks);
    }
    const checked=(limit:number,max:number,far:boolean)=>{
      const first=checkedCut(m,locks,span,limit,max,cuts!,(pins,bound)=>reduce(.03,bound,pins));
      const normalLimit=far ? .09 : .015;
      const normalFraction=far ? .065 : .14;
      // The reference might save only a few faces over the middle
      // tier but it is already known to be useful on the original mesh.
      if(!first || first.next.length>Math.floor(indices.length*normalFraction/3)*3){
        const ordinary=checkedCut(m,reference!,span,normalLimit,Math.min(max,first?.next.length??max),cuts!,
          pins=>reduce(normalFraction,normalLimit,pins,.08),false);
        if(ordinary){cuts!.referenceCuts++;return ordinary;}
      }
      if(first || indices.length*2/3>max)return first;
      const fallback=gridCut(m,locks,limit);
      if(!fallback || fallback.next.length>max)return;
      const valid=checkedCut(m,locks,span,limit,max,cuts!,()=>fallback,false);
      if(valid)cuts!.gridFallbacks++;
      return valid;
    };
    const middle = trial ? checked(landTrial===1?.03:.05,indices.length*.85,false)
      : reduced ? reduce(.03,speed ? .06875 : .055) : reduce(wide ? .14 : .25,.015);
    const mid = middle && middle.next.length <= indices.length * .85 ? middle.next : undefined;
    const outer = trial ? checked(landTrial===1?.10:.15,mid?mid.length-3:indices.length*.8,true)
      : reduced ? reduce(.03,speed ? .20 : .16) : wide ? reduce(.065,.09) : undefined;
    // A smaller middle cut can now approach the far count. Still keep a
    // useful far cut in that case instead of spending more at the horizon.
    const far = outer && (trial || outer.next.length <= (mid ?? indices).length * (speed && mid ? .9 : .8)) ? outer.next : undefined;
    if (!mid && !far) return { indices };
    // A valid 3-D edge collapse can still fold a steep hill in XZ. The
    // boundary is locked, so keeping every face strictly upward preserves
    // the grid's single-valued surface. The legacy path falls back as a unit.
    if(trial){
      trial.midTriangles=(mid?.length??0)/3;
      trial.farTriangles=(far?.length??0)/3;
    }else if(speed)for(const cut of [mid,far])if(cut)for(let i=0;i<cut.length;i+=3){
      const a=cut[i]*3,b=cut[i+1]*3,c=cut[i+2]*3;
      if((positions[b+2]-positions[a+2])*(positions[c]-positions[a])<=
         (positions[b]-positions[a])*(positions[c+2]-positions[a+2]))
        return reduceLevels(m,paint,span,wide,reduced && !nativeFallback);
    }
    const end = indices.length + (mid?.length ?? 0);
    const size = end + (far?.length ?? 0);
    const packed = indices instanceof Uint16Array ? new Uint16Array(size) : new Uint32Array(size);
    packed.set(indices);
    if (mid) packed.set(mid, indices.length);
    if (far) packed.set(far, end);
    // The packet builder needs a tight allocation bound. Reuse the now
    // idle lock bytes as generation tags rather than scanning on the XR thread.
    const distinct = (cut:typeof mid, tag:number) => {
      let count=0;
      if(cut)for(const v of cut)if(locks[v]!==tag){locks[v]=tag;count++;}
      return count;
    };
    return { indices:packed, ...(reduced ? {reducedTerrain:true as const} : {}), horizon:far ? end : undefined,
      ...(speed ? {speedTerrain:true as const} : {}),
      cutVertices:wide ? [distinct(mid,2),distinct(far,3)] : undefined,
      errors:wide ? [middle?.error ?? 0,outer?.error ?? 0] : undefined };
  } catch {
    // Insufficient WebAssembly memory must not prevent opening or saving a world.
    return { indices };
  }
}

export async function distantIndices(m: ChunkMesh, paint: Uint8Array, span=8) {
  return (await reduceLevels(m,paint,span,false)).indices;
}
