import * as T from "three";
import { it,expect } from "vitest";
import { forestIndex } from "../src/hierarchy.js";

it("matches exhaustive two-eye selection through turns, including cell borders and landmarks",()=>{
  const items=Array.from({length:2000},(_,id)=>({
    id,model:"oak",material:"leaf",landmark:id%41===0,
    bounds:new T.Sphere(new T.Vector3(id%50*6-150,4,Math.floor(id/50)*8-160),5)
  }));
  const select=forestIndex(items);
  for (const heading of [0,1,2,3,4,5]) {
    const cameras=[-.032,.032].map(x=>{
      const c=new T.PerspectiveCamera(85,1,.05,300);
      c.position.set(x,1.7,0);
      c.rotation.y=heading;
      c.updateMatrixWorld();
      return c;
    });
    const view=new T.FrustumArray().setFromArrayCamera(new T.ArrayCamera(cameras));
    const result=select(view,new T.Sphere(new T.Vector3(0,1.7,0),.032));
    const ids=items.filter(i=>view.intersectsSphere(i.bounds)).map(i=>i.id);
    expect([...result.groups.values()].flat().sort((a,b)=>a-b)).toEqual(ids);
    expect(result.itemTests).toBeLessThan(items.length/2);
    for(const id of ids.filter(i=>items[i].landmark))
      expect(result.groups.get(JSON.stringify(["oak","leaf",0]))).toContain(id);
  }
});
