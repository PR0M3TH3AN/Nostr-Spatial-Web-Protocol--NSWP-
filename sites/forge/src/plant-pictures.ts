import {flora,isLow} from "./flora.js";
import type {Card} from "./plant-card.js";
import type {Choice} from "./plant-shelf.js";
import {lookOf,readyGrown} from "./old-plants.js";
import {plantStart} from "./tree-start.js";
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

/** The rows of a picture that show the plant. Above and below a wide crown some are empty: with them it would hover, and a person beside it be too large. */
export function filled(data:Uint8Array,across:number,x0:number,y0:number,width:number,height:number){
  let low=-1,high=-1;
  for(let y=0;y<height;y++)for(let x=0,i=4*((y0+y)*across+x0)+3;x<width;x++,i+=4)if(data[i]>40){if(low<0)low=y;high=y;break;}
  return low<0?{from:y0,height}:{from:y0+low,height:high-low+1};
}

// One job at a time, no WebGL renderer, history, world meshes or animation loop.
export function portraits(refresh:()=>void,painted:()=>void=()=>{}){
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
  // The plant being shaped keeps one canvas. It shows the last picture until the next one is ready, also while a slider is still held.
  const bench={canvas:undefined as HTMLCanvasElement|undefined,asked:new Map<string,{p:Choice;turn:number;n:number}>(),n:0,shown:0};
  const keyOf=(p:Choice)=>JSON.stringify([p.kind&&!isSlot(p.kind)?p.kind:p.model,p.form]);
  function stop(){worker?.terminate();worker=undefined;window.clearTimeout(timer);}
  function next(){
    if(busy)return;
    const entry=queue.entries().next().value;
    if(!entry){timer=window.setTimeout(stop,4000);return;}
    const [key,p]=entry;
    queue.delete(key);
    window.clearTimeout(timer);
    // An old kind shows what stands in the world for it (old-plants.ts): the first of its designs, or the meadow's blades.
    const look=p.kind&&!isSlot(p.kind)&&plantStart?lookOf(p.kind,p.kind+JSON.stringify(p.form??{}),p.form,0):undefined;
    const old=!!p.kind&&!isSlot(p.kind)&&!look?.plant,blades=old&&!!plantStart&&(p.kind==="grass"||p.kind==="longgrass");
    if(classic!==old)stop();
    classic=old;busy=key;
    function finish(card?:Card){
      if(busy!==key)return;
      window.clearTimeout(timer);
      let result:HTMLCanvasElement|null=null;
      if(card){
        const [u,v,w,h]=card.rows[0],width=Math.round(w*card.width),{from,height}=filled(card.data,card.width,Math.round(u*card.width),Math.round(v*card.height),8*width,Math.round(h*card.height));
        const sheet=document.createElement("canvas");
        sheet.width=8*width;sheet.height=height;
        const ctx=sheet.getContext("2d")!,pixels=ctx.createImageData(sheet.width,height);
        for(let y=0;y<height;y++){
          const off=4*((from+height-1-y)*card.width+Math.round(u*card.width));
          pixels.data.set(card.data.subarray(off,off+32*width),y*32*width);
        }
        ctx.putImageData(pixels,0,0);
        result=sheet;
      }
      cache.set(key,result);
      if(cache.size>56)cache.delete(cache.keys().next().value!);
      busy="";
      const waiting=bench.asked.get(key);
      bench.asked.delete(key);
      if(waiting&&waiting.n>bench.shown)paintBench(waiting);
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
    const key=keyOf(p);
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
  function backdrop(g:CanvasRenderingContext2D,w:number,h:number){
    const sky=g.createLinearGradient(0,0,0,h);
    sky.addColorStop(0,"#aec6cf");sky.addColorStop(.68,"#e0e4ca");sky.addColorStop(1,"#80926b");
    g.fillStyle=sky;g.fillRect(0,0,w,h);
  }
  function paintBench({p,turn,n}:{p:Choice;turn:number;n:number}){
    const c=bench.canvas!,g=c.getContext("2d")!,w=c.width,h=c.height,sheet=cache.get(keyOf(p));
    bench.shown=n;
    if(!sheet)return;
    // As tall as the design says beside its usual height, so a taller one is seen to be taller.
    const usual=p.model===undefined?100:designHeight(p.model),tall=p.form?.height??usual;
    const fit=.7*tall/usual,part=Math.min(1,fit),high=205*part,ground=221;
    const across=sheet.width/8,k=Math.min(high/sheet.height,(w-8)/across);
    backdrop(g,w,h);
    g.fillStyle="#25332033";g.beginPath();g.ellipse(w/2,ground,Math.max(8,across*k*.4),7,0,0,7);g.fill();
    if(p.kind&&!isLow(p.kind)){
      // A person of 1.8 m, for its size.
      const real=flora[p.kind].height*flora[p.kind].real*tall/1e4,m=sheet.height*k/real,x=22,y=ground;
      if(m>0&&Number.isFinite(m)){
        g.fillStyle="#26352ecc";
        g.beginPath();g.arc(x,y-1.66*m,.14*m,0,7);g.fill();
        g.fillRect(x-.2*m,y-1.48*m,.4*m,.72*m);g.fillRect(x-.17*m,y-.8*m,.14*m,.8*m);g.fillRect(x+.03*m,y-.8*m,.14*m,.8*m);
        g.font="11px system-ui";g.textAlign="left";g.fillText("1.8 m",6,ground+14);
      }
    }
    // A turn of the design turns the picture with it.
    const side=(((turn+Math.round((p.form?.yaw??0)/45))%8)+8)%8;
    g.drawImage(sheet,across*side,0,across,sheet.height,w/2-across*k/2,ground-sheet.height*k,across*k,sheet.height*k);
    c.dataset.loaded="true";
    painted();
  }
  /** The picture of the plant being shaped: always the same canvas. */
  function shaping(p:Choice,turn=0){
    if(typeof document==="undefined"||typeof Worker==="undefined")return null;
    const key=keyOf(p),n=++bench.n;
    if(!bench.canvas){
      const c=bench.canvas=document.createElement("canvas");
      c.width=c.height=240;
      const g=c.getContext("2d")!;
      backdrop(g,240,240);
      g.fillStyle="#43594d";g.textAlign="center";g.font="15px system-ui";g.fillText("Growing…",120,120);
    }
    if(cache.has(key)){paintBench({p,turn,n});return bench.canvas;}
    bench.canvas.dataset.loaded="false";
    // What a held slider has passed by already needn't be grown. What is growing now is shown once it is there.
    for(const k of bench.asked.keys())if(k!==key&&k!==busy){bench.asked.delete(k);if(![...cards.values()].some(c=>c.missing.has(k)))queue.delete(k);}
    bench.asked.set(key,{p,turn,n});
    if(key!==busy){queue.set(key,p);next();}
    return bench.canvas;
  }
  // Another plant begins with an empty picture, not with the one before it.
  return {picture,shaping,reset:()=>{queue.clear();cards.clear();bench.asked.clear();bench.canvas=undefined;}};
}
