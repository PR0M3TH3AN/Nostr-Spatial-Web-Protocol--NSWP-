import { roomDot, roomFace, roomRows, roomSide, roomSlots, roomSpan, roomStride, type RoomJob, type RoomXYZ } from "./room-depth.js";

// Distance from a sampled hit to each face visible from the bulb.
// 31 stands for a distant face or an axis spanning the bulb.
function roomInset(position:number,half:number,direction:number,t:number){
  if(Math.abs(position)<=half)return 31;
  const inset=half+(position+direction*t)*Math.sign(direction);
  return Math.min(31,Math.max(0,Math.floor(inset*100+.0001)));
}

// The two extra bytes identify the entry plane. A neighbouring ray
// can meet a different face at a corner. Compare against that face in
// model space, independent of the slope of the depth image.
function roomHit(pixels:Uint8Array, i:number, x:number,y:number,z:number,
  dx:number,dy:number,dz:number, w:number,h:number,d:number, c:number,s:number, sun:boolean) {
  const ax=1/(dx || 1e-15), ay=1/(dy || 1e-15), az=1/(dz || 1e-15);
  const tx=-x*ax, ty=-y*ay, tz=-z*az, sx=Math.abs(ax)*w, sy=Math.abs(ay)*h, sz=Math.abs(az)*d;
  const near=Math.max(tx-sx,ty-sy,tz-sz), far=Math.min(tx+sx,ty+sy,tz+sz);
  if(near>far || (!sun && far<=0))return;
  const value=Math.max(0,Math.round((sun ? 64+near : near)*512));
  if(value >= 256*pixels[i]+pixels[i+1])return;
  pixels[i]=value>>8;
  pixels[i+1]=value&255;
  if(!sun && (Math.abs(s)<1e-6 || Math.abs(c)<1e-6)){
    const a=roomInset(x,w,dx,near),b=roomInset(z,d,dz,near);
    const code=(Math.abs(c)>.5?a*1024+b:b*1024+a)+roomInset(y,h,dy,near)*32;
    pixels[i+2]=code>>8;
    pixels[i+3]=code&255;
    return;
  }
  // Positive normal points INTO the casting box.
  if(near===ty-sy){
    pixels[i+2]=sun?127:191;
    pixels[i+3]=dy>0?128:126;
  }else{
    const first=near===tx-sx, k=(first?dx:dz)>0?127:-127;
    pixels[i+2]=sun?127+Math.round(k*(first?c:s)):191+Math.round(k*(first?c:s)*63/127);
    pixels[i+3]=127+Math.round(k*(first?-s:c));
  }
}

const roomPixel = roomSpan/roomSide;
const roomEdge = (x:number) => Math.max(0, Math.min(roomSide, Math.ceil(x/roomPixel + roomSide/2 - .5)));

function roomDay(pixels:Uint8Array, sun:NonNullable<RoomJob["sun"]>, boxes:ArrayLike<number>) {
  const {u,v,axis,centre}=sun;
  for(let i=0;i<boxes.length;i+=roomStride){
    const p:RoomXYZ=[boxes[i],boxes[i+1],boxes[i+2]];
    const w=boxes[i+3],h=boxes[i+4],d=boxes[i+5],c=boxes[i+6],s=boxes[i+7];
    const along=(a:RoomXYZ)=>c*a[0]-s*a[2], across=(a:RoomXYZ)=>s*a[0]+c*a[2];
    const radius=(a:RoomXYZ)=>Math.abs(along(a))*w+Math.abs(a[1])*h+Math.abs(across(a))*d;
    const x=roomDot(u,p)-centre[0],y=roomDot(v,p)-centre[1],z=roomDot(axis,p)-centre[2];
    const left=roomEdge(x-radius(u)),right=roomEdge(x+radius(u));
    const low=roomEdge(y-radius(v)),high=roomEdge(y+radius(v));
    if(left>=right||low>=high)continue;
    const ux=along(u),uz=across(u),vx=along(v),vz=across(v),dx=-along(axis),dy=-axis[1],dz=-across(axis);
    for(let row=low;row<high;row++){
      const b=(row+.5-roomSide/2)*roomPixel-y;
      const ox=b*vx+z*dx, oy=b*v[1]+z*dy, oz=b*vz+z*dz;
      for(let col=left;col<right;col++){
        const a=(col+.5-roomSide/2)*roomPixel-x;
        roomHit(pixels,4*(row*roomSide+col),ox+a*ux,oy+a*u[1],oz+a*uz,dx,dy,dz,w,h,d,c,s,true);
      }
    }
  }
}

