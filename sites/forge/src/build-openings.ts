// A pair is two ordinary fitted openings. Match their outside planes in
// world millimeters. Rectangles count from +X/+Z, traces follow their rim.
import { canonical } from "./voxel/canonical.js";
import { connected, toPlan } from "./voxel/frame.js";
import { corners } from "./voxel/face-edit.js";
import { entrance, front, hosts, OpeningError, readOpenings, riseOf, wallLength, type Host, type Opening } from "./voxel/openings.js";
import { intersectRims, solids, worldPoint, type Point } from "./voxel/sketch.js";
import { worldBasis } from "./voxel/skins.js";
import { architecture, hulls, validateClearance } from "./voxel/architecture.js";
import { sockets } from "./voxel/joints.js";
import type { Block, Studio } from "./voxel/studio.js";

import type { LineSegments, LineBasicMaterial, BufferGeometry, Vector3, Ray } from "three";
import type { Forge } from "./forge.js";
import { pointedOpening } from "./room-plan.js";

function span(b:Block,wall:Host){
  const rim=corners(b),i=hosts(b).indexOf(wall);
  if(i<0||b.gone?.includes(wall))throw Error("Choose a standing wall.");
  const a=worldPoint(b,rim[i]),c=worldPoint(b,rim[(i+1)%rim.length]);
  const [nx,nz]=worldBasis(b,wall,"out").out;
  const d=Math.hypot(c[0]-a[0],c[1]-a[1]);
  const sign=wall==="+Z"||wall==="-X"?-1:1;
  const thickness=b.sketch?b.thickness:2*Math.round(b.thickness/2);
  const dx=(c[0]-a[0])/d*sign,dz=(c[1]-a[1])/d*sign;
  return {wall,nx,nz,dx,dz,length:wallLength(b,wall),
    x:(a[0]+c[0]+nx*thickness)/2,z:(a[1]+c[1]+nz*thickness)/2};
}

export function openingFrame(b:Block,o:Opening){
  const edge=span(b,o.wall);
  return {...edge,x:edge.x+edge.dx*o.offset,z:edge.z+edge.dz*o.offset};
}

// Reject distant pieces before generating the exact rim or wall fragments.
// Include approach steps and a trace's thickness in the broad phase.
function near(b:Block,x:number,z:number,r:number){
  const p=toPlan(b.frame,x,z,true);
  const pad=r+b.thickness+(b.steps?320*Math.ceil(b.steps/200):0)+(b.sketch?.width??0);
  return p.x>=b.x-pad&&p.x<=b.x+b.w+pad&&p.z>=b.z-pad&&p.z<=b.z+b.d+pad;
}

type Partner={index:number;opening:Opening};
function across(s:Studio,index:number,o:Opening){
  const b=s.blocks[index],a=openingFrame(b,o);
  const bottom=b.y+o.sill,top=bottom+o.height;
  let other:Partner|undefined;
  for(const [j,q] of s.blocks.entries()){
    if(index===j||q.type!=="room"||q.y>=top||q.y+q.h<=bottom||!near(q,a.x,a.z,o.width/2+1))continue;
    for(const wall of hosts(q)){
      if(q.gone?.includes(wall))continue;
      const e=span(q,wall);
      if(a.nx*e.nx+a.nz*e.nz>-.99999999)continue;
      const x=a.x-e.x,z=a.z-e.z;
      // Test the whole frame, not merely a corner contact.
      if(Math.abs(x*e.nx+z*e.nz)+Math.abs(a.dx*e.nx+a.dz*e.nz)*o.width/2>1)continue;
      const at=x*e.dx+z*e.dz;
      if(2*Math.abs(at)>=e.length+o.width)continue;
      if(other)throw Error("More than one room meets this opening. Choose a clear span.");
      if(2*Math.abs(at)+o.width>e.length)throw Error("The opening crosses the end of the next wall.");
      if(!o.sill&&q.y!==b.y)throw Error("A doorway needs level floors on both sides.");
      if(o.sill && bottom<=q.y)throw Error("Raise the window above both floors.");
      other={index:j,opening:{...o,wall,offset:Math.round(at),sill:bottom-q.y}};
    }
  }
  return other;
}

function same(a:Opening,b:Opening){
  return a.top===b.top && (!a.top || riseOf(a,a.width,a.height)===riseOf(b,b.width,b.height)) &&
    a.wall===b.wall && a.sill===b.sill && a.width===b.width && a.height===b.height && Math.abs(a.offset-b.offset)<=1;
}

