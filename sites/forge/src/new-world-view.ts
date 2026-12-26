import type { LandscapeSettings } from "./new-landscape.js";
import type { Recipe } from "./voxel/recipe.js";
import type { model } from "./landscape-model.js";
import { pictureWorker } from "./world-pictures.js";

export type ModelRequest={settings:LandscapeSettings;turn:number;tilt:number;quality:"tile"|"draft"|"final"|"rotate"};
export type ModelReply={frame?:ReturnType<typeof model>;recipe?:Recipe;error?:string};
const failed="Preview unavailable. Retry or choose a different landscape.";

// One in flight and one replaceable request per worker. A long erosion
// calculation mustn't delay the next rough picture. Only start the full
// pass for a draft which is still current when it comes back.
function renderer(){
  let worker:Worker|undefined,timer:ReturnType<typeof setTimeout>|undefined;
  let cancel:(()=>void)|undefined,pending:(()=>void)|undefined;
  function release(){
    clearTimeout(timer);
    worker?.terminate();worker=undefined;
  }
  function send(job:ModelRequest,done:(data:ModelReply)=>void){
    if(cancel){pending=()=>send(job,done);return;}
    clearTimeout(timer);
    let finished=false;
    function finish(data:ModelReply){
      if(finished)return;
      finished=true;cancel=undefined;
      clearTimeout(timer);
      if(worker)worker.onmessage=worker.onmessageerror=worker.onerror=null;
      const next=pending;pending=undefined;
      if(next)next();
      else timer=setTimeout(release,10000);
      done(data);
    }
    function fail(){if(!finished){release();finish({error:failed});}}
    cancel=()=>{finished=true;release();};
    try{
      const w=worker??=pictureWorker();
      w.onmessage=e=>finish(e.data??{error:failed});
      w.onerror=w.onmessageerror=fail;
      timer=setTimeout(fail,15000);
      w.postMessage({model:job});
    }catch{fail();}
  }
  return {send,get busy(){return !!cancel;},clear(){cancel?.();pending=cancel=undefined;release();}};
}

function paint(canvas:HTMLCanvasElement,frame:ModelReply["frame"]){
  if(!frame)return false;
  try{
    canvas.width=frame.width;canvas.height=frame.height;
    const ctx=canvas.getContext("2d");
    if(!ctx)return false;
    ctx.putImageData(new ImageData(frame.pixels,frame.width,frame.height),0,0);
    return true;
  }catch{return false;}
}

export function newWorldView(changed:()=>void) {
  const quick=renderer(),full=renderer(),tiles=new Map<string,HTMLCanvasElement>();
  const waiting=new Map<HTMLCanvasElement,ModelRequest>();
  let current:ModelRequest|undefined;
  let image:HTMLCanvasElement|undefined,recipe:Recipe|undefined,error="";
  let summary="",revision=0;
  function refresh(){revision++;changed();}
  function gallery(){
    if(quick.busy)return;
    const tile=waiting.entries().next().value;
    if(!tile)return;
    const [canvas,job]=tile;
    waiting.delete(canvas);
    quick.send(job,data=>{
      paint(canvas,data.frame);
      refresh();gallery();
    });
  }
  return {
    get revision(){return revision;},
    get recipe(){return recipe;},
    get error(){return error;},
    get summary(){return summary;},
    picture:()=>image??null,
    tile(settings:LandscapeSettings){
      const key=settings[2];
      if(!tiles.has(key)){
        const canvas=document.createElement("canvas");
        tiles.set(key,canvas);
        waiting.set(canvas,{settings,turn:32,tilt:38,quality:"tile"});
        gallery();
      }
      return tiles.get(key)!;
    },
    show(settings:LandscapeSettings,turn:number,tilt:number){
      const rotate=!!recipe && JSON.stringify(settings)===JSON.stringify(current?.settings);
      if(!rotate){recipe=undefined;summary="";}
      if(!image || settings[2]!==current?.settings[2])image=document.createElement("canvas");
      error="";
      const job:ModelRequest=current={settings,turn,tilt,quality:rotate?"rotate":"draft"};
      for(const tile of waiting.values())tiles.delete(tile.settings[2]);
      waiting.clear();
      function receive(data:ModelReply){
        if(current!==job || !image)return;
        const frame=data.frame;
        if(data.error || !frame || !paint(image,frame))error=data.error||failed;
        else if(job.quality==="draft"){
          job.quality="final";
          full.send(job,receive);
        }else{
          recipe=data.recipe;
          summary="Lowest "+Math.round(frame.min/100)/10+" m, highest "+Math.round(frame.max/100)/10+" m";
          if(!recipe)error=failed;
        }
        refresh();
      }
      if(rotate)full.send(job,receive);
      else quick.send(job,data=>{
        receive(data);
        // A return to the gallery during a draft must not lose its queue.
        gallery();
      });
    },
    close(){
      quick.clear();full.clear();current=undefined;
      waiting.clear();tiles.clear();image=recipe=undefined;summary=error="";
    },
  };
}
