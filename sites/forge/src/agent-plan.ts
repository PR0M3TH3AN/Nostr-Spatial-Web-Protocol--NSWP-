// This page belongs to a single proposal. Only the local editor's Build button
// can forward its checked layout to Forge. No invitation, remote input or save.
import { AgentWorkshop, type Answer, type Page, type Step } from "./workshop.js";
import { additions } from "./agent-installed.js";
import type { AgentLibrary } from "./agent-library.js";
import { estimate } from "./agent-budget.js";
import { studio, type Studio } from "./voxel/studio.js";
import type { Recipe } from "./voxel/recipe.js";
import { waterTools } from "./landscape.js";
import { isLow, type Species } from "./flora.js";

export type Point = { x: number; z: number };
export type Outline = Point & { y:number; w:number; h:number; d:number; turn:number; shape:"lamp"|"fire"|"plant"|"box" };
export const ideas = ["Camp", "Small camp", "Garden seats"] as const;
export function campSteps({x,z}: Point, idea=0): Step[] {
  const steps: Step[]=[];
  function add(asset:string,dx:number,dz:number,more:object={}){
    steps.push({do:"use",asset,set:{x:x+dx,z:z+dz,...more}});
  }
  if(idea!==2){
    const count=idea?6:9;
    for(let i=0;i<count;i++){
      const a=i*Math.PI*2/count;
      add("library:rock",.55*Math.cos(a),.55*Math.sin(a),{turn:90-i*360/count,size:90+i*3});
    }
    add("effect:Fire",0,0);
  }else{
    for(const dx of [-1.25,0,1.25]) add("plant:fern",dx,-.92);
    add("library:lantern",0,0);
    add("light",0,0,{color:"#ffe0aa",range:4,power:26});
  }
  for(const side of [-1,1]){
    for(const dz of idea?[0]:[-.36,.36])add("library:seat",side*(idea===1?1.2:1.65),dz,{solid:true,turn:90});
  }
  return steps;
}

export const allowed = /^(library:(rock|seat|table|lantern|counter|hearth|chimney|eaves)|store:[a-zA-Z0-9_-]+|effect:(Fire|Smoke)|light|plant:[a-zA-Z0-9]+)$/;
export const atHeight=(asset:string)=>asset==="light"||asset.startsWith("library:")||asset.startsWith("store:");
export const sharedSettings = ["shadow","firelight","mode","channel","w","h","d"];
const limit = 32;
export const words = (e:unknown)=>e instanceof Error ? e.message : "Choose a smaller plan on dry ground.";
const requireOk=(a:Answer)=>{
  if(!a.ok)throw Error((a.error?a.error+" ":"")+"Try fewer pieces or move to an open spot.");
  return a;
};

// Disposable page. Preview names never authorize removal from a live drawing.
export async function scratch(page:Page,base:Recipe,check:NonNullable<Page["check"]>,furniture=false){
  let copy=base, see!:Parameters<Page["watch"]>[0];
  const sync=(next:Recipe)=>{copy=next;see(next.studio,false);};
  const w=new AgentWorkshop({
    recipe:()=>copy, watch:fn=>{see=fn;}, ground:page.ground, water:page.water,
    selectedEffect:page.selectedEffect, standing:page.standing, busy:()=>undefined,
    rehearsing:()=>true, kept:()=>false, check,
    async take(s){sync({...copy,studio:s});return undefined;}
  });
  const author=w.author({kind:"agent",name:"Builder"});
  await w.rehearse("tour");
  const library=w.rehearsalLibrary!;
  if(furniture)await library.furnish(()=>page.breathe?.());
  const run=(command:string,input:object)=>w.run(author,command,input);
  return {run,library,name:(piece:object)=>w.names.of(piece),layout:()=>copy.studio!};
}
type Sheet=Awaited<ReturnType<typeof scratch>>;

