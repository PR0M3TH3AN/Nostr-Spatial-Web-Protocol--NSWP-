import { toPlan } from "./voxel/frame.js";
import { corners } from "./voxel/face-edit.js";
import { entrance, front, hosts, wallLength, type Host } from "./voxel/openings.js";
import type { Block } from "./voxel/studio.js";
import { roomStyle } from "./catalog.js";
import type { Sockets } from "./voxel/joints.js";

export function wallName(b:Block, on:Host) {
  if (on === front(b)) return "Entrance wall";
  const sides = hosts(b);
  const windows = sides.filter(w => b.openings?.some(o => o.wall === w && o.sill));
  if (windows.length === 1 && windows[0] === on && !b.windows) return "Wall with the window";
  return b.sketch ? "Wall " + (Number(on)+1) :
    ["Entrance wall","Left wall","Back wall","Right wall"][(sides.indexOf(on)-sides.indexOf(front(b))+4)%4];
}

// Put the entrance at the bottom. Each target is also used by the wrist ray picker.
export function roomPlan(b: Block, width:number, height:number, ports:Sockets = {}) {
  const pts=corners(b), sides=hosts(b), i=sides.indexOf(front(b)), a=pts[i], c=pts[(i+1)%pts.length];
  const angle=Math.PI-Math.atan2(c[1]-a[1],c[0]-a[0]), co=Math.cos(angle), si=Math.sin(angle);
  const X=pts.map(([x,z])=>x*co-z*si), Y=pts.map(([x,z])=>x*si+z*co);
  const left=Math.min(...X), top=Math.min(...Y), w=Math.max(...X)-left, h=Math.max(...Y)-top;
  const scale=Math.min((width-40)/w,(height-40)/h);
  const points=pts.map((_,k)=>({x:width/2+(X[k]-left-w/2)*scale,y:height/2+(Y[k]-top-h/2)*scale}));
  return sides.map((on,k)=>{
    const p=points[k],q=points[(k+1)%pts.length], len=wallLength(b,on);
    const at=(t:number)=>({x:p.x+(q.x-p.x)*t,y:p.y+(q.y-p.y)*t});
    const bays=(b.openings??[]).filter(o=>o.wall===on).map(o=>({offset:o.offset,width:o.width,window:!!o.sill}));
    const shared=typeof on==="string"?ports[on]:undefined;
    if(shared!==undefined && typeof on==="string") bays.push({offset:shared-(on.endsWith("X")?b.z:b.x)-len/2,width:1500,window:false});
    else if(k===i) bays.push({offset:0,width:entrance(b).width,window:false});
    else if(!bays.length && b.windows) bays.push({offset:0,width:roomStyle(b).window,window:true});
    return {on,p,q,at,mid:at(.5),gone:b.gone?.includes(on),bays:bays.map(o=>{
      const t=.5+o.offset/len*(on==="+Z"||on==="-X"?-1:1),r=Math.min(.4,o.width/(2*len));
      return {p:at(t-r),q:at(t+r),window:o.window};
    })};
  });
}
export function drawPlan(g:CanvasRenderingContext2D,plan:ReturnType<typeof roomPlan>, selected?:Host) {
  const line=(a:{x:number;y:number},b:typeof a,width:number,color:string)=>{
    g.beginPath();g.moveTo(a.x,a.y);g.lineTo(b.x,b.y);g.lineWidth=width;g.strokeStyle=color;g.stroke();
  };
  g.save();
  g.fillStyle="#29373a";g.beginPath();for(const e of plan)g.lineTo(e.p.x,e.p.y);g.closePath();g.fill();
  for(const e of plan) {
    const active=e.on===selected;
    line(e.p,e.q,e.gone?1:active?10:6,active?"#56f3c2":"#adb9be");
    if(!e.gone)for(const o of e.bays) {
      line(o.p,o.q,active?6:8,"#172328");
      line(o.p,o.q,o.window?4:2,o.window?"#92dcff":"#ffc76e");
      if(!o.window)line(o.p,{x:o.p.x+(o.q.y-o.p.y)*.6,y:o.p.y-(o.q.x-o.p.x)*.6},2,"#ffc76e");
    }
    g.beginPath();g.arc(e.mid.x,e.mid.y,active?6:4,0,Math.PI*2);g.fillStyle=active?"#56f3c2":"#fff";g.fill();
  }
  g.restore();
}

export function openingPicture(kind:string) {
  let canvas:HTMLCanvasElement;
  return ()=>{
    if(canvas)return canvas;
    canvas=document.createElement("canvas");canvas.width=canvas.height=64;
    const g=canvas.getContext("2d")!;
    g.fillStyle="#b7997b";g.fillRect(0,0,64,64);
    function frame(x:number,w:number,door=false){
      g.fillStyle="#48382d";g.fillRect(x-3,8,w+6,door?56:40);
      g.fillStyle=door?"#5c7571":"#a6def5";g.fillRect(x,11,w,door?53:34);
      g.fillStyle=door?"#d5ba96":"#6c9982";g.fillRect(x,door?51:33,w,door?13:12);
      if(!door){g.fillStyle="#fff";g.fillRect(x+w/2-1,11,2,34);}
    }
    if(kind==="pair"){frame(5,12);frame(23,18,true);frame(47,12);}
    else if(kind==="passage")frame(17,30,true);
    else frame(10,44);
    return canvas;
  };
}


export function pointedOpening(b:Block,wall:Host,hit:{x:number;y:number;z:number},passage:boolean) {
  const p=toPlan(b.frame,hit.x*1000,hit.z*1000,true);
  const pts=corners(b),i=hosts(b).indexOf(wall),a=pts[i],c=pts[(i+1)%pts.length];
  const dx=c[0]-a[0],dz=c[1]-a[1];
  const distance=typeof wall==="number" ? ((p.x-a[0])*dx+(p.z-a[1])*dz)/Math.hypot(dx,dz)-wallLength(b,wall)/2 :
    wall.endsWith("X") ? p.z-b.z-b.d/2 : p.x-b.x-b.w/2;
  const snap=(n:number)=>Math.round(n/50)*50;
  const sill=passage?0:Math.max(300,Math.min((b.loft?.rise??b.h)-1450,snap(hit.y*1000-b.y-600)));
  return {wall,offset:snap(distance),width:1200,sill,height:passage?2200:1200};
}
