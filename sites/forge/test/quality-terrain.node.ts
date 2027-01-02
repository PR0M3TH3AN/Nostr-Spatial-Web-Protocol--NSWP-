// node --import tsx --test --test-concurrency=1 sites/forge/test/quality-terrain.node.ts
import assert from "node:assert/strict";
import {test} from "node:test";
import * as T from "three";
import { checkedCut,cutStats,gridCut } from "../src/voxel/terrain-cuts.js";
import { terrainLevels } from "../src/voxel/distant.js";
import { hillGrid,nextFocus,terrainPlan } from "../src/voxel/residency.js";
import { normalize } from "../src/voxel/recipe.js";
import { terrainDetail } from "../src/detail.js";
import { middlePlant,middleTarget } from "../src/tree-middle.js";
import { modelRange,nearVanBody,roundError } from "../src/model-detail.js";
import { distantStack } from "../src/terrain-distance.js";

function grid(heightMm=3000){
  const recipe=normalize({seed:7,terrain:{heightMm,baseMm:0}});
  const m=hillGrid(recipe,{x:0,z:0,span:32,edges:[1,1,1,1]});
  const paint=new Uint8Array(m.wear.length*8);
  for(let i=0;i<m.wear.length;i++)paint.set(m.relief!.subarray(2*i,2*i+2),8*i+6);
  return {m,paint};
}

test("a failed XZ cut pins only one ring on its sole retry",()=>{
  const {m}=grid(0),locks=new Uint8Array(m.wear.length),stats=cutStats();
  locks[0]=1;
  const bad=m.indices.slice(),center=33*16+16;
  bad[center*6-16*6]=center;
  bad[center*6-16*6+1]=center;
  const cut=checkedCut(m,locks,32,.03,m.indices.length,stats,pinned=>{
    if(stats.attempts===1)return {next:bad,error:.01};
    assert.equal(pinned[0],1);
    for(const v of [center,center+1,center-1,center+33,center-33])assert.equal(pinned[v],1);
    assert.equal(pinned[center-3],0);
    return {next:m.indices,error:.02};
  });
  assert.equal(stats.attempts,2);
  assert.equal(stats.retries,1);
  assert.equal(stats.recovered,1);
  assert.equal(cut?.next,m.indices);
  assert.equal(locks.reduce((s,x)=>s+x,0),1);
  const failed=cutStats();
  assert.equal(checkedCut(m,locks,32,.03,m.indices.length,failed,()=>({next:bad,error:.01})),undefined);
  assert.equal(failed.attempts,2);
  for(const error of [NaN,-1,.04])assert.equal(checkedCut(m,locks,32,.03,m.indices.length,cutStats(),()=>({next:m.indices,error})),undefined);
});

test("real meshopt trial cuts preserve prefixes, locks, area and per-tier limits",async()=>{
  const {m,paint}=grid(),full=m.indices.length;
  paint[400*8+6]=255;
  for(const trial of [1,2]){
    const levels=await terrainLevels(m,paint,32,true,true,true,true,trial);
    assert.equal(levels.landTrial,trial);
    assert.deepEqual(levels.indices.slice(0,full),m.indices);
    assert.ok(levels.cuts!.attempts<=8);
    assert.ok(levels.cuts!.midTriangles+levels.cuts!.farTriangles>0);
    assert.ok(levels.errors![0]<=(trial===1?.03:.05));
    assert.ok(levels.errors![1]<=(trial===1?.1:.15));
    const {indices,horizon}=levels,p=m.positions;
    for(const cut of [indices.slice(full,horizon),indices.slice(horizon??indices.length)]){
      if(!cut.length)continue;
      const used=new Set(cut);
      assert.ok(used.has(400));
      for(let i=0;i<33;i++)for(const v of [i,32*33+i,33*i,33*i+32])assert.ok(used.has(v));
      let area=0;
      for(let i=0;i<cut.length;i+=3){
        const a=cut[i]*3,b=cut[i+1]*3,c=cut[i+2]*3;
        const twice=(p[b+2]-p[a+2])*(p[c]-p[a])-(p[b]-p[a])*(p[c+2]-p[a+2]);
        assert.ok(twice>0);
        area+=twice;
      }
      assert.equal(area,2048);
    }
  }
  paint[51*8+5]=255;
  assert.deepEqual(await terrainLevels(m,paint,32,true,true,true,true,1),await terrainLevels(m,paint,32));
});

test("angular limits, XR exit and paint force the full prefix even at rest",()=>{
  const g=new T.BufferGeometry().setIndex(Array.from({length:24},(_,i)=>i));
  g.boundingBox=new T.Box3(new T.Vector3(),new T.Vector3(32,6,32));
  g.userData={fullCount:15,speedTerrain:true,landTrial:1,horizon:21,errors:[.03,.10]};
  const at=(distance:number,play=true)=>{
    terrainDetail(g,new T.Vector3(-distance,0,0),2,play);
    return g.drawRange.start;
  };
  assert.deepEqual([at(12),at(20),at(48),at(60),at(52),at(49),at(14),at(65,false)],[0,15,15,21,21,15,0,0]);
  g.userData.horizon=15;
  assert.equal(at(20),0);
  assert.equal(at(80),15);
  g.userData.exactPaint=true;
  assert.equal(at(80),0);
});

