import {expect,it,vi} from "vitest";
import {Vector3} from "three";
import {leafQuads,plainLeaves,trueLeaves,type Twigs} from "../src/leaf-size.js";
import {oldPlants,shapeOf} from "../src/old-plants.js";
import {takePictures,sides} from "../src/plant-card.js";
import {packGrown,readGrown} from "../src/stand-pack.js";
import type {Shape} from "../src/tree-middle.js";
import {finishPlant,growPlant} from "../src/tree-worker.js";

// Real work, counted out in full: 6 to 8 s on the desktop with nothing wrong. The limit is only there for a hang.
vi.setConfig({ testTimeout: 60000 });

// Look along a face, as when walking round the oak. A shoot still needs breadth
// there, all the way to its tip, or a whole row of twigs becomes one dark line.
function singleFaces(mesh:Shape,wood:number){
  const faces:{foot:Vector3;tip:Vector3;side:Vector3}[]=[];
  leafQuads(mesh,wood,set=>{
    const ids=[...set].sort((i,j)=>mesh.uv[j*2+1]-mesh.uv[i*2+1]);
    const [a,b,c,d]=ids.map(i=>new Vector3().fromArray(mesh.position,i*3));
    faces.push({foot:a.clone().lerp(b,.5),tip:c.lerp(d,.5),side:a.sub(b).normalize()});
  });
  return faces.filter(a=>!faces.some(b=>b!==a && a.foot.distanceToSquared(b.foot)<1e-6 &&
    a.tip.distanceToSquared(b.tip)<1e-6 && Math.abs(a.side.dot(b.side))<.8)).length;
}

// Same atlas, same sun and sky, all walking directions. Exclude the bare trunk.
// Sum the light over the crown including its holes, in the tree's own metres.
function crown(mesh:Shape,wood:number,data:Uint8Array,twigs:Twigs){
  const {normal:n}=mesh,color=mesh.color.slice(),width=Math.sqrt(data.length/8);
  for(let i=0;i<n.length;i+=3){
    const light=.55*(.5+.5*Math.sqrt(.5+.5*n[i+1]))+1.1*Math.max(0,.8*n[i+1]-.6*n[i]);
    for(let k=0;k<3;k++)color[i+k]*=light;
  }
  // Half-size instances, like the oak by the pump. Cards otherwise assume scale one.
  const uv=mesh.uv.slice();
  plainLeaves(uv);
  trueLeaves({...mesh,uv},wood,{...twigs,twig:twigs.twig/.5});
  const p=takePictures({...mesh,uv,color,index:mesh.index.subarray(wood)},{data,width,height:2*width,cut:.4,treeAtlas:true},112,{under:1,fall:1},16);
  let sum=0,count=0;
  const w=Math.round(p.rows[0][2]*p.width)*sides,h=Math.round(p.rows[0][3]*p.height);
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){
    const i=(y*p.width+x)*4;
    if(p.data[i+3]<102)continue;
    sum+=.213*p.data[i]+.715*p.data[i+1]+.072*p.data[i+2];count++;
  }
  return {tone:sum/count,light:sum*p.radius**2};
}

it("keeps the Pump House oaks full and lit in the middle drawing, even seen along a twig",()=>{
  for(const tree of oldPlants.oak){
    const ask={key:tree.name,kind:tree.kind,form:shapeOf(tree),stand:tree.stand};
    const pack=readGrown(packGrown(growPlant(ask)));
    const {shape,woodIndices,middle:m,atlas}=finishPlant(pack,ask);
    expect(m!.index.length/3).toBeLessThanOrEqual(1750);
    expect((m!.index.length-m!.wood)/6).toBeGreaterThan(450);
    expect.soft(singleFaces(m!,m!.wood),tree.name).toBe(0);
    const a=crown(shape,woodIndices,atlas,pack.twigs!),b=crown(m!,m!.wood,atlas,pack.twigs!);
    expect.soft(Math.abs(b.tone/a.tone-1),tree.name).toBeLessThan(.03);
    expect.soft(Math.abs(b.light/a.light-1),tree.name).toBeLessThan(.05);
  }
});
