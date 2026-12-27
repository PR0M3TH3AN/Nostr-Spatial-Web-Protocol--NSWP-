// Worker only. Turn the layer stack into a bounded upstream graph at mesh build time.
// @ts-expect-error Unmodified upstream JS.
import { shaderGraph } from "../vendor/tree-gen/src/shader/schema.js";
// @ts-expect-error Unmodified upstream JS.
import { shadeMaps } from "../vendor/tree-gen/src/shader/bake.js";
import { ink,surfaceLooks,type TreeSurface,type Layer,paintStroke } from "./tree-surface.js";

type Stage="bark"|"leaf";
type Maps={normal:Uint8Array;orm:Uint8Array};
// @ts-expect-error Unmodified upstream JS.
import { foliageMips,linear,srgb } from "../vendor/tree-gen/src/foliage-mips.js";

// At most five nodes per layer plus the input and output. No shader text in saves.
function graph(stage:Stage,layers:Layer[],n:number) {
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
      case 6:mask=node("edge",{},{pixels:Math.min(12,scale*n/128)});break;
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

// Fold only microrelief into the colour map. The large-scale light still
// follows the sky. A flat, unoccluded map is an exact identity transform.
function relief(albedo:Uint8Array,{normal,orm}:Maps,wood:boolean){
  const gain=(wood?.21:.14)/127,cavity=(wood?.22:.10)/255;
  for(let k=0;k<albedo.length;k+=4){
    if(!albedo[k+3])continue;
    const slope=.8*(normal[k]-128)-.6*(normal[k+1]-128);
    const shade=1+gain*slope-cavity*(255-orm[k]);
    for(let c=k;c<k+3;c++)albedo[c]=Math.min(255,Math.round(albedo[c]*shade));
  }
}

// Let linear texture filtering sample leaf colour just outside the cutout,
// instead of picking up a black halo. Never expand the coverage mask.
function padEdges(data:Uint8Array,n:number){
  const row=n*4;
  for(let y=0,k=0;y<n;y++)for(let x=0;x<n;x++,k+=4){
    if(data[k+3])continue;
    const from=x&&data[k-1]?k-4:x+1<n&&data[k+7]?k+4:
      y&&data[k-row+3]?k-row:y+1<n&&data[k+row+3]?k+row:-1;
    if(from<0)continue;
    data[k]=data[from];data[k+1]=data[from+1];data[k+2]=data[from+2];
  }
}

export function bakeSurface(surface:TreeSurface|undefined,atlas:Uint8Array,sources?:(Maps|undefined)[]):void {
  const n=Math.sqrt(atlas.length/8),bytes=4*n*n;
  for(const stage of ["bark","leaf"] as const){
    const finish=surface?.[stage],i=stage==="leaf"?1:0,source=sources?.[i];
    const albedo=atlas.subarray(i*bytes,(i+1)*bytes);
    if(finish&&(finish.preset||finish.layers.length)){
      const maps={albedo,n,...(source??{orm:new Uint8Array(bytes),normal:new Uint8Array(bytes)})};
      if(finish.preset)shadeMaps(shaderGraph(surfaceLooks[finish.preset]),stage,maps);
      if(finish.layers.length)shadeMaps(graph(stage,finish.layers,n),stage,maps);
    }
    if(source)relief(albedo,source,!i);
    if(finish)for(const line of finish.strokes)paintStroke(albedo,line,!i);
    if(i&&(source||finish?.preset||finish?.layers.length||finish?.strokes.length))padEdges(albedo,n);
  }
}

// DataTexture uploads the base separately. Keep filtering independent until
// the last texel. The foliage filter retains coverage per tile for thin
// needles and twigs, and weights colour by alpha in linear light.
export function atlasMips(atlas:Uint8Array){
  const n=Math.sqrt(atlas.length/8),bytes=4*n*n;
  const bark:Uint8Array[]=foliageMips(atlas.subarray(0,bytes),n);
  const leaf:Uint8Array[]=foliageMips(atlas.subarray(bytes),n,true);
  const mips=leaf.map((pixels,i)=>{
    const width=n>>(i+1),data=new Uint8Array(8*width*width);
    padEdges(pixels,width);
    data.set(bark[i]);data.set(pixels,pixels.length);
    return {data,width,height:2*width};
  });
  const last=mips[mips.length-1].data,weight=last[3]+last[7],data=new Uint8Array(4);
  if(weight){
    for(let c=0;c<3;c++){
      const sum=linear[last[c]]*last[3]+linear[last[c+4]]*last[7];
      data[c]=srgb[Math.round(sum*4096/weight)];
    }
    data[3]=Math.round(weight*.5);
  }
  mips.push({data,width:1,height:1});
  return mips;
}
