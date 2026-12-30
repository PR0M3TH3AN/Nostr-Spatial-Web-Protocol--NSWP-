import { Camera, ArrayCamera, Matrix4, Vector3, type Group } from "three";

// Read the render matrices directly. Asking Three for an XR camera's world
// pose via its parentless getters can discard the rig transform.
export function viewCentre(camera:Camera, position?:Vector3, direction?:Vector3) {
  const views=(camera as ArrayCamera).cameras;
  const a=(views?.[0]??camera).matrixWorld.elements;
  const b=views?.[1]?.matrixWorld.elements??a;
  position?.set((a[12]+b[12])*.5,(a[13]+b[13])*.5,(a[14]+b[14])*.5);
  direction?.set(-a[8]-b[8],-a[9]-b[9],-a[10]-b[10]).normalize();
}

/**
 * A headset's camera has no parent: three.js itself writes into it where the visitor stands. Any getter that asks for its world pose (`getWorldDirection`)
 * would work that out again from the headset alone, and whoever reads it later in the frame is somewhere else. This keeps what three.js wrote.
 */
export function keepsRig(camera:Camera) { camera.matrixWorldAutoUpdate=false; }

const centre=new Vector3();
/**
 * From where the visitor's camera is said to be to the middle between the eyes. In a headset three.js puts that camera into the left eye, and
 * the kit's head comes from it.
 */
export function toMiddle(camera:Camera, out:Vector3) {
  viewCentre(camera,centre);
  return out.setFromMatrixPosition(camera.matrixWorld).negate().add(centre);
}

export class EditorEye {
  private readonly inverse=new Matrix4();
  private readonly forward=new Vector3();
  readonly position=new Vector3();
  readonly target=new Vector3();

  // Real distance to the local eye selects object and mesh LOD. A separate
  // centre-ray projection selects the neighbourhood to load under the view.
  update(camera:Camera,group:Group,base:number,half:number,soil?:(x:number,z:number)=>number) {
    group.updateWorldMatrix(true,false);
    this.inverse.copy(group.matrixWorld).invert();
    viewCentre(camera,this.position,this.forward);
    const eye=this.position.applyMatrix4(this.inverse);
    const d=this.forward.transformDirection(this.inverse);
    if(Math.abs(d.y)<.04)return false;
    let t=(base-eye.y)/d.y;
    // At life size the eye can be below the datum but above a valley floor.
    if(t<=0 && soil && d.y<0){
      const ground=soil(Math.round(eye.x*1000),Math.round(eye.z*1000))/1000;
      t=(ground-eye.y)/d.y;
    }
    if(t<=0 || !Number.isFinite(t))return false;
    this.target.copy(eye).addScaledVector(d,t);
    // At a tilt the ground can be several patches nearer than the base
    // plane. Use the cached mesh support query, never a full voxel raymarch.
    if(soil && Math.abs(d.y)<.995){
      const height=soil(Math.round(this.target.x*1000),Math.round(this.target.z*1000))/1000;
      const hit=(height-eye.y)/d.y;
      if(hit>0 && Number.isFinite(hit))this.target.copy(eye).addScaledVector(d,hit);
    }
    // Looking past the miniature or opening a menu must not drag the
    // resident neighbourhood to the opposite edge of the map.
    if(Math.abs(this.target.x)>half+16 || Math.abs(this.target.z)>half+16)return false;
    this.target.x=Math.max(-half,Math.min(half,this.target.x));
    this.target.z=Math.max(-half,Math.min(half,this.target.z));
    return true;
  }
}
