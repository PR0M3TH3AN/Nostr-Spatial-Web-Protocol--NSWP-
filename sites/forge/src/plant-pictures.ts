import {isLow} from "./flora.js";
import type {Card} from "./plant-card.js";
import type {Choice} from "./plant-shelf.js";
import {lookOf,readyGrown} from "./old-plants.js";
import {plantStart} from "./tree-start.js";
import {roomDisplay} from "./studio-limits.js";
import {isSlot,designHeight} from "./tree-design.js";
declare const __plantShelf:string;

async function openingPictures(){
  const response=await fetch(new URL(__plantShelf,document.baseURI),{credentials:"omit",signal:AbortSignal.timeout(2500)});
  if(!response.ok||!response.body)throw Error("Missing plant pictures");
  const bytes=new Uint8ClampedArray(await new Response(response.body.pipeThrough(new DecompressionStream("gzip"))).arrayBuffer());
  let offset=bytes.indexOf(10);
  if(offset<0)throw Error("Missing plant index");
  const index:number[][]=JSON.parse(new TextDecoder().decode(bytes.subarray(0,offset++)));
  const portraits=new Map<number,HTMLCanvasElement>();
  for(const [model,width,height] of index){
    const end=offset+4*width*height;
    if(end>bytes.length||width>160||height>160)throw Error("Invalid plant picture");
    const sheet=document.createElement("canvas");
    sheet.width=width;sheet.height=height;
    sheet.getContext("2d")!.putImageData(new ImageData(bytes.subarray(offset,end),width,height),0,0);
    offset=end;portraits.set(model,sheet);
  }
  return portraits;
}
declare const __treeVersion:string;

