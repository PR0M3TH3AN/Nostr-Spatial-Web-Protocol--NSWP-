import { Box3, FrustumArray, Matrix4, Vector3, type Group, type WebGLRenderer } from "three";
import type { Blockout } from "./blockout.js";
import { TerrainMesh } from "./visibility.js";

// Two uninterrupted sides of the guard quarters. Verify them against the
// actual built panels, well inside any rounded edge. No door, glass, moving
// part, floor seam or cutaway is taken as an occluder.
const north = new Box3(new Vector3(2.55,.05,4.10),new Vector3(7.45,2.75,4.20));
const east = new Box3(new Vector3(7.30,.05,4.35),new Vector3(7.40,2.75,7.65));
const inside = new Box3(new Vector3(3.15,.35,4.65),new Vector3(6.85,2.45,7.35));
const room = new Box3(new Vector3(2.75,-.05,4.25),new Vector3(7.25,2.85,7.75));

// The whole west and south sides count as open. A ray that reaches
// either must cross its inner plane before the opposite solid corner.
// Test the box corner furthest towards each opening, with 5 cm spare.
export function behindGuardCorner(eye:Vector3, box:Box3) {
  if(!inside.containsPoint(eye) || room.intersectsBox(box))return false;
  const x=box.min.x, z=box.max.z;
  if(x<=2.8 && (eye.z-4.25)*(eye.x-x)>=(eye.x-2.8)*(eye.z-z))return false;
  if(z>=7.7 && (7.25-eye.x)*(z-eye.z)>=(7.7-eye.z)*(x-eye.x))return false;
  return true;
}

// The roof is drawn separately from the colliders. Check the actual
// flat slab and stop using it if a mask or rebuild changes its instances.
function solidCorner(b:Blockout, group:Group) {
  const {parts,plans}=b.roomGeometry, identity=new Matrix4();
  const covers=(box:Box3,floor=false)=>parts.some(p=>!p.detail && !p.sliding && !p.optional &&
    !p.stringer && !p.ramp && !p.upper && !p.ceiling && !!p.floor===floor && p.radius<=0 &&
    p.box.containsBox(box) && plans[p.index]?.matrix.equals(identity));
  if(!covers(new Box3(new Vector3(2.7,0,4.1),new Vector3(7.3,2.8,4.3))) ||
     !covers(new Box3(new Vector3(7.2,0,4.3),new Vector3(7.4,2.8,7.7))) ||
     !covers(new Box3(new Vector3(2.7,-.1,4.2),new Vector3(7.3,0,7.8)),true))return;
  const cap=b.roofs.cap, version=cap.instanceMatrix.version;
  const expected=new Matrix4().makeScale(5,Math.fround(.18),4).setPosition(5,Math.fround(2.89),6);
  for(let i=0;i<cap.count;i++){
    cap.getMatrixAt(i,identity);
    if(identity.equals(expected))return ()=>!b.groundCutaway && cap.instanceMatrix.version===version &&
      cap.count>i && cap.visible && cap.layers.isEnabled(0) && cap.parent===group && cap.matrixWorld.equals(group.matrixWorld) &&
      cap.material.visible && cap.material.depthWrite && !cap.material.transparent && !cap.material.wireframe;
  }
}

// Perspective projection onto the panel is a convex combination of the
// projected corners. At both ends of the depth interval the entire span
// must fall inside, also at the top and bottom.
function within(lo:number,hi:number,eye:number,a:number,b:number,u:number,v:number) {
  return eye+(lo-eye)*a>u && eye+(lo-eye)*b>u && eye+(hi-eye)*a<v && eye+(hi-eye)*b<v;
}
export function behindGuardWall(eye:Vector3, box:Box3) {
  if(!inside.containsPoint(eye))return false;
  const {min,max}=box;
  if(max.z<4.1){
    const a=(eye.z-4.15)/(eye.z-min.z), b=(eye.z-4.15)/(eye.z-max.z);
    if(within(min.x,max.x,eye.x,a,b,north.min.x,north.max.x) &&
       within(min.y,max.y,eye.y,a,b,north.min.y,north.max.y))return true;
  }
  if(min.x>7.4){
    const a=(7.35-eye.x)/(max.x-eye.x), b=(7.35-eye.x)/(min.x-eye.x);
    if(within(min.z,max.z,eye.z,a,b,east.min.z,east.max.z) &&
       within(min.y,max.y,eye.y,a,b,east.min.y,east.max.y))return true;
  }
  return false;
}

/** Read-only tour only. Keep the original single-camera test for shadow
 * maps, captures and reflections. Three supplies both eyes at projection
 * time, after the headset matrices have been refreshed. */
export function guardGround(group:Group, b:Blockout, renderer:WebGLRenderer) {
  const {parts,plans}=b.roomGeometry, state=b.state;
  const identity=new Matrix4();
  const wall=(box:Box3)=>parts.some(p=>!p.optional && !p.detail && !p.sliding && !p.ramp && !p.stringer && !p.ceiling && !p.floor &&
    p.box.containsBox(box) && plans[p.index]?.matrix.equals(identity));
  if(!wall(north)||!wall(east))return;
  const corner=solidCorner(b,group);
  const inverse=new Matrix4(),eye=new Vector3();
  for(const mesh of group.children)if(mesh instanceof TerrainMesh){
    const ordinary=mesh.intersectsFrustum;
    mesh.intersectsFrustum=function(view){
      if(!ordinary.call(this,view))return false;
      const box=this.geometry.boundingBox;
      if(!(view instanceof FrustumArray) || !renderer.xr.isPresenting || !renderer.xr.enabled ||
        !box || !b.solidRoomWalls || b.state!==state || this.parent!==group || !this.matrixWorld.equals(group.matrixWorld))return true;
      const cameras=renderer.xr.getCamera().cameras;
      if(cameras.length!==2)return true;
      inverse.copy(this.matrixWorld).invert();
      for(const camera of cameras){
        eye.setFromMatrixPosition(camera.matrixWorld).applyMatrix4(inverse);
        if(!camera.layers.isEnabled(0) || !(behindGuardWall(eye,box) || (behindGuardCorner(eye,box) && corner?.())))return true;
        // Even the widest asymmetric corner of the near plane must fit
        // between this eye and the nearest wall (at least .35 m away).
        const p=camera.projectionMatrix.elements, near=p[14]/(p[10]-1);
        const x=(1+Math.abs(p[8]))/p[0], y=(1+Math.abs(p[9]))/p[5];
        if(p[11]!==-1 || camera.reversedDepth || !(near>0 &&
          near*near*(1+x*x+y*y)*inverse.getMaxScaleOnAxis()**2<.09))return true;
      }
      return false;
    };
  }
}
