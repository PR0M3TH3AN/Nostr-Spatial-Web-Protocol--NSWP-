import { tallness } from "./flora.js";
// Optional render-only skyline. Never enters the editable recipe,
// authoritative collision, navigation or simulation. Coordinates are dm.
// Each silhouette names the original row, so splitting a file or moving
// between active regions cannot leave a second copy behind.
import { design } from "./growth.js";
import { Landscape, small } from "./landscape.js";
import { fieldReader } from "./voxel/field.js";
import { toPlan } from "./voxel/frame.js";
import { roofHeight } from "./voxel/studio.js";
import type { Recipe } from "./voxel/recipe.js";

export const plantOffset=512, roomOffset=65536;
type Tree=[kind:0|1, source:number, x:number,y:number,z:number,scale:number];
type Room=[kind:2,source:number,x:number,y:number,z:number,w:number,h:number,d:number,yaw:number,tint:number];
export type Horizon={version:1|2; entries:(Tree|Room)[]};
const dm=(mm:number)=>Math.round(mm/100);
const maxRooms=128, maxTrees=800;
// Existing clients can keep their v1 silhouettes. Switch only when a
// tree or room in an extended landscape needs the taller envelope.
const tallRoom=(y:number,h:number)=>y< -110 || y>240 || y+h>241;
const tallTree=(y:number,scale:number)=>y< -80 || y+.52*scale>241;
export function bake(r:Recipe,base:Recipe):Horizon|undefined {
  const s=r.studio;
  if(!s || r.boundsMm[3]!==320000 || s.motion?.ground===false)return;
  const horizon:Horizon={version:1,entries:[]};
  const top=fieldReader(base).top;
  let bytes=28;
  if(!s.joints?.length && !s.stairs?.length)s.blocks.forEach((b,i)=>{
    if(b.type!=="room" || b.sketch || b.dug || horizon.entries.length>=maxRooms)return;
    const {x,z}=toPlan(b.frame,b.x+b.w/2,b.z+b.d/2);
    // Extend the shell down to the *distant* soil. Never alter its roofline.
    const ground=top(Math.round(x),Math.round(z));
    if(!Number.isFinite(ground) || ground<r.boundsMm[1])return;
    const roof=b.y+b.h+(b.roof?roofHeight(b):0);
    // Do not stretch a floating or cliff-side building through empty sky.
    const y=Math.max(roof-35000,Math.min(ground-250,b.y-Math.max(b.thickness,b.base??0)));
    const h=roof-y;
    const room:Room=[2,roomOffset+i,dm(x),dm(y),dm(z),dm(b.w),dm(h),dm(b.d),
      Math.round((b.frame?.angle??0)/100)%360,b.tint??(b.finish==="orange"?0xbd774b:0xa6a7a4)];
    if(tallRoom(room[3],room[6]))horizon.version=2;
    horizon.entries.push(room);
    bytes+=JSON.stringify(room).length+1;
  });
  if(!s.plants?.some(p=>!small(p)) && !s.marks?.some(m=>m.kind==="forest"))return horizon.entries.length?horizon:undefined;
  const plan=new Landscape(2560);
  const spots=plan.skyline(s,p=>!small(p) && (p.scale??100)>=40);
  // A stable, spatially spread sample. One crown per five-metre square.
  const hash=(x:number,z:number)=>(Math.imul(x,73856093)^Math.imul(z,19349663))>>>0;
  spots.sort(({p:a},{p:b})=>hash(a.x,a.z)-hash(b.x,b.z));
  const used=new Set<number>();
  for(const {p,source} of spots){
    if(used.size>=maxTrees)break;
    if(source===undefined)continue;
    const key=Math.floor(p.x/5000)*256+Math.floor(p.z/5000);
    if(used.has(key))continue;
    const y=top(p.x,p.z), form=design(p,s.paint?.garden);
    if(!Number.isFinite(y) || y<(s.sea??r.boundsMm[1]) || form?.crown===0)continue;
    // Skylines read by older clients end at 520.
    const scale=Math.min(520,Math.round((p.scale??100)*tallness(p.kind)*(form?.height??100)/100*(.78+.37*((hash(p.x,p.z)>>>8)%101)/100)));
    if(scale<28 || y+52*scale>r.boundsMm[4])continue;
    const tree:Tree=[p.kind==="pine"?0:1,source,dm(p.x),dm(y),dm(p.z),scale];
    bytes+=JSON.stringify(tree).length+1;
    if(bytes>32768)break;
    if(tallTree(tree[3],scale))horizon.version=2;
    used.add(key);
    horizon.entries.push(tree);
  }
  return horizon.entries.length?horizon:undefined;
}

function invalid():never { throw Error("Invalid distant silhouettes."); }
export function read(value:unknown):Horizon {
  const h=value as Horizon;
  if((h?.version!==1 && h?.version!==2) || !Array.isArray(h.entries) || !h.entries.length || h.entries.length>maxRooms+maxTrees)invalid();
  let trees=0,rooms=0,tall=false;
  for(const row of h.entries){
    if(!Array.isArray(row) || !row.every(Number.isSafeInteger))invalid();
    const [kind,id,x,y,z]=row;
    if(Math.max(Math.abs(x),Math.abs(z))>3200 || id<0)invalid();
    if(kind===2){
      const [,,,,,w,height,d,yaw,tint]=row;
      if(y< -1310 || y>3840 || row.length!==10 || ++rooms>maxRooms || id<roomOffset || id>=roomOffset+1024 ||
        w<30 || w>910 || d<30 || d>910 || height<1 || height>351 || y+height>3841 ||
        yaw<0 || yaw>=360 || tint<0 || tint>0xffffff)invalid();
      if(tallRoom(y,height))tall=true;
    }else if((kind!==0 && kind!==1) || row.length!==6 || ++trees>maxTrees || id>=plantOffset+45056 ||
             row[5]<28 || row[5]>520 || y< -1280 || y+.52*row[5]>3841)invalid();
    else if(tallTree(y,row[5]))tall=true;
  }
  if(tall!==(h.version===2))invalid();
  return {version:h.version,entries:h.entries};
}