// One job at a time, no WebGL renderer, history, world meshes or animation loop.
export function portraits(refresh:()=>void){
  const cache=new Map<string,HTMLCanvasElement|null>();
  let fronts:Map<number,HTMLCanvasElement>|undefined,loading=false;
  function load(){
    if(loading||fronts||typeof __plantShelf==="undefined"||!__plantShelf)return;
    loading=true;
    openingPictures().catch(()=>new Map<number,HTMLCanvasElement>()).then(data=>{
      fronts=data;loading=false;
      for(const card of cards.values())if(card.missing.delete("front"))card.paint();
      refresh();
    });
  }
  // The inspector mounts these actual canvases. Update only the pictures
  // waiting for a particular model, without replacing a focused field or button.
  const cards=new Map<string,{canvas:HTMLCanvasElement;missing:Set<string>;paint:()=>void}>();
  const queue=new Map<string,Choice>();
  let worker:Worker|undefined,classic=false,busy="",timer=0;
  function stop(){worker?.terminate();worker=undefined;window.clearTimeout(timer);}
  function next(){
    if(busy)return;
    const entry=queue.entries().next().value;
    if(!entry){timer=window.setTimeout(stop,4000);return;}
    const [key,p]=entry;
    queue.delete(key);
    window.clearTimeout(timer);
    // An old kind shows what stands in the world for it (old-plants.ts): the first of its designs, or the meadow's blades.
    const look=p.kind&&!isSlot(p.kind)&&plantStart&&!roomDisplay?lookOf(p.kind,p.kind+JSON.stringify(p.form??{}),p.form,0):undefined;
    const old=!!p.kind&&!isSlot(p.kind)&&!look?.plant,blades=old&&!!plantStart&&!roomDisplay&&(p.kind==="grass"||p.kind==="longgrass");
    if(classic!==old)stop();
    classic=old;busy=key;
    function finish(card?:Card){
      if(busy!==key)return;
      window.clearTimeout(timer);
      let result:HTMLCanvasElement|null=null;
      if(card){
        const [u,v,w,h]=card.rows[0],width=Math.round(w*card.width),height=Math.round(h*card.height);
        const sheet=document.createElement("canvas");
        sheet.width=8*width;sheet.height=height;
        const ctx=sheet.getContext("2d")!,pixels=ctx.createImageData(sheet.width,height);
        for(let y=0;y<height;y++){
          const off=4*((Math.round(v*card.height)+height-1-y)*card.width+Math.round(u*card.width));
          pixels.data.set(card.data.subarray(off,off+32*width),y*32*width);
        }
        ctx.putImageData(pixels,0,0);
        result=sheet;
      }
      cache.set(key,result);
      if(cache.size>56)cache.delete(cache.keys().next().value!);
      busy="";
      for(const card of cards.values())if(card.missing.delete(key))card.paint();
      refresh();next();
    }
    try{
      worker??=new Worker(new URL(old?"./plant-card-worker.js":"./tree-worker.js?v="+__treeVersion,document.baseURI),{type:"module"});
      worker.onmessage=e=>finish(e.data.card);
      worker.onerror=()=>{stop();finish();};
      timer=window.setTimeout(()=>{stop();finish();},8000);
      if(look?.plant)worker.postMessage({key,kind:look.kind,form:look.form,stand:look.plant.stand,preview:true,...(readyGrown(look.form)?{pack:plantStart!.packs[look.plant.name]}:{})});
      else worker.postMessage({key,...(blades?{blades}:{}),kind:p.kind??(p.family==="tree"?"treeA":"plantA"),form:(blades?look?.form:undefined)??p.form??(p.model===undefined?{}:{model:p.model,height:designHeight(p.model)}),preview:true,tile:128,above:32});
    }catch{stop();finish();}
  }
  function draw(missing:Set<string>,g:CanvasRenderingContext2D,p:Choice,x:number,y:number,size:number,turn=0,front=false){
    if(front&&p.model!==undefined&&!p.form){
      load();
      if(loading){missing.add("front");return;}
      const view=fronts?.get(p.model);
      if(view){
        const k=size/Math.max(view.width,view.height);
        g.drawImage(view,x-view.width*k/2,y-view.height*k,view.width*k,view.height*k);
        return;
      }
    }
    const key=JSON.stringify([p.kind&&!isSlot(p.kind)?p.kind:p.model,p.form]);
    const sheet=cache.get(key);
    if(sheet===undefined){missing.add(key);if(key!==busy){queue.set(key,p);next();}}
    if(!sheet)return;
    const w=sheet.width/8,h=sheet.height,k=size/Math.max(w,h);
    g.drawImage(sheet,w*(turn%8),0,w,h,x-w*k/2,y-h*k,w*k,h*k);
  }
  function picture(items:[Choice,number][],forest=false,turn=0,source=""){
    if(typeof document==="undefined"||typeof Worker==="undefined")return null;
    // Equal mixes under different names need separate DOM nodes.
    const key=JSON.stringify([items,forest,turn,source]);
    const last=cards.get(key);
    if(last)return last.canvas;
    const missing=new Set<string>();
    const c=document.createElement("canvas"),w=c.width=forest?420:240,h=c.height=240,g=c.getContext("2d")!;
    function paint(){
      const sky=g.createLinearGradient(0,0,0,h);
      sky.addColorStop(0,"#aec6cf");sky.addColorStop(.68,"#e0e4ca");sky.addColorStop(1,"#80926b");
      g.fillStyle=sky;g.fillRect(0,0,w,h);
      const layer=(low:boolean)=>items.filter(([p])=>(p.kind?isLow(p.kind):p.family!=="tree")===low);
      const trees=layer(false),plants=layer(true);
      function row(set:typeof items,count:number,y:number,size:number,start:number){
        const sum=set.reduce((n,[,v])=>n+v,0);
        if(!sum)return;
        for(let i=0;i<count;i++){
          let value=((i*.618+start)%1)*sum;
          const [p]=set.find(([,v])=>(value-=v)<=0)??set[0];
          const x=(i+.5)*w/count;
          g.fillStyle="#25332033";g.beginPath();g.ellipse(x,y,size*.29,size*.036,0,0,7);g.fill();
          draw(missing,g,p,x,y,size*(.82+.18*Math.cos(i*4)),i+turn,!turn);
        }
      }
      if(forest){
        row(trees,9,174,134,.2);row(trees,4,201,187,.61);
        row(plants,13,199,trees.length?55:137,.14);row(plants,8,226,trees.length?78:181,.55);
      }else if(items[0])row(items,1,221,205,0);
      c.dataset.loaded=String(!missing.size);
      if(missing.size&&!forest){
        g.fillStyle="#43594d";g.textAlign="center";g.font="15px system-ui";
        g.fillText("Growing…",w/2,h/2);
      }
    }
    cards.set(key,{canvas:c,missing,paint});
    if(cards.size>32)cards.delete(cards.keys().next().value!);
    paint();
    return c;
  }
  return {picture,reset:()=>{queue.clear();cards.clear();}};
}
