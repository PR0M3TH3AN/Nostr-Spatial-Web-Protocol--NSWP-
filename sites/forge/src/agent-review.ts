import { Vector3 } from "three";
import { architecture, chipsOf } from "./voxel/architecture.js";
import { sockets } from "./voxel/joints.js";
import { roofHeight, type Studio } from "./voxel/studio.js";
import { assetId,bodyBounds } from "./studio-assets.js";
import { textures } from "./environment.js";
import { eaves } from "./agent-tavern.js";
import { pictures,type Box,type View } from "./agent-pictures.js";
import type {Page} from "./workshop.js";

export type Angle={name:string;eye:[number,number,number];aim:[number,number,number]};
const palette:Record<string,number>={Oak:0xb28050,Walnut:0x704835,Iron:0x383b3e,Steel:0x909898,Cloth:0x51767b,
  Linen:0xe4d6b2,Amber:0xffda70,Glass:0xa5ced7,"Old brass":0xb59246,Brass:0xc39952,Concrete:0x998877,Embers:0xff8833};
const slope=assetId(eaves);
const span=(a:number,w:number,b:number,d:number)=>Math.min(a+w,b+d)-Math.max(a,b);
const hits=(p:Box,q:Box)=>span(p.x,p.w,q.x,q.w)>15&&span(p.z,p.d,q.z,q.d)>15&&span(p.y,p.h,q.y,q.h)>20;
const at=(p:Box)=>[p.x+p.w/2,p.y,p.z+p.d/2].map(n=>Math.round(n)/1000);
const contains=(p:Box,x:number,z:number)=>x>=p.x&&x<=p.x+p.w&&z>=p.z&&z<=p.z+p.d;

