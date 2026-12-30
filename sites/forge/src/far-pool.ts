import type * as T from "three";
import { layersPerModel, layout, type Capture, type Picture } from "./far-layout.js";
import type { FarFrame } from "./far-sheet.js";
import { FarSurface } from "./far-surface.js";

// One page-wide worker even if a room contains both props and actors.
// Returning to a near mesh is always safe, including on worker failure.
type Request = { source: Capture; done: (result?: Picture) => void };
const queue: Request[] = [];
let worker: Worker | undefined;
let watchdog: ReturnType<typeof setTimeout> | undefined;
function stop() {
  clearTimeout(watchdog);
  if (!worker) return;
  worker.onmessage = worker.onmessageerror = worker.onerror = null;
  worker.terminate();
  worker = undefined;
}
function next() {
  const request = queue[0];
  if (!request) return stop();
  function complete(result?: Picture) {
    if (queue[0] !== request) return;
    clearTimeout(watchdog);
    queue.shift();
    request.done(result);
    next();
  }
  function fail() {
    if (queue[0] !== request) return;
    stop();
    complete();
  }
  try {
    worker ??= new Worker("./far-live-worker.js", { type: "module" });
    worker.onmessage = ({data}) => complete(data.error ? undefined : data);
    worker.onmessageerror = worker.onerror = fail;
    watchdog = setTimeout(fail, 20000);
    worker.postMessage(request.source);
  } catch {
    fail();
  }
}
type Entry = {
  slot: number;
  request: Request;
  result?: Picture;
  layer: number;
  frame?: FarFrame;
};

export class FarPool {
  readonly entries = new Map<string,Entry>();
  readonly surface;
  readonly bytesPerSlot;
  failed = 0;
  requested = 0;
  ready = 0;
  longest = 0;
  peakDeliveryBytes = 0;
  needsDisplay = false;
  enabled = true;
  private canvas?: HTMLCanvasElement;
  // Three recreates texture storage on restoration, including layers
  // acknowledged before a partial upload. Replay them at the usual pace.
  private restore = () => {
    this.needsDisplay=true;
    this.ready=0;
    this.surface.mesh.visible=false;
    this.surface.mesh.geometry.instanceCount=0;
    this.surface.texture.clearLayerUpdates();
    for (const e of this.entries.values()) {
      if (e.frame) {
        const start=e.slot*this.bytesPerSlot;
        e.result={frame:e.frame,pixels:this.surface.bytes.subarray(start,start+this.bytesPerSlot)};
        e.frame=undefined;
      }
      e.layer=0;
    }
  };
  constructor(parent: T.Group, walking: boolean, private slots: number, capacity: number) {
    this.bytesPerSlot=layout(walking).bytes;
    this.surface=new FarSurface(walking, slots, capacity);
    this.surface.mesh.onBeforeRender=renderer=>{
      if (this.canvas===renderer.domElement) return;
      if (this.canvas) {
        this.canvas.removeEventListener("webglcontextrestored",this.restore);
        this.restore();
      }
      this.canvas=renderer.domElement;
      this.canvas.addEventListener("webglcontextrestored",this.restore);
    };
    parent.add(this.surface.mesh);
  }
  retain(keys: Set<string>) {
    const active=queue[0];
    for (const [key,e] of this.entries) if (!keys.has(key)) {
      this.entries.delete(key);
      if (e.frame) this.ready--;
      const i=queue.indexOf(e.request);
      if (i>=0) queue.splice(i,1);
    }
    if (active!==queue[0]) { stop(); next(); }
  }
  request(key:string, source:Capture) {
    const found=this.entries.get(key);
    if (found) return found;
    if (this.entries.size>=this.slots) return;
    let slot=0;
    const occupied=new Set(Array.from(this.entries.values(), e=>e.slot));
    while (occupied.has(slot)) slot++;
    const entry: Entry = {
      slot, layer:0,
      request:{source,done: result=>{
        if (result?.pixels.byteLength!==this.bytesPerSlot) { this.failed++; return; }
        // Release the transferred pixels before next() starts another capture.
        // Even when rendering stalls, every pending upload owns just a view
        // into its reserved slot, as it does after a graphics reset.
        const start=performance.now();
        this.peakDeliveryBytes=Math.max(this.peakDeliveryBytes,result.pixels.buffer.byteLength);
        const offset=slot*this.bytesPerSlot;
        const pixels=this.surface.bytes.subarray(offset,offset+this.bytesPerSlot);
        pixels.set(result.pixels);
        entry.result={frame:result.frame,pixels};
        this.longest=Math.max(this.longest,performance.now()-start);
      }},
    };
    this.entries.set(key,entry);
    this.requested++;
    if (queue.push(entry.request)===1) next();
    return entry;
  }
  begin(eye: {x:number;y:number;z:number}) {
    this.needsDisplay=false;
    this.surface.begin(eye);
    const texture=this.surface.texture;
    // The renderer clears the layer set after upload. Several simulation
    // ticks, hidden tabs or hidden groups cannot pile up a full upload.
    if (texture.layerUpdates.size || this.ready===this.entries.size) return;
    const start=performance.now();
    for (const e of this.entries.values()) {
      if (!e.result) continue;
      const layer=e.slot*layersPerModel+e.layer;
      texture.addLayerUpdate(layer);
      texture.needsUpdate=true;
      if (++e.layer===layersPerModel) {
        e.frame=e.result.frame;
        e.frame.slot=e.slot;
        e.result=undefined;
        this.ready++;
      }
      this.longest=Math.max(this.longest,performance.now()-start);
      break;
    }
  }
  dispose() {
    this.canvas?.removeEventListener("webglcontextrestored",this.restore);
    this.canvas=undefined;
    this.retain(new Set());
    this.surface.dispose();
  }
}
