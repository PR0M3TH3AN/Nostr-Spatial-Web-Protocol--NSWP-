import { isLow } from "./flora.js";
import { hillsHeight } from "./voxel/field.js";
import type { Recipe } from "./voxel/recipe.js";

// A small shaded relief map, computed only when the creation settings change.
// No WebGL context, scene switch, thumbnail capture or saved-world mutation.
export function reliefPreview(r:Recipe) {
  // Sample exact lattice nodes, one out of every two in each direction.
  const size=128, span=r.boundsMm[3]*2, step=span/size;
  const canvas=new OffscreenCanvas(size,size);
  const ctx=canvas.getContext("2d")!;
  const image=ctx.createImageData(size,size);
  const heights=new Float64Array(size+1);
  const kind=r.terrain.map!.kind;
  const arid=kind==="canyon" || kind==="dunes" || kind==="badlands" || kind==="mesas";
  const dark=kind==="volcano";
  const low=arid?[201,114,65]:dark?[86,92,77]:[79,129,80];
  const high=arid?[255,215,141]:dark?[141,115,106]:[225,221,202];
  for(let j=-1;j<size;j++) {
    let left=0;
    for(let i=-1;i<size;i++){
      const y=hillsHeight(r,Math.round((i+0.5)*step-span/2),Math.round((j+0.5)*step-span/2));
      const slope=(2*y-left-heights[i+1])/step;
      heights[i+1]=left=y;
      if(i<0 || j<0)continue;
      const h=(y-r.terrain.baseMm)/r.terrain.heightMm;
      const shade=1+Math.max(-0.5,Math.min(0.48,slope*0.32));
      const p=4*(j*size+i);
      if(r.studio?.sea!==undefined && y<r.studio.sea){
        const depth=Math.min(1,(r.studio.sea-y)*6/r.terrain.heightMm);
        image.data[p]=60-39*depth;
        image.data[p+1]=165-90*depth;
        image.data[p+2]=185-74*depth;
      }else{
        const blend=Math.min(1,Math.max(0,h*1.45));
        for(let c=0;c<3;c++)image.data[p+c]=(low[c]+(high[c]-low[c])*blend)*shade;
      }
      image.data[p+3]=255;
    }
  }
  ctx.putImageData(image,0,0);
  ctx.fillStyle="rgba(13,53,32,0.65)";
  for(const p of r.studio?.plants??[]) {
    if(!isLow(p.kind))ctx.fillRect(p.x/step+64,p.z/step+64,1,1);
  }
  ctx.strokeStyle=ctx.fillStyle="#77def9";
  ctx.lineCap=ctx.lineJoin="round";
  for(const m of r.studio?.marks??[]){
    ctx.beginPath();
    if(m.kind==="pond") {
      const [x,z]=m.points[0];
      ctx.arc(x/step+64,z/step+64,Math.max(1,m.radius/step),0,Math.PI*2);
      ctx.fill();
    }else{
      ctx.lineWidth=Math.max(1,2*m.radius/step);
      for(const [x,z] of m.points)ctx.lineTo(x/step+64,z/step+64);
      ctx.stroke();
    }
  }
  return canvas;
}
