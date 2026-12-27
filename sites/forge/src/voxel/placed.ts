import type {Block,Face,Lamp,Studio} from "./studio.js";
import {toPlan} from "./frame.js";
import {sockets} from "./joints.js";
import {wallRuns} from "./architecture.js";
import {stairWidth,wallLength,walls} from "./openings.js";
import {stairCount} from "./sketch.js";
import {strips} from "./face-cuts.js";
import {split,type Run} from "./fittings.js";

export const kinds=["shelf","pipe","cable","lamp","vent","plate","edge","rail"] as const;
export type Piece=typeof kinds[number];
export const names={shelf:"Shelf",pipe:"Pipe",cable:"Cable run",lamp:"Wall lamp",vent:"Vent",plate:"Sign plate",edge:"Stair edge",rail:"Handrail"};
export type Placement={kind:Piece;on:Face;u:number;y:number;length?:number};
export const variable=(k:Piece)=>k==="shelf"||k==="pipe"||k==="cable";
export const stair=(k:Piece)=>k==="edge"||k==="rail";
export const perRoom=24;
export function lampCount(s:Studio){
  let n=s.lights.length;
  for(const b of s.blocks)for(const p of b.placed??[])if(p.kind==="lamp")n++;
  return n;
}
export function readPlaced(b:Block):Placement[]|undefined{
  const list=b.placed;
  if(list===undefined)return;
  if(b.type!=="room"||b.sketch||b.loft||!Array.isArray(list)||!list.length||list.length>perRoom)
    throw Error("Fit 1 to 24 pieces to a rectangular room without a loft.");
  return list.map((p,i)=>{
    if(!p||!kinds.includes(p.kind)||!walls.includes(p.on)||!Number.isSafeInteger(p.u)||!Number.isSafeInteger(p.y)||
        Object.keys(p).some(key=>!["kind","on","u","y","length"].includes(key)))throw Error("Invalid room piece.");
    const {kind,on,u,y,length}=p;
    if(variable(kind)?length===undefined||!Number.isSafeInteger(length)||length<400||length>20000:length!==undefined)
      throw Error("Only shelves, pipes and cables take a length of 0.4 to 20 m.");
    if(stair(kind)&&(!b.steps||on!==(b.door??"+Z")||y!==0||(kind==="rail"?Math.abs(u)!==1:u!==0)))
      throw Error("Fit stair pieces at the entrance with steps.");
    if(list.slice(0,i).some(q=>q.on===on&&q.u===u&&q.y===y))throw Error("Choose a free position.");
    return {kind,on,u,y,...(length===undefined?{}:{length})};
  });
}

// Local coordinates along the wall, up from the floor and into the room (mm).
export type Point=[number,number,number];
export type Profile={color:number;a:Point;b:Point;radius?:number;diffuser?:true};
type Detail={owner:number;placement:Placement;profiles:Profile[];triangles:number};
export function at(b:Block,on:Face,[u,y,v]:Point):Point{
  const x=on.endsWith("X"),q=on[0]==="+"?(x?b.w:b.d)-b.thickness-v:b.thickness+v;
  const p=toPlan(b.frame,b.x+(x?q:u),b.z+(x?u:q));
  return [p.x,b.y+y,p.z];
}

