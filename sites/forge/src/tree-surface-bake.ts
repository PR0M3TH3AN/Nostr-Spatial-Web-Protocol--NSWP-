// Worker only. Turn the layer stack into a bounded upstream graph at mesh build time.
// @ts-expect-error Unmodified upstream JS.
import { shaderGraph } from "../vendor/tree-gen/src/shader/schema.js";
// @ts-expect-error Unmodified upstream JS.
import { shadeMaps } from "../vendor/tree-gen/src/shader/bake.js";
import { ink,surfaceLooks,type TreeSurface,type Layer,paintStroke } from "./tree-surface.js";

type Stage="bark"|"leaf";
type Maps={normal:Uint8Array;orm:Uint8Array};
const n=128, bytes=4*n*n;

// At most five nodes per layer plus the input and output. No shader text in saves.
function graph(stage:Stage,layers:Layer[]) {
  const nodes:object[]=[];
  function node(type:string,inputs={},params={}) {
    const id="n"+nodes.length;
    nodes.push({id,type,inputs,params});
    return id;
  }
  let base=node("texture");
  for(const [source,scale,invert,multiply,rgb,opacity] of layers) {
    let mask:string;
    switch(source){
      case 1:mask=node("noise",{},{frequency:scale});break;
      case 2:mask=node("lines",{},{across:scale,along:-scale,width:.33});break;
      case 3:mask=node("v");break;
      case 4:mask=node("u");break;
      case 5:mask=node("luma",{color:base});break;
      case 6:mask=node("edge",{},{pixels:Math.min(12,scale)});break;
      default:mask=node("value",{},{value:1});
    }
    if(invert)mask=node("invert",{x:mask});
    let b=node("color",{},{color:ink(rgb)});
    if(multiply)b=node("multiplyColor",{a:base,b});
    base=node("mix",{a:base,b,mask},{amount:opacity/100});
  }
  node("surface",{albedo:base});
  return shaderGraph({version:1,[stage]:nodes});
}

export function bakeSurface(surface:TreeSurface,atlas:Uint8Array,sources?:(Maps|undefined)[]):void {
  for(const stage of ["bark","leaf"] as const){
    const {preset,layers,strokes}=surface[stage],i=stage==="leaf"?1:0;
    if(!preset&&!layers.length&&!strokes.length)continue;
    const albedo=atlas.subarray(i*bytes,(i+1)*bytes);
    if(preset||layers.length){
      const maps={albedo,n,...(sources?.[i]??{orm:new Uint8Array(bytes),normal:new Uint8Array(bytes)})};
      if(preset)shadeMaps(shaderGraph(surfaceLooks[preset]),stage,maps);
      if(layers.length)shadeMaps(graph(stage,layers),stage,maps);
    }
    for(const line of strokes)paintStroke(albedo,line,stage==="bark");
  }
}
