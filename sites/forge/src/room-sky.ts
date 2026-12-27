import { roomTransmit,type RoomGlass } from "./room-glass.js";
import type { RGB } from "./probe-grid.js";
import type { probeTracer } from "./probe-solve.js";
import type { RoomSky } from "./room-depth.js";

// Uniform solid angle at the probe. A second, independently permuted
// direction samples the cosine hemisphere at the first diffuse hit.
// Keep the quadrature fixed in world space through walks and edits.
const roomSkyCount=256;
const roomSkySamples=Array.from({length:roomSkyCount},(_,i)=>{
  const y=1-2*(i+.5)/roomSkyCount,r=Math.sqrt(1-y*y),a=i*2.399963229728653;
  const b=2*Math.PI*((i*73)%roomSkyCount)/roomSkyCount;
  const t=((i*151)%roomSkyCount+.5)/roomSkyCount;
  return {x:r*Math.cos(a),y,z:r*Math.sin(a),u:Math.sqrt(t)*Math.cos(b),v:Math.sqrt(t)*Math.sin(b),w:Math.sqrt(1-t)};
});

export function roomSkyLight(sky:RoomSky,trace:ReturnType<typeof probeTracer>,sums:Float32Array,sites:number,glass?:RoomGlass){
  const {horizon,zenith,soil}=sky;
  const rgb:RGB=[0,0,0];
  return (x:number,y:number,z:number,index:number)=>{
    for(const ray of roomSkySamples){
      const {box,t,nx,ny,nz}=trace(x,y,z,ray.x,ray.y,ray.z,128);
      let altitude=ray.y,u=0,v=0,w=0;
      if(box){
        // Tangent along the wall (X for a horizontal face), then N × T.
        const tx=ny?1:nz,tz=ny?0:-nx;
        u=tx*ray.u+nx*ray.w;
        v=ny*ray.w+(nz*tx-nx*tz)*ray.v;
        w=tz*ray.u-ny*tx*ray.v+nz*ray.w;
        if(trace(x+t*ray.x+nx*.002,y+t*ray.y+ny*.002,z+t*ray.z+nz*.002,u,v,w,128).box)continue;
        altitude=v;
      }
      const h=Math.sqrt(Math.max(0,altitude));
      for(let k=0;k<3;k++){
        const radiance=altitude<0?soil[k]:horizon[k]+h*(zenith[k]-horizon[k]);
        // Diffuse return from a lit finish, retaining the pigment.
        rgb[k]=radiance*(box?Math.sqrt(box.tint[k]):1);
      }
      if(glass){
        roomTransmit(glass,rgb,x,y,z,ray.x,ray.y,ray.z,t,true);
        if(box)roomTransmit(glass,rgb,x+t*ray.x+nx*.002,y+t*ray.y+ny*.002,z+t*ray.z+nz*.002,u,v,w,128,true);
      }
      for(let a=0;a<3;a++){
        const d=a===0?ray.x:a===1?ray.y:ray.z, gain=Math.abs(d)*4/roomSkyCount;
        const at=3*((a*2+Number(d<0))*sites+index);
        sums[at]+=gain*rgb[0];sums[at+1]+=gain*rgb[1];sums[at+2]+=gain*rgb[2];
      }
    }
  };
}
