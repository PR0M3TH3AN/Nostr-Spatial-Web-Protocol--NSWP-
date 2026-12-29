import { offered } from "./decal-data.js";
import { decalSheet } from "./decals.js";
import { buildMode } from "./build-mode.js";
import { track } from "./build-tools.js";
import type { UiAction } from "nswp-sdk/ui";
import type { Forge } from "./forge.js";
import { choices,construction,forms,profiles } from "./catalog.js";
import { restyle } from "./kits.js";
import { doorFits, front, type Host } from "./voxel/openings.js";
import { faces,roofStyles, type Block, type Studio } from "./voxel/studio.js";

export const replaces = /^fg-(turn|room-(kit|window-profile|shape|flight|rise|bay|steps|base|windows|trim|roof))$/;

function picture(group:string,key:string) {
  let picture:HTMLCanvasElement;
  return ()=>{
    if(picture)return picture;
    picture=document.createElement("canvas"); picture.width=picture.height=96;
    const g=picture.getContext("2d")!;
    const rect=(x:number,y:number,w:number,h:number,c:string)=>{g.fillStyle=c;g.fillRect(x,y,w,h)};
    const poly=(color:string,...points:number[])=>{
      g.beginPath();for(let i=0;i<points.length;i+=2)g.lineTo(points[i],points[i+1]);
      g.closePath(); g.fillStyle=color; g.fill();
    };
    const light="#ecdfc8",gold="#e9ad63",dark="#273848",glass="#89c1d4";
    rect(0,0,96,96,"#1b242e");
    if(group==="window"&&key!=="auto"){
      const form=forms[key as keyof typeof forms];
      const w=form.window/44,h=(form.head-form.sill)/44;
      rect(5,11,86,74,light);rect(45-w/2,45-h/2,w+6,h+6,dark);
      rect(48-w/2,48-h/2,w,h,glass);rect(47,48-h/2,2,h,dark);
      rect(44-w/2,52+h/2,w+8,3,gold);
    }else if(group==="stairs"){
      if(key==="right"){g.translate(96,0);g.scale(-1,1);}
      for(let i=0;i<6;i++){rect(10+i*12,68-i*10,12,15+i*10,light);rect(9+i*12,65-i*10,14,5,gold);}
    }else if(group==="rise"||group==="bay"){
      const w=group==="bay"?Number(key)/24:46,h=group==="rise"?Number(key)/48:48;
      rect(45-w/2,82-h,w+6,h+3,light);rect(48-w/2,85-h,w,h-5,glass);
      rect(46,82-h,4,h,dark);
      if(group==="bay")rect(48-w/2,9,w,4,gold);else rect(13,82-h,4,h,gold);
    }else{
      const color=({timber:"#bd865d",tower:"#abb6bf",hull:"#739492",civic:"#dbc29e"} as Record<string,string>)[key]??light;
      rect(15,38,66,38,color);
      if(key==="base")rect(10,76,76,10,gold);
      if(key==="steps")for(let i=0;i<3;i++)rect(38-i*4,73+i*5,20+i*8,4,gold);
      const style=group==="roof"?key:key==="timber"?"gable":key==="civic"?"hip":"flat";
      if(style==="hip")poly(gold,8,38,31,15,65,15,88,38);
      else if(style==="gable")poly(gold,8,38,48,10,88,38);
      else if(style==="shed")poly(gold,8,38,88,15,88,38);
      else if(style!=="auto")rect(10,31,76,7,gold);
      const h=key==="tower"?26:key==="hull"?9:17;
      rect(39,48,18,26,dark);
      for(const x of [20,60]){
        rect(x-2,54-h/2,20,h+4,key==="trim"?gold:dark);
        rect(x,56-h/2,16,h,glass);
        if(key==="timber"||key==="civic")rect(x+7,56-h/2,2,h,dark);
        if(key==="civic")rect(x,55,16,2,dark);
      }
      if(key==="auto"){rect(34,17,28,4,gold);rect(34,25,28,4,gold);}
    }
    return picture;
  };
}
type Change=(apply:(s:Studio)=>void)=>Promise<void>;
export function buildChoices(f:Forge,add:(row:UiAction)=>void,change:Change,wall:()=>Host){
  const b=f.blockout,p=()=>b.selectedBlock!;
  const hidden=()=>!b.building||b.tool!=="select"||b.selectedBlock?.type!=="room";
  const title=(group:string,label:string,hide=()=>false)=>add({id:"fg-room-title-"+group,label,kind:"line",hidden:()=>hidden()||hide(),act(){}});
  const card=(group:string,id:string,label:string,on:(room:Block)=>boolean,set:(room:Block,s:Studio)=>void,hide=()=>false)=>{
    add({id:"fg-room-card-"+group+"-"+id,label,kind:"tile",picture:picture(group,id),
      hidden:()=>hidden()||hide(),on:()=>!hidden()&&on(p()),act:()=>change(s=>set(s.blocks[b.pick!.index],s))});
  };
  // The desktop piece panel already has direct menus for a brush before it is drawn.
  // Put the choices themselves within reach of a ray, without cycling through sizes.
  const newBrush=()=>!f.inXR||!b.building||!(b.tool==="room"||b.tool==="wall"||b.tool==="floor");
  const door={Auto:"Auto","-X":"Left","+X":"Right","-Z":"Back","+Z":"Front"};
  for(const face of ["Auto",...faces] as const)add({
    id:"fg-new-card-door-"+(face==="Auto"?0:1+faces.indexOf(face)),label:door[face]+" door",
    hidden:()=>newBrush()||b.tool!=="room"||b.tracing,on:()=>b.door===face,act(){b.door=face;f.refreshActions();}
  });
  construction.forEach(({settings},i)=>add({
    id:"fg-new-card-preset-"+i,label:i?"Fine":"Standard",hidden:newBrush,
    on:()=>b.height===settings.height&&b.thickness===settings.thickness&&b.snap===settings.snap,
    act(){b.profile=undefined;Object.assign(b,settings);f.refreshActions();}
  }));
  for(const mm of choices.snap)add({id:"fg-new-card-grid-"+mm,label:mm/1000+" m grid",
    hidden:()=>!f.inXR||!b.building||b.free||!b.tool||b.tool==="light",
    on:()=>b.snap===mm,act(){b.snap=mm;f.refreshActions();}});
  title("look","Room style");
  const names={auto:"Plain",timber:"Timber",hull:"Ship",tower:"Tower",civic:"Civic"};
  for(const profile of [undefined,...profiles]){
    const key=profile??"auto";
    card("look",key,names[key],r=>r.profile===profile,(_,s)=>{restyle(s,b.pick!.index,profile,false);b.profile=profile;});
  }
  title("parts","Room parts");
  for(const [key,label] of [["roof","Roof"],["base","Base"],["steps","Steps"],["trim","Trim"],["windows","Windows"]] as const)
    card("parts",key,label,r=>!!r[key],r=>{
      if(r[key]){delete r[key];if(key==="roof"){delete r.roofStyle;delete r.roofPitch;}}
      else if(key==="base"||key==="steps")r[key]=f.supportDepth(r,key==="steps");
      else r[key]=true;
    });
  title("roof","Roof shape",()=>!p().roof);
  for(const style of [undefined,...roofStyles]){
    const key=style??"auto";
    card("roof",key,style?key[0].toUpperCase()+key.slice(1):"By style",r=>r.roofStyle===style,r=>{
      if(style)r.roofStyle=style;else{delete r.roofStyle;delete r.roofPitch;}
    },()=>!p().roof);
  }
  title("window","Window size",()=>!p().windows);
  for(const profile of [undefined,...profiles]){
    const key=profile??"auto";
    card("window",key,profile?names[key]:"By style",r=>r.openingProfile===profile,r=>{
      if(profile)r.openingProfile=profile;else delete r.openingProfile;
    },()=>!p().windows);
  }
  title("stairs","Loft stairs",()=>!p().loft);
  for(const side of ["left","right"] as const)card("stairs",side,side==="left"?"Left":"Right",r=>r.loft?.side===side,r=>r.loft!.side=side,()=>!p().loft);
  for(const [key,label,values] of [["rise","Floor rise",[2700,3000,3300,3600]],["bay","Window width",[700,900,1200,1400,1600]]] as const){
    const hide=()=>!p().loft||key==="bay"&&!p().windows;
    title(key,label,hide);
    for(const n of values)card(key,String(n),n/1000+" m",r=>r.loft?.[key]===n,r=>{
      if(key==="rise")r.h+=n-r.loft!.rise;
      r.loft![key]=n;
    },hide);
  }
  add({id:"fg-room-wall-entrance",label:"Move entrance here",hidden:()=>hidden()||front(p())===wall()||!!p().gone?.includes(wall()),
    act:()=>change(s=>{
      const r=s.blocks[b.pick!.index],w=wall();
      if(!doorFits(r,w))throw Error("The entrance needs more space.");
      if(typeof w==="number")r.sketch!.entrance=w;else r.door=w;
      if(r.steps)r.steps=f.supportDepth(r,true);
    })});
}

// Sample the same drawings used in the world. Keep only tiny thumbnails after opening.
let thumbnails:HTMLCanvasElement[]|undefined;
export function decalPicture(name:string){
  if(!thumbnails){
    const atlas=decalSheet(offered.length);
    thumbnails=offered.map((_,i)=>{
      const image=document.createElement("canvas");image.width=image.height=64;
      const g=image.getContext("2d")!;
      g.fillStyle="#c5bbae";g.fillRect(0,0,64,64);
      g.drawImage(atlas,i*256,0,256,256,0,0,64,64);
      return image;
    });
  }
  return thumbnails[offered.findIndex(n=>n===name)];
}
export function decalChoices(f:Forge,add:(row:UiAction)=>void){
  for(const kind of offered)add({id:"fg-decal-card-"+kind,label:kind,kind:"tile",picture:()=>decalPicture(kind),
    hidden:()=>!f.blockout.building||f.blockout.tool!=="decal",on:()=>f.stickers.kind===kind&&!f.stickers.erase,
    act(){
      const s=buildMode(f);
      f.stickers.kind=kind;f.stickers.erase=false;
      track(s.stamps,kind);s.update();
    }});
}
