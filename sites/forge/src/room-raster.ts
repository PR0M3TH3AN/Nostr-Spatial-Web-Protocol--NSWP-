import {backedCasing,roomWindow,type RoomWindow} from "./room-window.js";
import { roomAperture,type RoomAperture } from "./room-aperture.js";
import { roomDot, roomLayout, roomFine, roomWide, roomNear, type RoomFit, roomRows, roomSide, roomSlots, roomSpan, roomStride, type RoomJob, type RoomXYZ } from "./room-depth.js";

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
  if((!sun && value>=16384) || value >= 256*pixels[i]+pixels[i+1])return;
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

function roomDay(pixels:Uint8Array,sun:NonNullable<RoomJob["sun"]>,boxes:ArrayLike<number>,detail:boolean,fit?:RoomFit,omit?:Set<number>){
  const {u,v,axis,centre}=sun;
  const size=fit?roomNear:detail?roomWide:roomSide,start=fit?roomWide**2:0;
  const pitchX=(fit?.width??roomSpan)/size,pitchY=(fit?.height??roomSpan)/size;
  const edge=(x:number,pitch:number)=>Math.max(0,Math.min(size,Math.ceil(x/pitch+size/2-.5)));
  for(let i=0;i<boxes.length;i+=roomStride){
    if(omit?.has(i))continue;
    const p:RoomXYZ=[boxes[i],boxes[i+1],boxes[i+2]];
    const w=boxes[i+3],h=boxes[i+4],d=boxes[i+5],c=boxes[i+6],s=boxes[i+7];
    const along=(a:RoomXYZ)=>c*a[0]-s*a[2], across=(a:RoomXYZ)=>s*a[0]+c*a[2];
    const radius=(a:RoomXYZ)=>Math.abs(along(a))*w+Math.abs(a[1])*h+Math.abs(across(a))*d;
    const x=roomDot(u,p)-(fit?.u??centre[0]),y=roomDot(v,p)-(fit?.v??centre[1]),z=roomDot(axis,p)-centre[2];
    const left=edge(x-radius(u),pitchX),right=edge(x+radius(u),pitchX);
    const low=edge(y-radius(v),pitchY),high=edge(y+radius(v),pitchY);
    if(left>=right||low>=high)continue;
    const ux=along(u),uz=across(u),vx=along(v),vz=across(v),dx=-along(axis),dy=-axis[1],dz=-across(axis);
    for(let row=low;row<high;row++){
      const b=(row+.5-size/2)*pitchY-y;
      const ox=b*vx+z*dx, oy=b*v[1]+z*dy, oz=b*vz+z*dz;
      for(let col=left;col<right;col++){
        const a=(col+.5-size/2)*pitchX-x;
        roomHit(pixels,4*(start+row*size+col),ox+a*ux,oy+a*u[1],oz+a*uz,dx,dy,dz,w,h,d,c,s,true);
      }
    }
  }
}

// Reserve the closest compact solid per bulb for an exact silhouette.
// The worker still includes it in the sun projection and bounce.
function roomCompact(lamp:RoomJob["lamps"][number],boxes:ArrayLike<number>,best=lamp[3]**2){
  let at=-1;
  for(let i=0;i<boxes.length;i+=roomStride){
    const w=boxes[i+3],h=boxes[i+4],d=boxes[i+5];
    if(Math.max(w,h,d)>.85 || Math.min(w,h,d)<.12)continue;
    const dx=boxes[i]-lamp[0],dy=boxes[i+1]-lamp[1],dz=boxes[i+2]-lamp[2];
    const r=dx*dx+dy*dy+dz*dz;
    if(r<best && r>w*w+h*h+d*d){at=i;best=r;}
  }
  return {at,best};
}