function required(b:Block,o:Opening){
  return o.wall===front(b)&&same(o,{...entrance(b),wall:o.wall,offset:0,sill:0,top:b.doorTop,rise:b.doorRise});
}
/** The next room's opening that still matches this one, and its slot there. The entrance has none: -1. */
function mate(s:Studio,i:number,o:Opening){
  try{
    const other=across(s,i,o);
    if(!other)return;
    const q=s.blocks[other.index],slot=q.openings?.findIndex(k=>same(k,other.opening))??-1;
    if(slot>=0||required(q,other.opening))return {...other,slot};
  }catch{ /* An ambiguous opening has no single mate. */ }
}
/** Whether taking this opening out takes the next room's as well. */
export const shared=(s:Studio,i:number,o:Opening)=>(mate(s,i,o)?.slot??-1)>=0;
/** Whether another room has an opening right behind this one, though the two no longer match. */
function behind(s:Studio,index:number,o:Opening){
  const b=s.blocks[index],a=openingFrame(b,o),bottom=b.y+o.sill;
  return s.blocks.some((q,j)=>j!==index&&q.type==="room"&&near(q,a.x,a.z,o.width/2+500)&&
    [{...entrance(q),wall:front(q),offset:0,sill:0},...(q.openings??[])].some(k=>{
      if(q.gone?.includes(k.wall))return false;
      const e=openingFrame(q,k),x=e.x-a.x,z=e.z-a.z,low=q.y+k.sill;
      return a.nx*e.nx+a.nz*e.nz<-.9&&Math.abs(x*a.nx+z*a.nz)<500&&Math.abs(x*a.dx+z*a.dz)<(o.width+k.width)/2&&
        low<bottom+o.height&&low+k.height>bottom;
    }));
}

// Manual passages aren't legacy joints. Keep the same 70 cm approach on
// either side, including for an angled room, without making a new joint.
function pathClear(s:Studio,index:number,o:Opening,ports:ReturnType<typeof sockets>){
  const b=s.blocks[index],a=openingFrame(b,o);
  const corner=(side:number,end:number):Point=>{
    const u=side*(o.width/2-2),v=end*700;
    return [a.x+u*a.dx+v*a.nx,a.z+u*a.dz+v*a.nz];
  };
  const path=[corner(1,1),corner(-1,1),corner(-1,-1),corner(1,-1)];
  for(const [j,q] of s.blocks.entries()){
    if(!near(q,a.x,a.z,o.width/2+700))continue;
    const crosses=(rim:Point[])=>intersectRims(path,rim.map(p=>worldPoint(q,p)));
    const blocks=(low:number,high:number)=>low<b.y+2100&&high>b.y;
    if(q.sketch ? solids(q).some(p=>p.role!=="trim"&&p.role!=="band"&&blocks(p.bottom,p.top)&&crosses(p.rim))
      :architecture(q,ports[j]).flatMap(hulls).some(({x,y,z,w,h,d,detail})=>!detail&&blocks(y,y+h)&&crosses([[x,z],[x+w,z],[x+w,z+d],[x,z+d]])))
      return false;
  }
  return true;
}

/** Make a proposal without mutating even the first wall. A change or removal
 * follows only an exact mate: an opening without one is this room's alone, and
 * always goes. Moving one off its partner needs a new opening. */
export function fitThrough(s:Studio,index:number,next?:Opening,replace=-1,preview=false){
  const b=s.blocks[index];
  if(b?.type!=="room")throw Error("Choose a room.");
  const old=replace>=0?b.openings?.[replace]:undefined;
  if((!old&&replace!==-1)||(!old&&!next))throw Error("Choose an existing opening.");
  const prior=old&&mate(s,index,old),slot=prior?.slot??-1,alone=!!old&&!prior;
  const pair=next&&!alone?across(s,index,next):undefined;
  if(next&&prior&&required(s.blocks[prior.index],prior.opening)&&!same(next,old!))
    throw Error("The entrance stays in place. Remove this opening to start another.");
  if(next&&prior&&slot>=0&&(prior.index!==pair?.index||prior.opening.wall!==pair.opening.wall))
    throw Error("Keep the frame on both walls, or remove it first.");
  const blocks=s.blocks.slice(),changed:number[]=[];
  const put=(i:number,at:number,o?:Opening)=>{
    const block=blocks[i]={...blocks[i]},list=block.openings?.slice()??[];
    if(at>=0)list.splice(at,1,...(o?[o]:[]));
    else if(o)list.push(o);
    if(list.length)block.openings=list;else delete block.openings;
    readOpenings(block);
    changed.push(i);
  };
  if(!next||replace>=0||!required(b,next))put(index,replace,next);
  if(pair){
    if(slot>=0||!required(blocks[pair.index],pair.opening))put(pair.index,slot,pair.opening);
  }
  else if(prior&&slot>=0)put(prior.index,slot);
  if(!changed.length)throw Error("This entrance is already open.");
  const draft={...s,blocks},ports=sockets(blocks,s.joints);
  for(const i of changed){
    const room=blocks[i];
    try{
      if(room.sketch)solids(room);
      else architecture(room,ports[i]);
    }catch(e){
      // The wall they point at is fine. What is in the way stands behind it.
      if(i!==index&&e instanceof OpeningError)throw new OpeningError("In the next room: "+e.message,e.exact);
      throw e;
    }
  }
  // What stood in its way before doesn't keep this side from changing.
  if(next&&!next.sill&&!pathClear(draft,index,next,ports)&&(!alone||pathClear(s,index,old!,sockets(s.blocks,s.joints))))
    throw Error("Keep the doorway clear on both sides.");
  if(!preview)validateClearance(draft,s);
  return {blocks,changed,other:pair?.index,left:!next&&alone&&behind(s,index,old!)};
}

