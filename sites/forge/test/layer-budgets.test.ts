import {expect,it} from "vitest";
import {budgetPages,layerBudget,layerReach,streamOrder,type StreamLayer} from "../src/stream-layers.js";
function page(layer:StreamLayer, d:number, decoded=24576, fixed=false){
  return {region:{layer},d,decoded,fixed};
}
it("reserves support, dependencies and nearby or retained pages under pressure",()=>{
  const required=[page("terrain",72000),page("water",71000),page("architecture",66000),
    page("materials",65000,200000),page("roads",63000),page("lights",48000),page("lights",74000,64000,true)];
  const extra=page("lights",51000);
  expect(budgetPages([extra,...required],80000,p=>p.d,p=>p.fixed)).toEqual(required);
  expect(streamOrder("water")).toBeLessThan(streamOrder("groundcover"));
  expect(layerReach(60000,"decals")).toBe(48000);
});
it("selects nearest eligible pages within each separate budget without reordering playback",()=>{
  const near=page("lights",49000),far=page("lights",54000);
  const fx=page("particles",60000,layerBudget("particles",80000));
  const trees=page("vegetation",61000,layerBudget("vegetation",80000));
  expect(budgetPages([far,trees,fx,near],80000,p=>p.d,()=>false)).toEqual([trees,fx,near]);
});