// Order +X -X +Y -Y +Z -Z. The other coordinates cycle (YZ, ZX, XY).
// Bound a projected interval even when the box straddles the eye plane.
function roomBulb(pixels:Uint8Array, slot:number, lamp:RoomJob["lamps"][number], boxes:ArrayLike<number>,focus?:number,skip=-1,backed?:Set<number>) {
  const {size,start}=roomLayout(slot,focus);
  const inset=focus===undefined ? .5 : 0,scale=(size-1+2*inset)/2;
  const first=(low:number,near:number,far:number)=>Math.max(0,Math.min(size,Math.ceil((1+low/(low<0?near:far))*scale-inset)));
  const [lx,ly,lz,range]=lamp;
  for(let i=0;i<boxes.length;i+=roomStride){
    if(i===skip || backed?.has(i))continue;
    const x=lx-boxes[i],y=ly-boxes[i+1],z=lz-boxes[i+2];
    const w=boxes[i+3],h=boxes[i+4],d=boxes[i+5],c=boxes[i+6],s=boxes[i+7];
    const ox=c*x-s*z, oz=s*x+c*z;
    if(Math.abs(ox)>w+range||Math.abs(y)>h+range||Math.abs(oz)>d+range)continue;
    const p=[-x,-y,-z],r=[Math.abs(c)*w+Math.abs(s)*d,h,Math.abs(s)*w+Math.abs(c)*d];
    for(let f=0;f<6;f++){
      const axis=f>>1, a=(axis+1)%3,b=(axis+2)%3,sign=f%2?-1:1;
      const far=p[axis]*sign+r[axis],near=Math.max(.000001,p[axis]*sign-r[axis]);
      if(far<near)continue;
      const left=first(p[a]-r[a],near,far),right=size-first(-p[a]-r[a],near,far);
      const low=first(p[b]-r[b],near,far),high=size-first(-p[b]-r[b],near,far);
      for(let row=low;row<high;row++){
        const v=(row+inset)/scale-1;
        for(let col=left;col<right;col++){
          const u=(col+inset)/scale-1;
          const dx=axis===0?sign:axis===1?v:u,dy=axis===0?u:axis===1?sign:v,dz=axis===0?v:axis===1?u:sign;
          roomHit(pixels,4*(start+(f*size+row)*size+col),
            ox,y,oz,c*dx-s*dz,dy,s*dx+c*dz,w,h,d,c,s,false);
        }
      }
    }
  }
}

// In a tour map the top two depth bits can mark an entire bilinear
// footprint. Only collapse four empty rays or four single-plane hits.
// The other two insets must be unrestricted. Preserve the first tap
// for mixed footprints that share it on their right or upper edge.
function roomFootprints(p:Uint8Array,slot:number,focus:number){
  const {start,size}=roomLayout(slot,focus);
  const scale=2/(size-1);
  const code=(i:number)=>p[i+2]*256+p[i+3];
  const depth=(i:number)=>p[i]*256+p[i+1];
  for(let face=0;face<6;face++){
    const major=face>>1;
    for(let y=0;y<size-1;y++)for(let x=0;x<size-1;x++){
      const i=4*(start+(face*size+y)*size+x),up=i+4*size;
      const bits=code(i);
      const same=bits===code(i+4) && bits===code(up) && bits===code(up+4);
      if(bits===65535){
        if(!same)p[i]=0;
        continue;
      }
      if(!same)continue;
      const axis=bits===1023?0:bits===31775?1:bits===32736?2:-1;
      if(axis<0)continue;
      const horizontal=axis===(major+1)%3;
      const u=axis===major?1:(horizontal?x:y)*scale-1;
      const v=axis===major?1:u+scale;
      if(u*v<=0)continue;
      const a=depth(i)*Math.abs(u),b=depth(i+4)*Math.abs(horizontal?v:u);
      const c=depth(up)*Math.abs(horizontal?u:v),d=depth(up+4)*Math.abs(v);
      if(Math.max(a,b,c,d)-Math.min(a,b,c,d)>1.01)continue;
      const plane=Math.round((a+b+c+d)*.25);
      p[i]=((axis+1)<<6)|(plane>>8);
      p[i+1]=plane&255;
    }
    // No 2x2 footprint starts in the last row or column.
    for(let k=0;k<size;k++){
      const right=4*(start+(face*size+k+1)*size-1);
      const top=4*(start+((face+1)*size-1)*size+k);
      if(p[right+2]===255)p[right]=0;
      if(p[top+2]===255)p[top]=0;
    }
  }
}

