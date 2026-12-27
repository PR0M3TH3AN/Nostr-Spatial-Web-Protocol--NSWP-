import {furnitureModels} from "./furniture-models.js";

let cards:HTMLImageElement|undefined;
export async function prepareCards(){
  const sheet=new Image();
  sheet.src="./model-cards.png";
  await sheet.decode();
  cards=sheet;
}

// The same illustrations fit a wrist tile and a wide desktop card.
export function picture(id:string, piece=false){
  const canvas=document.createElement("canvas");
  canvas.width=384;canvas.height=216;
  const g=canvas.getContext("2d")!;
  g.scale(2,2);
  const box=(color:string,x:number,y:number,w:number,h:number)=>{
    g.fillStyle=color;g.fillRect(x,y,w,h);
  };
  const line=(color:string,...points:number[])=>{
    g.fillStyle=color;g.beginPath();
    for(let i=0;i<points.length;i+=2)g.lineTo(points[i],points[i+1]);
    g.closePath();g.fill();
  };
  box("#27383c",0,0,192,108);
  if(id==="cabin"){
    box("#bacdbc",0,0,192,108);
    line("#637f74",0,42,35,10,69,47,143,18,192,42,192,88,0,88);
    box("#56858a",0,64,192,44);
    for(let i=0;i<24;i++)box("#8db5ac",i*73%192,68+i*7%39,15,1);
    line("#364b40",0,58,132,65,159,78,0,94);
    for(const x of [9,28,151,165,184])line("#223f37",x-14,69,x,x%28+5,x+14,69);
    box("#ae7043",46,31,62,49);box("#795036",108,32,30,46);
    line("#a76742",46,32,77,10,108,32);
    line("#343e41",39,35,76,6,115,35,107,35,76,14,46,35);
    line("#485457",76,6,112,9,144,35,110,35);
    for(const x of [54,86,117])box("#ffdb83",x,54,13,13);
    box("#ffdb83",70,28,13,14);box("#4d3225",70,54,13,26);
    for(const x of [46,105])box("#493832",x,34,3,46);
    box("#493832",44,46,96,4);
  }else if(!piece && id==="lantern"){
    box("#435069",0,0,192,108);
    box("#ed9265",0,40,192,42);
    for(const x of [5,27,145,164,183])line("#27353b",x-18,80,x,x%27+10,x+18,80);
    box("#4a4a39",0,76,192,32);
    line("#9d7a55",70,76,84,76,122,108,43,108);
    const timber="#372823";
    box(timber,44,18,9,32);
    for(const [x,y] of [[40,48],[98,29]]){
      box("#b77e50",x,y,60,80-y);
      line("#422b29",x-9,y,x+30,y-26,x+68,y);
      for(const dx of [0,17,39,56])box(timber,x+dx,y,4,80-y);
      for(let v=78;v>y;v-=23)box(timber,x,v,60,4);
      for(const dx of [5,44])box("#ffdc82",x+dx,61,11,13);
      box("#ffcf66",x+24,y+6,12,15);
    }
    box(timber,62,55,17,27);box("#ffe995",84,54,6,9);
    for(const x of [0,110]){
      box("#352720",x,88,80,4);
      for(let i=3;i<80;i+=18)box("#352720",x+i,83,5,17);
    }
  }else if(id==="bunker"){
    line("#5b6966",0,0,192,0,135,45,57,45);
    line("#465452",0,108,70,58,122,58,192,108);
    for(let i=0;i<5;i++){
      const a=10+13*i;
      box("#192525",a,i*9,6,108-18*i);
      box("#192525",176-i*13,i*9,6,108-18*i);
      box("#ffe4ac",68+i*5,6+i*8,56-i*10,3);
    }
    box("#768680",74,40,44,35);box("#233438",81,44,30,31);
    box("#ec9d44",84,48,24,4);box("#83928b",94,57,4,14);
    line("#bf7640",0,11,74,42,74,46,0,19);
  }else if(id==="speed"){
    g.lineWidth=9;
    for(let i=0;i<12;i++){
      g.strokeStyle=i>8?"#f5aa66":"#90d9c3";g.beginPath();
      g.arc(96,83,59,Math.PI+i*.26,Math.PI+i*.26+.2);g.stroke();
    }
    line("#ffebc8",91,81,135,43,101,87);
    box("#ffebc8",91,78,10,10);
  }else{
    const i=Object.keys(furnitureModels).indexOf(id==="models"?"chair":id);
    if(cards&&i>=0)g.drawImage(cards,i%3*384,Math.floor(i/3)*216,384,216,0,0,192,108);
  }
  return canvas;
}
