import {architecture,chipsOf,forShade} from "./voxel/architecture.js";
import {sockets} from "./voxel/joints.js";
import {contains,solids,stairCount,worldPoint,type Point} from "./voxel/sketch.js";
import type {Block,Studio} from "./voxel/studio.js";

type Prism={rim:Point[];bottom:number;top:number;grow:number;left:number;right:number;front:number;back:number};
const cell=250;
const corners=({x,z,w,d}:Pick<Block,"x"|"z"|"w"|"d">):Point[]=>[[x,z],[x+w,z],[x+w,z+d],[x,z+d]];

/** What people built, where it stands in the water. Worked out block by block, only near the patch. */
export class RippleWalls {
  private blocks?:Block[];
  private joints?:Studio["joints"];
  private ports:ReturnType<typeof sockets>=[];
  private made=new Map<Block,Prism[]>();
  /** Takes the world's buildings. True if they are not the ones it had. */
  use(s?:Pick<Studio,"blocks"|"joints">){
    if(this.blocks===s?.blocks&&this.joints===s?.joints)return false;
    this.blocks=s?.blocks;
    this.joints=s?.joints;
    this.ports=s?sockets(s.blocks,s.joints):[];
    this.made.clear();
    return true;
  }
  private prisms(b:Block,index:number){
    let made=this.made.get(b);
    if(made)return made;
    this.made.set(b,made=[]);
    const add=(rim:Point[],bottom:number,top:number)=>{
      const p=rim.map(q=>worldPoint(b,q)),xs=p.map(q=>q[0]),zs=p.map(q=>q[1]);
      const thin=Math.min(...rim.map((q,i)=>Math.hypot(q[0]-rim[(i+1)%rim.length][0],q[1]-rim[(i+1)%rim.length][1])));
      // At least one cell wide, or a wave slips between two of them.
      const grow=Math.max(1,(cell-thin)/2);
      made!.push({rim:p,bottom,top,grow,left:Math.min(...xs)-grow,right:Math.max(...xs)+grow,front:Math.min(...zs)-grow,back:Math.max(...zs)+grow});
    };
    if(b.sketch){for(const p of solids(b))if(p.role!=="trim"&&p.role!=="band")add(p.rim,p.bottom,p.top);}
    // A sliding door is open or shut without a change to the world. Leave its opening free.
    // Around an arch or a circle, small boxes follow it: a wave runs through the hole and turns back beside it.
    else for(const p of architecture(b,this.ports[index]))if(!p.detail&&!p.slide)for(const c of chipsOf(p,forShade))add(corners(c),c.y,c.y+c.h);
    return made;
  }
  /** Calls back for each cell of a square, in mm from its corner, that something solid covers. `level` gives its water, or NaN. */
  each(left:number,top:number,side:number,level:(i:number,j:number)=>number,dry:(i:number,j:number)=>void){
    const width=side*cell;
    for(const [index,b] of (this.blocks??[]).entries()){
      // Front stairs reach out from the room.
      const out=1000+320*stairCount(b.steps??0),[x,z]=worldPoint(b,[b.x+b.w/2,b.z+b.d/2]),reach=Math.hypot(b.w,b.d)/2+out;
      if(x+reach<left||x-reach>left+width||z+reach<top||z-reach>top+width)continue;
      for(const p of this.prisms(b,index)){
        const from=(v:number)=>Math.max(0,Math.ceil(v/cell-.5)),to=(v:number)=>Math.min(side-1,Math.floor(v/cell-.5));
        for(let j=from(p.front-top);j<=to(p.back-top);j++)for(let i=from(p.left-left);i<=to(p.right-left);i++){
          const h=level(i,j);
          if(p.bottom<h&&p.top>h&&contains(p.rim,left+(i+.5)*cell,top+(j+.5)*cell,p.grow))dry(i,j);
        }
      }
    }
  }
}