/** The same window as wide as there is room for around its middle, down to 0.6 m. Whatever else is wrong with it stays an error. */
export function widest(s:Studio,index:number,o:Opening){
  const at=(width:number)=>({opening:{...o,width},...fitThrough(s,index,{...o,width},-1,true)});
  try{return at(o.width);}
  catch(e){
    if(!o.sill||!(e instanceof OpeningError))throw e;
    let low=600,high=o.width,best;
    try{best=at(low);}catch{throw e;}
    while(high-low>50){
      const middle=Math.round((low+high)/100)*50;
      try{best=at(middle);low=middle;}catch{high=middle;}
    }
    return best;
  }
}

export type OpeningTool=((wall:Host|undefined,at:Vector3,room?:number)=>void)&{
  hint?:string;id?:string;
  project?:(ray:Ray,best:number,at:Vector3)=>boolean;
  preview?:(wall:Host|undefined,at:Vector3,box:Wire,room?:number)=>void;
};

export function armFrame(f:Forge,kind:"window"|"passage",change:(edit:(s:Studio)=>void)=>Promise<void>,
  focus:(wall:Host,index:number)=>void){
  const b=f.blockout;
  if(b.fitOpening?.id===kind){b.fitOpening=undefined;return;}
  if(!b.pick||!b.selectedBlock)return;
  let pick=b.pick,held=b.selectedBlock;
  /** Whether the frame's room is still the chosen one, also where somebody else's edit moved it to another place in the list. */
  const mine=()=>{
    const room=b.selectedBlock;
    if(!b.pick||!room)return false;
    if(b.pick!==pick&&(room.type!=="room"||canonical(room)!==canonical(held)))return false;
    pick=b.pick;held=room;
    return true;
  };
  function propose(index:number,o:Opening){
    const room=b.state.blocks[index];
    if(!o.sill&&!o.offset&&o.wall===front(room))return {...o,...entrance(room)};
    if(!o.sill){
      try{
        const p=across(b.state,index,o);
        if(p&&p.opening.wall===front(b.state.blocks[p.index])&&Math.abs(p.opening.offset)<=1)
          return {...o,...entrance(b.state.blocks[p.index])};
      }catch{ /* Report the placement error on the preview. */ }
    }
    return o;
  };
  let state:Studio|undefined,last:Opening|undefined,shown=-1,depth=0,error="",resting:ReturnType<typeof setTimeout>|undefined;
  const tool:OpeningTool=(wall,at,index=pick.index)=>{
    if(!f.ready||!mine()||wall===undefined)return f.refuse("Point at a wall of a room.");
    if(index!==pick.index){
      b.pick=pick={index,light:false};b.wallTarget=undefined;b.chooseFace();b.highlight();mine();
    }
    const room=b.state.blocks[index],o=propose(index,pointedOpening(room,wall,at,kind==="passage"));
    const n=room.openings?.filter(k=>k.wall===wall).length??0;
    void change(s=>{
      let fits=o;
      try{fits=widest(s,index,o).opening;}catch{ /* Said below, in the same words. */ }
      s.blocks=fitThrough(s,index,fits).blocks;
    }).then(()=>{
      if(b.pick!==pick || !mine() || b.tool!=="select" || !b.building)return;
      if(b.selectedBlock?.openings?.filter(k=>k.wall===wall).length===n+1)focus(wall,n);
    });
  };
  // Walls already have gaps. Intersect both wall planes up to the nearest
  // visible solid, so the pointer crosses an automatic window continuously.
  let edges:ReturnType<typeof span>[]=[],owner:Block|undefined;
  tool.project=({origin:p,direction:d},best,at)=>{
    const room=b.selectedBlock;
    if(!room||!mine())return false;
    if(room!==owner){
      owner=room;
      edges=hosts(room).filter(w=>!room.gone?.includes(w)).map(w=>span(room,w));
    }
    let found=false;
    for(const a of edges){
      const dot=d.x*a.nx+d.z*a.nz;
      if(Math.abs(dot)<1e-6)continue;
      const x=a.x-p.x*1000,z=a.z-p.z*1000;
      const t=(x*a.nx+z*a.nz-(dot>0?room.thickness:0))/dot;
      if(t<0||t*t>best*1e6)continue;
      const y=p.y*1000+t*d.y-room.y;
      if(y<100||y>room.h||Math.abs((t*d.x-x)*a.dx+(t*d.z-z)*a.dz)>a.length/2)continue;
      at.copy(d).multiplyScalar(.001*t).add(p);
      best=t*t*1e-6;found=true;
    }
    return found;
  };
  tool.id=kind;
  const noun=kind==="window"?"window":"doorway";
  // On the table a roof can cover every wall.
  const hint=()=>"Point at a wall to fit the "+noun+(f.view?.active?", or press Stand inside":"");
  tool.hint=hint();
  tool.preview=(wall,at,box,index=pick.index)=>{
    if(!mine()||wall===undefined){box.visible=false;clearTimeout(resting);last=undefined;tool.hint=hint();return;}
    const room=b.state.blocks[index],raw=pointedOpening(room,wall,at,kind==="passage");
    // Recheck only when crossing the 5 cm grid or changing the drawing.
    if(state===b.state&&last&&shown===index&&same(last,raw)&&box.visible)return;
    let o=propose(index,raw);
    state=b.state;last=raw;shown=index;depth=0;error="";
    try{
      const {other,opening}=widest(state,index,o);
      o=opening;
      if(other!==undefined)depth=state.blocks[other].thickness;
    }catch(e){error=(e as Error).message;}
    const a=openingFrame(room,o),shift=(depth-room.thickness)/2;
    box.position.set(a.x+a.nx*shift,room.y+o.sill+o.height/2,a.z+a.nz*shift).multiplyScalar(.001);
    box.rotation.y=-Math.atan2(a.dz,a.dx);
    box.scale.set(o.width,o.height,room.thickness+depth+20).multiplyScalar(.001);
    box.material.color.setHex(error?0xff6548:0x91ffcf);
    box.visible=true;
    clearTimeout(resting);
    // The stairs and the other rooms' ways are too much to go over at each step of the pointer: once, where it rests.
    if(!error)resting=setTimeout(()=>{
      if(b.fitOpening!==tool||state!==b.state||last!==raw||!box.visible)return;
      try{fitThrough(state!,index,o);}
      catch(e){tool.hint=error=(e as Error).message;box.material.color.setHex(0xff6548);}
    },150);
    tool.hint=error||(o.width<raw.width?o.width/1000+" m fits here · ":"")+"Press to cut the "+noun+(depth?" through both walls":"");
  };
  b.fitOpening=tool;
}

