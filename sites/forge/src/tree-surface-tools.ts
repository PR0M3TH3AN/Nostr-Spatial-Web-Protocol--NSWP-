import type { Forge } from "./forge.js";
import type { UiAction } from "nswp-sdk/ui";
import type { plantTools } from "./garden-tools.js";
import type { Growth } from "./growth.js";
import { blankSurface,paintStroke,ink,masks,maxLayers,maxStrokes,surfaceLooks,type Finish,type Layer,type Stroke } from "./tree-surface.js";

const palette=[0xe7c578,0x905436,0x422924,0x25292f,0xc2df7d,0x44835e,0x7bcac4,0xe37d56,0xf4afbd,0xffffff];
export function surfaceTools(f:Forge,add:(a:UiAction)=>void,slider:Parameters<typeof plantTools>[2],
  hidden:()=>boolean,form:()=>Growth,write:(patch:Growth)=>Promise<void>,refresh:()=>void) {
  const prefix="fg-plant-surface-",empty=blankSurface();
  let target:"bark"|"leaf"="leaf",paint=false,selected=0;
  const value=()=>form().surface??empty;
  const finish=()=>value()[target];
  const apply=(patch:Partial<Finish>)=>write({surface:{...value(),[target]:{...finish(),...patch}}});
  const rows=()=>paint?finish().strokes:finish().layers;
  const index=()=>Math.min(selected,rows().length-1);
  const active=()=>rows()[index()];
  const edit=(field:number,n:number)=>{
    const i=index();
    if(i<0)return;
    // Build a fresh tuple so previous states and other plants retain their original recipes.
    function change<T extends Layer|Stroke>(row:T,k:number):T{
      if(k!==i)return row;
      const copy=row.slice() as T;
      copy[field]=n;
      return copy;
    }
    return paint?apply({strokes:finish().strokes.map(change)}):apply({layers:finish().layers.map(change)});
  };
  const closed=()=>hidden()||!active();
  const graphClosed=()=>closed()||paint;
  const brushClosed=()=>closed()||!paint;
  const noun=()=>paint?"Stroke":"Layer";
  add({id:prefix+"part",hidden,label:()=>target==="leaf"?"Texture · Leaves":"Texture · Bark",
    act(){target=target==="leaf"?"bark":"leaf";selected=0;refresh();}});
  add({id:prefix+"look",hidden,label:()=>"Base · "+surfaceLooks[finish().preset],
    act:()=>apply({preset:(finish().preset+1)%surfaceLooks.length})});
  add({id:prefix+"mode",hidden,label:()=>paint?"Edit · Paint strokes":"Edit · Shader layers",
    act(){paint=!paint;selected=0;refresh();}});
  add({id:prefix+"select",hidden:()=>closed()||rows().length<2,
    label:()=>noun()+" · "+(index()+1)+" of "+rows().length,
    act(){selected=(index()+1)%rows().length;refresh();}});
  add({id:prefix+"add",hidden:()=>hidden()||rows().length>=(paint?maxStrokes:maxLayers),
    label:()=>paint?(active()?"Continue stroke":"Add stroke"):"Add shader layer",
    act(){
      const {layers,strokes}=finish(),last=strokes[index()];
      selected=rows().length;
      if(!paint)return apply({layers:[...layers,[1,8,0,0,palette[0],60]]});
      const line:Stroke=last?[last[2],last[3],last[2]+(last[2]>107?-20:20),last[3],last[4],last[5],last[6],last[7]]:
        [64,24,64,104,4,50,palette[0],95];
      return apply({strokes:[...strokes,line]});
    }});
  add({id:prefix+"draw",hidden:()=>hidden()||!paint||f.inXR||rows().length>=maxStrokes,
    label:"Draw on texture",act(){
      const b=f.blockout,seed=b.seed,specimen=b.specimen,part=target;
      const shape={...form()};
      delete shape.fixed;
      delete shape.yaw;
      const key=seed+(Object.keys(shape).length?JSON.stringify(shape):"");
      const data=(b.planting.generated.ready.get(key)?.material.map?.image as {data?:unknown}|undefined)?.data;
      if(!(data instanceof Uint8Array))return f.refuse("Place this plant in view and wait for its texture.");
      const {strokes}=finish(),recipe=JSON.stringify(form());
      drawTexture(data,target,strokes[index()],maxStrokes-strokes.length,lines=>{
        if(hidden()||part!==target||b.specimen!==specimen||seed!==b.seed||JSON.stringify(form())!==recipe)
          return f.refuse("The plant changed while painting. Open its texture again.");
        selected=strokes.length+lines.length-1;
        return apply({strokes:[...strokes,...lines]});
      });
    }});
  const mask=()=>active()?.[0]??0;
  add({id:prefix+"mask",hidden:graphClosed,label:()=>"Mask · "+masks[mask()],
    act:()=>edit(0,(mask()+1)%(masks.length-(target==="leaf"?0:1)))});
  slider(prefix+"frequency","Frequency",()=>graphClosed()||![1,2].includes(mask()),()=>active()?.[1]??1,n=>edit(1,n),64,1,String);
  slider(prefix+"rim","Rim width",()=>graphClosed()||mask()!==6,()=>Math.min(12,active()?.[1]??1),n=>edit(1,n),12,1,String);
  add({id:prefix+"invert",hidden:graphClosed,label:"Invert mask",on:()=>!!active()?.[2],
    act:()=>edit(2,active()?.[2]?0:1)});
  add({id:prefix+"mix",hidden:graphClosed,label:()=>active()?.[3]?"Blend · Multiply":"Blend · Normal",
    act:()=>edit(3,active()?.[3]?0:1)});
  const color=()=>active()?.[paint?6:4]??palette[0];
  add({id:prefix+"color",hidden:closed,kind:"swatch",label:()=>"Ink · "+ink(color()),color:()=>ink(color()),
    act:()=>edit(paint?6:4,palette[(palette.indexOf(color())+1)%palette.length])});
  add({id:prefix+"hex",hidden:closed,kind:"field",fits:"plain",label:"Custom ink · RRGGBB",holds:()=>ink(color()).slice(1),
    act(v){
      const text=v?.trim().replace(/^#/,"");
      if(!text||!/^[\da-f]{6}$/i.test(text))return f.refuse("Use six hex digits for the ink color.");
      return edit(paint?6:4,parseInt(text,16));
    }});
  slider(prefix+"alpha","Opacity",closed,()=>active()?.[paint?7:5]??0,n=>edit(paint?7:5,n));
  for(const [i,name] of ["Start X","Start Y","End X","End Y","Radius"].entries())
    slider(prefix+"line-"+i,name,brushClosed,()=>active()?.[i]??0,n=>edit(i,n),i===4?64:127,i===4?1:0,n=>n+" px");
  slider(prefix+"soft","Softness",brushClosed,()=>active()?.[5]??0,n=>edit(5,n));
  add({id:prefix+"remove",hidden:closed,label:()=>paint?"Remove stroke":"Remove layer",
    act(){
      const i=index(),{layers,strokes}=finish();
      return paint?apply({strokes:strokes.filter((_,j)=>i!==j)}):apply({layers:layers.filter((_,j)=>i!==j)});
    }});
}

// One pointer session becomes a single undoable edit, with the same endpoints
// and brush controls that the wrist palette can subsequently adjust.
function drawTexture(atlas:Uint8Array,stage:string,brush:Stroke|undefined,room:number,
  save:(lines:Stroke[])=>void|Promise<void>){
  const dialog=document.createElement("dialog");
  dialog.style.cssText="margin:auto;padding:18px;background:#212121;color:#eee;border:1px solid #fff3;border-radius:12px;font:16px system-ui";
  dialog.setAttribute("aria-label","Paint "+stage+" texture");
  const title=document.createElement("div"),canvas=document.createElement("canvas");
  const n=Math.sqrt(atlas.length/8);
  canvas.width=canvas.height=n;
  canvas.style.cssText="display:block;width:min(72vw,58vh,420px);margin:12px 0;background:#444;touch-action:none;cursor:crosshair";
  const ctx=canvas.getContext("2d")!,image=ctx.createImageData(n,n);
  const offset=stage==="leaf"?image.data.length:0;
  const source=atlas.subarray(offset,offset+image.data.length);
  const [,,,,r,soft,color,opacity]=brush??[0,0,0,0,4,50,palette[0],95];
  const swatch=document.createElement("input"),size=document.createElement("input");
  swatch.type="color";swatch.value=ink(color);swatch.setAttribute("aria-label","Ink");
  size.type="range";size.min="1";size.max="64";size.value=String(r);size.setAttribute("aria-label","Radius");
  const settings=document.createElement("div");
  settings.style.cssText="display:flex;align-items:center;gap:12px;margin-bottom:12px";
  const radius=document.createElement("span");
  size.oninput=()=>{radius.textContent=size.value+" px";};
  radius.textContent=size.value+" px";
  settings.append(swatch,"Radius",size,radius);
  dialog.append(title,canvas,settings);
  const lines:Stroke[]=[];
  const button=(label:string,act:()=>void)=>{
    const b=document.createElement("button");
    b.textContent=label;b.onclick=act;
    b.style.cssText="background:#393939;color:#eee;font:inherit;border:none;border-radius:6px;padding:8px 16px;margin-right:6px;cursor:pointer";
    dialog.append(b);
    return b;
  };
  button("Cancel",()=>dialog.close());
  button("Clear",()=>{lines.length=0;redraw();});
  const done=button("Apply",()=>{dialog.close();void save(lines);});
  function redraw(){
    title.textContent=(stage==="leaf"?"Leaves":"Bark")+" · "+(room-lines.length)+" segments left";
    done.disabled=!lines.length;
    image.data.set(source);
    for(const line of lines)paintStroke(image.data,line,stage==="bark");
    ctx.putImageData(image,0,0);
  }
  function point(e:PointerEvent){
    const rect=canvas.getBoundingClientRect();
    const pixel=(v:number)=>Math.max(0,Math.min(127,Math.floor(v*128/rect.width)));
    return [pixel(e.clientX-rect.left),pixel(e.clientY-rect.top)];
  }
  let start:number[]|undefined;
  canvas.onpointerdown=e=>{
    if(!e.isPrimary||e.button!==0)return;
    canvas.setPointerCapture(e.pointerId);
    start=point(e);
  };
  canvas.onpointermove=canvas.onpointerup=e=>{
    if(!start||!canvas.hasPointerCapture(e.pointerId)||lines.length>=room)return;
    const [x,y]=start,[u,v]=point(e),end=e.type==="pointerup";
    if(!end&&Math.hypot(x-u,y-v)<7)return;
    lines.push([x,y,u,v,size.valueAsNumber,soft,parseInt(swatch.value.slice(1),16),opacity]);
    start=end?undefined:[u,v];redraw();
  };
  dialog.onkeydown=e=>e.stopPropagation();
  dialog.onclose=()=>dialog.remove();
  redraw();document.body.append(dialog);dialog.showModal();
}
