import { MAX_KNOTS, distance, simplify, type Point } from "./voxel/sketch.js";

// Fit the path in authoring space before making a ribbon or sampling terrain.
// The input array contains bounded raw samples. Re-filter from these (not
// last frame's output) so pausing the pointer never shrinks a curve.
export function pathControls(line:Point[],width:number,scale:number,most=MAX_KNOTS) {
  if(line.length<3)return line.slice();
  // A few mm of hand tremor at tabletop scale may span metres of map.
  // Clamp it so intentional turns in a narrow trail are still possible.
  const tolerance=Math.max(width*.1,Math.min(width*.4,Math.max(50,5/scale)));
  const radius=Math.max(width*.5,tolerance*3);
  const last=line.length-1;
  const filtered=line.map((point,i):Point=>{
    if(!i||i===last)return point;
    let x=point[0],z=point[1],weight=1;
    // Symmetric, bounded filter. No lag in the live endpoint. Don't blur
    // across long sparse segments or the opposite side of a hairpin.
    for(let step=-1;step<=1;step+=2){
      let reach=radius;
      for(let j=i+step;j>=0&&j<=last&&Math.abs(i-j)<=4;j+=step){
        reach-=distance(line[j-step],line[j]);
        if(reach<=0)break;
        const w=reach/radius;
        x+=line[j][0]*w;z+=line[j][1]*w;weight+=w;
      }
    }
    return [Math.round(x/weight),Math.round(z/weight)];
  });
  // Keep the exact start and release. Tiny end hooks and reversals produce
  // self-intersecting edges even when the centreline appears straight.
  const controls=simplify(filtered,false,tolerance,most);
  const spacing=Math.max(width*.5,tolerance*2);
  const result=[controls[0]];
  const end=controls[controls.length-1];
  for(let i=1;i<controls.length-1;i++){
    const p=controls[i];
    if(distance(p,result[result.length-1])>=spacing && distance(p,end)>=spacing)result.push(p);
  }
  result.push(end);
  return result;
}
