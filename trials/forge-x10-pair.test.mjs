import assert from "node:assert/strict";
import {test} from "node:test";
import {paired} from "./forge-x10-pair.mjs";

const runs=()=>[15,16,16.5,17].map((gpu,i)=>({
  on:i===1||i===2,gpu,samples:12,cpu:8,draws:150,triangles:21000
}));
test("report drift and the change of direction even if the average looks slower",()=>{
  const {gpu}=paired(runs());
  assert.deepEqual(gpu,{before:16,after:16.25,deltas:[1,-.5],repeatSpread:2,reversed:true});
});
test("reject partial, unpaired, invalid and unmeasured windows",()=>{
  for(const change of [r=>r.pop(),r=>r[0].on=true,r=>r[3].samples=0,r=>r[1].gpu=NaN]){
    const rows=runs();change(rows);
    assert.throws(()=>paired(rows));
  }
});