// Clip to the same wall intervals used by the shell and its casing.
type Support={on:Face;left:number;right:number;low:number;high:number};
function spans(b:Block,r:Run,p:Placement,occupied:Support[],bridges:Support[]){
  const {kind:k,u,y}=p,t=b.thickness,span=wallLength(b,p.on);
  const w=p.length??(k==="vent"?640:k==="plate"?460:240);
  const half=({shelf:30,pipe:80,cable:70,lamp:245,vent:210,plate:125,edge:0,rail:0})[k];
  const low=y-(k==="shelf"?260:half),high=y+half;
  if(low<(b.fittings?.includes("skirting")?130:0)||high>b.h-(b.fittings?.includes("cornice")?110:0)||u<t||u>span-t)return [];
  const left=Math.max(t,u-w/2),right=Math.min(span-t,u+w/2);
  let parts:[number,number][]=[[left,right]];
  const lip=b.fittings?.includes("frames")||b.trim?100:12;
  const gaps:Support[]=[];
  function avoid(a:number,end:number,sill:number,head:number){
    gaps.push({on:p.on,left:a-lip,right:end+lip,low:sill-lip,high:head+lip});
    if(sill-lip<high&&head+lip>low)parts=split(parts,a-lip,end+lip);
  }
  for(const o of r.bays)avoid(o.center-o.width/2,o.center+o.width/2,o.sill,o.head);
  for(const c of b.cuts??[])if(c.on===p.on)for(const s of strips(b,c)){
    const x=p.on.endsWith("X"),a=x?s.z-b.z:s.x-b.x;
    avoid(a,a+(x?s.d:s.w),s.y-b.y,s.y-b.y+s.h);
  }
  if(!p.length&&(parts.length!==1||parts[0][1]-parts[0][0]!==w))return [];
  const fits=parts.filter(([a,end])=>end-a>=(k==="shelf"?350:180));
  for(const [left,right] of fits){
    if(occupied.some(q=>q.on===p.on&&high>q.low&&low<q.high&&left<q.right&&right>q.left))
      throw Error("Leave space between the pieces on this wall.");
    occupied.push({on:p.on,left,right,low,high});
  }
  if(k==="pipe"||k==="cable")for(let i=1;i<fits.length;i++){
    const left=fits[i-1][1]-90,right=fits[i][0]+90;
    const across=(q:Support)=>q.on===p.on&&q.left<right+half&&q.right>left-half;
    const top=Math.max(...gaps.filter(q=>across(q)&&q.low<high&&q.high>low).map(q=>q.high))+half+20;
    if(!Number.isFinite(top)||top+half>b.h-(b.fittings?.includes("cornice")?110:20))continue;
    if(occupied.some(q=>across(q)&&q.low<top+half&&q.high>high))continue;
    if(gaps.some(q=>across(q)&&q.low<top+half&&q.high>high&&
      (q.high>top-half||q.left<left+half||q.right>right-half)))continue;
    if(left-fits[i-1][0]<90||fits[i][1]-right<90)continue;
    fits[i-1][1]=left;fits[i][0]=right;
    bridges.push({on:p.on,left,right,low:y,high:top});
    occupied.push({on:p.on,left:left-half,right:right+half,low:high,high:top+half});
  }
  return fits;
}