// For each receiving sample, count nearby rays that meet a separate
// foreground surface. Reserve the top two bits of the lamp range for
// this penumbra. Only influence the receiver at this depth, and fade
// the width to zero where a caster meets it.
function roomPenumbra(pixels:Uint8Array,slot:number,focus:number) {
  const {start,size}=roomLayout(slot,focus);
  const stride=size===roomFine?2:1;
  const scale=2/(size-1);
  for(let face=0;face<6;face++){
    const axis=face>>1;
    for(let y=stride;y<size-stride;y++)for(let x=stride;x<size-stride;x++){
      const at=4*(start+(face*size+y)*size+x);
      const front=(pixels[at]<<8)+pixels[at+1];
      if(front>=16384||front<256)continue;
      const z=front/512;
      let shade=0;
      for(let j=-stride;j<=stride;j+=stride)for(let i=-stride;i<=stride;i+=stride){
        if(!(i||j))continue;
        const tap=at+4*(i+j*size),bits=(pixels[tap+2]<<8)+pixels[tap+3];
        if(bits>=32768)continue;
        const depth=((pixels[tap]&63)*256+pixels[tap+1])/512;
        if(z-depth<.4)continue;
        // Reject neighbours on the receiver itself, including a wall
        // seen at a shallow angle next to the floor.
        const u=x*scale-1,v=y*scale-1,s=u+i*scale,t=v+j*scale;
        const a=z-depth,b=(z*u-depth*s)*Math.sign(s),c=(z*v-depth*t)*Math.sign(t);
        const dx=axis===0?a:axis===1?c:b,dy=axis===0?b:axis===1?a:c,dz=axis===0?c:axis===1?b:a;
        const px=bits>>10,py=(bits>>5)&31,pz=bits&31;
        if((px!==31&&dx+px*.01<.025)||(py!==31&&dy+py*.01<.025)||(pz!==31&&dz+pz*.01<.025))continue;
        shade+=Math.min(1,(z-depth-.4)*2)*(i&&j ? .5 : 1);
      }
      pixels[at]|=Math.min(3,Math.round(shade))<<6;
    }
  }
}

// The room centre is preferred. Try a small fixed set of offsets in
// its own axes when a partition or a piece of furniture occupies it.
function roomCaptureAt(job:RoomJob,fixed:Float32Array):RoomXYZ|undefined{
  const room=job.interior;
  if(!room)return;
  const {centre,half,cos,sin}=room;
  function occupied(x:number,y:number,z:number,boxes:ArrayLike<number>){
    for(let i=0;i<boxes.length;i+=roomStride){
      if(Math.abs(y-boxes[i+1])>boxes[i+4]+.09)continue;
      const dx=x-boxes[i],dz=z-boxes[i+2],c=boxes[i+6],s=boxes[i+7];
      if(Math.abs(dx*c-dz*s)<boxes[i+3]+.09 && Math.abs(dx*s+dz*c)<boxes[i+5]+.09)return true;
    }
    return false;
  }
  for(const [a,b,h] of [[0,0,0],[0,0,.35],[.4,0,0],[-.4,0,0],[0,.4,0],[0,-.4,0],
      [.45,.45,0],[-.45,.45,0],[.45,-.45,0],[-.45,-.45,0]]){
    const x=centre[0]+a*half[0]*cos-b*half[2]*sin;
    const y=centre[1]+h*half[1],z=centre[2]+a*half[0]*sin+b*half[2]*cos;
    if(!occupied(x,y,z,fixed) && !occupied(x,y,z,job.gates))return [x,y,z];
  }
}

