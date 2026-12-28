import type { Card } from "./plant-card.js";
import {models} from "./tree-design.js";
declare const __treeVersion:string;

// Render only the page being browsed. One starter mesh at a time, no WebGL
// context and no uploads to the scene's resident plant cache.
export function browserPictures(visible:(id:number)=>boolean,refresh:()=>void){
  const cache=new Map<number,HTMLCanvasElement|null>(), queue=new Set<number>();
  let worker:Worker|undefined, active:number|undefined,timer:number;
  function stop(){
    worker?.terminate();
    worker=undefined;
    active=undefined;
    window.clearTimeout(timer);
  }
  function next(){
    if(active!==undefined)return;
    window.clearTimeout(timer);
    for(const id of queue){
      queue.delete(id);
      if(!visible(id))continue;
      const finish=(canvas:HTMLCanvasElement|null)=>{
        cache.set(id,canvas);
        if(cache.size>24)cache.delete(cache.keys().next().value!);
        active=undefined;
        if(visible(id))refresh();
        next();
      };
      try{
        active=id;
        const task=worker??=new Worker(new URL("./tree-worker.js?v="+__treeVersion,document.baseURI),{type:"module"});
        task.onmessage=({data}:{data:{card?:Card}})=>{
          if(task===worker)finish(data.card?portrait(data.card):null);
        };
        task.onerror=()=>{if(task===worker){stop();finish(null);}};
        timer=window.setTimeout(()=>{stop();finish(null);},8000);
        task.postMessage({preview:true,key:String(id),kind:models[id][1]==="tree"?"treeA":"plantA",form:{model:id}});
      }catch{stop();finish(null);}
      return;
    }
    timer=window.setTimeout(stop,1500);
  }
  return (id:number)=>{
    if(!cache.has(id)&&id!==active&&visible(id)&&typeof Worker!=="undefined"){
      queue.add(id);
      next();
    }
    return cache.get(id)??null;
  };
}

function portrait(card:Card){
  const [u,v,w,h]=card.rows[0];
  const width=Math.round(w*card.width),height=Math.round(h*card.height);
  const source=document.createElement("canvas"),out=document.createElement("canvas");
  source.width=width;source.height=height;
  const ctx=source.getContext("2d")!,pixels=ctx.createImageData(width,height);
  for(let y=0;y<height;y++){
    const offset=4*((Math.round(v*card.height)+height-1-y)*card.width+Math.round(u*card.width));
    pixels.data.set(card.data.subarray(offset,offset+4*width),y*4*width);
  }
  ctx.putImageData(pixels,0,0);
  out.width=out.height=96;
  const scale=88/Math.max(width,height);
  out.getContext("2d")!.drawImage(source,48-width*scale/2,48-height*scale/2,width*scale,height*scale);
  return out;
}
