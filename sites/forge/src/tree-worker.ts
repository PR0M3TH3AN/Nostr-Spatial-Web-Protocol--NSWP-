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
// @ts-expect-error Unmodified upstream JS.
import { usesBranchCards } from "../vendor/tree-gen/src/plants/catalog.js";
// @ts-expect-error Unmodified upstream JS.
import { branchCardTiles } from "../vendor/tree-gen/src/plants/gum-spray.js";
// @ts-expect-error Unmodified upstream JS.
import { organShape } from "../vendor/tree-gen/src/designer.js";
import { joinLeaves,joinWood,tubesOf } from "./tree-wood.js";
import { hasWinter,winterCrown } from "./bare-controls.js";
import { weatherLeafy,winterShape } from "./bare-branches.js";
import { sprays } from "./bare-sprays.js";
import { roundCrown } from "./crown-light.js";
import { leafQuads,trueLeaves,type Twigs } from "./leaf-size.js";
import { leafOnTwig } from "./leaf-on-twig.js";
import { leafLength } from "./leaf-lengths.js";
import { middlePlant,middleTree } from "./tree-middle.js";
import { takePictures } from "./plant-card.js";
import { toBranchSketch } from "./tree-sketch.js";
import { bakeSurface,atlasMips } from "./tree-surface-bake.js";
import { sites,axes,finishes,idOf, models, variants, type Slot } from "./tree-design.js";
import { growth, type Growth } from "./growth.js";
import { flora,isLow } from "./flora.js";
import { fetchGrown,type Grown } from "./stand-pack.js";

