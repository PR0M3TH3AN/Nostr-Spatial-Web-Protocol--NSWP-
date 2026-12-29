import { roomFittings } from "./new-kinds.js";
import type { Block } from "./voxel/studio.js";
import { fittings,type Fitting } from "./voxel/fittings.js";
import {stair,variable,type Piece,type Placement} from "./voxel/placed.js";
import {wallLength} from "./voxel/openings.js";
import type {Face} from "./voxel/studio.js";

export const labels={skirting:"Skirting",cornice:"Ceiling trim",frames:"Opening frames",door:"Heavy door"};
export function setFittings(b:Block,list:Fitting[]){
  if(!roomFittings.open)throw Error("Room pieces aren't open in this build.");
  if(!Array.isArray(list)||fittings.filter(k=>list.includes(k)).length!==list.length)throw Error("Choose each fitting once.");
  if(list.length)b.fittings=list.slice();else delete b.fittings;
}

export function fittingPicture(name:Fitting|Piece){
  let canvas:HTMLCanvasElement;
  return ()=>{
    if(canvas)return canvas;
    canvas=document.createElement("canvas");canvas.width=112;canvas.height=88;
    const c=canvas.getContext("2d")!;
    const box=(x:number,y:number,w:number,h:number,color:string)=>{c.fillStyle=color;c.fillRect(x,y,w,h);};
    box(0,0,112,88,"#ab9883");
    box(0,78,112,10,"#66503a");
    if(name==="frames"||name==="door"){
      box(24,10,64,68,"#553e2b");box(31,16,50,62,"#85b5c8");
      box(20,7,72,5,"#eac38c");box(26,14,3,64,"#dba86e");box(83,14,3,64,"#dba86e");
      if(name==="frames"){
        box(31,53,50,22,"#8da766");box(31,66,50,12,"#c6a481");
        box(20,61,72,6,"#7f5330");box(20,61,72,2,"#efc791");
      }else{
        box(31,16,50,62,"#39464b");
        for(const y of [20,68])box(31,y,50,5,"#879e9f");
        box(37,35,6,20,"#b79965");box(39,37,3,16,"#fff0c0");
      }
    }else if(name==="shelf"){
      for(const x of [23,80]){
        box(x,38,8,30,"#3b3933");box(x+5,41,8,12,"#cf9346");
      }
      box(8,26,96,16,"#77422a");box(8,25,96,5,"#f8cd8e");
    }else if(name==="pipe"||name==="cable"){
      if(name==="pipe"){
        box(0,29,112,30,"#214748");box(0,30,112,20,"#477d7d");box(0,34,112,5,"#7db9ad");
      }else for(let i=0;i<3;i++)box(0,26+i*13,112,10,i===1?"#cf792b":"#313740");
      for(const x of [16,84]){
        box(x,19,14,50,"#32474f");box(x+2,21,10,38,"#afc9c9");box(x+2,28,10,8,"#eff");
      }
    }else if(name==="lamp"){
      box(33,9,46,67,"#393735");box(36,16,40,50,"#ffefb4");
      for(const y of [12,61])box(28,y,56,10,"#ac6e32");
      for(const x of [40,68])box(x,22,4,39,"#634832");
    }else if(name==="vent"){
      box(14,14,84,56,"#485455");box(19,19,74,46,"#1d2a30");
      for(let i=0;i<5;i++)box(21,22+i*9,70,5,"#90a5a2");
    }else if(name==="plate"){
      box(12,19,88,50,"#fff2cd");box(15,22,82,44,"#1b545e");
      c.strokeStyle="#fff5de";c.lineWidth=6;c.beginPath();c.moveTo(80,44);c.lineTo(28,44);
      c.moveTo(44,31);c.lineTo(28,44);c.lineTo(44,57);c.stroke();
    }else if(name==="rail"||name==="edge"){
      for(let i=0;i<4;i++){
        const x=i*28,y=40+i*11;
        box(x,y,28,88-y,"#465055");
        if(name==="edge")box(x,y,28,4,"#f6af49");
        else box(x+9,y-30,5,30,"#304047");
      }
      if(name==="rail"){
        c.lineWidth=8;c.strokeStyle="#dce3de";c.beginPath();c.moveTo(6,8);c.lineTo(102,46);c.stroke();
      }
    }else{
      c.translate(0,44);c.transform(1,-.16,0,1,0,9);
      const y=name==="skirting"?-5:-21;
      box(0,y+(name==="skirting"?20:-60),112,60,"#564537");
      box(0,y-3,112,26,"#463128");
      box(0,y,112,20,"#604129");box(0,y+4,112,5,"#ba844f");box(0,y+3,112,2,"#f1c283");
      box(0,y+16,112,2,"#996e43");box(0,y+9,112,2,"#3b261c");
    }
    return canvas;
  };
}


export function setPlaced(b:Block,list:Placement[]){
  if(!roomFittings.open)throw Error("Room pieces aren't open in this build.");
  if(list.length)b.placed=list.slice();else delete b.placed;
}
export function pointedPiece(b:Block,on:Face,kind:Piece,[x,h]:number[],length?:number):Placement{
  const span=wallLength(b,on);
  if(stair(kind))return {on,kind,u:kind==="edge"?0:x<span/2?-1:1,y:0};
  const snap=(v:number)=>Math.round(v/50)*50;
  const u=Math.abs(x-span/2)<75?Math.round(span/2):snap(x);
  const y=b.placed?.find(p=>p.on===on&&!stair(p.kind)&&Math.abs(p.y-h)<65)?.y??snap(h);
  return {kind,on,u,y,...(variable(kind)?{length:length??(kind==="shelf"?1000:Math.min(20000,span-2*b.thickness))}:{})};
}
