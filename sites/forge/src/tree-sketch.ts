// Persist offsets from each socket in thousandths of tree height, independent
// of the view, terrain, instance transform, seed and worker mesh resolution.
export type SketchPoint=[number,number,number];
export const sketchLimit=12,pointLimit=24;
export const pencilRanges={
  width:[20,200,100],taper:[1,80,6],shoots:[0,8,4],reach:[20,200,100],foliage:[0,200,100],
} as const;
export type Pencil=Record<keyof typeof pencilRanges,number>;
type Stroke=Pencil & {points:SketchPoint[]};
export type TreeSketch={trunk?:Stroke;branches:(Stroke & {at:number;parent:number})[]};
const invalid=()=>{throw Error("Invalid tree sketch. Draw a shorter line.");};
function integer(v:unknown,min:number,max:number){
  if(typeof v!=="number"||!Number.isSafeInteger(v)||v<min||v>max)return invalid();
  return v;
}
function record(v:unknown,keys:string[]){
  if(!v||typeof v!=="object"||Array.isArray(v)||Object.keys(v).some(k=>!keys.includes(k)))return invalid();
  return v as Record<string,unknown>;
}
function stroke(v:unknown,trunk:boolean):Stroke{
  const row=record(v,["points",...Object.keys(pencilRanges),...(trunk?[]:["at","parent"])]);
  if(!Array.isArray(row.points)||!row.points.length||row.points.length>pointLimit)return invalid();
  let prev:SketchPoint=[0,0,0],length=0;
  const points=Array.from(row.points,p=>{
    if(!Array.isArray(p)||p.length!==3)return invalid();
    const q=Array.from(p,n=>integer(n,-1500,1500)) as SketchPoint;
    const d=Math.hypot(q[0]-prev[0],q[1]-prev[1],q[2]-prev[2]);
    if(!d)return invalid();
    length+=d;prev=q;
    return q;
  });
  if(length<20||length>3000||Math.hypot(...prev)<10)return invalid();
  if(trunk&&(points[0][1]<=0||prev[1]<250))throw Error("Draw upwards at least a quarter of the tree height.");
  const settings={} as Pencil;
  for(const k of Object.keys(pencilRanges) as (keyof Pencil)[]){
    const [lo,hi,base]=pencilRanges[k];
    settings[k]=integer(row[k]===undefined?base:row[k],lo,hi);
  }
  return {...settings,points};
}
export function readSketch(value:unknown):TreeSketch{
  const row=record(value,["trunk","branches"]);
  if(!Array.isArray(row.branches)||row.branches.length>sketchLimit)return invalid();
  if(row.trunk===undefined&&!row.branches.length)return invalid();
  const trunk=row.trunk===undefined?{}:{trunk:stroke(row.trunk,true)};
  const branches=Array.from(row.branches,(v,i)=>{
    const s=stroke(v,false);
    // A branch may attach to the trunk (0) or any earlier drawn limb (1..i).
    const {parent,at}=v as Record<string,unknown>;
    return {...s,parent:integer(parent,0,i),at:integer(at,0,100)};
  });
  return {...trunk,branches};
}
function convert(s:Stroke){
  return {points:s.points.map(p=>p.map(x=>x/1000)),width:s.width/100,taper:s.taper/100,
    shoots:s.shoots,reach:s.reach/100,foliage:s.foliage/100};
}
export function toBranchSketch(sketch:TreeSketch){
  // Leave 1,2,3 reserved for the numeric A/B/C controls.
  const branches=sketch.branches.map((b,i)=>({id:i+4,parent:b.parent?b.parent+3:0,t:b.at/100,...convert(b)}));
  return {...(sketch.trunk?{trunk:convert(sketch.trunk)}:{}),branches};
}

// Parents always precede their children. A single pass removes descendants
// and remaps the surviving addresses without mutating the undo snapshot.
export function pruneSketch(sketch:TreeSketch,id:number){
  const remap=new Map([[0,0]]),branches:TreeSketch["branches"]=[];
  for(const [i,b] of sketch.branches.entries()){
    const parent=remap.get(b.parent);
    if(parent===undefined||id===i+1)continue;
    remap.set(i+1,branches.push({...b,parent}));
  }
  return branches.length||sketch.trunk?{...sketch,branches}:undefined;
}