// A bounded first pass on rectangular rooms. The editor still owns validation, collision and exits.
export async function inspect(s:Studio,page:Page,pause:()=>Promise<void>,draft:boolean,angles?:Angle[]){
  const capture=draft?undefined:page.capture?.();
  const rooms=s.blocks.filter(b=>b.type==="room");
  const station=s.signs?.find(p=>p.id===s.ranger?.actor?.station);
  const hall=rooms.find(b=>station&&contains({...b,color:0},station.x,station.z))??rooms[0];
  const x=hall?hall.x+hall.w/2:(page.standing?.()?.x??0)*1000;
  const z=hall?hall.z+hall.d/2:(page.standing?.()?.z??0)*1000;
  const y=hall?.y??(page.ground(x/1000,z/1000)*1000||0);
  const v=(dx:number,h:number,dz:number)=>new Vector3(x/1000+dx,y/1000+h,z/1000+dz);
  const views:View[]=angles?angles.map(({name,eye,aim})=>{
    const from=new Vector3(...eye),to=new Vector3(...aim);
    if(from.distanceTo(to)<.1)throw Error("Look at least 10 cm from the eye.");
    return {name,eye:from,aim:to};
  }):[
    {name:"front",eye:v(-5.2,2.1,(hall?.d??6000)/2000+8),aim:v(.7,hall?2.78:.5,0)},
    {name:"hearth",eye:v(.1,1.58,2.56),aim:v(-2.15,1.12,-3.5)},
    {name:"counter",eye:v(-.55,1.58,.68),aim:v(1.55,1.23,-2.6)},
    {name:"door",eye:v(1.52,1.58,-.85),aim:v(0,1.24,4.4)}
  ];
  const issues:{code:string;answer:string;at?:number[]}[]=[];
  function flag(code:string,answer:string,p?:Box){
    if(issues.length<32&&!issues.some(i=>i.code===code&&i.answer===answer&&String(i.at)===String(p&&at(p))))
      issues.push({code,answer,...(p?{at:at(p)}:{})});
  }
  if(s.blocks.some(b=>b.frame||b.sketch))throw Error("Inspect needs rectangular pieces on the map axes.");
  if(s.blocks.length>256||(s.models??[]).reduce((n,a)=>n+a.poses.length,0)>64)throw Error("Inspect one small scene at a time.");
  const boxes:Box[]=[],walls:Box[]=[],supports:Box[]=[],objects:Box[]=[],solids:Box[]=[];
  const ports=sockets(s.blocks,s.joints);
  for(const [i,b] of s.blocks.entries()){
    for(const p of architecture(b,ports[i]).flatMap(p=>chipsOf(p))){
      const tint=p.support?b.skins?.find(k=>k.on==="floor")?.tint:undefined;
      const box={...p,color:p.accent||p.fitting?0x563d28:tint??b.tint??0xbcb6a2};
      boxes.push(box);
      if(p.support)supports.push(box);
      if(!p.detail&&!p.fitting&&!p.support)walls.push(box);
      if(b.type!=="room")solids.push(box);
    }
    // The flat ceiling slab is already present, including its through cuts.
    if(b.roof&&b.roofStyle!=="flat"&&!b.cuts?.some(c=>c.on==="ceiling")){
      const rise=roofHeight(b)-180;
      for(let side=0;side<2;side++)boxes.push({...b,x:b.x+side*b.w/2,w:b.w/2,y:b.y+b.h,h:180,
        rise:side?-rise:rise,color:0x56626a});
    }
    if(i%20===19)await pause();
  }
  for(const a of s.models??[]){
    if(a.model.parts.length>1&&a.model.glaze?.layers?.some(layer=>
      layer.noise?.[0]===textures.indexOf("wood")&&layer.opacity>=80)){
      flag("grain","Strong wood grain repeats on every piece. Use a store finish or a plain stain.");
    }
    const sizes=new Map<number,ReturnType<typeof bodyBounds>>();
    for(const p of a.poses){
      let b=sizes.get(p.scale);
      if(!b)sizes.set(p.scale,b=bodyBounds(a.model,p.scale));
      const ang=p.yaw*Math.PI/180,c=Math.cos(ang),d=Math.sin(ang),base=p.y+(p.liftMm??0);
      const w=Math.abs(c)*b.w+Math.abs(d)*b.d,l=Math.abs(c)*b.d+Math.abs(d)*b.w;
      const obj={x:p.x+b.x*c+b.z*d-w/2,y:base,z:p.z-b.x*d+b.z*c-l/2,w,h:b.h,d:l,color:0x8e6546};
      if(a.hash===slope){boxes.push({...obj,h:121,rise:c*1680});continue;}
      objects.push(obj);
      solids.push(obj); // A visible obstruction matters even when the visitor can pass through it.
      if(capture)continue;
      const scale=p.scale/100;
      for(const part of a.model.parts){
        const angle=ang+part.yaw*Math.PI/180,cos=Math.abs(Math.cos(angle)),sin=Math.abs(Math.sin(angle));
        const width=scale*(cos*part.width+sin*part.depth),depth=scale*(cos*part.depth+sin*part.width);
        boxes.push({x:p.x+scale*(part.x*c+part.z*d)-width/2,z:p.z+scale*(part.z*c-part.x*d)-depth/2,
          y:base+scale*(part.y-part.height/2),w:width,h:scale*part.height,d:depth,
          color:part.finish==="Enamel"?a.model.glaze?.color??0xa58a62:palette[part.finish]??0x966b46});
      }
    }
    await pause();
  }
  for(const p of s.signs??[])boxes.push({x:p.x-p.width/2,z:p.z,y:p.y-p.width*.12,w:p.width,h:p.width*.24,d:35,color:0x4d3824});
  for(const p of objects){
    if(walls.some(q=>hits(p,q)))flag("inside_wall","Move the object clear of the wall.",p);
    const [cx,cy,cz]=at(p);
    let floor=page.ground(cx,cz)*1000;
    for(const q of [...supports,...objects])if(q!==p&&contains(q,cx*1000,cz*1000)&&q.y+q.h<=cy*1000+35)floor=Math.max(floor,q.y+q.h);
    const hanging=rooms.some(r=>contains({...r,color:0},cx*1000,cz*1000)&&Math.abs(r.y+r.h-p.y-p.h)<=25);
    if(!hanging&&cy*1000-floor>60)flag("floating","Lower the object onto its support.",p);
  }
  for(const b of rooms){
    const door=b.door??"+Z",alongX=door.endsWith("Z"),sign=door.startsWith("+")?1:-1;
    const w=b.doorWidth??1500,h=b.doorHeight??2200;
    const cx=b.x+b.w/2+(alongX?0:sign*b.w/2),cz=b.z+b.d/2+(alongX?sign*b.d/2:0);
    const pass={w:alongX?w:900,d:alongX?900:w,x:cx-(alongX?w:900)/2,z:cz-(alongX?900:w)/2,y:b.y+120,h:1930,color:0};
    const intervals=solids.filter(p=>hits(pass,p)).map(p=>alongX?[p.x-cx,p.x+p.w-cx]:[p.z-cz,p.z+p.d-cz]).sort((a,b)=>a[0]-b[0]);
    let clear=0,end=-w/2;
    for(const [from,to] of intervals){clear=Math.max(clear,from-end);end=Math.max(end,to);}
    if(h<2100||Math.max(clear,w/2-end)<1000)flag("door_clearance","Leave one metre clear and 2.1 m overhead.",pass);
    for(const p of supports){
      if(p.h>300||p.w<800||p.d<400||p.y<b.y-400||p.y>b.y+400)continue;
      const [px,,pz]=at(p);
      if(Math.hypot(px*1000-cx,pz*1000-cz)>1400||contains({...b,color:0},px*1000,pz*1000))continue;
      const ground=page.ground(px,pz)*1000;
      if(p.y-ground>30&&!supports.some(q=>q!==p&&contains(q,px*1000,pz*1000)&&Math.abs(q.y+q.h-p.y)<30))
        flag("floating","Set the step on the ground.",p);
    }
  }
  if(hall&&station){
    const byWall=objects.some(p=>Math.min(Math.abs(p.x-hall.x),Math.abs(p.x+p.w-hall.x-hall.w))<650&&p.h<650&&p.d>=300);
    if(!byWall)flag("bench","Put a bench beside the wall.");
    if(!s.lights.some(l=>(l.color&255)>(l.color>>16)+20&&l.power>0))flag("daylight","Let cool light in at an opening.");
    if(rooms.length<2&&!hall.loft&&!hall.floors)flag("single_room","Add a snug or a gallery.");
    if(!hall.roof||hall.roofStyle!=="gable"||roofHeight(hall)<2300||!s.models?.some(a=>a.hash===slope))
      flag("roof","Give the gable a steep pitch and overhanging eaves.");
    if(!solids.some(p=>p.y+p.h>hall.y+hall.h+2000&&p.w>500&&p.d>500))flag("chimney","Carry the chimney through the roof.");
    if(!solids.some(p=>p.h>=2800&&p.w<400)||!solids.some(p=>p.w>=hall.w*.8&&p.y>=hall.y+2400))
      flag("frame","Add posts and tie beams.");
    if(!hall.fittings?.includes("door")&&!solids.some(p=>p.h>2000&&p.d<=150&&p.w>1100&&p.z>hall.z+hall.d))
      flag("door_leaf","Give the entrance a door.");
    if(!s.signs?.some(p=>p.y>hall.y+2200&&p.z>hall.z+hall.d))flag("sign","Hang a sign above the door.");
    if(!hall.skins?.some(k=>k.side==="in"&&!k.cladding))flag("plaster","Break up the timber with pale plaster.");
  }
  await pause();
  const hour=(s.atmosphere?.minutes??720)/60;
  const ambient=Math.min(1,(s.fill??100)/125)*(hour<6||hour>19 ? .25 : 1);
  const fire=s.paint?.effects?.shade?.fire??100;
  const lamps=s.lights.map(l=>({...l}));
  for(const e of s.effects??[])if(e.burst==="Fire"&&!e.channel)lamps.push({x:e.x,y:e.y+400,z:e.z,color:0xffa34b,range:3200,power:fire*.19});
  if(hall&&lamps.some(l=>l.power>=24&&l.range>=3000&&(l.color>>16)>1.18*(l.color>>8&255)))
    flag("too_orange","Reduce the orange lamp and shorten its reach.");
  if(!capture)for(const b of boxes){
    const c=[b.color>>16,b.color>>8&255,b.color&255].map(n=>n*ambient);
    for(const l of lamps){
      const distance=Math.hypot(l.x-b.x-b.w/2,l.y-b.y-b.h/2,l.z-b.z-b.d/2);
      if(distance>=l.range)continue;
      const strength=Math.min(1,l.power/66*(1-distance/l.range));
      for(let i=0;i<3;i++)c[i]=Math.min(255,c[i]+strength*(l.color>>(16-8*i)&255));
    }
    b.color=c[0]<<16|c[1]<<8|Math.round(c[2]);
  }
  // The fire itself stays visible even in a dark draft.
  for(const e of s.effects??[])if(e.burst==="Fire"&&!e.channel)
    boxes.push({x:e.x-190,y:e.y,z:e.z-120,w:380,h:430,d:240,color:0xffcc65});
  if(!capture&&angles){
    // Use the same ground samples around the requested view before and after.
    const step=1500,origin=views[0].aim;
    const ground=(x:number,z:number)=>page.ground(x/1000,z/1000)*1000;
    let previous:number[]=[];
    for(let j=-8;j<=8;j++){
      const row:number[]=[],z=Math.round(origin.z*1000)+step*j;
      for(let i=-8;i<=8;i++){
        const x=Math.round(origin.x*1000)+step*i;
        row.push(ground(x,z));
        const k=row.length-1;
        if(previous.length&&k){
          const corners=[previous[k-1],previous[k],row[k-1],row[k]];
          if(corners.every(Number.isFinite))boxes.push({x:x-step,z:z-step,w:step,d:step,y:0,h:0,corners,
            color:corners[0]-corners[3]>60?0x6d8354:corners[3]-corners[0]>60?0x475e47:0x637e56});
        }
      }
      previous=row;
      if(j%4===0)await pause();
    }
    for(const m of s.marks??[])if(m.kind==="river"){
      for(let i=1;i<m.points.length&&i<64;i++){
        const [x,z,y]=m.points[i-1],[u,v,h]=m.points[i];
        const count=Math.min(80,Math.ceil(Math.hypot(x-u,z-v)/m.radius));
        for(let j=0;j<=count;j++){
          const t=j/(count||1),px=x+(u-x)*t,pz=z+(v-z)*t;
          boxes.push({x:px-m.radius,z:pz-m.radius,y:y+t*(h-y),w:m.radius*2,h:5,d:m.radius*2,color:0x497e95});
        }
      }
    }
  }
  const images=await pictures(views,boxes,async()=>{
    await pause();
    if(capture&&!page.capture?.())throw Error("Leave the overview and inspect again in the solo rehearsal.");
  },ambient,capture);
  for(const p of images){
    if(p.tooOrange)flag("too_orange","Too orange in the "+p.name+" view. Reduce warm spill.");
    if(p.tooDark)flag("too_dark","Too dark in the "+p.name+" view. Raise fill or open a window.");
  }
  await pause();
  return {ok:true,draft,lighting:capture?(images.some(p=>p.tooOrange||p.tooDark)?"failed":"passed"):"unmeasured",source:capture?"Rendered world":"Plan view · approximate surfaces and light",images,issues};
}
