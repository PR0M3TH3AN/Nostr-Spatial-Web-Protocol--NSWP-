import type { LandscapeSettings } from "./new-landscape.js";
import type { Recipe } from "./voxel/recipe.js";
import type { newWorldView, ModelReply } from "./new-world-view.js";

export type PlaceRequest={layers:1;settings:LandscapeSettings;placed?:Recipe;turn:number;tilt:number};

// A placement press fixes the whole result. Turning the miniature sends
// the accepted rows back, even if the worker has since been released.
export function layersNew(view:ReturnType<typeof newWorldView>,refresh:()=>void) {
  let key="", current:PlaceRequest|undefined, worker:Worker|undefined;
  let placed:Recipe|undefined, picture:HTMLCanvasElement|undefined, error="", revision=0;
  let timer:ReturnType<typeof setTimeout>|undefined;
  function clear() {
    clearTimeout(timer);
    worker?.terminate();
    worker=placed=picture=undefined;
    error="";
    revision++;
  }
  function place() {
    if(!current||worker)return;
    const job=current;
    let w:Worker;
    try {w=worker=new Worker(new URL("./layers-worker.js",document.baseURI),{type:"module"});}
    catch {error="Couldn't draw the landscape. Try again.";revision++;refresh();return;}
    timer=setTimeout(fail,20000);
    function finish() {
      clearTimeout(timer);
      w.terminate();
      worker=undefined;
      revision++;
      refresh();
    }
    function fail() {
      if(w!==worker)return;
      error="Couldn't place everything. Try again.";
      finish();
    }
    w.onerror=w.onmessageerror=fail;
    w.onmessage=({data}:MessageEvent<ModelReply>)=>{
      if(w!==worker)return;
      if(!data.frame||!data.recipe)return fail();
      // A drag changes only the turn. Finish the placement once, then
      // draw its latest requested angle using those same plants and rivers.
      placed=data.recipe;
      if(job!==current){
        clearTimeout(timer);
        w.terminate();
        worker=undefined;
        return place();
      }
      const {pixels,width,height}=data.frame;
      const image=document.createElement("canvas");
      image.width=width;
      image.height=height;
      try{image.getContext("2d")!.putImageData(new ImageData(pixels,width,height),0,0);}
      catch{return fail();}
      picture=image;
      error="";
      finish();
    };
    try{w.postMessage({...job,placed});}catch{return fail();}
    refresh();
  }
  return {
    ...view,
    get revision(){return view.revision+revision;},
    get summary(){return view.summary;},
    get recipe(){return worker?undefined:placed??view.recipe;},
    get error(){return error||view.error.replace(/\bseed\b/gi,"landscape");},
    get placed(){return !!placed;},
    get busy(){return !!worker;},
    picture:()=>picture??view.picture(),
    place,
    show(settings:LandscapeSettings,turn:number,tilt:number){
      const next=JSON.stringify(settings);
      if(key!==next){clear();key=next;}
      current={layers:1,settings,turn,tilt};
      if(worker||placed)return place();
      const base:LandscapeSettings=[...settings];
      if(settings[5])base[5]={...settings[5],rivers:false,vegetation:false};
      view.show(base,turn,tilt);
    },
    close(){clear();current=undefined;view.close();},
  };
}
