import { expect,it,vi } from "vitest";
import { Group, MeshLambertMaterial } from "three";
import { original } from "../src/catalog.js";
import { pictureLimit } from "../src/plant-cards.js";
import { turnsAt } from "../src/plant-card.js";
import { Planting } from "../src/planting.js";
import { prepareRoots,rootStride } from "../src/prepared-roots.js";
import { TreeBatches } from "../src/tree-batches.js";
import { buildPlant,type Request,type Result } from "../src/tree-worker.js";
import { Wind } from "../src/wind.js";
import type { Plant } from "../src/voxel/studio.js";

it("pins, turns and scales individuals without another mesh, picture or worker job",()=>{
  const form={model:3,seed:63};
  const paint={...original,garden:{treeA:form}};
  const plants:Plant[]=Array.from({length:600},(_,i)=>({kind:"treeA",x:i%30*2000,z:Math.floor(i/30)*2000}));
  plants[0].form={...form,yaw:90,fixed:1};
  plants[0].scale=120;
  const {rows,designs}=prepareRoots(plants,undefined,()=>true,paint);
  expect(designs).toHaveLength(1);
  expect(designs[0].form).toEqual(form);
  expect(rows[5]).toBeCloseTo(0);
  expect(rows[6]).toBeCloseTo(1.2);
  expect(rows[rootStride+7]).not.toEqual(1);
  const p=new Planting(new Group(),new Wind());
  p.apply(plants,undefined,paint,()=>true);
  const {key}=designs[0];
  p.generated.add(key,buildPlant({kind:"treeA",key,form}));
  p.viewer(0,0,false);
  const batch=p.batches.get(key+"@shape")!;
  expect(batch.instanceMatrix.count).toBeLessThanOrEqual(64);
  expect(batch.count).toBeGreaterThan(0);
  expect(batch.geometry.getAttribute("position").array).toBe(p.generated.ready.get(key)!.solid.getAttribute("position").array);
  plants[0].form={...form,yaw:180};
  p.apply(plants,undefined,paint,()=>true);
  expect(p.batches.get(key+"@shape")).toBe(batch);
  expect(p.generated.beginView()).toBe(false);
  expect(p.generated.taking).toBe(false);
},20000);

it("queues the nearest visible design, retargets between jobs, and ignores stale worker events",()=>{
  const sent:Request[]=[];
  const workers:Fake[]=[];
  class Fake {
    constructor(){workers.push(this);}
    postMessage(ask:Request){sent.push(ask);}
    terminate(){}
    onerror!:()=>void;
    onmessage!:(e:{data:{key:string;result:Result}})=>void;
  }
  const result=buildPlant({key:"sample",kind:"plantA",form:{model:121}});
  vi.stubGlobal("Worker",Fake);
  vi.stubGlobal("document",{baseURI:"https://example.test/"});
  vi.stubGlobal("__treeVersion","test");
  try{
    const batches=new TreeBatches(new MeshLambertMaterial());
    const asks=Array.from({length:pictureLimit.full+2},(_,i)=>({key:String(i),kind:"plantA" as const}));
    batches.plan(asks);
    batches.beginView();
    // Design zero lives in an inactive cover cell.
    for(let i=1;i<asks.length;i++)batches.consider(String(i),asks.length-i);
    batches.dispatch();
    expect(sent[0].key).toBe(String(asks.length-1));
    batches.beginView();
    for(let i=1;i<asks.length;i++)batches.consider(String(i),i);
    for(let i=0;i<asks.length-1;i++){
      expect(sent[i].compact).toBe(i>=pictureLimit.full);
      if(i)expect(sent[i].key).toBe(String(i));
      workers[0].onmessage({data:{key:sent[i].key,result}});
    }
    expect(batches.taking).toBe(false);
    expect(sent).toHaveLength(asks.length-1);
    batches.plan([]);
    expect(batches.arrived.size).toBe(0);
    batches.plan(asks);
    batches.consider("0",1);
    batches.dispatch();
    workers[0].onerror();
    workers[0].onmessage({data:{key:"0",result}});
    expect(batches.taking).toBe(true);
    expect(batches.ready.size).toBe(0);
    workers[1].onmessage({data:{key:"0",result}});
    expect(batches.ready.size).toBe(1);
    expect(batches.taking).toBe(false);
    batches.beginView();
    batches.consider("1",1);
    batches.dispatch();
    workers[1].onerror();
    expect(workers).toHaveLength(3);
    expect(sent.at(-1)?.key).toBe("1");
    workers[2].onmessage({data:{key:"1",result}});
    expect(batches.ready.has("1")).toBe(true);
    expect(batches.previews.has("1")).toBe(false);
  }finally{vi.unstubAllGlobals();}
},20000);

it("keeps coverage from every side of compact bamboo and tree pictures",()=>{
  for(const [kind,model] of [["plantA",432],["treeA",3]] as const){
    const {card}=buildPlant({key:"compact",kind,form:{model,seed:41,hue:27,height:90},compact:true});
    expect(card.tile).toBe(kind==="treeA"?80:48);
    for(const [row,box] of card.rows.entries()){
      const [x,y,w,h]=box.map((v,i)=>Math.round(v*(i%2?card.height:card.width)));
      for(let side=0;side<turnsAt(row);side++){
        let coverage=0;
        for(let j=0;j<h;j++)for(let i=0;i<w;i++)
          if(card.data[4*((y+j)*card.width+x+side*w+i)+3]>102)coverage++;
        expect(coverage).toBeGreaterThan(0);
      }
    }
  }
},20000);

it("waits for the actual design and reuses only its own card during a reload",()=>{
  const p=new Planting(new Group(),new Wind());
  const designs:Plant[]=[{kind:"treeA",x:0,z:0,form:{model:37,seed:735}}];
  const {key,form}=prepareRoots(designs,undefined,()=>true,original).designs[0];
  const apply=(plants:Plant[])=>p.apply(plants,undefined,original,()=>true);
  apply(designs);
  p.viewer(0,3,false);
  expect(p.batches.size).toBe(0);
  expect(p.clear(0,0,0,1.6)).toBe(false);
  const sample=buildPlant({key,kind:"treeA",form});
  p.generated.add(key,sample);
  p.viewer(0,3,false);
  expect(p.batches.get(key+"@shape")?.count).toBe(1);
  apply([]);
  apply([{...designs[0],form:{...form,seed:736}}]);
  expect(p.batches.size).toBe(0);
  apply(designs);
  const preview=p.batches.get(key+"@card")!;
  expect(preview.userData.treeLoading).toBe(true);
  expect(preview.geometry.drawRange).toEqual({start:0,count:6});
  expect(p.generated.previews.get(key)?.card).toBe(sample.card);
  p.generated.add(key,sample);
  p.viewer(0,3,false);
  expect(p.generated.previews.size).toBe(0);
  expect(p.batches.has(key+"@card")).toBe(false);
  expect(p.batches.get(key+"@shape")?.count).toBe(1);
},20000);
