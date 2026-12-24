import type {Mark} from "./studio.js";

type Points = Mark["points"];
type Point = Points[number];

/** Twice the area inside, with its sign: which way round it was drawn. */
const turn=(p:Points)=>p.reduce((sum,[x,z],i)=>{const [u,v]=p[(i+1)%p.length];return sum+x*v-z*u;},0);
const side=(a:Point,b:Point,c:Point)=>Math.sign((b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0]));
/** The first two edges that cross, and where. */
function crossing(p:Points){
  for(let i=0;i<p.length;i++)for(let j=i+2;j<p.length;j++){
    if((j+1)%p.length===i)continue;
    const a=p[i],b=p[i+1],c=p[j],d=p[(j+1)%p.length];
    if(side(a,b,c)*side(a,b,d)>=0||side(c,d,a)*side(c,d,b)>=0)continue;
    const [x,z,h]=a,ux=b[0]-x,uz=b[1]-z,vx=d[0]-c[0],vz=d[1]-c[1];
    const t=((c[0]-x)*vz-(c[1]-z)*vx)/(ux*vz-uz*vx);
    return {i,j,at:[Math.round(x+ux*t),Math.round(z+uz*t),Math.round(h+(b[2]-h)*t)] as Point};
  }
}
/**
 * A line drawn by hand often runs past its own start, or crosses itself. Such a tail is cut off, a second round counts
 * once, and both halves of an eight stay. Filled as it was drawn, it would keep dry holes where it lies double.
 */
export function untangle(input:Points):Points {
  let p=input.slice();
  if(p.length>3 && Math.hypot(p[0][0]-p.at(-1)![0],p[0][1]-p.at(-1)![1])<400)p.pop();
  for(let n=0;n<64;n++){
    const c=crossing(p);
    if(!c)break;
    const a:Points=[c.at,...p.slice(c.i+1,c.j+1)],b:Points=[c.at,...p.slice(c.j+1),...p.slice(0,c.i+1)],s=turn(a),t=turn(b);
    const [large,small]=Math.abs(s)>Math.abs(t)?[a,b]:[b,a];
    p=s*t<0&&Math.min(Math.abs(s),Math.abs(t))>.05*Math.max(Math.abs(s),Math.abs(t))?[...large,c.at,...small.slice(1).reverse()]:large;
  }
  return p;
}
/** How far a place is from the shape's line, in mm. Less than 0 outside. */
function within(p:Points,x:number,z:number){
  let near=Infinity,inside=false;
  for(let i=0;i<p.length;i++){
    const [a,b]=p[i],[c,d]=p[(i+1)%p.length],u=c-a,v=d-b;
    const t=Math.max(0,Math.min(1,((x-a)*u+(z-b)*v)/(u*u+v*v||1)));
    near=Math.min(near,Math.hypot(x-a-t*u,z-b-t*v));
    if((b>z)!==(d>z)&&x<a+u*(z-b)/v)inside=!inside;
  }
  return inside?near:-near;
}
/** The place inside a shape that is farthest from its line, and how far. In a bent shape the middle can lie on land. */
export function deepest(p:Points){
  const [x,z,u,v]=pondBounds(p),pitch=Math.max(u-x,v-z)/24;
  let best={x:p[0][0],z:p[0][1],far:0};
  const look=(a:number,b:number)=>{
    a=Math.round(a);b=Math.round(b);
    const far=within(p,a,b);
    if(far>best.far){best={x:a,z:b,far};return true;}
  };
  for(let i=0;i<24;i++)for(let j=0;j<24;j++)look(x+(i+.5)*pitch,z+(j+.5)*pitch);
  // A narrow shape can lie between those.
  const way=Math.sign(turn(p));
  for(let i=0;i<p.length;i++){
    const [a,b]=p[i],[c,d]=p[(i+1)%p.length],run=Math.hypot(c-a,d-b)||1;
    look((a+c)/2-(d-b)/run*50*way,(b+d)/2+(c-a)/run*50*way);
  }
  for(let step=pitch;step>10;step/=2)
    while([[1,0],[-1,0],[0,1],[0,-1],[1,1],[1,-1],[-1,1],[-1,-1]].some(([a,b])=>look(best.x+a*step,best.z+b*step)));
  return best;
}
/** The shape with its line moved outward, or inward for less than 0. */
export function widened(p:Points,by:number):Points {
  const way=Math.sign(turn(p)),normal=(a:Point,b:Point)=>{const run=Math.hypot(b[0]-a[0],b[1]-a[1])||1;return [(b[1]-a[1])/run*way,-(b[0]-a[0])/run*way];};
  return p.map((q,i)=>{
    const [a,b]=normal(p.at(i-1)!,q),[c,d]=normal(q,p[(i+1)%p.length]);
    // A sharp corner goes at most twice as far.
    const k=by/Math.max(.5,(1+a*c+b*d)/2);
    return [Math.round(q[0]+(a+c)/2*k),Math.round(q[1]+(b+d)/2*k),q[2]];
  });
}
/** Where the water ends on its bank, as a part of the bank's width (see raster in basins.ts). */
const shore=.66;
const tooShort="That line is too short for a pond. Draw all the way around it.";

