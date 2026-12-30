// The dependency is confined to this optional worker. No Tree Gen editor, WebGL context or network requests.
import * as T from "three";
// @ts-expect-error Upstream ships ES modules without declarations.
import { grow } from "../vendor/tree-gen/src/grow.js";
// @ts-expect-error Unmodified upstream JS.
import { rules } from "../vendor/tree-gen/src/rules.js";
// @ts-expect-error Unmodified upstream JS.
import { createMeshLOD,planTreeLODs } from "../vendor/tree-gen/src/lod.js";
// @ts-expect-error Unmodified upstream JS.
import { leafWind } from "../vendor/tree-gen/src/leaf-wind.js";
// @ts-expect-error Unmodified upstream JS.
import { generateMaps } from "../vendor/tree-gen/src/maps.js";
import { hasWinter,winterCrown } from "./bare-controls.js";
import { weatherLeafy,winterShape } from "./bare-branches.js";
import { sprays } from "./bare-sprays.js";
import { middlePlant } from "./tree-middle.js";
import { takePictures } from "./plant-card.js";
import { toBranchSketch } from "./tree-sketch.js";
import { bakeSurface,atlasMips } from "./tree-surface-bake.js";
import { sites,axes,finishes,idOf, models, variants, type Slot } from "./tree-design.js";
import { growth, type Growth } from "./growth.js";
import { flora,isLow } from "./flora.js";

