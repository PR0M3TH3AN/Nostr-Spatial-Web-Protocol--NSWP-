import {expect, it} from "vitest";
import * as T from "three";
import {bake, read, roomOffset, plantOffset, type Horizon} from "../src/horizon.js";
import {HorizonRender} from "../src/horizon-render.js";
import {Visibility, ViewInstances} from "../src/visibility.js";
import {trackedTerrainBytes} from "../src/stream-pressure.js";
import {stressWorld640} from "../src/stress640.js";
import {partition, type Row} from "../src/spatial-pages.js";
import type {Pin} from "../src/release-codec.js";

it("retains a bounded regional skyline linked to original rooms, planted trees and painted forests",()=>{
  const r=stressWorld640(), {scene:{base}}=partition(r);
  const copy=JSON.stringify(r);
  const h=read(bake(r,base));
  expect(JSON.stringify(h).length).toBeLessThanOrEqual(32768);
  expect(bake(r,base)).toEqual(h);
  expect(JSON.stringify(r)).toBe(copy);
  const rooms=h.entries.filter(e=>e[0]===2);
  expect(rooms.length).toBeGreaterThan(10);
  expect(h.entries.length-rooms.length).toBeLessThanOrEqual(800);
  expect(h.entries.some(e=>e[1]<plantOffset)).toBe(true);
  expect(h.entries.some(e=>e[1]>=plantOffset&&e[1]<roomOffset)).toBe(true);
  for(const [kind,id] of h.entries){
    if(kind===2)expect(r.studio!.blocks[id-roomOffset].type).toBe("room");
    else if(id>=plantOffset)expect(r.studio!.plants![id-plantOffset].kind).toBe(kind?"oak":"pine");
    else expect(r.studio!.marks![id].kind).toBe("forest");
  }
});

it("rejects oversized, malformed or out-of-range horizon entries",()=>{
  const tree=[0,0,0,0,0,100];
  for(const entry of [[...tree,1],tree.slice(2), [0,0,0,0,0,NaN], [1,-1,0,0,0,130],
      [0,0,3201,0,0,80], [2,roomOffset,0,0,0,40,40,40,0,0x1000000], null]){
    expect(()=>read({version:1,entries:[entry]})).toThrow();
  }
  expect(()=>read({version:1,entries:Array(801).fill(tree)})).toThrow();
  expect(()=>read({version:2,entries:[tree]})).toThrow();
});

it("swaps exact silhouettes by page row without affecting edits or gameplay, releasing caches on exit",()=>{
  const group=new T.Group(), render=new HorizonRender(group);
  const horizon:Horizon={version:1,entries:[[0,0,0,0,-1000,100],[1,plantOffset,0,0,-500,120],
    [2,roomOffset,0,0,-800,30,40,50,45,0xb18a60]]};
  const pages=new Map<Pin,Row[]>();
  render.sync({horizon,activePages:pages});
  expect(render.stats).toMatchObject({trees:2,rooms:1});
  expect(group.children.length).toBe(3);
  expect(group.children.every(m=>!m.castShadow)).toBe(true);
  expect(trackedTerrainBytes({bytes:500,horizon:render.stats})).toBe(500+render.stats.bytes);
  const vis=new Visibility(),camera=new T.PerspectiveCamera(75,1,.1,500);
  group.updateMatrixWorld();
  camera.updateMatrixWorld();
  const m=group.getObjectByName("forge-horizon-1") as ViewInstances;
  const version=m.instanceMatrix.version;
  render.sync({horizon,activePages:pages});
  expect(m.instanceMatrix.version).toBe(version);
  vis.begin(group,camera,68);
  expect(vis.stats).toEqual({total:3,selected:1});
  vis.end(group);
  vis.begin(group,camera);
  expect(vis.stats).toEqual({total:3,selected:3});
  vis.end(group);
  camera.position.z=-45;
  camera.updateMatrixWorld();
  vis.begin(group,camera);
  expect(vis.stats).toEqual({total:3,selected:2});
  vis.end(group);
  const exact=new Map<Pin,Row[]>([[{} as Pin,[["plants",0,{kind:"oak",x:0,z:-50000}],
    ["marks",0,{kind:"forest",radius:1000,points:[[0,-100000,0]]}]]]]);
  render.sync({horizon,activePages:exact});
  expect(render.stats).toMatchObject({trees:0,rooms:1});
  expect(m.visible).toBe(false);
  render.sync({horizon,activePages:pages});
  expect(render.stats).toMatchObject({trees:2,rooms:1});
  expect(m.visible).toBe(true);
  let disposed=false;
  m.addEventListener("dispose",()=>disposed=true);
  render.sync();
  expect(disposed).toBe(true);
  expect(group.children).toHaveLength(0);
  expect(render.stats).toEqual({trees:0,rooms:0,bytes:0});
});
