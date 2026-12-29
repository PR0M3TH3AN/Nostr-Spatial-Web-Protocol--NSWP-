import { highWater } from "./new-kinds.js";
import { hillsHeight } from "./voxel/field.js";
import type { Recipe } from "./voxel/recipe.js";
import type { Mark } from "./voxel/studio.js";

/** How high a generated river's water may lie: a reach that a curve lifts goes up with its ground. */
export const highestRiver=(tall=highWater.open)=>tall ? 384000 : 24000;
export function riverLevel(ground:number,bank:number,sea?:number,tall=highWater.open) {
  return Math.min(highestRiver(tall),Math.max(sea??(tall ? -127000 : -7000),ground-bank));
}
export function middleLevel(previous:number,next:number,ground:number,bank:number) {
  return Math.min(previous,Math.max(next,ground-bank));
}

// Trace one catchment at creation. Only ordinary editable marks survive the
// worker, so there is no flow solver on the render or sculpting path.
// `tall` false: as the Forge traced it up to 29 December 2026, when no water lay above 24 m.
export function riverNetwork(r:Recipe,tall=highWater.open):Mark[] {
  if(!r.terrain.map)return [];
  const half=r.boundsMm[3], step=half/64, side=129, count=side*side;
  const x=(i:number)=>(i%side-64)*step;
  const z=(i:number)=>(Math.floor(i/side)-64)*step;
  const sea=r.studio?.sea;
  const wet=(i:number)=>sea!==undefined && height[i]<=sea;
  const edge=(i:number)=>Math.abs(x(i))===half || Math.abs(z(i))===half;
  const height=new Int32Array(count);
  const downstream=new Int32Array(count).fill(-1);
  const flow=new Uint32Array(count).fill(1);
  const order=new Int32Array(count);
  const clearance=Math.max(5000,step*3);
  for(let i=0;i<count;i++){
    height[i]=hillsHeight(r,x(i),z(i));
    order[i]=i;
  }
  // D8 steepest descent. Sorting from peaks to mouth passes every cell's
  // runoff on exactly once. Strict falls prevent cycles on flat ground.
  order.sort((a,b)=>height[b]-height[a]);
  for(const i of order){
    if(edge(i)||wet(i))continue;
    let best=0;
    for(let dz=-1;dz<=1;dz++)for(let dx=-1;dx<=1;dx++){
      const j=i+dz*side+dx;
      const slope=(height[i]-height[j])*(dx&&dz?707:1000);
      if(slope>best){best=slope;downstream[i]=j;}
    }
    if(best)flow[downstream[i]]+=flow[i];
  }

  // Peaks contribute runoff but only the part below the snowfields can
  // become a stream: 24 m up, or as far over the lowest land of a high map.
  const snow=tall ? Math.max(24000,height[order[count-1]]+32000) : 24000, dry=tall ? Math.min(-6000,height[order[count-1]]) : -6000;
  const outlets=new Int32Array(count).fill(-1);
  const length=new Int32Array(count);
  const score=new Float64Array(count);
  const eligible=(i:number)=>x(i)**2+z(i)**2>clearance**2 &&
    height[i]<=snow && (wet(i)||height[i]>=dry);
  const paths:number[][]=[];
  const joined=new Uint8Array(count);
  // Pick the trunk first, then trim branches exactly at their first
  // confluence. The spacing cap bounds wet pages, brush work and bed cuts.
  for(let pass=0;pass<5;pass++){
    let start=-1, best=0;
    for(let n=count-1;n>=0;n--){
      const i=order[n],j=downstream[i];
      if(pass ? outlets[i]<0 : !eligible(i))continue;
      if(j<0 || joined[i]){
        outlets[i]=i;length[i]=score[i]=0;
        continue;
      }
      if(outlets[j]<0)continue;
      // Check the intervening heightmap node once. Never bridge a deeper
      // gully or slice across a high ridge missed by the drainage lattice.
      if(!pass && step>1000){
        const middle=hillsHeight(r,(x(i)+x(j))/2,(z(i)+z(j))/2);
        if((!wet(j) && middle<height[j]-120) || middle>height[i]+1500)continue;
      }
      const end=outlets[i]=outlets[j];
      length[i]=length[j]+1;
      score[i]=score[j]+Math.min(20,Math.sqrt(flow[i]));
      if(pass && !joined[end])continue;
      if(length[i]<(pass?4:5) || length[i]>(pass?20:40))continue;
      if(wet(end)?height[i]<sea!+350:height[i]-height[end]<150)continue;
      const rank=score[i]*(wet(end)?1.7:edge(end)?1.3:1);
      if(rank>best){start=i;best=rank;}
    }
    if(start<0)break;
    const path:number[]=[];
    for(let i=start;i>=0;i=downstream[i]){
      path.push(i);
      if(joined[i])break;
      joined[i]=1;
    }
    paths.push(path);
  }
  if(!paths.length)return [];

  // Keep water below the uncut ground. The bed and shoulder are carved
  // by the same tool used to hand-paint a river. Later sculpts can adjust it.
  const trunk=paths[0], mouth=trunk[trunk.length-1];
  const width=Math.max(800,Math.min(1950,Math.round(680+step*0.24+Math.sqrt(flow[mouth])*12)));
  const bank=Math.round(width*0.15);
  const level=(i:number)=>riverLevel(height[i],bank,sea,tall);
  const marks:Mark[]=[];
  if(!wet(mouth)&&!edge(mouth)){
    marks.push({kind:"pond",natural:true,after:0,depth:width,radius:width*2,
      points:[[x(mouth),z(mouth),level(mouth)]]});
  }
  // Newest stroke owns the overlapping samples. Write the trunk last.
  for(let n=paths.length-1;n>=0;n--){
    const path=paths[n];
    const radius=n?Math.max(500,Math.round(width*0.6)):width;
    const points:Mark["points"]=[];
    for(let k=0;k<path.length;k++){
      const i=path[k],u=x(i),v=z(i),h=level(i);
      if(k && step>1000){
        const j=path[k-1],a=(u+x(j))/2,b=(v+z(j))/2;
        const middle=middleLevel(level(j),h,hillsHeight(r,a,b),bank);
        points.push([a,b,middle]);
      }
      points.push([u,v,h]);
    }
    // Use the editable crag generator only where the drainage profile
    // warrants rock. Stable per-branch seeds survive elevation changes.
    let grade=0;
    for (let k=1;k<points.length;k++) {
      const [x,z,y]=points[k], [a,b,h]=points[k-1];
      grade=Math.max(grade,(h-y)/Math.max(1,Math.hypot(x-a,z-b)));
    }
    const falls:Mark["falls"]=grade<.12 ? undefined : {
      style:grade>.48?"torrent":"braid", rocks:Math.min(48,Math.round(14+grade*38)),
      seed:(r.seed ^ Math.imul(path[0],40503)) & 65535, rate:100,
    };
    marks.push({kind:"river",natural:true,after:0,points,radius,depth:Math.round(radius*0.56),...(falls?{falls}:{})});
  }
  return marks;
}
