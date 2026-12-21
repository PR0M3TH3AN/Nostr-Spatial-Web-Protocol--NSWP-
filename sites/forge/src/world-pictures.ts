import type { landscapeWorld } from "./landscape-world.js";
import { picture, type Entry } from "./library.js";

// The list travels with a tiny portable relief map. Upgrade only visible
// tiles, serially, from the device copy. Never fetch or decrypt a world as
// a side effect of browsing. No worker or WebGL scene stays resident.
export function worldPictures(body: (root:string)=>Promise<string|null>, changed:()=>void) {
  const cache = new Map<string,HTMLCanvasElement>();
  type Settings=Parameters<typeof landscapeWorld>;
  const queue = new Map<HTMLCanvasElement,Entry|Settings>();
  let preview: {key:string; canvas:HTMLCanvasElement} | undefined;
  let worker: Worker | undefined;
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
    try {
      const request=Array.isArray(info)?{landscape:info}:{info,text:await body(info.root)};
      if(("text" in request && !request.text) || !current())return;
      const w = worker ??= new Worker(new URL("./world-preview-worker.js",document.baseURI), {type:"module"});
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
        w.onmessage = ({data}) => finish(data);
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
      busy = false;
      void next();
    }
  }
  return {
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
