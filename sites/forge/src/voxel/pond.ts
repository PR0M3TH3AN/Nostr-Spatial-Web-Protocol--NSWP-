import type {Mark} from "./studio.js";

type Points = Mark["points"];

// Keep a single, editable stroke. Round freehand corners once at release,
// never on load. The explicit last edge also participates in bank shaping.
export function closePond(input: Points): Points {
  let p=input.slice();
  if(p.length>3 && Math.hypot(p[0][0]-p.at(-1)![0],p[0][1]-p.at(-1)![1])<400)p.pop();
  if(p.length<3)throw Error("Trace around the lake before releasing.");
  while(p.length>47)p=p.filter((_,i)=>i%2===0);
  const out:Points=[];
  for(let i=0;i<p.length;i++){
    const [x,z,y]=p[i], [u,v]=p[(i+1)%p.length];
    for(const t of [.25,.75])out.push([Math.round(x+(u-x)*t),Math.round(z+(v-z)*t),y]);
  }
  out.push([...out[0]]);
  return out;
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