/** How a design that stands in for one of the oldest kinds is grown (old-plants.ts): lighter than one a maker chose, as there are whole woods of it. */
export type Stand = {
  /** Keep both faces of an oak shoot at middle distance. */
  crossed?:boolean;
  /** The size of its leaves beside the species' own. */
  leaf?:number;
  /** Its leaves' red, green and blue beside the species' own: some are much darker than a wood that has only them can bear. */
  tint?:readonly [number,number,number];
  /** Triangles at most, whole. */
  limit:number;
  /** Its recipe where the usual thrift (20 limbs) would leave a conifer a pole with tufts: limbs, forks on each, where the lowest starts, how far they hang. */
  recipe?:{readonly branches?:number;readonly forks?:number;readonly start?:number;readonly droop?:number;readonly lift?:number;readonly density?:number};
};
export type Request = {middleTrial?:number;key:string;kind:Slot;form?:Growth;compact?:boolean;preview?:true;stand?:Stand;
  /** The file of its shape as the build grew it. Without it, or where it doesn't come, it is grown here. */
  pack?:string};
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
type Source={normal:Uint8Array;orm:Uint8Array};
export const buildPlant=(ask:Request,starter=false):ReturnType<typeof finishPlant>&{bare?:true}=>winterPlant(ask,starter)??finishPlant(growPlant(ask),ask,starter);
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
/** The slow part: its branches, leaves and pictures, as the design has them. */
/** The generator's own wood and leaves for a design, before anything is thinned. */
function growWood({kind, form,compact,stand}:Request) {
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
    ...(!compact && (["flower","fern"].includes(models[id][1]) || low && stand)?{detail:"closeup",patchCards:"on"}:{}),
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
    ...(f.cut?{cutHeight:f.cut}:{}),
    ...(stand?{leafSize:base.leafSize*(f.blade??100)/100*(stand.leaf??1),curveRes:.25,ringRes:.35,...stand.recipe}:{}),
    // Twigs as pictures: a tree has too many leaves to draw each, and fewer would have to be larger (leaf-size.ts). Plants that sit on its
    // branches need the whole leaf picture for themselves.
    ...(!low&&!f.epiphytes&&!winterCrown(f)?{branchCards:"crossed"}:{})});
  return {f,low,id,n,recipe,...grow(recipe) as {wood:any;foliage:any;leaves:number}};
}
export function growPlant(ask:Request):Grown&{sources?:Source[]} {
  const {kind,compact,stand}=ask,{f,low,id,n,recipe,wood,foliage,leaves}=growWood(ask);
  leafWind(foliage,leaves,recipe);
  const triangles=(wood.index.count+foliage.index.count)/3,limit=stand?.limit??maxTriangles(low,compact);
  const source={recipe,children:[new T.Mesh(wood),new T.Mesh(foliage)],stats:{leaves,triangles}};
  const count=(a:T.Mesh[])=>a.reduce((n,m)=>n+m.geometry.index!.count/3,0);
  let pieces=source.children;
  // Keep rule 1's original lightweight silhouettes for compact resident designs.
  // For close inspection solve against the actual branching and canopy cost.
  if((stand||!compact) && triangles>limit){
    const target=100*(limit-(low?80:520))/triangles;
    const {factor}=planTreeLODs(source,{count:1,system:"none",details:[target]}).levels[0];
    // Down to this detail every twig's picture stays (lod.js, `cards`). What is left over went into wood as fine as a finger.
    pieces=createMeshLOD(source,recipe.branchCards==="crossed"?Math.min(factor,.16):factor).children;
  }
  if(compact&&!stand)for(const factor of low?[.004,.0005]:[.028,.009,.003]){
    if(count(pieces)<=limit)break;
    pieces=createMeshLOD(source,factor).children;
  }
  const [bark,leaf]=pieces.map(m=>m.geometry);
  const twigs=!low&&usesBranchCards(recipe)&&branchCardTiles(recipe,organShape(recipe)).length?twigsOf(recipe,bark,leaf,f,models[f.leafFrom??id][0]):undefined;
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
  const budget=limit-4-4*Math.ceil((f.hangingVines??0)*.23)-indices.length/3,woodCost=(bark.index!.count-skip)/3;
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
  // Before the wood is joined: bends and vines.
  if(hasWinter(f))weatherLeafy({position:positions,normal:normals,color:colors,uv:tex,index:indices},wood,f,recipe.height,Math.ceil((f.hangingVines??0)*.23),atlas,n);
  // Leaves on twigs, and nothing thinner than that: here a foot can be put back where it grew (tree-wood.ts).
  if(twigs){
    const pieces:Set<number>[]=[];
    leafQuads({position:positions,uv:new Float32Array(tex),index:indices},woodIndices,corners=>pieces.push(corners));
    joinLeaves(positions,tex,pieces,joinWood(positions,tubesOf(indices,woodIndices)));
  }
  return {shape:{position:new Float32Array(positions),normal:new Float32Array(normals),color:new Float32Array(colors),index:new Uint16Array(indices),uv:new Float32Array(tex)},atlas,n,woodIndices,barkOffset,sources,twigs};
}
/** Chooses how many leaves a twig's picture has, so that the usual quad repeats it about twice. Fewer than 14 leave the crown thin. */
function twigsOf(recipe:{cardLeaves:number;species:string},bark:T.BufferGeometry,leaf:T.BufferGeometry,f:Growth,species:string):Twigs {
  for(const g of [bark,leaf])g.computeBoundingBox();
  const top=Math.max(bark.boundingBox!.max.y,leaf.boundingBox!.max.y),h=10*(f.height??100)/100,wide=10*(f.spread??100)/100;
  const tall:number[]=[],a=leaf.attributes;
  leafQuads({position:a.position.array,uv:a.uv.array as Float32Array,index:leaf.index!.array},0,(_,along)=>tall.push(along));
  tall.sort((x,y)=>x-y);
  const length=leafLength(species,(recipe as {shape?:string}).shape==="pine")*(f.blade??100)/100, usual=(tall[tall.length>>1]??1)*(h+wide)/2/top;
  let best=17,least=Infinity;
  for(let count=14;count<=40;count++){
    const miss=Math.abs(Math.log(usual*leafOnTwig({...recipe,cardLeaves:count})/length/2));
    if(miss<least-1e-6){least=miss;best=count;}
  }
  recipe.cardLeaves=best;
  return {twig:length/leafOnTwig(recipe),fields:branchCardTiles(recipe,organShape(recipe))};
}
/** The quick part, from a plant grown here or by the build: as tall, wide, leaning and tinted as asked, with its lighter shape and its pictures. */
export function finishPlant({shape:{position:positions,normal:normals,color:colors,index:indices,uv:tex},atlas,n,woodIndices,barkOffset,sources,twigs}:Grown&{sources?:Source[]},{kind,form,compact,stand,middleTrial}:Request,starter=false) {
  const f=growth(form??{},kind),low=isLow(kind),tint=new T.Color(),normal=new T.Vector3();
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
  if(stand?.tint)for(let i=4*n*n;i<atlas.length;i+=4){
    // The twigs between the needles keep their brown.
    const green=Math.max(0,Math.min(1,(atlas[i+1]-atlas[i])/24));
    for(let c=0;c<3;c++)atlas[i+c]=Math.min(255,atlas[i+c]*(1+(stand.tint[c]-1)*green));
  }
  // One the build made ready has its relief in its atlas already.
  bakeSurface(f.surface,atlas,sources as never);
  const shape={normal:normals,position:positions,color:colors,index:indices,uv:tex};
  if(!Object.values(shape).every(a=>a.every(Number.isFinite)))throw Error("Invalid plant.");
  if(twigs)roundCrown(shape,woodIndices);
  const middle=(twigs?middleTree(shape,flex,woodIndices,stand?.crossed,middleTrial):undefined)??middlePlant(shape,flex,woodIndices,low,middleTrial);
  // Last of all, when every quad has its size.
  if(twigs){trueLeaves(shape,woodIndices,twigs);if(middle)trueLeaves(middle,middle.wood,twigs);}
  const card=takePictures(shape,{data:atlas,width:n,height:2*n,cut:.4,treeAtlas:true},starter?(stand?(low?56:96):low?80:144):compact?(low?48:80):(low?80:160),
    {under:.63,fall:1,light:1.04},starter?32:compact?48:80,Infinity,false,low);
  return {shape,flex,middle,atlas,card,woodIndices,barkOffset,mips:atlasMips(atlas)};
}
/** A design whose shape came with the build. In a world with many designs the smaller atlas will do, as for the rest. */
async function ready(ask:Request){
  const grown=await fetchGrown(new URL(ask.pack!,self.location.href));
  if(ask.compact){const small=atlasMips(grown.atlas)[0];grown.atlas=small.data;grown.n=small.width;}
  return finishPlant(grown,ask,ask.preview);
}
if(typeof self!=="undefined" && typeof document==="undefined")self.onmessage=async({data}:MessageEvent<Request>)=>{
  const port=self as unknown as Worker;
  try{
    const result=(data.pack?await ready(data).catch(()=>undefined):undefined)??buildPlant(data,data.preview);
    if(data.preview){
      port.postMessage({card:result.card},[result.card.data.buffer]);
      return;
    }
    const buffers=[...Object.values(result.shape),...Object.values(result.middle??{}).filter(a=>typeof a!=="number"),result.flex,result.atlas,result.card.data,...result.mips.map(m=>m.data)].map(a=>a.buffer);
    port.postMessage({key:data.key,result},buffers);
  }catch(e){port.postMessage({key:data.key,error:String(e)});}
};