function footprint(s:Studio, steps:Step[],page:Page,library:AgentLibrary) {
  if(!Array.isArray(steps)||!steps.length||steps.length>limit)throw Error("Choose 1 to 32 pieces. Split larger plans.");
  const counts={pieces:0,plants:0,fires:0,lamps:0};
  const boxes:Outline[]=[];
  for(const step of steps){
    const asset=step?.asset, set=step?.set;
    if(step?.do!=="use"||typeof asset!=="string"||!allowed.test(asset)||!set ||
      sharedSettings.some(k=>Object.hasOwn(set,k))||Object.hasOwn(set,"y")&&(!atHeight(asset)||typeof set.y!=="number"||!Number.isFinite(set.y)))
      throw Error("Choose local pieces with search. Set height only for models and lights.");
    const {x,z,turn=0,size=100}=set;
    if(typeof x!=="number"||typeof z!=="number"||typeof turn!=="number"||typeof size!=="number"||
      ![x,z,turn,size].every(Number.isFinite)||size<50||size>150)throw Error("Give each piece x and z in meters and a size from 50 to 150 percent.");
    if(Math.max(Math.abs(x),Math.abs(z))*1000>page.recipe().boundsMm[3])throw Error("Move the whole plan inside the map.");
    const row=library.find(s,asset).info;
    if(row.size==="world")throw Error("Choose a local piece.");
    const floor=page.ground(x,z), scale=size/100;
    if(!Number.isFinite(floor))throw Error("Move the plan onto solid ground.");
    const plant=asset.startsWith("plant:"),fire=asset==="effect:Fire",lamp=asset==="light";
    if(plant)counts.plants++;else if(fire)counts.fires++;else if(lamp)counts.lamps++;else counts.pieces++;
    if(boxes.some(b=>Math.hypot(b.x-x,b.z-z)<.1 && b.shape!=="lamp"&&!lamp && asset!=="effect:Smoke"))
      throw Error("Two pieces share a spot. Move one of them.");
    const shape=plant?"plant":fire?"fire":lamp?"lamp":"box";
    const h=lamp ? .3 : fire ? .87 : (row.size.h??.5)*scale;
    const w=lamp ? .3 : fire ? .55 : plant ? Math.min(2,h*.65):(row.size.w??.45)*scale;
    boxes.push({x,y:typeof set.y==="number"?set.y:floor+(lamp?3:0),z,w,h,d:plant||lamp||fire?w:(row.size.d??w)*scale,turn,shape});
  }
  const radius=(b:Outline)=>Math.hypot(b.w,b.d)*.5+.08;
  const minX=Math.min(...boxes.map(b=>b.x-radius(b))),maxX=Math.max(...boxes.map(b=>b.x+radius(b)));
  const minZ=Math.min(...boxes.map(b=>b.z-radius(b))),maxZ=Math.max(...boxes.map(b=>b.z+radius(b)));
  const site={x:(minX+maxX)/2,z:(minZ+maxZ)/2,w:maxX-minX,d:maxZ-minZ};
  if(Math.max(site.w,site.d)>10)throw Error("Keep the plan within 10 meters. Split it into smaller groups.");
  const count=(n:number,noun:string)=>n?n+" "+noun+(n===1?"":"s"):"";
  const summary=[count(counts.pieces,"piece"),count(counts.plants,"plant"),count(counts.lamps,"lamp"),count(counts.fires,"fire")].filter(Boolean).join(", ");
  return {boxes,site,summary:summary+" · "+site.w.toFixed(1)+" × "+site.d.toFixed(1)+" m"};
}

// Only the proposed footprint is surveyed. Never clear a stroke, tree, or
// occupant to make a proposal fit. Existing low grass can stay around seats.
export async function prepare(page:Page,base:Recipe,steps:Step[],sheet:Sheet){
  const s=base.studio??studio(), area=footprint(s,steps,page,sheet.library);
  const {site,boxes}=area;
  const ground=requireOk(await sheet.run("ground",site));
  if(!ground.insideMap)throw Error("Move the whole plan inside the map.");
  if(ground.waterTo!==undefined||boxes.some(b=>(page.water?.(b.x,b.z)??-Infinity)>page.ground(b.x,b.z)))
    throw Error("Under water. Move to dry ground.");
  if(Number(ground.highest)-Number(ground.lowest)>.16)throw Error("The ground slopes here. Choose a level spot.");
  const occupied=ground.inTheWay as {kind:string}[]|undefined;
  if(ground.cut || occupied?.some(p=>p.kind!=="plant"))throw Error("A wall or another piece is in the way. Move to an open spot.");
  if((ground.paintedNear as string[]|undefined)?.includes("forest"))throw Error("Painted woods overlap this spot. Move to a clearing.");
  for(const p of s.plants??[]){
    if(Math.abs(p.x/1000-site.x)>site.w/2+1||Math.abs(p.z/1000-site.z)>site.d/2+1)continue;
    if(!isLow(p.kind as Species)||boxes.some(b=>b.shape==="fire"&&Math.hypot(p.x/1000-b.x,p.z/1000-b.z)<.76))
      throw Error("Plants are in the way. Move the fire or choose another spot.");
  }
  // Keep the fallback path for traced or wet terrain atomic. On the staged
  // path each prefix is independently legal, including a Stop between groups.
  const single = s.blocks.some(b=>b.sketch) || s.motion?.ground===false || s.sea!==undefined ||
    s.waters?.length || s.marks?.some(m=>waterTools.some(k=>k===m.kind));
  const chunk = single ? steps.length : Math.ceil(steps.length/4);
  const stages:{layout:Studio;count:number;slots:ReturnType<typeof additions>}[]=[];
  for(let i=0;i<steps.length;i+=chunk){
    requireOk(await sheet.run("build",{job:"local-plan",steps:steps.slice(i,i+chunk),id:"sketch-"+i}));
    const layout=sheet.layout(),count=Math.min(steps.length,i+chunk);
    const slots=additions(s,layout);
    if(slots.length!==count)throw Error("Choose pieces that only add to this world.");
    stages.push({layout,count,slots});
  }
  const next=sheet.layout(),budget=estimate(next,site);
  if(budget.fits===false)throw Error("Too much for a Quest. Try a smaller plan with fewer lights.");
  return {...area,base,steps,budget,stages,
    stamp:JSON.stringify(boxes),line:area.summary+(budget.fits?" · Room to spare.":" · Cost uncertain.")};
}
export type Proposal=Awaited<ReturnType<typeof prepare>>;
