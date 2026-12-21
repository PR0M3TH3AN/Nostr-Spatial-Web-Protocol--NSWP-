// One creation-time storm on the coarse world lattice. Return millimetres of
// displacement only. Never allocate a water grid in the frame or mesh loop.
export function hydraulic(heights:Int32Array, size:number, pitchMm:number, seed:number, strength:number):Int32Array {
  if (!Number.isInteger(size) || size<3 || size>129 || heights.length!==size*size ||
      !Number.isInteger(pitchMm) || pitchMm<1 || pitchMm>10000 ||
      !Number.isInteger(strength) || strength<0 || strength>100 ||
      !Number.isInteger(seed) || seed<0 || seed>0xffffffff)
    throw Error("Invalid hydraulic terrain grid or settings.");

  const count=heights.length, delta=new Int32Array(count);
  if (!strength) return delta;
  const budget=new Int32Array(count), water=new Float32Array(count), sediment=new Int32Array(count);
  const outlet=new Int32Array(count), tributaries=new Uint8Array(count), queue=new Int32Array(count);
  const neighbours=[1,size+1,size,size-1,-1,-size-1,-size,1-size];
  const mid=(size-1)/2, intensity=strength/100, limit=pitchMm*2.5*intensity;

  // Feather both the erosion rate and total relief. At least one whole
  // sample is fixed along every shared edge and the spawn disc stays dry.
  for(let z=1;z<size-1;z++)for(let x=1;x<size-1;x++){
    const distance=Math.sqrt((x-mid)*(x-mid)+(z-mid)*(z-mid));
    const t=Math.max(0,Math.min(1,Math.min(x,z,size-1-x,size-1-z,distance-3)/6));
    budget[z*size+x]=Math.floor(limit*t*t*(3-2*t));
  }

  // Re-route after each pulse. Strict descent makes a directed acyclic
  // graph, so counting upstream neighbours gives a linear-time flow order.
  let random=seed;
  for(let pass=0;pass<8;pass++){
    sediment.fill(0);
    for(let i=0;i<count;i++){
      if (!budget[i]) continue;
      random=(Math.imul(random,1664525)+1013904223)>>>0;
      water[i]=0.7+0.6*random/4294967296;
      const h=heights[i]+delta[i];
      let steepest=0,to=i;
      for(let d=0;d<8;d++){
        const j=i+neighbours[d];
        const drop=h-heights[j]-delta[j];
        const slope=(d&1) ? drop/Math.SQRT2 : drop;
        if(slope>steepest){steepest=slope;to=j;}
      }
      // Flow into a protected node stops at the last editable cell.
      outlet[i]=budget[to] ? to : i;
      if(outlet[i]!==i)tributaries[to]++;
    }
    let end=0;
    for(let i=0;i<count;i++)if(budget[i] && !tributaries[i])queue[end++]=i;
    for(let start=0;start<end;start++){
      const i=queue[start],j=outlet[i];
      if(i===j)continue;
      water[j]+=0.94*water[i];
      // Incoming sediment is already in delta. A slow reach retains the
      // excess, a steep reach lifts fresh material. Exchange whole mm in
      // pairs, never reverse a slope or create material by clipping a sink.
      const drop=heights[i]+delta[i]-heights[j]-delta[j];
      if(drop>0){
        const run=Math.abs(i-j)===1 || Math.abs(i-j)===size ? pitchMm : pitchMm*Math.SQRT2;
        const capacity=0.05*budget[i]*Math.min(1.2,drop/run)*Math.sqrt(water[i]);
        const carried=sediment[i]+(capacity-sediment[i])*0.6;
        const move=Math.min(Math.round(carried),Math.floor(drop*0.4),budget[i]+delta[i],budget[j]-delta[j]);
        delta[i]-=move;
        delta[j]+=move;
        sediment[j]+=move;
      }
      if(--tributaries[j]===0)queue[end++]=j;
    }
  }
  return delta;
}
