// Only bundled for authoring. Loaded in a short-lived worker on explicit request.
// @ts-expect-error esbuild binary import
import bytes from "../vendor/tree-gen/editor/tree-prompt/english.bin";
import { propose } from "./tree-description.js";
self.onmessage=({data}:MessageEvent<string>)=>{
  try{self.postMessage(propose(data,bytes));}
  catch{self.postMessage(null);}
};