// Order +X -X +Y -Y +Z -Z. The other coordinates cycle (YZ, ZX, XY).
// Bound a projected interval even when the box straddles the eye plane.
function roomFirst(low:number, near:number, far:number) {
  return Math.max(0,Math.min(roomFace,Math.ceil((1+low/(low<0?near:far))*roomFace/2-.5)));
}
function roomBulb(pixels:Uint8Array, slot:number, lamp:RoomJob["lamps"][number], boxes:ArrayLike<number>) {
  const [lx,ly,lz,range]=lamp;
  for(let i=0;i<boxes.length;i+=roomStride){
    const x=lx-boxes[i],y=ly-boxes[i+1],z=lz-boxes[i+2];
    const w=boxes[i+3],h=boxes[i+4],d=boxes[i+5],c=boxes[i+6],s=boxes[i+7];
    const ox=c*x-s*z, oz=s*x+c*z;
    if(Math.abs(ox)>w+range||Math.abs(y)>h+range||Math.abs(oz)>d+range)continue;
    const p=[-x,-y,-z],r=[Math.abs(c)*w+Math.abs(s)*d,h,Math.abs(s)*w+Math.abs(c)*d];
    for(let f=0;f<6;f++){
      const axis=f>>1, a=(axis+1)%3,b=(axis+2)%3,sign=f%2?-1:1;
      const far=p[axis]*sign+r[axis],near=Math.max(.000001,p[axis]*sign-r[axis]);
      if(far<near)continue;
      const left=roomFirst(p[a]-r[a],near,far),right=roomFace-roomFirst(-p[a]-r[a],near,far);
      const low=roomFirst(p[b]-r[b],near,far),high=roomFace-roomFirst(-p[b]-r[b],near,far);
      for(let row=low;row<high;row++){
        const v=(row+.5)*2/roomFace-1;
        for(let col=left;col<right;col++){
          const u=(col+.5)*2/roomFace-1;
          const dx=axis===0?sign:axis===1?v:u,dy=axis===0?u:axis===1?sign:v,dz=axis===0?v:axis===1?u:sign;
          roomHit(pixels,4*((roomSide+slot*roomFace+row)*roomSide+f*roomFace+col),
            ox,y,oz,c*dx-s*dz,dy,s*dx+c*dz,w,h,d,c,s,false);
        }
      }
    }
  }
}

// One cache per worker. Walking into a new sun patch never repaints a still
// lamp. Send a complete snapshot so the page swaps all coordinates at once.
export class RoomRaster {
  private boxes: Float32Array = new Float32Array(0);
  private pixels = new Uint8Array(4*roomSide*roomRows).fill(255);
  private keys: string[] = [];
  draw(job:RoomJob) {
    if(job.boxes) {
      this.boxes=job.boxes;
      this.keys=[];
    }
    const pixels=this.pixels;
    const changed=(i:number,light:unknown,start:number,end:number)=>{
      const key=JSON.stringify(light);
      if(this.keys[i]===key)return false;
      this.keys[i]=key;
      pixels.fill(255,4*roomSide*start,4*roomSide*end);
      return true;
    };
    if(job.sun && changed(0,job.sun,0,roomSide)){
      roomDay(pixels,job.sun,this.boxes);
    }
    for(let i=0;i<roomSlots;i++){
      const lamp=job.lamps[i],row=roomSide+i*roomFace;
      if(!lamp?.[3] || !changed(i+1,lamp,row,row+roomFace))continue;
      roomBulb(pixels,i,lamp,this.boxes);
    }
    // Doors move independently. Add them only to the outgoing copy,
    // so even a long slide leaves the stationary depths intact.
    const result=pixels.slice();
    if(job.gates.length){
      if(job.sun)roomDay(result,job.sun,job.gates);
      job.lamps.forEach((lamp,i)=>{
        if(lamp[3])roomBulb(result,i,lamp,job.gates);
      });
    }
    return {room:job.room,pixels:result};
  }
}