test("distant masks keep live near and painted rules on both trials",()=>{
  for(const trial of [1,2]){
    const source=distantStack("live();",trial);
    assert.ok(source.includes(trial===1?"smoothstep(32.,48.":"smoothstep(22.,34."));
    assert.ok(source.includes("forgeDistant&&!coatOn&&closeUp==0."));
    assert.ok(source.includes("1.-smoothstep(0.,.004,landW)"));
    assert.ok(source.includes("textureLod(forgeBakeIndex"));
    assert.ok(source.includes("live();"));
  }
});

test("whole plant geometry stays intact across middle targets",()=>{
  const count=600,position=new Float32Array(count*9);
  for(let i=0;i<count;i++)position.set([0,i,0,1,i,0,1,i+1,0],i*9);
  const shape={position,index:Uint16Array.from({length:count*3},(_,i)=>i),normal:position.slice(),uv:new Float32Array(count*6),color:position.slice()};
  const before=position.slice();
  for(const trial of [0,1,2]){
    const m=middlePlant(shape,shape.uv,0,true,trial);
    assert.equal(m!.index.length/3,[480,360,260][trial]);
    assert.equal(middleTarget(false,trial),[1750,1300,950][trial]);
    assert.deepEqual(position,before);
  }
});

test("van hysteresis and prop bounds retain large and uncertain silhouettes",()=>{
  for(const [trial,start] of [6,4,3].entries()){
    assert.equal(nearVanBody(start,false,trial),false);
    assert.equal(nearVanBody(start,true,trial),true);
    assert.equal(nearVanBody(start+1,true,trial),false);
  }
  const small={shape:"Cylinder",width:20,height:200,depth:20} as const;
  const error=roundError([small as never],false);
  assert.equal(modelRange(.5,error,false,1),5);
  assert.equal(modelRange(.5,error,true,2),11);
  assert.equal(modelRange(.5,Infinity,false,2),6);
  assert.equal(modelRange(1,error,false,2),12);
});

import {existsSync,readFileSync} from "node:fs";
import {surfaceWeights} from "../src/voxel/surface.js";
const tour=new URL("../../../.shots/forge-x10-try/x10/tour-guard.json",import.meta.url);
test("audit mountain patches keep independently valid cuts when the staged fixture is available",{skip:!existsSync(tour)},async t=>{
  const recipe=JSON.parse(readFileSync(tour,"utf8"));
  const tiles=terrainPlan(recipe,[nextFocus(12,50)]);
  for(const [x,z] of [[8,24],[16,16],[-16,8],[-32,0],[-32,-32],[-64,-96]]){
    const tile=tiles.find(p=>p.x===x&&p.z===z)!;
    const m=hillGrid(recipe,tile);
    const paint=surfaceWeights(recipe.studio?.marks,{cx:x/tile.span,cy:0,cz:z/tile.span},m.positions,m.normals,tile.span,tile.surface);
    for(let i=0;i<m.wear.length;i++)paint.set(m.relief!.subarray(2*i,2*i+2),8*i+6);
    const base=await terrainLevels(m,paint,tile.span);
    const boundary=base.horizon??base.indices.length;
    const folds=(ix:Uint16Array|Uint32Array,start:number,end:number)=>{
      let n=0;
      for(let i=start;i<end;i+=3){
        const a=ix[i]*3,b=ix[i+1]*3,c=ix[i+2]*3,p=m.positions;
        if((p[b+2]-p[a+2])*(p[c]-p[a])<=(p[b]-p[a])*(p[c+2]-p[a+2]))n++;
      }
      return n;
    };
    const midFolds=folds(base.indices,m.indices.length,boundary),farFolds=folds(base.indices,boundary,base.indices.length);
    t.diagnostic("Reference x,z,mid,far,midFolds,farFolds "+[x,z,(boundary-m.indices.length)/3,(base.indices.length-boundary)/3,midFolds,farFolds].join(" "));
    for(const trial of [1,2]){
      const levels=await terrainLevels(m,paint,tile.span,true,true,true,true,trial);
      assert.deepEqual(levels.indices.slice(0,m.indices.length),m.indices);
      assert.equal(folds(levels.indices,m.indices.length,levels.indices.length),0);
      const c=levels.cuts!;
      assert.ok(c.attempts<=8 && c.retries<=2);
      if(!midFolds && boundary>m.indices.length)assert.ok(c.midTriangles>0 && c.midTriangles<=(boundary-m.indices.length)/3);
      if(!farFolds && base.indices.length>boundary)assert.ok((c.farTriangles||c.midTriangles||Infinity)<=(base.indices.length-boundary)/3);
      t.diagnostic([x,z,trial,c.midTriangles,c.farTriangles,c.retries,c.recovered,c.referenceCuts,c.gridFallbacks,c.folds,c.invalid,c.ineffective].join(" "));
    }
  }
});

test("constrained grid fallback preserves the perimeter, height limits and locked peaks",()=>{
  const {m}=grid(0),locks=new Uint8Array(m.wear.length);
  const peak=33*16+16;
  m.positions[3*peak+1]=1;
  locks[34]=1;
  const cut=gridCut(m,locks,.03)!;
  assert.ok(cut.next.length<m.indices.length);
  assert.ok(cut.next.includes(peak) && cut.next.includes(34));
  assert.equal(cut.error,0);
  assert.equal(checkedCut(m,locks,32,.03,m.indices.length,cutStats(),()=>cut,false),cut);
});