// Keep a single, editable stroke. Round freehand corners once at release,
// never on load. The explicit last edge also participates in bank shaping.
export function closePond(input: Points): Points {
  let p=input.slice();
  if(p.length<3)throw Error(tooShort);
  while(p.length>47)p=p.filter((_,i)=>i%2===0);
  const out:Points=[];
  for(let i=0;i<p.length;i++){
    const [x,z,y]=p[i], [u,v]=p[(i+1)%p.length];
    for(const t of [.25,.75])out.push([Math.round(x+(u-x)*t),Math.round(z+(v-z)*t),y]);
  }
  out.push([...out[0]]);
  return out;
}
/**
 * The pond inside a line drawn by hand. Its water ends where the line was drawn, so the stroke itself, which the bank is
 * built around, runs a little further in. A small pond gets a narrower bank.
 */
export function drawnPond(input:Points,bank:number){
  const line=untangle(input);
  if(line.length<3||Math.abs(turn(line))<1_000_000)throw Error(tooShort);
  const {far}=deepest(line),radius=Math.round(Math.min(bank,Math.max(400,far*.75)));
  for(const part of [1,.5]){
    const inner=widened(line,-radius*shore*part);
    if(turn(inner)*turn(line)>0&&Math.abs(turn(inner))>=1_200_000&&!crossing(inner))return {line,radius,points:closePond(inner)};
  }
  return {line,radius,points:closePond(line)};
}
/** Every place under a pond's water, on a grid of this many mm. Stops when it is told true. */
export function overPond(m:Pick<Mark,"points"|"radius"|"enclosed">,step:number,visit:(x:number,z:number)=>boolean){
  const [x,z,u,v]=pondBounds(m.points),r=m.radius,p=m.points;
  for(let b=Math.floor((z-r)/step)*step+step/2;b<v+r;b+=step)for(let a=Math.floor((x-r)/step)*step+step/2;a<u+r;a+=step){
    let wet=!!m.enclosed&&inPond(p,a,b);
    for(let i=0;i<p.length&&!wet;i++){
      const [c,d]=p[Math.max(0,i-1)],e=p[i][0]-c,f=p[i][1]-d,t=Math.max(0,Math.min(1,((a-c)*e+(b-d)*f)/(e*e+f*f||1)));
      wet=(a-c-t*e)**2+(b-d-t*f)**2<r*r;
    }
    if(wet&&visit(a,b))return true;
  }
  return false;
}

export function pondBounds(p:Points){
  const x=p.map(q=>q[0]), z=p.map(q=>q[1]);
  return [Math.min(...x),Math.min(...z),Math.max(...x),Math.max(...z)];
}

// Include interior pages and dirty chunks, even when all edges are distant.
export function footprint(m:Mark):Points {
  if(!m.enclosed)return m.points;
  const [x,z,u,v]=pondBounds(m.points);
  return [[x,z,0],[u,v,0]];
}

// Half-open intersections give adjacent pages the same inside test at
// shared corners. The scanline is clipped to this page, never the map.
function crossings(p:Points,z:number,xs:number[]){
  xs.length=0;
  for(let i=1;i<p.length;i++){
    const [x,a]=p[i-1],[u,b]=p[i];
    if((a>z)!==(b>z))xs.push(x+(u-x)*(z-a)/(b-a));
  }
  xs.sort((a,b)=>a-b);
}
export function inPond(p:Points,x:number,z:number){
  const xs:number[]=[];
  crossings(p,z,xs);
  return xs.filter(a=>a>x).length%2===1;
}
export function pondCells(p:Points,x:number,z:number,n:number,cell:number,fill:(id:number)=>void){
  const [left,low,right,high]=pondBounds(p);
  if(right<x || high<z || left>=x+n*cell || low>=z+n*cell)return;
  const xs:number[]=[];
  for(let row=Math.max(0,Math.ceil((low-z)/cell));row<n&&z+row*cell<high;row++){
    crossings(p,z+row*cell,xs);
    for(let j=0;j+1<xs.length;j+=2){
      const end=Math.min(n,Math.ceil((xs[j+1]-x)/cell));
      for(let col=Math.max(0,Math.ceil((xs[j]-x)/cell));col<end;col++)fill(row*n+col);
    }
  }
}
