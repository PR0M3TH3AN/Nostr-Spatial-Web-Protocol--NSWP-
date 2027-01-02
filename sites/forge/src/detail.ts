import * as T from "three";
import { cutStats } from "./voxel/terrain-cuts.js";
import { fullSizeCuts } from "./quest-budget.js";

export type Detail = 0 | 1 | 2;

// Distances in model metres. Scaling the whole table changes the local eye
// distance, scaling an individual object changes its thresholds. Keep a
// dead band on exit so small head movements do not swap meshes back and forth.
export function detailAt(d2: number, previous: Detail, near: number, middle: number): Detail {
  if (d2 < near * near * (previous === 2 ? 1.32 : 1)) return 2;
  return d2 < middle * middle * (previous ? 1.32 : 1) ? 1 : 0;
}

export class ViewSample {
  private last = new T.Vector3(Infinity, 0, 0);
  invalidate() {
    this.last.x = Infinity;
  }
  moved(eye: T.Vector3) {
    if (this.last.distanceToSquared(eye) < 0.04) return false;
    this.last.copy(eye);
    return true;
  }
}

// Page totals for eligible trial patches. Selections are counted once per
// resample, before visibility, packet trimming and stereo submission.
export const terrainTrialsStats={...cutStats(),patches:0,selectedFull:0,selectedMid:0,selectedFar:0};

function trialDetail(g:T.BufferGeometry,eye:T.Vector3,xrPlay:boolean){
  const {fullCount:full,exactPaint,horizon,errors,landTrial,speedTerrain}=g.userData;
  const total=g.index!.count;
  if(xrPlay && speedTerrain && !exactPaint && errors && g.boundingBox){
    // Bound angular error to 2 or 3 mrad, reserving 30 cm for head motion
    // and eye offset. The exit side of the dead band also respects the cap.
    const distance=g.boundingBox.distanceToPoint(eye);
    const factor=landTrial===1 ? 500 : 1000/3;
    const previous=g.drawRange.start;
    if(horizon && distance>Math.max(40,errors[1]*factor+.3)*(previous===horizon?1:1.15)){
      g.setDrawRange(horizon,total-horizon);
      terrainTrialsStats.selectedFar+=(total-horizon)/3;
      return;
    }
    const end=horizon??total;
    if(end>full && distance>Math.max(15,errors[0]*factor+.3)*(previous?1:1.15)){
      g.setDrawRange(full,end-full);
      terrainTrialsStats.selectedMid+=(end-full)/3;
      return;
    }
  }
  g.setDrawRange(0,full);
  terrainTrialsStats.selectedFull+=full/3;
}

// All terrain levels share the same vertex and index buffers.
// Measure from the closest part of a patch so the corner under the
// player stays sharp. Both eyes use the same range and hysteresis.
export function terrainDetail(g: T.BufferGeometry, eye: T.Vector3, load=0, xrPlay=false) {
  const full = g.userData.fullCount;
  if (g.userData.landTrial)return trialDetail(g,eye,xrPlay);
  if (g.userData.exactPaint || !full || full === g.index!.count) return;
  // The worker marks speedTerrain only after checking local edits, wear,
  // paint and triangle orientation. Never display an unverified looser
  // cut in the full-size trial, or any of its cuts while editing.
  if(fullSizeCuts && g.userData.reducedTerrain && (!xrPlay || !g.userData.speedTerrain)){
    g.setDrawRange(0,full);
    return;
  }
  const {horizon,errors} = g.userData;
  // Aim for at most one milliradian of simplifier error. Leave a margin
  // for the 20 cm view sample step and eye offset on approach. Use the
  // original sphere distances for chunks without measured adaptive cuts.
  const adaptive = errors && g.boundingBox;
  const distance = adaptive ? adaptive.distanceToPoint(eye) : g.boundingSphere!.distanceToPoint(eye);
  const outer = g.drawRange.start === horizon;
  // At the highest pressure allow up to 1.39 mrad on distant cuts.
  // Preserve the minimum near radii, border locks and painted vertices.
  // Only explicitly reduced meshes can use the wider error allowance.
  // In VR play keep 13 m at full detail, and never
  // enter the outer tier inside 32 m. Both use the same exit margin.
  const reduced=xrPlay && g.userData.reducedTerrain;
  // The 60% speed cut allows 75/60 times the world-space error at the
  // same projected size. Keep the same nearest-corner limits for both.
  const range = reduced ? (g.userData.speedTerrain ? 160 : 200) : 1000 - 140*load;
  const outerRange = adaptive ? Math.max(32,range*errors[1]+.3)*(outer?1:1.15) : outer?110:126;
  if (horizon && distance > outerRange) {
    g.setDrawRange(horizon, g.index!.count - horizon);
    return;
  }
  // A rough patch may have only the horizon cut. Never use it nearby.
  const middleRange = adaptive ? Math.max(reduced?13:11,range*errors[0]+.3)*(g.drawRange.start?1:1.15) : g.drawRange.start?17:21;
  const far = horizon !== full && distance > middleRange;
  g.setDrawRange(far ? full : 0, far ? (horizon ?? g.index!.count) - full : full);
}