export type Request = {key:string;kind:Slot;form?:Growth;compact?:boolean;preview?:true};
export type Result = ReturnType<typeof buildPlant>;
export const maxTriangles = (low:boolean,compact=false) => compact ? (low?1100:4200) : (low?2800:9000);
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
export const buildPlant=(ask:Request,starter=false):ReturnType<typeof growPlant>&{bare?:true}=>winterPlant(ask,starter)??growPlant(ask,starter);
/** A tree in winter: drawn from the axes of the grown wood down to its twigs, which no leaf hides here (bare-branches.ts). */
function winterPlant({kind,form,compact}:Request,starter:boolean){
  const f=growth(form??{},kind),low=isLow(kind);
  if(!winterCrown(f))return;
  const {recipe,wood,n}=growWood({key:"",kind,form,compact});
  if(!wood.lodGrids?.length)return;
  const {sleeve,...result}=winterShape(wood,f,recipe.height,maxTriangles(low,compact),low);
  const atlas=new Uint8Array(8*n*n),tint=new T.Color();
  atlas.set(generateMaps(recipe,"bark").albedo.image.data);
  // The grain and its lichen stay, the fine speckle doesn't: it flickers on thin wood.
  for(let j=0;j<4*n*n;j+=4){
    const tone=(atlas[j]+atlas[j+1]+atlas[j+2])/3;
    for(let c=0;c<3;c++)atlas[j+c]=Math.min(255,.43*atlas[j+c]+.23*tone+73-c*3);
  }
  sprays(atlas,n,f.seed??359,false,sleeve);
  for(let i=0;i<atlas.length;i+=4){
    const turn=i<4*n*n?f.barkHue:f.hue;
    if(turn){tint.setRGB(atlas[i]/255,atlas[i+1]/255,atlas[i+2]/255).offsetHSL(turn/360,0,0);atlas[i]=255*tint.r;atlas[i+1]=255*tint.g;atlas[i+2]=255*tint.b;}
  }
  bakeSurface(f.surface,atlas,[] as never);
  // Clear pixels beside a fine shoot must not blur black into it.
  for(let j=4*n*n;j<atlas.length;j+=4)if(!atlas[j+3]){atlas[j]=157;atlas[j+1]=142;atlas[j+2]=148;}
  const card=takePictures(result.shape,{data:atlas,width:n,height:2*n,cut:.4,treeAtlas:true},starter?(low?80:144):compact?(low?64:96):(low?96:192),{under:.8,fall:1,light:1.04},starter?32:compact?48:80,Infinity,false);
  return {...result,atlas,card,barkOffset:0,mips:atlasMips(atlas),bare:true as const};
}
/** The generator's own wood and leaves for a design, before anything is thinned. */
function growWood({kind, form,compact}:Request) {
  const f=growth(form??{},kind), low=isLow(kind), id=idOf(kind,f), species=models[id][0];
  const variant=variants(id)[f.variant??0];
  const base=rules({species,...(low?{variant}:{habit:variant}),seed:f.seed??359,
    ...(f.barkFrom!==undefined?{barkSource:models[f.barkFrom][0]}:{}),
    ...(f.leafFrom!==undefined?{leafSource:models[f.leafFrom][0]}:{})});
  if(f.leafFrom!==undefined){
    const donor=rules({species:models[f.leafFrom][0]});
    for(const k of ["leaf","tips","leafSize","leafRoughness","underside","undersideMix","transmission","veins","spots","variation","autumn","autumnColour"])
      base[k]=donor[k];
  }
  // Bound the source as well as the finished mesh. Some native models make hundreds of thousands of leaves.
  const surface:Record<string,string>={};
  for(const name of Object.keys(finishes) as (keyof typeof finishes)[]){
    const value=f[name];
    if(value)surface[name]=finishes[name][value];
  }
  const n=compact?128:256;
  const recipe=rules({...base,...surface,...siteOptions(f),branchSketch:low?undefined:branchSketch(f),leafTeeth:f.teeth??base.leafTeeth,curveRes:compact?.25:low?.35:.55,ringRes:compact?.25:low?.5:.85,resolution:n,
    ...(!compact && ["flower","fern"].includes(models[id][1])?{detail:"closeup",patchCards:"on"}:{}),
    branches:Math.min(20,f.limbs??base.branches),forks:Math.min(6,f.divisions??base.forks),
    radius:base.radius*(f.girth??100)/100,
    density:winterCrown(f)?0:Math.min(.95,base.density)*(f.foliage??100)/100*(1-(f.bare??0)/100),
    leafSize:base.leafSize*(f.blade??100)/100,organSize:base.organSize*(f.bloomSize??100)/100,
    ...Object.fromEntries(Object.entries({lift:f.lift,start:f.startAt,flare:f.flare,irregularity:f.rough,
      scars:f.scars,lichen:f.lichen,grainLean:f.grain,grooveDepth:f.grooves,peelAmount:f.peel,
      leafCup:f.cup,leafAge:f.age,leafSpacing:f.spacing,trunkNoise:f.noise,bend:f.bendBy,droop:f.hang,autumn:f.autumn,surfaceRoots:f.roots,
      leafTwist:f.tilt,leafCurl:f.curl,leafFold:f.fold,organDensity:f.bloom})
      .filter(([,v])=>v!==undefined).map(([k,v])=>[k,v!/100])),
    ...(f.bare?{autumn:Math.max((f.autumn??0)/100,Math.min(1,f.bare/70))}:{}),
    ...(f.cut?{cutHeight:f.cut}:{})});
  return {f,low,id,n,recipe,...grow(recipe) as {wood:any;foliage:any;leaves:number}};
}
function growPlant(ask:Request,starter:boolean) {
  const {kind,compact}=ask,{f,low,id,n,recipe,wood,foliage,leaves}=growWood(ask);
  leafWind(foliage,leaves,recipe);
  const triangles=(wood.index.count+foliage.index.count)/3,limit=maxTriangles(low,compact);
  const source={recipe,children:[new T.Mesh(wood),new T.Mesh(foliage)],stats:{leaves,triangles}};
  const count=(a:T.Mesh[])=>a.reduce((n,m)=>n+m.geometry.index!.count/3,0);
  let pieces=source.children;
  // Keep rule 1's original lightweight silhouettes for compact resident designs.
  // For close inspection solve against the actual branching and canopy cost.
  if(!compact && triangles>limit){
    const target=100*(limit-(low?80:520))/triangles;
    const {factor}=planTreeLODs(source,{count:1,system:"none",details:[target]}).levels[0];
    pieces=createMeshLOD(source,factor).children;
  }
  if(compact)for(const factor of low?[.004,.0005]:[.028,.009,.003]){
    if(count(pieces)<=limit)break;
    pieces=createMeshLOD(source,factor).children;
  }
  const [bark,leaf]=pieces.map(m=>m.geometry);
  const atlas=new Uint8Array(8*n*n);
  const sources=[];
  // One sampler for the whole instance. Keep bark and cutout leaves on separate halves.
  for(const [i,g] of [bark,leaf].entries()){
    if(!g.index!.count) continue;
    const {albedo,normal,orm}=generateMaps(recipe,i?"leaf":"bark");
    sources[i]={normal:normal.image.data,orm:orm.image.data};
    const image=albedo.image;
    if(image.width!==n || image.height!==n)throw Error("Unexpected plant atlas.");
    atlas.set(image.data,i*4*n*n);
  }
  const positions:number[]=[],normals:number[]=[],colors:number[]=[],tex:number[]=[],indices:number[]=[];
  const tint=new T.Color(),normal=new T.Vector3();
  // Preserve a round trunk even when the upstream planner needs to prune
  // fine shoots. Only replace a regular first grid with matching end points.
  const [rows,cols,level]=wood.lodGrids;
  let skip=0;
  // An integer offset keeps signed texture coordinates continuous on bark.
  let barkOffset=0;
  for(let i=0;i<wood.attributes.uv.count;i++)barkOffset=Math.max(barkOffset,Math.ceil(-wood.attributes.uv.getY(i)));
  function writer(g:T.BufferGeometry,blade:boolean){
    const a=g.attributes,seen=new Map<number,number>();
    return (id:number)=>{
      let at=seen.get(id);
      if(at!==undefined)return at;
      at=positions.length/3;
      seen.set(id,at);
      positions.push(a.position.getX(id),a.position.getY(id),a.position.getZ(id));
      normals.push(a.normal.getX(id),a.normal.getY(id),a.normal.getZ(id));
      tint.fromBufferAttribute(a.color,id).toArray(colors,3*at);
      // Keep unwrapped UVs across the entire triangle. Sign selects the atlas half.
      const u=a.uv.getX(id),v=a.uv.getY(id);
      tex.push(u,blade?-.001-Math.max(0,v):v+barkOffset);
      return at;
    };
  }
  if(!compact&&!low&&level===0&&bark!==wood&&cols>=12&&rows>=16&&!wood.tipCaps?.[0]&&!wood.userData.rootSite){
    const ix=bark.index!,stride=ix.getX(2)-1;
    const end=(rows+1)*(cols+1)-1;
    for(let r=5;r<=16 && stride>=6 && stride<=12;r++){
      const last=(r+1)*stride-1,offset=r*(stride-1)*6;
      if(ix.getX(offset-2)!==last||ix.getX(offset)!==last+1)continue;
      if(!normal.fromBufferAttribute(bark.attributes.position,last).equals(new T.Vector3().fromBufferAttribute(wood.attributes.position,end)))continue;
      const trunk=writer(wood,false),point=(x:number,y:number)=>trunk(Math.round(rows*y/16)*(cols+1)+Math.round(cols*x/12));
      for(let y=0;y<16;y++)for(let x=0;x<12;x++){
        const a=point(x,y),b=point(x+1,y),c=point(x+1,y+1),d=point(x,y+1);
        indices.push(a,b,c,a,c,d);
      }
      skip=offset;
      break;
    }
  }
  let woodIndices=0;
  const budget=limit-4-indices.length/3,woodCost=(bark.index!.count-skip)/3;
  const keepWood=woodCost<=budget*.9;
  for(const [i,g] of [bark,leaf].entries()){
    const ix=g.index!,vertex=writer(g,i===1),start=i?0:skip;
    const ratio=keepWood?(i?Math.min(1,(budget-woodCost)*3/ix.count):1):Math.min(1,budget/(count(pieces)-skip/3));
    for(let t=start;t<ix.count;t+=6){
      const pair=(t-start)/6;
      if(pair && Math.floor(pair*ratio)===Math.floor((pair-1)*ratio))continue;
      for(let k=t;k<Math.min(ix.count,t+6);k++)indices.push(vertex(ix.getX(k)));
    }
    if(!i)woodIndices=indices.length;
  }
  // A tree with its leaves bends. Its vines come with the leaves of true size: here a single leaf fills the picture they would need.
  if(hasWinter(f))weatherLeafy({position:positions,normal:normals,color:colors,uv:tex,index:indices},wood,f,recipe.height,0,atlas,n);
  let top=0;
  for(let i=1;i<positions.length;i+=3)top=Math.max(top,positions[i]);
  if(!indices.length || !Number.isFinite(top) || top<.001)throw Error("Empty plant.");
  const h=flora[kind].height*(f.height??100)/100;
  const wide=flora[kind].height*(f.spread??100)/100/top;
  const flex=new Float32Array(positions.length/3*2);
  for(let i=0;i<positions.length;i+=3){
    const y=positions[i+1]*h/top;
    positions[i]=positions[i]*wide+Math.max(0,y)*(f.lean??0)/100;
    normal.fromArray(normals,i);
    normal.y=normal.y*wide*top/h-(y>0?normal.x*(f.lean??0)/100:0);
    // Bias blades slightly toward skylight to approximate light scattered
    // through the canopy. Keep bark normals and all silhouette edges intact.
    normal.normalize();
    if(tex[i/3*2+1]<0){normal.y+=.32;normal.normalize();}
    normal.toArray(normals,i);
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
  bakeSurface(f.surface,atlas,sources);
  const shape={normal:new Float32Array(normals),position:new Float32Array(positions),color:new Float32Array(colors),index:new Uint16Array(indices),uv:new Float32Array(tex)};
  if(!Object.values(shape).every(a=>a.every(Number.isFinite)))throw Error("Invalid plant.");
  const card=takePictures(shape,{data:atlas,width:n,height:2*n,cut:.4,treeAtlas:true},starter?(low?80:144):compact?(low?48:80):(low?80:160),
    {under:.63,fall:1,light:1.04},starter?32:compact?48:80,Infinity,false,low);
  return {shape,flex,middle:middlePlant(shape,flex,woodIndices,low),atlas,card,woodIndices,barkOffset,mips:atlasMips(atlas)};
}
if(typeof self!=="undefined" && typeof document==="undefined")self.onmessage=({data}:MessageEvent<Request>)=>{
  const port=self as unknown as Worker;
  try{
    if(data.preview){
      const {card}=buildPlant(data,true);
      port.postMessage({card},[card.data.buffer]);
      return;
    }
    const result=buildPlant(data);
    const buffers=[...Object.values(result.shape),...Object.values(result.middle??{}),result.flex,result.atlas,result.card.data,...result.mips.map(m=>m.data)].map(a=>a.buffer);
    port.postMessage({key:data.key,result},buffers);
  }catch(e){port.postMessage({key:data.key,error:String(e)});}
};
