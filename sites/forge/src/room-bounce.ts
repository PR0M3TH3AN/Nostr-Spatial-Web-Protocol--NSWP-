// Share the probe grid's positions and box tracer. Six cosine lobes
// retain incident direction after one diffuse reflection.
import { roomSkyLight } from "./room-sky.js";
import { roomSupport,roomSeparable } from "./room-support.js";
import { probeAt, W,H,SITES, type Box, type RGB } from "./probe-grid.js";
import { probeTracer } from "./probe-solve.js";
import { roomPitch,roomSpan,roomStride,type RoomJob } from "./room-depth.js";

function roomLinear(byte:number) {
  const c=(byte&255)/255;
  return c<=.04045 ? c/12.92 : ((c+.055)/1.055)**2.4;
}

export function roomBoxes(rows:ArrayLike<number>,colors?:Uint32Array) {
  const shapes:Box[]=[];
  for(let i=0;i<rows.length;i+=roomStride){
    const color=colors?.[i/roomStride]??0x988679;
    shapes.push({x:rows[i],y:rows[i+1],z:rows[i+2],w:rows[i+3],h:rows[i+4],d:rows[i+5],
      c:rows[i+6],s:rows[i+7],tint:[roomLinear(color>>16),roomLinear(color>>8),roomLinear(color)]});
  }
  return shapes;
}

export function roomBounce(job:RoomJob,fixed:Box[]) {
  const input=job.bounce!, [x,y,z]=input.centre;
  const shapes=job.gates.length ? fixed.concat(roomBoxes(job.gates)) : fixed;
  const grid={x,y,z,pitch:roomPitch,shapes},trace=probeTracer(shapes);
  const data=new Uint8Array(7*SITES*4), sums=new Float32Array(6*SITES*3);
  const bounds=data.subarray(6*SITES*4);
  const probes: {x:number;y:number;z:number;i:number}[]=[];
  for(let i=0;i<SITES;i++){
    const p=probeAt(grid,i);
    if(!roomSupport(p.x,p.y,p.z,shapes,bounds,i))continue;
    if(!trace(p.x,p.y,p.z,0,1,0,16).box)continue;
    probes.push({...p,i});
    for(let k=0;k<6;k++)data[4*(k*SITES+i)+3]=255;
  }

  roomSeparable(bounds,W,H);

  // A source ray covers projected area (sun) or solid angle (bulb).
  // Its first hit is a small Lambertian emitter. Each leg ends at the
  // first solid, including beams, gates and the room above this one.
  function emit(ax:number,ay:number,az:number,u:number,v:number,w:number,limit:number,
    light:RGB,measure:number,bulb:boolean) {
    const {box,t,nx,ny,nz}=trace(ax,ay,az,u,v,w,limit);
    if(!box)return;
    const px=ax+t*u+nx*.002,py=ay+t*v+ny*.002,pz=az+t*w+nz*.002;
    if(Math.abs(px-x)>9||Math.abs(py-y)>6||Math.abs(pz-z)>9)return;
    if(!bulb&&!trace(px,py,pz,0,1,0,16).box)return;
    const weight=measure*(bulb?(1-(t/limit)**4)**2:1)/(Math.PI*Math.PI);
    const red=light[0]*box.tint[0]*weight,green=light[1]*box.tint[1]*weight,blue=light[2]*box.tint[2]*weight;
    for(const p of probes){
      const dx=px-p.x,dy=py-p.y,dz=pz-p.z;
      const facing=-(dx*nx+dy*ny+dz*nz);
      const d2=dx*dx+dy*dy+dz*dz;
      if(facing<=0 || d2>64 || trace(p.x,p.y,p.z,dx,dy,dz,1).box)continue;
      // Two projected cosines and inverse square falloff. Bound the
      // near field by the footprint represented by this source ray.
      const area=bulb?measure*t*t:measure;
      const factor=facing/(d2*Math.max(d2,.09+area*.45));
      for(let axis=0;axis<3;axis++){
        const a=axis===0?dx:axis===1?dy:dz;
        const k=3*((axis*2+Number(a<0))*SITES+p.i),gain=factor*Math.abs(a);
        sums[k]+=red*gain;sums[k+1]+=green*gain;sums[k+2]+=blue*gain;
      }
    }
  }
  if(input.sky){
    const sky=roomSkyLight(input.sky,trace,sums,SITES);
    for(const p of probes)sky(p.x,p.y,p.z,p.i);
  }
  if(job.sun){
    const {axis,u,v,centre}=job.sun, pitch=roomSpan/96;
    for(let j=0;j<96;j++)for(let i=0;i<96;i++){
      const a=centre[0]+(i-47.5)*pitch,b=centre[1]+(j-47.5)*pitch,c=centre[2]+64;
      emit(a*u[0]+b*v[0]+c*axis[0],a*u[1]+b*v[1]+c*axis[1],a*u[2]+b*v[2]+c*axis[2],
        -axis[0],-axis[1],-axis[2],128,input.sun,pitch*pitch,false);
    }
  }
  job.lamps.forEach(([a,b,c,range],slot)=>{
    if(!range)return;
    const rays=128;
    for(let i=0;i<rays;i++){
      const y=1-2*(i+.5)/rays,r=Math.sqrt(1-y*y),angle=i*2.399963229728653;
      emit(a,b,c,r*Math.cos(angle),y,r*Math.sin(angle),range,input.bulbs[slot],4*Math.PI/rays,true);
    }
  });
  for(let i=0;i<SITES*6;i++)for(let k=0;k<3;k++)
    data[4*i+k]=Math.round(255*Math.sqrt(Math.min(1,sums[3*i+k])));
  return data;
}
