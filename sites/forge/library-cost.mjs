// node --import tsx sites/forge/library-cost.mjs
// One copy of each, standing on a flat floor. Count typed arrays once by
// backing buffer on the CPU and once per uploaded resource for a near view.
import {Group,Vector3} from "three";
import {shelf} from "./src/store-shelf.ts";
import {PlacedModels} from "./src/studio-instances.ts";
import {modelTriangles} from "./src/studio-assets.ts";

const cards=shelf();
for(const n of [8,16,32]){
  const assets=cards.slice(0,n).map(({hash,load},i)=>({hash,model:load(),
    poses:[{x:i%8*4000,y:0,z:Math.floor(i/8)*4000,yaw:0,scale:100}]}));
  const parent=new Group(),world=new PlacedModels(parent);
  world.apply(assets,()=>0);
  const unique=new Set();
  function bytes(mesh,seen){
    let count=0;
    const add=(key,n)=>{if(!seen.has(key)){count+=n;seen.add(key);}};
    const g=mesh.geometry;
    for(const a of [g.index,...Object.values(g.attributes),mesh.instanceMatrix,mesh.instanceColor]){
      if(a)add(a.array.buffer,a.array.buffer.byteLength);
    }
    for(const t of Object.values(mesh.material)){
      if(!t?.isTexture||!t.image?.data)continue;
      const resident=seen===unique;
      add(resident?t.image.data.buffer:t,Math.ceil(t.image.data.byteLength*(resident||!t.generateMipmaps?1:4/3)));
    }
    return count;
  }
  const gpu=new Set();
  const near=parent.children.filter(m=>m.visible&&m.count);
  let cpu=0;
  for(const b of world.groups.values()){
    for(const m of [...b.parts.meshes,...b.levels.flat()])cpu+=bytes(m,unique);
    for(const g of [...b.parts.shapes.values(),...b.parts.edited.values()])cpu+=bytes({geometry:g,material:{}},unique);
  }
  for(const m of near)cpu+=bytes(m,unique);
  const nearBytes=near.reduce((s,m)=>s+bytes(m,gpu),0);
  const draws=near.length;
  const triangles=assets.reduce((sum,a)=>sum+modelTriangles(a.model),0);
  world.viewer(new Vector3(500,500,500));
  const far=parent.children.filter(m=>m.visible&&m.count).length;
  console.log({n,draws,triangles,cpu,nearBytes,json:Buffer.byteLength(JSON.stringify(assets)),miniature:far});
  world.apply([],()=>0);
}
