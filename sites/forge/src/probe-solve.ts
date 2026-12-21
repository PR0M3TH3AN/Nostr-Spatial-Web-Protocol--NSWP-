// Six equal solid-angle lobes around an air sample. Cast against structural
// boxes in recipe metres. Rotate rays about Y into each box's own frame,
// including hinges and openings represented by separate wall pieces.
import { W, SITES, type RGB, type Solve, type Box, probeAt, heightIndex, barriers } from "./probe-grid.js";
const directions:RGB[]=[[1,0,0],[-1,0,0],[0,1,0],[0,-1,0],[0,0,1],[0,0,-1]];
const epsilon=.001;
function inside(b:Box,x:number,y:number,z:number) {
  x-=b.x;z-=b.z;
  return Math.abs(y-b.y)<=b.h && Math.abs(b.c*x-b.s*z)<=b.w && Math.abs(b.s*x+b.c*z)<=b.d;
}

function tracer(boxes:Box[]) {
  // Most rays are axis-aligned. Reject boxes outside their two fixed
  // coordinates before paying for rotation and three slab intersections.
  const bounds=boxes.map(b=>({
    b,dx:Math.abs(b.c)*b.w+Math.abs(b.s)*b.d+epsilon,
    dz:Math.abs(b.s)*b.w+Math.abs(b.c)*b.d+epsilon,
  }));
  // Reuse scratch storage in the inner loop.
  const o=[0,0,0], d=[0,0,0], extent=[0,0,0];
  const hit={nx:0,ny:0,nz:0, t:0, box:null as Box|null};
  return (x:number,y:number,z:number,u:number,v:number,w:number,limit:number)=>{
    hit.t=limit;hit.box=null;
    for(const {b,dx,dz} of bounds){
      if(!v && Math.abs(y-b.y)>b.h)continue;
      const px=x-b.x,pz=z-b.z;
      if((!u&&Math.abs(px)>dx)||(!w&&Math.abs(pz)>dz))continue;
      o[0]=b.c*px-b.s*pz;o[1]=y-b.y;o[2]=b.s*px+b.c*pz;
      d[0]=b.c*u-b.s*w;d[1]=v;d[2]=b.s*u+b.c*w;
      extent[0]=b.w;extent[1]=b.h;extent[2]=b.d;
      let near=0,far=hit.t,axis=-1;
      for(let a=0;a<3;a++){
        if(Math.abs(d[a])<1e-8){
          if(Math.abs(o[a])>extent[a]){far=-1;break;}
          continue;
        }
        const t=-o[a]/d[a],s=extent[a]/Math.abs(d[a]);
        if(t-s>near){near=t-s;axis=a;}
        far=Math.min(far,t+s);
        if(far<near)break;
      }
      if(far<near || axis<0 || near>=hit.t)continue;
      hit.box=b;hit.t=near;
      const sign=d[axis]>0?-1:1;
      hit.nx=sign*(axis===0?b.c:axis===2?b.s:0);
      hit.ny=axis===1?sign:0;
      hit.nz=sign*(axis===2?b.c:axis===0?-b.s:0);
    }
    return hit;
  };
}

export function solve(g:Solve) {
  const start=performance.now();
  const data=new Uint8Array(SITES*(g.shapes.length?16:8)),trace=tracer(g.shapes);
  if(g.shapes.length)barriers(g,data.subarray(8*SITES));
  const hasSky=g.sky.some(v=>v>0),hasSun=g.sun.some(v=>v>0);
  let live=0;
  for(let i=0;i<2*SITES;i++){
    const {x,y,z,pitch}=probeAt(g,i);
    const ground=g.heights[heightIndex(i)];
    if(y<=ground || g.shapes.some(b=>inside(b,x,y,z))) continue;
    let open=0,red=0,green=0,blue=0;
    for(const [dx,dy,dz] of directions){
      // A downward ray can hit the local terrain. Other rays only see
      // occupied structural boxes. Unknown terrain gets no reflected energy.
      const soil=dy<0 && Number.isFinite(ground);
      const {nx,ny,nz,t,box}=trace(x,y,z,dx,dy,dz,soil?y-ground:W*pitch);
      if(!box&&!soil){if(dy>=0)open++;continue;}
      const a=box?nx:0,b=box?ny:1,c=box?nz:0,tint=box?.tint??g.terrain;
      const px=x+dx*t+a*epsilon,py=y+dy*t+b*epsilon,pz=z+dz*t+c*epsilon;
      const [su,sv,sw]=g.axis;
      const up=hasSky&&b>-1&&!trace(px,py,pz,0,1,0,1000).box ? .5+b*.5 : 0;
      let sun=hasSun?Math.max(0,a*su+b*sv+c*sw):0;
      if(sun&&trace(px,py,pz,su,sv,sw,1000).box)sun=0;
      let r=g.sun[0]*sun+g.sky[0]*up,gr=g.sun[1]*sun+g.sky[1]*up,bl=g.sun[2]*sun+g.sky[2]*up;
      for(const lamp of g.lamps){
        const u=lamp.x-px,v=lamp.y-py,w=lamp.z-pz;
        const dist=Math.hypot(u,v,w);
        if(dist<epsilon || dist>=lamp.range || lamp.cone!==undefined&&v/dist<lamp.cone)continue;
        const lum=(a*u+b*v+c*w)/dist;
        if(lum<=0 || trace(px,py,pz,u/dist,v/dist,w/dist,dist).box)continue;
        const k=lum*(1-(dist/lamp.range)**4)**2/Math.max(.25,dist*dist);
        r+=k*lamp.rgb[0];gr+=k*lamp.rgb[1];bl+=k*lamp.rgb[2];
      }
      // Direct irradiance -> Lambert radiance, averaged across six incoming
      // directions. Bound bright near-lamp hits before byte quantization.
      const weight=1/(6*Math.PI);
      red+=Math.min(1,r*tint[0]*weight);
      green+=Math.min(1,gr*tint[1]*weight);
      blue+=Math.min(1,bl*tint[2]*weight);
    }
    const base=4*i;
    data[base]=Math.round(255*Math.min(1,red));
    data[base+1]=Math.round(255*Math.min(1,green));
    data[base+2]=Math.round(255*Math.min(1,blue));
    data[base+3]=55+open*40; // 0 is blocked, 55 fully sheltered, 255 outdoors
    live++;
  }
  return {data,live,workerMs:performance.now()-start};
}
