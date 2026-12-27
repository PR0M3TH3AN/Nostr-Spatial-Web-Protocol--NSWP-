import { roomFittings } from "./new-kinds.js";
import type { Block } from "./voxel/studio.js";
import { fittings,type Fitting } from "./voxel/fittings.js";

export const labels={skirting:"Skirting",cornice:"Ceiling trim",frames:"Opening frames",door:"Heavy door"};
export function setFittings(b:Block,list:Fitting[]){
  if(!roomFittings.open)throw Error("Room pieces aren't open in this build.");
  if(!Array.isArray(list)||fittings.filter(k=>list.includes(k)).length!==list.length)throw Error("Choose each fitting once.");
  if(list.length)b.fittings=list.slice();else delete b.fittings;
}

export function fittingPicture(name:Fitting){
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
    }else{
      const y=name==="skirting"?58:0;
      box(0,y,112,20,"#604129");box(0,y+4,112,5,"#ba844f");box(0,y+3,112,2,"#f1c283");
    }
    return canvas;
  };
}
