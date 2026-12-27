import type { UiAction } from "nswp-sdk/ui";
import type { SurfaceCoats } from "./surface-coats.js";
import type { Response } from "./surface-response.js";
import type { Block } from "./voxel/studio.js";
import { hosts, walls } from "./voxel/openings.js";

type Slider=(id:string,label:string,hide:()=>boolean,get:()=>number,put:(n:number)=>void,
  max?:number,min?:number,format?:(n:number)=>string)=>void;

const labels={brush:"Brushed steel",lacquer:"Lacquered oak",leather:"Worn leather",linen:"Linen"};

// Draw once, when the swatch scrolls into view. No second 3D renderer.
function swatch(mode:Response){
  let canvas:HTMLCanvasElement|undefined;
  return ()=>{
    if(canvas)return canvas;
    const c=canvas=document.createElement("canvas");
    c.width=c.height=80;
    const g=c.getContext("2d")!, steel=mode==="brush";
    const light=g.createLinearGradient(0,0,80,steel?20:54);
    const colors=mode==="leather" ? ["#542b19","#804124","#a05c36","#844623","#482316"] :
      mode==="linen" ? ["#b5a282","#d9c8a7","#eadfc5","#d4c4a6","#b3a487"] :
      steel ? ["#293641","#94a2ae","#edf5fa","#778a97","#374752"] :
      ["#56311d","#aa6131","#f4ad61","#9c4e24","#562d1b"];
    colors.forEach((s,i)=>light.addColorStop(i/4,s));
    g.fillStyle=light;
    g.fillRect(0,0,80,80);
    if(mode==="linen" || mode==="leather"){
      for(let y=0;y<80;y+=3)for(let x=0;x<80;x+=3){
        if(mode==="linen"){
          const cross=(x+y)%2===0;
          g.fillStyle=cross ? "#fff7df90" : "#61442b50";
          g.fillRect(x,y,cross?4:2,cross?2:4);
        }else{
          const n=Math.sin(x*63+y*77);
          g.fillStyle=n>0 ? "#ffce9550" : "#37170e58";
          g.fillRect(x+n,y+n,1+Math.abs(n)*2,1);
        }
      }
      return c;
    }
    for(let y=1;y<80;y+=steel?1:3){
      g.strokeStyle=y%5 ? "#26170c36" : "#fff5e650";
      g.beginPath();
      g.moveTo(0,y);
      if(steel)g.lineTo(80,y);
      else g.bezierCurveTo(25,y-6,46,y+8,80,y);
      g.stroke();
    }
    if(!steel){
      g.fillStyle="#fffae7cc";
      g.transform(1,-.32,0,1,0,0);
      for(const x of [24,42])g.fillRect(x,32,15,16);
    }
    return c;
  };
}

// Use the room page's checked face and side buttons. They already follow
// both the last hit and a subsequent manual choice in the same panel.
export function coatControls(this:SurfaceCoats, b:{readonly selectedBlock?:Block},
  add:(a:UiAction)=>void,slider:Slider,closed:()=>boolean,refresh:()=>void,say:(s:string)=>void) {
  const faces=new Map<string,UiAction>();
  const checked=(id:string)=>faces.get("fg-skin-"+id)?.on?.();
  const hidden=()=>closed() || !!(checked("face-floor") || checked("face-ceiling") || checked("side-both"));
  const sameFace=()=>{
    const face=this.preview;
    if(!face || b.selectedBlock!==face.room)return false;
    const index=typeof face.wall==="number" ? face.wall : walls.indexOf(face.wall);
    return checked("face-"+index) && checked("side-"+face.side);
  };
  const id="fg-skin-coat-";
  const build=()=>{
    add({id:id+"title",kind:"line",hidden,label:()=>this.preparing?"Preparing finish…":"Try a finish",act(){}});
    for(const kind of Object.keys(labels) as Response[]){
      add({id:id+kind,kind:"tile",picture:swatch(kind),hidden,
        label:labels[kind],
        on:()=>this.preview?.kind===kind && !!sameFace(),
        act:async()=>{
          const room=b.selectedBlock;
          const wall=room && hosts(room).find((_,i)=>checked("face-"+i));
          if(!room || wall===undefined || hidden()){say("Point at one side of a wall.");return;}
          try {
            const prepared=this.tryOn(room,wall,checked("side-out")?"out":"in",kind);
            refresh();
            await prepared;
          } catch {say("Couldn’t prepare this finish. Try again.");}
          refresh();
        }});
    }
    const editing=()=>hidden() || !this.editing || this.preparing || !sameFace();
    for(const [key,label] of [["metal","Metal"],["rough","Roughness"],["bump","Bump"],
      ["coat","Clear coat"],["brush","Brushing"],["angle","Brush direction"]] as const){
      const hide=()=>editing() || (key==="coat" && this.preview?.kind!=="lacquer") ||
        ((key==="brush" || key==="angle") && this.preview?.kind!=="brush");
      slider(id+(key==="brush"?"amount":key==="coat"?"clear":key),label,hide,()=>this.preview?.values[key]??0,
        n=>{this.adjust(key,n);refresh();},key==="angle"?179:100,0,key==="angle"?n=>n+"°":undefined);
    }
    add({id:id+"back",label:"Back",hidden:()=>closed()||(!this.editing&&!this.preparing),act:()=>{this.back();refresh();}});
    add({id:id+"keep",label:"Keep until next edit",hidden:editing,act:()=>{this.keep();refresh();}});
    add({id:id+"undo",label:"Undo finish",hidden:()=>closed()||!this.accepted||this.editing||this.preparing,
      act:()=>{this.undo();refresh();}});
  };
  return (row:UiAction)=>{
    if(row.id.startsWith("fg-skin-face-") || row.id.startsWith("fg-skin-side-"))faces.set(row.id,row);
    add(row);
    if(row.id==="fg-skin-side-both")build();
  };
}
