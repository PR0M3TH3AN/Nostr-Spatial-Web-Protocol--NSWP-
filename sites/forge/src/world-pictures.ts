import type { generateLandscape } from "./landscape-generation.js";
import type { Recipe } from "./voxel/recipe.js";
import { picture, type Entry } from "./library.js";

declare const __previewVersion:string;
export function pictureWorker() {
  const url=new URL("./world-preview-worker.js",document.baseURI);
  if(typeof __previewVersion!=="undefined")url.searchParams.set("v",__previewVersion);
  return new Worker(url,{type:"module"});
}

// The list travels with a tiny portable relief map. Upgrade only visible
// tiles, serially, from the device copy. Never fetch or decrypt a world as
// a side effect of browsing. No worker or WebGL scene stays resident.
export function worldPictures(body: (root:string)=>Promise<string|null>, changed:()=>void) {
  const cache = new Map<string,HTMLCanvasElement>();
  type Settings=Parameters<typeof generateLandscape>;
  const queue = new Map<HTMLCanvasElement,Entry|Settings>();
  let preview: {key:string; canvas:HTMLCanvasElement; recipe?:Recipe} | undefined;
  let worker: Worker | undefined;
  let rendering: {canvas:HTMLCanvasElement; done:Promise<void>}|undefined;
  let busy = false;
  let cancel: (()=>void) | undefined;
  async function next() {
    if(busy) return;
    const pair = queue.entries().next().value;
    if(!pair) {
      worker?.terminate();
      worker = undefined;
      return;
    }
    busy = true;
    const [canvas,info] = pair;
    queue.delete(canvas);
    const current = () => Array.isArray(info) ? preview?.canvas===canvas : cache.get(info.root) === canvas;
    let complete!:()=>void;
    rendering={canvas,done:new Promise<void>(resolve=>{complete=resolve;})};
    try {
      const request=Array.isArray(info)?{landscape:info}:{info,text:await body(info.root)};
      if(("text" in request && !request.text) || !current())return;
      const w = worker ??= pictureWorker();
      const bitmap = await new Promise<ImageBitmap|null>((resolve)=>{
        function finish(image:ImageBitmap|null) {
          clearTimeout(timer);
          cancel = undefined;
          w.onmessage = w.onerror = w.onmessageerror = null;
          resolve(image);
        }
        function stop() {
          w.terminate();
          worker = undefined;
          finish(null);
        }
        const timer = setTimeout(stop,5000);
        cancel = w.onerror = w.onmessageerror = stop;
        w.onmessage = ({data}) => {
          if(Array.isArray(info) && preview?.canvas===canvas && data?.recipe)preview.recipe=data.recipe;
          finish(data?.bitmap ?? data);
        };
        try {w.postMessage(request);} catch {stop();}
      });
      if(bitmap) {
        try {
          if(current()) {
            canvas.width = canvas.height = bitmap.width;
            canvas.getContext("2d")?.drawImage(bitmap,0,0);
            changed();
          }
        } finally {bitmap.close();}
      }
    } catch {
      // Browsers without workers or device storage keep the portable map.
    } finally {
      complete();
      rendering=undefined;
      busy = false;
      void next();
    }
  }
  return {
    previewRecipe(...settings:Settings) {
      return preview?.key===JSON.stringify(settings) ? preview.recipe : undefined;
    },
    async generate(...settings:Settings) {
      const key=JSON.stringify(settings);
      if(preview?.key===key) {
        if(rendering?.canvas===preview.canvas)await rendering.done;
        if(preview?.key===key && preview.recipe)return preview.recipe;
        // Skip any duplicate still queued behind a saved thumbnail.
        if(preview?.key===key)queue.delete(preview.canvas);
      }
      // A typed seed or immediate Create may have no matching preview.
      const w=pictureWorker();
      let timer:ReturnType<typeof setTimeout>|undefined;
      try {
        return await new Promise<Recipe>((resolve,reject)=>{
          const fail=()=>reject(Error("Could not generate this landscape. Try another seed or reduce the detail."));
          timer=setTimeout(fail,20000);
          w.onmessage=({data})=>data?.recipe ? resolve(data.recipe) : fail();
          w.onerror=w.onmessageerror=fail;
          w.postMessage({generate:settings});
        });
      } finally {
        clearTimeout(timer);
        w.terminate();
      }
    },
    landscape(...settings:Settings) {
      const key=JSON.stringify(settings);
      if(preview?.key===key)return preview.canvas;
      if(preview)queue.delete(preview.canvas);
      const canvas=document.createElement("canvas");
      canvas.width=canvas.height=128;
      preview={key,canvas};
      if(typeof Worker!=="undefined") {
        queue.set(canvas,settings);
        void next();
      }
      return canvas;
    },
    image(info:Entry) {
      const cached = cache.get(info.root);
      if(cached)return cached;
      if(cache.size >= 12) {
        const first = cache.keys().next().value!;
        queue.delete(cache.get(first)!);
        cache.delete(first);
      }
      const canvas = picture(info);
      cache.set(info.root,canvas);
      if(typeof Worker !== "undefined") {
        queue.set(canvas,info);
        void next();
      }
      return canvas;
    },
    forget(root:string) {
      const canvas = cache.get(root);
      if(canvas) queue.delete(canvas);
      cache.delete(root);
    },
    clear() {
      preview=undefined;
      cache.clear();
      queue.clear();
      cancel?.();
    }
  };
}
