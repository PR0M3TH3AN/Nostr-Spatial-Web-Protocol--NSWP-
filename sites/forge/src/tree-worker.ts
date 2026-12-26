// The dependency is confined to this optional worker. No Tree Gen editor, WebGL context or network requests.
import * as T from "three";
// @ts-expect-error Upstream ships ES modules without declarations.
import { grow } from "../vendor/tree-gen/src/grow.js";
// @ts-expect-error Unmodified upstream JS.
import { rules } from "../vendor/tree-gen/src/rules.js";
// @ts-expect-error Unmodified upstream JS.
import { createMeshLOD } from "../vendor/tree-gen/src/lod.js";
// @ts-expect-error Unmodified upstream JS.
import { leafWind } from "../vendor/tree-gen/src/leaf-wind.js";
// @ts-expect-error Unmodified upstream JS.
import { generateMaps } from "../vendor/tree-gen/src/maps.js";
import { takePictures } from "./plant-card.js";
import { toBranchSketch } from "./tree-sketch.js";
import { bakeSurface } from "./tree-surface-bake.js";
import { sites,axes,finishes,idOf, models, variants, type Slot } from "./tree-design.js";
import { growth, type Growth } from "./growth.js";
import { flora,isLow } from "./flora.js";

export type Request = {key:string;kind:Slot;form?:Growth;compact?:boolean};
export type Result = ReturnType<typeof buildPlant>;
export const maxTriangles = (low:boolean) => low ? 1100 : 4200;
// Three independently adjustable limbs. Offsets are fractions of specimen height.
// A span of zero removes a limb while preserving its other settings for later.
export function branchSketch(f:Growth){
  const branches=axes.flatMap((k,i)=>{
    const span=f[`${k}span`];
    if(!span)return [];
    const yaw=(f[`${k}angle`]??0)*Math.PI/180;
    const x=span*Math.cos(yaw)/100,z=span*Math.sin(yaw)/100,y=(f[`${k}rise`]??10)/100;
    return [{id:i+1,t:(f[`${k}at`]??55)/100,points:[[x/2,y/2+(f[`${k}arch`]??0)/100,z/2],[x,y,z]],
      width:(f[`${k}width`]??100)/100,shoots:f[`${k}shoots`]??4}];
  });
  if(f.sketch){
    const drawn=toBranchSketch(f.sketch);
    return {...drawn,branches:[...branches,...drawn.branches]};
  }
  return branches.length?{branches}:undefined;
}
// Omission keeps the native species defaults, including for older designs.
function siteOptions(f:Growth){
  return {
    ...(f.years?{growth:{age:f.years,soil:sites.soil[f.soil??0],terrain:sites.terrain[f.terrain??0],
      water:f.water??24,sunlight:f.sunlight??85,fertility:f.fertility??80,sunAngle:f.sunAngle??30,wind:f.wind??15}}:{}),
    ...(f.day?{phenology:{day:f.day}}:{}),
    ...(f.stubs?{deadStubs:{amount:f.stubs/100,length:(f.stubLength??35)/100}}:{}),
    ...(f.epiphytes?{epiphytes:{species:sites.host[f.host??0],density:f.epiphytes/100,scale:(f.hostScale??100)/100}}:{}),
    ...(f.slope||f.exposure!==undefined||f.rootReach!==undefined||f.branching!==undefined?
      {rootSite:{slope:f.slope??0,heading:f.heading??0,reach:(f.rootReach??100)/100,
        exposure:(f.exposure??72)/100,branching:(f.branching??65)/100}}:{})
  };
}
export function buildPlant({kind, form,compact}:Request) {
  const f=growth(form??{},kind), low=isLow(kind), id=idOf(kind,f), species=models[id][0];
  const variant=variants(id)[f.variant??0];
  const base=rules({species,...(low?{variant}:{habit:variant}),seed:f.seed??359});
  // Bound the source as well as the finished mesh. Some native models make hundreds of thousands of leaves.
  const surface:Record<string,string>={};
  for(const name of Object.keys(finishes) as (keyof typeof finishes)[]){
    const value=f[name];
    if(value)surface[name]=finishes[name][value];
  }
  const recipe=rules({...base,...surface,...siteOptions(f),branchSketch:low?undefined:branchSketch(f),leafTeeth:f.teeth??base.leafTeeth,curveRes:.25,ringRes:.25,resolution:128,
    branches:Math.min(20,f.limbs??base.branches),forks:Math.min(6,f.divisions??base.forks),
    radius:base.radius*(f.girth??100)/100,
    density:Math.min(.95,base.density)*(f.foliage??100)/100,
    leafSize:base.leafSize*(f.blade??100)/100,organSize:base.organSize*(f.bloomSize??100)/100,
    ...Object.fromEntries(Object.entries({lift:f.lift,start:f.startAt,flare:f.flare,irregularity:f.rough,
      scars:f.scars,lichen:f.lichen,grainLean:f.grain,grooveDepth:f.grooves,peelAmount:f.peel,
      leafCup:f.cup,leafAge:f.age,leafSpacing:f.spacing,trunkNoise:f.noise,bend:f.bendBy,droop:f.hang,autumn:f.autumn,surfaceRoots:f.roots,
      leafTwist:f.tilt,leafCurl:f.curl,leafFold:f.fold,organDensity:f.bloom})
      .filter(([,v])=>v!==undefined).map(([k,v])=>[k,v!/100])),
    ...(f.cut?{cutHeight:f.cut}:{})});
  const {wood,foliage,leaves}=grow(recipe);
  leafWind(foliage,leaves,recipe);
  const source={recipe,children:[new T.Mesh(wood),new T.Mesh(foliage)],stats:{leaves}};
  const count=(a:T.Mesh[])=>a.reduce((n,m)=>n+m.geometry.index!.count/3,0);
  let pieces=source.children;
  for(const factor of low?[.004,.0005]:[.028,.009,.003]){
    if(count(pieces)<=maxTriangles(low))break;
    pieces=createMeshLOD(source,factor).children;
  }
  const [bark,leaf]=pieces.map(m=>m.geometry);
  const n=128, atlas=new Uint8Array(8*n*n);
  const sources=[];
  // One sampler for the whole instance. Keep bark and cutout leaves on separate halves.
  for(const [i,g] of [bark,leaf].entries()){
    if(!g.index!.count) continue;
    const {albedo,normal,orm}=generateMaps(recipe,i?"leaf":"bark");
    if(f.surface)sources[i]={normal:normal.image.data,orm:orm.image.data};
    const image=albedo.image;
    if(image.width!==n || image.height!==n)throw Error("Unexpected Tree Gen atlas.");
    atlas.set(image.data,i*4*n*n);
  }
  const positions:number[]=[], colors:number[]=[], tex:number[]=[], indices:number[]=[];
  const tint=new T.Color();
  // A few plants have an irreducible number of organs. Sample whole pairs of triangles across
  // the entire mesh, retaining each pair's UV seam and remapping only referenced vertices.
  // Preserve closed stems first. Thin paired foliage faces only after upstream LOD.
  const budget=maxTriangles(low)-4, woodCost=bark.index!.count/3;
  const keepWood=woodCost<=budget*.9;
  for(const [i,g] of [bark,leaf].entries()){
    const a=g.attributes, ix=g.index!, seen=new Map<number,number>();
    const ratio=keepWood?(i?Math.min(1,(budget-woodCost)*3/ix.count):1):Math.min(1,budget/count(pieces));
    const vertex=(id:number)=>{
      let at=seen.get(id);
      if(at!==undefined)return at;
      at=positions.length/3;
      seen.set(id,at);
      positions.push(a.position.getX(id),a.position.getY(id),a.position.getZ(id));
      tint.fromBufferAttribute(a.color,id).toArray(colors,3*at);
      const u=a.uv.getX(id),v=a.uv.getY(id);
      tex.push(Math.max(.004,Math.min(.996,u)),(i+Math.max(.004,Math.min(.996,v>1?v%1:v)))/2);
      return at;
    };
    for(let t=0;t<ix.count;t+=6){
      if(t && Math.floor(t/6*ratio)===Math.floor((t/6-1)*ratio))continue;
      for(let k=t;k<Math.min(ix.count,t+6);k++)indices.push(vertex(ix.getX(k)));
    }
  }
  let top=0;
  for(let i=1;i<positions.length;i+=3)top=Math.max(top,positions[i]);
  if(!indices.length || !Number.isFinite(top) || top<.001)throw Error("Empty plant.");
  const h=flora[kind].height*(f.height??100)/100;
  const wide=flora[kind].height*(f.spread??100)/100/top;
  const flex=new Float32Array(positions.length/3*2);
  for(let i=0;i<positions.length;i+=3){
    const y=positions[i+1]*h/top;
    positions[i]=positions[i]*wide+Math.max(0,y)*(f.lean??0)/100;
    positions[i+1]=y;
    positions[i+2]*=wide;
    flex[i/3*2]=Math.max(0,y/h)**2*(low?.14:.5);
    flex[i/3*2+1]=low?-1:0;
  }
  for(let i=0;i<atlas.length;i+=4){
    const shift=i<4*n*n?f.barkHue:f.hue;
    if(shift){
      tint.setRGB(atlas[i]/255,atlas[i+1]/255,atlas[i+2]/255).offsetHSL(shift/360,0,0);
      atlas[i]=255*tint.r;atlas[i+1]=255*tint.g;atlas[i+2]=255*tint.b;
    }
  }
  if(f.surface)bakeSurface(f.surface,atlas,sources);
  const shape={position:new Float32Array(positions),color:new Float32Array(colors),index:new Uint16Array(indices),uv:new Float32Array(tex)};
  if(!Object.values(shape).every(a=>a.every(Number.isFinite)))throw Error("Invalid plant.");
  // Forge rasterizes colours in linear space. The near texture is decoded by WebGL.
  const linear=Uint8Array.from({length:256},(_,i)=>Math.round(255*tint.setRGB(i/255,0,0).convertSRGBToLinear().r));
  const data=atlas.map((v,i)=>i%4===3?v:linear[v]);
  const card=takePictures(shape,{data,width:n,height:2*n,cut:.4},compact?(low?48:80):(low?64:128),undefined,compact?48:64,Infinity,false);
  // With thin reeds and twigs a texel can have just one covered sample.
  // An alpha-tested card must retain that coverage as the visitor steps back.
  for(let i=3;i<card.data.length;i+=4)if(card.data[i]===64)card.data[i]=112;
  return {shape,flex,atlas,card};
}
if(typeof self!=="undefined" && typeof document==="undefined")self.onmessage=({data}:MessageEvent<Request>)=>{
  const port=self as unknown as Worker;
  try{
    const result=buildPlant(data);
    const buffers=[...Object.values(result.shape),result.flex,result.atlas,result.card.data].map(a=>a.buffer);
    port.postMessage({key:data.key,result},buffers);
  }catch(e){port.postMessage({key:data.key,error:String(e)});}
};
