import { type Box } from "./probe-grid.js";
export const roomStep=.036, roomOffset=.24;

// Limit each probe's interpolation volume to the near side of every
// solid it can touch. Each box contributes one separating plane. The
// six distances belong to the probe, so both cells sharing a face use
// identical weights there. 31 covers one pitch plus the normal offset.
export function roomSupport(x:number,y:number,z:number,boxes:Box[],bytes:Uint8Array,i:number){
  const reach=[31,31,31,31,31,31];
  const limit=(axis:number,d:number,gap:number,half:number)=>{
    const k=2*axis+Number(d>0);
    // Stop within the solid. Round toward the probe, even for a thin gate.
    const span=gap+Math.min(half*1.5,.12);
    reach[k]=Math.min(reach[k],Math.floor(span/roomStep));
  };
  for(const b of boxes){
    const dx=x-b.x,dy=y-b.y,dz=z-b.z;
    const u=b.c*dx-b.s*dz,v=b.s*dx+b.c*dz;
    const a=Math.abs(u)-b.w,h=Math.abs(dy)-b.h,c=Math.abs(v)-b.d;
    const side=Math.max(a,h,c);
    if(side<=.0001)return false;
    if(side>31*roomStep*1.415)continue;
    // Prefer the broad face when a long wall is split into several
    // shorter pieces by a window. Scale by the extent along each axis.
    const plane=Math.max(a/b.w,h/b.h,c/b.d);
    if(plane===h/b.h)limit(1,dy,h,b.h);
    else {
      // Split the available travel along an oblique normal across X
      // and Z. Neither direction may take a sample past that plane.
      const along=plane===a/b.w,gap=along?a:c,sign=Math.sign(along?u:v);
      const nx=sign*(along?b.c:b.s),nz=sign*(along?-b.s:b.c);
      const scale=1/(Math.abs(nx)+Math.abs(nz)),half=along?b.w:b.d;
      if(Math.abs(nx)>.00001)limit(0,nx,gap*scale,half*scale);
      if(Math.abs(nz)>.00001)limit(2,nz,gap*scale,half*scale);
    }
  }
  for(let k=0;k<2;k++){
    const word=reach[k]+32*reach[2+k]+1024*reach[4+k];
    bytes[4*i+2*k]=word&255;
    bytes[4*i+2*k+1]=word>>8;
  }
  return true;
}

// For a plain wall or slab, the weight along X often depends only on
// X, and likewise for Y and Z. Mark those cells in one spare bit. Two
// opposite corners then describe all eight, so hardware can interpolate
// the light after the exact same visibility and normalization tests.
export function roomSeparable(bounds:Uint8Array,width:number,height:number){
  const stride=[1,width,width*height];
  const reach=(index:number,axis:number)=>{
    const k=4*index;
    return (((bounds[k]+256*bounds[k+1])>>(5*axis))&31) |
      ((((bounds[k+2]+256*bounds[k+3])>>(5*axis))&31)<<5);
  };
  for(let z=0;z<width-1;z++)for(let y=0;y<height-1;y++)for(let x=0;x<width-1;x++){
    const i=x+width*(y+height*z);
    let same=true;
    for(let a=0;a<3 && same;a++){
      const b=stride[(a+1)%3],c=stride[(a+2)%3];
      for(let j=0;j<=1;j++){
        const p=i+j*stride[a],r=reach(p,a);
        if(reach(p+b,a)!==r || reach(p+c,a)!==r || reach(p+b+c,a)!==r){same=false;break;}
      }
    }
    if(same)bounds[4*i+1]|=128;
  }
}
