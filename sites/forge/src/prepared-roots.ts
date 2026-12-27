import seasons from "./tree-seasons.json" with {type:"json"};
const seasonal=new Set(seasons);
import { isSlot } from "./tree-slots.js";
import { footOf, isGrown, isLow, ceiling, tallness } from "./flora.js";
import type { Paint } from "./catalog.js";
import { design, oakStyle, plantHeight, type Growth } from "./growth.js";
import type { Plant } from "./voxel/studio.js";
import type { Ground } from "./voxel/sketch.js";
import { woodAt, woodMap, type WoodMap } from "./wood-shade.js";

// Worker-local placement, never saved. Pack just the nonzero entries of
// the yaw/scale transform. Doubles preserve boundary decisions and exact
// editor vs streamed root contacts at negative and positive coordinates.
export const rootStride = 13;
type Design = {kind:Plant["kind"]; key:string; form?:Growth; count:number};
export type PreparedRoots = {rows:Float64Array; designs:Design[]; wood?:WoodMap};

export function prepareRoots(
  plants:Plant[], ground:Float64Array | Ground | undefined,
  clear:Uint8Array | ((x:number,y:number,z:number,h:number)=>boolean), paint:Paint, maxHeightM=24, widthM=0,
):PreparedRoots {
  const rows=new Float64Array(plants.length*rootStride);
  const designs:Design[]=[], ids=new Map<string,number>();
  // A painted population shares one (possibly large, sketched) recipe.
  const shared=new Map<Plant["kind"],number>();
  let i=0;
  for(let index=0;index<plants.length;index++){
    const p=plants[index], x=p.x/1000,z=p.z/1000;
    const y=(p.lift??0)/1000+(typeof ground==="function" ? ground(p.x,p.z) : ground?.[index]??0)/1000;
    const grass=isLow(p.kind);
    if(!Number.isFinite(y) || y+plantHeight(p,paint.garden)>ceiling(p.scale,maxHeightM) ||
       !(typeof clear==="function"?clear(x,y,z,grass?.25:2):clear[index]))continue;
    let form=design(p,paint.garden);
    if(paint.season && isSlot(p.kind) && !form?.day && !form?.autumn && !form?.hue && !form?.surface?.leaf){
      // Upstream calendars control flowers and leaf stages. Other trees
      // use the generator's autumn response (needle and fern shapes opt out).
      if(seasonal.has(form?.model??(grass?101:0)))form={...form,day:paint.season};
      else if(!grass && paint.season>=245 && paint.season<=325)
        form={...form,autumn:Math.round(75*(1-Math.abs(paint.season-285)/40))};
    }
    if(p.kind==="oak" && oakStyle(form))form={...form,style:oakStyle(form)};
    const detailed=p.kind==="oak" && !!form?.style;
    const grown=isGrown(p.kind), fixed=(detailed || isSlot(p.kind)) && !!form?.fixed;
    const hash=(Math.imul(p.origin?.[0]??p.x,73856093)^Math.imul(p.origin?.[1]??p.z,19349663))>>>0;
    // Four reusable silhouettes for a painted population, two for low plants:
    // each takes draw calls of its own. Fixed specimens keep their exact pose
    // for art direction.
    if((detailed || grown || p.kind==="pine") && !fixed)form={...form,seed:((form?.seed??359)+((hash>>>12)%(grass?2:4))*223)%1000};
    const custom=isSlot(p.kind);
    let id=custom && !p.form ? shared.get(p.kind) : undefined;
    if(id===undefined){
      // Pose and variation are already baked into the instance rows below.
      // Turning or pinning a specimen should never regrow its mesh or card.
      let shape=form;
      if(custom && form && (form.yaw!==undefined || form.fixed!==undefined)){
        shape={...form};
        delete shape.yaw;
        delete shape.fixed;
      }
      const key=shape && Object.keys(shape).length?p.kind+JSON.stringify(shape):p.kind;
      id=ids.get(key);
      if(id===undefined){
        id=designs.length;
        ids.set(key,id);
        designs.push({kind:p.kind,key,form:shape,count:0});
      }
      if(custom && !p.form)shared.set(p.kind,id);
    }
    designs[id].count++;
    const size=((fixed?1:.78+(.37*((hash>>>8)%101))/100)*(p.scale??100))/100;
    const angle=(fixed?0:(hash%628)/100)+((form?.yaw??0)+(p.turn??0))*Math.PI/180;
    rows[i++]=id;
    rows[i++]=x;
    rows[i++]=y;
    rows[i++]=z;
    rows[i++]=size;
    rows[i++]=Math.cos(angle)*size;
    rows[i++]=Math.sin(angle)*size;
    rows[i++]=fixed?1:.84+(.24*(hash%31))/30;
    rows[i++]=(size*Math.max(form?.height??100,form?.spread??100))/100;
    rows[i++]=grass?0:(detailed?.25:isSlot(p.kind)?.28*(form?.girth??100)/100:footOf(p.kind))*size*(form?.spread??100)/100;
    rows[i++]=y+2.35*tallness(p.kind)*size*(form?.height??100)/100;
    rows[i++]=1;
    rows[i++]=0;
  }
  // How much sky each has over it, once all the trees stand (wood-shade.ts).
  const trees=function*(){
    for(let at=0;at<i;at+=rootStride)if(rows[at+9]>0)yield {x:rows[at+1],y:rows[at+2],z:rows[at+3],height:rows[at+10]-rows[at+2]};
  };
  const wood=widthM?woodMap(trees(),widthM):undefined, here={open:1,height:0};
  if(wood)for(let at=0;at<i;at+=rootStride){
    woodAt(wood,rows[at+1],rows[at+3],here);
    rows[at+11]=here.open;
    rows[at+12]=here.height;
  }
  return {rows:rows.subarray(0,i),designs,...(wood?{wood}:{})};
}
