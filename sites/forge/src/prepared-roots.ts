import { footOf, isGrown, isLow, ceiling, tallness } from "./flora.js";
import type { Paint } from "./catalog.js";
import { design, oakStyle, plantHeight, type Growth } from "./growth.js";
import type { Plant } from "./voxel/studio.js";
import type { Ground } from "./voxel/sketch.js";

// Worker-local placement, never saved. Pack just the nonzero entries of
// the yaw/scale transform. Doubles preserve boundary decisions and exact
// editor vs streamed root contacts at negative and positive coordinates.
export const rootStride = 11;
type Design = {kind:Plant["kind"]; key:string; form?:Growth; count:number};
export type PreparedRoots = {rows:Float64Array; designs:Design[]};

export function prepareRoots(
  plants:Plant[], ground:Float64Array | Ground | undefined,
  clear:Uint8Array | ((x:number,y:number,z:number,h:number)=>boolean), paint:Paint, maxHeightM=24,
):PreparedRoots {
  const rows=new Float64Array(plants.length*rootStride);
  const designs:Design[]=[], ids=new Map<string,number>();
  let i=0;
  for(let index=0;index<plants.length;index++){
    const p=plants[index], x=p.x/1000,z=p.z/1000;
    const y=(typeof ground==="function" ? ground(p.x,p.z) : ground?.[index]??0)/1000;
    const grass=isLow(p.kind);
    if(!Number.isFinite(y) || y+plantHeight(p,paint.garden)>ceiling(p.scale,maxHeightM) ||
       !(typeof clear==="function"?clear(x,y,z,grass?.25:2):clear[index]))continue;
    let form=design(p,paint.garden);
    if(p.kind==="oak" && oakStyle(form))form={...form,style:oakStyle(form)};
    const detailed=p.kind==="oak" && !!form?.style;
    const grown=isGrown(p.kind), fixed=detailed && !!form?.fixed;
    const hash=(Math.imul(p.x,73856093)^Math.imul(p.z,19349663))>>>0;
    // Four reusable silhouettes for a painted population, two for low plants:
    // each takes draw calls of its own. Fixed specimens keep their exact pose
    // for art direction.
    if((detailed || grown || p.kind==="pine") && !fixed)form={...form,seed:((form?.seed??359)+((hash>>>12)%(grass?2:4))*223)%1000};
    const key=form && Object.keys(form).length?p.kind+JSON.stringify(form):p.kind;
    let id=ids.get(key);
    if(id===undefined){
      id=designs.length;
      ids.set(key,id);
      designs.push({kind:p.kind,key,form,count:0});
    }
    designs[id].count++;
    const size=((fixed?1:.78+(.37*((hash>>>8)%101))/100)*(p.scale??100))/100;
    const angle=fixed?0:(hash%628)/100;
    rows[i++]=id;
    rows[i++]=x;
    rows[i++]=y;
    rows[i++]=z;
    rows[i++]=size;
    rows[i++]=Math.cos(angle)*size;
    rows[i++]=Math.sin(angle)*size;
    rows[i++]=fixed?1:.84+(.24*(hash%31))/30;
    rows[i++]=(size*Math.max(form?.height??100,form?.spread??100))/100;
    rows[i++]=grass?0:(detailed?.25:footOf(p.kind))*size*(form?.spread??100)/100;
    rows[i++]=y+2.35*tallness(p.kind)*size*(form?.height??100)/100;
  }
  return {rows:rows.subarray(0,i),designs};
}