export function compileDetails(blocks:Block[],joints?:Studio["joints"]){
  const items:Detail[]=[],lamps:Lamp[]=[];
  const count=blocks.reduce((n,b)=>n+(b.placed?.length??0),0);
  if(count>128)throw Error("Limit of 128 placed room pieces.");
  if(!count)return {items,lamps};
  const ports=sockets(blocks,joints);
  let total=0;
  blocks.forEach((b,owner)=>{
    if(!b.placed)return;
    const runs=wallRuns(b,ports[owner]);
    let triangles=0;
    const occupied:Support[]=[];
    for(const placement of b.placed){
      const {kind:k,on,u,y}=placement,run=runs.find(r=>r.side===on);
      const bridges:Support[]=[];
      const ranges=run&&!stair(k)?spans(b,run,placement,occupied,bridges):[];
      if(!run||!stair(k)&&!ranges.length)throw Error(names[k]+" needs clear backing. Move or remove it first.");
      const profiles:Profile[]=[];
      const start=triangles;
      function emit(profile:Profile){
        const n=profile.radius?32:12;
        total+=n;triangles+=n;
        if(total>16384||triangles>4096)throw Error("Room piece triangle limit. Shorten a run or remove a piece.");
        profiles.push(profile);
      }
      function box(color:number,x:number,h:number,v:number,w:number,height:number,depth:number){
        emit({color,a:[x-w/2,h-height/2,v-depth/2],b:[x+w/2,h+height/2,v+depth/2]});
      }
      const rod=(color:number,a:Point,b:Point,radius:number)=>emit({color,a,b,radius});
      const dark=0x303c42,steel=0x93a5a1,brass=0xcc8c40,light=0xffe5ac;
      if(stair(k)){
        const steps=b.steps!,n=stairCount(steps),wide=stairWidth(b);
        const centre=wallLength(b,on)/2,x=centre+u*(wide/2-48);
        const height=(i:number)=>-Math.round((i+1)*steps/(n+1)),v=(i:number)=>-b.thickness-320*i-240;
        for(let i=0;i<n;i++){
          const h=height(i);
          if(k==="edge"){
            box(brass,x,h+4,v(i)-52,wide,8,56);
            box(dark,x,h-18,v(i)-84,wide,36,8);
          }else if(i%2===0||i===n-1){
            box(dark,x,h+450,v(i),42,900,42);
            box(steel,x,h+16,v(i),90,32,90);
            box(brass,x,h+850,v(i),52,42,52);
          }
        }
        if(k==="rail")rod(steel,[x,height(0)+900,v(0)+18],[x,height(n-1)+900,v(n-1)-18],35);
      }
      for(const {left,right,high} of bridges){
        if(k==="pipe")rod(0x49918c,[left,high,116],[right,high,116],56);
        else for(const j of [-1,0,1])box(j===0?brass:dark,(left+right)/2,high+j*38,46,right-left,30,36);
        for(const x of [left,right]){
          if(k==="pipe")rod(0x49918c,[x,y,116],[x,high,116],56);
          else for(const j of [-1,0,1])box(j===0?brass:dark,x+j*38,(y+high)/2,46,30,high-y,36);
          for(const h of [y,high])box(steel,x,h,k==="pipe"?110:40,140,140,k==="pipe"?144:80);
        }
      }
      for(const [a,end] of ranges){
        if(k==="pipe"||k==="cable")for(const x of [a,end]){
          if(!bridges.some(q=>q.left===x||q.right===x))
            box(steel,x,y,k==="pipe"?96:40,28,152,k==="pipe"?192:80);
        }
        const w=end-a,m=(a+end)/2;
        if(k==="shelf"){
          box(0x87502f,m,y,144,w,54,288);
          box(0xd49c5d,m,y+12,294,w,18,12);
        }else if(k==="pipe"){
          rod(0x49918c,[a,y,116],[end,y,116],56);
        }else if(k==="cable"){
          for(const j of [-1,0,1])box(j===0?brass:dark,m,y+j*38,46,w,30,36);
        }
        if(placement.length){
          const spacing=k==="cable"?750:1000;
          const supports=w<260?1:Math.ceil((w-160)/spacing)+1;
          for(let i=0;i<supports;i++){
            const x=supports===1?m:a+80+(w-160)*i/(supports-1);
            if(bridges.some(q=>Math.abs(q.left-x)<90||Math.abs(q.right-x)<90))continue;
            if(k==="shelf"){
              box(dark,x,y-135,22,48,216,44);
              box(dark,x,y-48,133,48,42,190);
              box(brass,x,y-99,73,34,60,58);
            }else if(k==="pipe"){
              box(dark,x,y,35,65,108,70);
              rod(steel,[x-23,y,116],[x+23,y,116],68);
            }else box(steel,x,y,38,32,132,76);
          }
        }else if(k==="vent"){
          box(steel,u,y,20,640,420,40);
          box(dark,u,y,46,580,360,12);
          for(let j=-2;j<=2;j++)box(0x708889,u,y+j*64,70,565,24,40);
          for(const i of [-1,1])for(const j of [-1,1])box(dark,u+i*302,y+j*192,44,14,14,8);
        }else if(k==="plate"){
          box(light,u,y,12,460,250,24);
          box(0x185860,u,y,28,434,224,8);
          box(light,u,y,36,300,36,8);
          for(let j=1;j<=3;j++)for(const s of [-1,1])box(light,u-140+j*26,y+s*j*22,36,46,26,8);
        }else if(k==="lamp"){
          box(dark,u,y,35,186,440,70);
          emit({color:light,a:[u,y-170,142],b:[u,y+170,142],radius:88,diffuser:true});
          for(const j of [-1,1]){
            rod(brass,[u,y+j*168,142],[u,y+j*212,142],112);
            box(dark,u+j*90,y,165,10,350,18);
          }
          const [x,h,z]=at(b,on,[u,y,142]);
          lamps.push({x:Math.round(x),y:Math.round(h),z:Math.round(z),color:0xffcd91,power:3,range:4300});
        }
      }
      items.push({owner,placement,profiles,triangles:triangles-start});
    }
  });
  return {items,lamps};
}