export function* neighbors(s:Studio,index:number){
  const room=s.blocks[index];
  if(room.type!=="room")return;
  const main={wall:front(room),...entrance(room),offset:0,sill:0};
  for(const o of [main,...(room.openings??[])]){
    const other=mate(s,index,o);
    if(other)yield other.index;
  }
}

/** Whether a room, or one that moves with it, came away from the openings it shares. Not where an opening or a wall was taken out. */
export function separated(before:Studio,after:Studio,index:number){
  const cuts=(s:Studio)=>s.blocks.reduce((n,b)=>n+(b.openings?.length??0)-(b.gone?.length??0),0);
  if(before.blocks.length!==after.blocks.length||cuts(after)<cuts(before))return false;
  for(const j of connected(before,index)){
    const now=[...neighbors(after,j)];
    for(const i of neighbors(before,j)){
      const at=now.indexOf(i);
      if(at<0)return true;
      now.splice(at,1);
    }
  }
  return false;
}

type Wire=LineSegments<BufferGeometry,LineBasicMaterial>;
export function highlightPair(s:Studio,i:number,o:Opening,box:Wire){
  const other=mate(s,i,o);
  if(!other)return;
  const a=openingFrame(s.blocks[i],o),extra=s.blocks[other.index].thickness/1000;
  box.scale.z+=extra;
  box.position.x+=a.nx*extra/2;
  box.position.z+=a.nz*extra/2;
}