// One cache per worker. Walking into a new sun patch never repaints a still
// lamp. Send a complete snapshot so the page swaps all coordinates at once.
export class RoomRaster {
  private boxes: Float32Array = new Float32Array(0);
  private pixels = new Uint8Array(4*roomSide*roomRows).fill(255);
  private keys: string[] = [];
  private aperture?:RoomAperture;
  private window?:RoomWindow;
  private structureCount=0;
  private backed?:Set<number>;
  // The last whole answer, and what each lamp's part of it was drawn from. A lamp in somebody's hand draws only its own part anew,
  // not all furniture for every other lamp too.
  private last?:Uint8Array;
  private stamps:string[]=[];
  draw(job:RoomJob) {
    if(job.boxes) {
      this.stamps=[];
      this.boxes=job.boxes;
      this.structureCount=job.structureCount??job.boxes.length/roomStride;
      this.backed=backedCasing(this.boxes,this.structureCount);
      this.keys=[];
    }
    const pixels=this.pixels;
    const changed=(i:number,light:unknown,start:number,end:number)=>{
      const key=JSON.stringify(light);
      if(this.keys[i]===key)return false;
      this.keys[i]=key;
      pixels.fill(255,4*start,4*end);
      return true;
    };
    const detail=job.focus!==undefined;
    if(job.sun && changed(0,[job.sun,detail,job.fit,job.interior],0,roomSide**2)){
      const ring=job.fit && job.interior ? roomAperture(this.boxes,job.interior):undefined;
      this.aperture=ring?.hole;
      roomDay(pixels,job.sun,this.boxes,detail);
      const frame=job.fit && job.interior ? roomWindow(this.boxes,this.structureCount,job.interior,job.sun.axis):undefined;
      this.window=frame?.window;
      if(job.fit){
        const omit=frame?.omit??ring?.omit;
        if(frame && ring)for(const i of ring.omit)frame.omit.add(i);
        roomDay(pixels,job.sun,this.boxes,true,job.fit,omit);
      }
    }
    const compact=new Float32Array(roomSlots*roomStride),moving=new Int32Array(roomSlots).fill(-1);
    for(let i=0;i<roomSlots;i++){
      const lamp=job.lamps[i],{size,start}=roomLayout(i,job.focus);
      if(!lamp?.[3]){this.keys[i+1]="";continue;}
      let skip=-1;
      if(detail && !job.staticRoom){
        const fixed=roomCompact(lamp,this.boxes);
        const dynamic=roomCompact(lamp,job.gates,fixed.best);
        if(dynamic.at>=0){
          moving[i]=dynamic.at;
          compact.set(job.gates.slice(dynamic.at,dynamic.at+roomStride),i*roomStride);
        }else if(fixed.at>=0){
          skip=fixed.at;
          compact.set(this.boxes.subarray(skip,skip+roomStride),i*roomStride);
        }
      }
      if(!changed(i+1,[lamp,size,start,skip],start,start+6*size**2))continue;
      roomBulb(pixels,i,lamp,this.boxes,job.focus,skip,this.backed);
    }
    // Doors move independently. Add them only to the outgoing copy,
    // so even a long slide leaves the stationary depths intact.
    const result=pixels.slice();
    if(job.gates.length){
      if(job.sun){
        roomDay(result,job.sun,job.gates,detail);
        if(job.fit)roomDay(result,job.sun,job.gates,true,job.fit);
      }
    }
    const furniture=JSON.stringify(job.gates),filter=job.staticRoom?roomFootprints:roomPenumbra;
    for(let i=0;i<roomSlots;i++){
      const lamp=job.lamps[i];
      if(!lamp?.[3]){this.stamps[i]="";continue;}
      const {size,start}=roomLayout(i,job.focus),from=4*start,to=4*(start+6*size**2);
      const stamp=[this.keys[i+1],moving[i],job.focus,!!job.staticRoom,furniture].join();
      if(this.last && this.stamps[i]===stamp){result.set(this.last.subarray(from,to),from);continue;}
      if(job.gates.length)roomBulb(result,i,lamp,job.gates,job.focus,moving[i]);
      if(job.focus!==undefined)filter(result,i,job.focus);
      this.stamps[i]=stamp;
    }
    // The answer itself is handed over to the page.
    this.last=result.slice();
    return {room:job.room,pixels:result,compact,window:job.sun?this.window:undefined,aperture:job.sun?this.aperture:undefined,captureAt:roomCaptureAt(job,this.boxes)};
  }
}
