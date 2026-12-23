import {it,expect} from "vitest";
import * as T from "three";
import {studio,layout,type Plant} from "../src/voxel/studio.js";
import {Landscape,small} from "../src/landscape.js";
import {Planting,treeCount} from "../src/planting.js";
import {Visibility} from "../src/visibility.js";
import {Wind} from "../src/wind.js";
import {original} from "../src/catalog.js";
import {checked} from "../src/library.js";
import {difference,applyEdit} from "../src/collaboration.js";

it("paints a continuous 64 m forest with one small co-op edit, including the last corners",()=>{
  const before=checked({seed:3,studio:studio()});
  const s=layout({...studio(),marks:[{kind:"forest",points:[[0,0,0]],radius:48000,fringe:12}]});
  const edit=difference(studio(),s);
  expect(JSON.stringify(edit).length).toBeLessThan(250);
  const world=applyEdit(before,edit);
  const plants=new Landscape().compile(world.studio!,[],()=>true);
  const trees=plants.filter(p=>!small(p));
  expect(trees.length).toBeGreaterThan(400);
  expect(plants.length-trees.length).toBeGreaterThan(1500);
  const tiles=new Set(trees.map(p=>Math.floor(p.x/8000)+8*Math.floor(p.z/8000)));
  expect(tiles.size).toBe(64);
  const replay=checked({...before,studio:{...s,plants}});
  expect(replay.studio?.plants?.length).toBe(plants.length);
});

it("prioritizes the facing grove on turns, keeps all trunks solid, and cuts detail for a distant overview",()=>{
  const g=new T.Group(), b=new Planting(g,new Wind());
  const forest:Plant[]=Array.from({length:1024},(_,i)=>({
    kind:i%3?"pine":"oak",x:2000*(i%32)-31000,z:2000*Math.floor(i/32)-31000
  }));
  const grass:Plant[]=Array.from({length:4096},(_,i)=>({
    kind:"grass",x:1000*(i%64)-31500,z:1000*Math.floor(i/64)-31500
  }));
  b.apply(forest.concat(grass),()=>0,original,()=>true);
  const camera=new T.PerspectiveCamera(65,1,.05,200);
  camera.position.y=1.6;
  const visibility=new Visibility();

  for(const sign of [-1,1]){
    camera.lookAt(0,1.6,sign*10);
    camera.updateMatrixWorld();
    b.viewer(0,0,false,1.6,undefined,0,camera);
    g.updateMatrixWorld();
    visibility.begin(g,camera);
    expect(visibility.stats.selected).toBeLessThan(visibility.stats.total*.6);
    let near=0,front=0,trees=0,triangles=0;
    for(const m of b.batches.values()){
      if(!m.visible)continue;
      if(m.name!=="forge-grass"){
        trees+=m.count;
        if(m.userData.detail===2){
          near+=m.count;
          for(let i=0;i<m.count;i++)if(sign*m.instanceMatrix.array[i*16+14]>0)front++;
        }
      }
      m.onBeforeRender();
      triangles+=m.count*m.geometry.index!.count/3;
      m.onAfterRender();
    }
    visibility.end(g);
    expect(trees).toBe(forest.length);
    expect(near).toBeGreaterThan(15);
    expect(near).toBeLessThanOrEqual(treeCount);
    expect(front).toBeGreaterThan(near*.7);
    expect(triangles).toBeLessThan(85000);
    expect(b.clear(1,0,-sign*29,1.6)).toBe(false);

  }
  b.viewer(0,0,true,150);
  const submitted=[...b.batches.values()].filter(m=>m.visible);
  const far=submitted.reduce((n,m)=>n+m.count*m.geometry.index!.count/3,0);
  expect(submitted.reduce((n,m)=>n+m.count,0)).toBe(1024);
  expect(far).toBeLessThan(49000);

});
