import type * as T from "three";
import type {WorldKit} from "../../shared/world.js";
import {TerrainMesh} from "./visibility.js";
import {pixels} from "./world-pixels.js";

export function frameRecord(){
  return {work:[] as number[],missed:0,left:0,right:0,upload:0,geometries:0,textures:0,
    width:0,height:0,samples:0};
}
export type FrameRecord=ReturnType<typeof frameRecord>;
export const frameReadings=new WeakMap<object,FrameRecord>();
export function missed72(gap:number){return Math.max(0,Math.round(gap*72/1000)-1);}

// The timing turn ends inside scene.onAfterRender. Only credit the frame
// once the rest of the application callback has completed as well.
export function meterFor(kit:WorldKit){
  const host=kit.drawnWith;
  if(!host)return;
  const r=host.renderer as T.WebGLRenderer & {forgeMeter?:typeof counter};
  let to:FrameRecord|undefined,passes=pixels.passes;
  const prior=host.afterFrame;
  const counter={
    upload:0,left:0,right:0,
    draw(object:T.Object3D,camera:T.Camera,triangles:number){
      if(!(object instanceof TerrainMesh))return;
      if(!r.xr.isPresenting){if(camera===host!.camera)this.left+=triangles;return;}
      const eyes=r.xr.getCamera().cameras;
      if(camera===eyes[0])this.left+=triangles;
      if(camera===eyes[1])this.right+=triangles;
    }
  };
  return {
    listen(on:boolean){
      if(on){host.afterFrame=finish;r.forgeMeter=counter;}
      else if(r.forgeMeter===counter){host.afterFrame=prior;delete r.forgeMeter;}
      to=undefined;passes=pixels.passes;counter.left=counter.right=counter.upload=0;
    },
    capture(record:FrameRecord,gap:number){to=record;record.missed+=missed72(gap);}
  };
  function finish(start:number,end:number){
    prior?.(start,end);
    if(to){
      to.work.push(end-start);
      to.left+=counter.left;to.right+=counter.right;to.upload+=counter.upload;
      to.geometries=r.info.memory.geometries;to.textures=r.info.memory.textures;
      if(pixels.passes>passes){
        to.width=pixels.width;to.height=pixels.height;to.samples=pixels.samples;
      }
      to=undefined;
    }
    counter.left=counter.right=counter.upload=0;passes=pixels.passes;
  }
}
