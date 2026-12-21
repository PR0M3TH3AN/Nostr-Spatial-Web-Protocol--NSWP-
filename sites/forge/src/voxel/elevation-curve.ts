// Coordinates are thousandths of the preset relief around its reference
// height. Persist handles and paint dabs, never a baked replacement map.
export type ElevationCurve = {points:[number,number][]; scale:number; terraces:number};
export type ElevationRegion = {curve:ElevationCurve; strokes:[number,number,number][]};
export function identityCurve():ElevationCurve {
  return {points:[[-250,-250],[-125,-125],[0,0],[250,250],[500,500],[750,750],[1000,1000]], scale:100, terraces:0};
}
export function isIdentity(c:ElevationCurve) {
  return c.scale===100 && !c.terraces && c.points.every(([x,y])=>x===y);
}

function within(v:unknown,lo:number,hi:number):v is number {
  return typeof v==="number" && Number.isInteger(v) && v>=lo && v<=hi;
}
export function readCurve(input:unknown):ElevationCurve {
  const c=input as ElevationCurve;
  if(!c || !Array.isArray(c.points) || c.points.length<2 || c.points.length>16 ||
     !within(c.scale,25,200) || !within(c.terraces,0,32) ||
     Object.keys(c).some(k=>k!=="points" && k!=="scale" && k!=="terraces"))
    throw Error("Invalid heightmap curve.");
  const points:ElevationCurve["points"]=[];
  let minX=-250,minY=-250;
  for(const p of c.points) {
    if(!Array.isArray(p) || p.length!==2 || !within(p[0],minX,1000) || !within(p[1],minY,1000))
      throw Error("Heightmap curve handles must stay in order.");
    points.push([p[0]||0,p[1]||0]);
    minX=p[0]+1;
    minY=p[1];
  }
  if(points[0][0]!==-250 || points[points.length-1][0]!==1000)
    throw Error("Missing heightmap curve endpoints.");
  return {points,scale:c.scale,terraces:c.terraces||0};
}
export function readRegions(input:unknown):ElevationRegion[] {
  if(!Array.isArray(input) || input.length>8)throw Error("Use up to eight heightmap regions.");
  const regions:ElevationRegion[]=[];
  for(const region of input) {
    if(!region || !Array.isArray(region.strokes) || !region.strokes.length || region.strokes.length>128 ||
       Object.keys(region).some(k=>k!=="curve" && k!=="strokes"))
      throw Error("Each heightmap region needs one to 128 dabs.");
    const strokes:ElevationRegion["strokes"]=[];
    for(const dab of region.strokes) {
      if(!Array.isArray(dab) || dab.length!==3 || !within(dab[0],-320000,320000) ||
         !within(dab[1],-320000,320000) || !within(dab[2],1000,320000))
        throw Error("Invalid heightmap region dab.");
      strokes.push([dab[0]||0,dab[1]||0,dab[2]]);
    }
    regions.push({curve:readCurve(region.curve),strokes});
  }
  return regions;
}

function smooth(t:number) {
  const u=Math.max(0,Math.min(1,t));
  return u*u*(3-2*u);
}
// Monotone cubic Hermite. Harmonic tangents are at most twice either
// adjacent slope, with an exactly horizontal tangent at a flat interval.
function tangent(a:number,b:number) {return a && b ? 2*a*b/(a+b) : 0;}
export function curveValue(c:ElevationCurve,input:number) {
  const points=c.points,x=Math.max(-250,Math.min(1000,input));
  let i=1;
  while(points[i][0]<x)i++;
  const [x0,y0]=points[i-1],[x1,y1]=points[i];
  const width=x1-x0, rise=y1-y0, slope=rise/width;
  const left=points[i-2],right=points[i+1];
  const a=left ? tangent(slope,(y0-left[1])/(x0-left[0]))*width : rise;
  const b=right ? tangent(slope,(right[1]-y1)/(right[0]-x1))*width : rise;
  const t=(x-x0)/width;
  let y=y0+t*(a+t*(3*rise-2*a-b+t*(a+b-2*rise)));
  if(c.terraces) {
    // Plateau treads are centred on multiples of the step around zero.
    // Soften the riser and retain a small slope for natural drainage.
    const step=1000/c.terraces, f=y/step, k=Math.floor(f);
    y=0.12*y+0.88*step*(k+smooth((f-k-0.32)/0.36));
  }
  return Math.max(-250,Math.min(1000,y))*c.scale/100;
}

// Match the graph at each whole permille. Compile once per active map.
function lookup(c:ElevationCurve) {
  const table=Float64Array.from({length:1251},(_,i)=>curveValue(c,i-250));
  return (input:number)=>{
    const x=Math.min(1250,Math.max(0,input+250)), i=Math.floor(x);
    return i===1250 ? table[i] : table[i]+(table[i+1]-table[i])*(x-i);
  };
}

// Restrict feather tests to nearby dabs. 32 m buckets cover the authored
// district and its halo. Very wide dabs would fill most buckets; test those
// directly after the region bounds check.
export function elevationMask(strokes:ElevationRegion["strokes"]) {
  const cells=new Map<number,ElevationRegion["strokes"]>(),wide:ElevationRegion["strokes"]=[];
  const cell=(a:number)=>Math.floor(a/32000);
  let left=Infinity,right=-Infinity,top=Infinity,bottom=-Infinity;
  for(const dab of strokes) {
    const [x,z,r]=dab;
    left=Math.min(left,x-r);right=Math.max(right,x+r);
    top=Math.min(top,z-r);bottom=Math.max(bottom,z+r);
    if(r>64000){wide.push(dab);continue;}
    for(let j=cell(z-r);j<=cell(z+r);j++)for(let i=cell(x-r);i<=cell(x+r);i++){
      const key=i+j*64,bucket=cells.get(key);
      if(bucket)bucket.push(dab);else cells.set(key,[dab]);
    }
  }
  function strength(rows:ElevationRegion["strokes"],x:number,z:number) {
    let min=1;
    for(const [u,v,r] of rows){
      const dx=x-u,dz=z-v, q=(dx*dx+dz*dz)/(r*r);
      if(q<=0.25)return 1;
      if(q<min)min=q;
    }
    return min===1 ? 0 : smooth(2-2*Math.sqrt(min));
  }
  return (x:number,z:number)=>{
    if(x<=left || x>=right || z<=top || z>=bottom)return 0;
    const near=cells.get(cell(x)+64*cell(z));
    const w=near ? strength(near,x,z) : 0;
    return w===1 || !wide.length ? w : Math.max(w,strength(wide,x,z));
  };
}

export function compileElevation(curve?:ElevationCurve, regions?:ElevationRegion[]) {
  if(!curve && !regions?.length)return undefined;
  const global=curve && lookup(curve);
  const layers=regions?.map(r=>({weight:elevationMask(r.strokes),sample:lookup(r.curve)}));
  return (input:number,x:number,z:number)=>{
    let y=global ? global(input) : input;
    if(layers)for(const l of layers){
      const w=l.weight(x,z);
      if(w)y+=w*(l.sample(input)-y);
    }
    return y;
  };
}
