import {expect,it} from "vitest";
import {Vector3} from "three";
import {canopy} from "../src/canopy.js";
import {template} from "../src/planting.js";

it("keeps distant foliage in one indexed opaque wind mesh below 48 triangles",()=>{
  for(const kind of ["pine","oak"] as const)
    for(const density of [2,4,6])
      for(const form of [{density},{density,style:3},{density,style:2,forks:10,crown:0}]){
        const g=canopy(kind,form),n=g.attributes.position.count;
        expect(g.index!.count/3).toBeLessThanOrEqual(48);
        expect(g.index!.array.every(i=>i<n)).toBe(true);
        expect(g.groups).toHaveLength(0);
        expect(g.attributes.uv).toBeUndefined();
        for(const attr of ["position","color","normal","forgeFlex"]){
          expect(g.attributes[attr].count).toBe(n);
          expect(g.attributes[attr].array.every(Number.isFinite)).toBe(true);
        }
        const flex=g.attributes.forgeFlex;
        expect(flex.itemSize).toBe(2);
        expect(flex.getX(0)).toBe(0);
        expect(Math.max(...flex.array)).toBeGreaterThan(0);
        g.dispose();
      }
});

it("gives a far low-poly oak lumps of leaves, within 96 triangles",()=>{
  for(const forks of [4,7,10])for(const miniature of [false,true]){
    const g=canopy("oak",{style:1,forks},miniature);
    expect(g.index!.count/3).toBeLessThanOrEqual(miniature?56:96);
    expect(g.index!.count/3).toBeGreaterThanOrEqual(40);
    g.dispose();
  }
});

it("fits the four batched oak variants and matches the trunk and crown sway of existing far trees",()=>{
  for(const seed of [359,582,805,28]){
    for(const style of [1,2,3]){
      const form={style,seed};
      const g=canopy("oak",form),reference=template("oak",form,0);
      g.computeBoundingBox();
      reference.computeBoundingBox();
      const box=g.boundingBox!, source=reference.boundingBox!;
      expect(box.min.y).toBeCloseTo(source.min.y,4);
      expect(box.max.y).toBeCloseTo(source.max.y,4);
      const ratio=box.getSize(new Vector3()).divide(source.getSize(new Vector3()));
      for(const span of [ratio.x,ratio.z])expect(Math.abs(span-1)).toBeLessThan(.12);
      const f=g.attributes.forgeFlex;
      expect(f.getX(f.count-1)).toBeCloseTo(Math.max(...reference.attributes.forgeFlex.array),4);
      // A low-poly oak keeps its lumps, so it saves a little less.
      expect(g.index!.count).toBeLessThan(reference.index!.count/(style===1?2.6:4));
      g.dispose();reference.dispose();
    }
  }
});

it("preserves a leafless fork silhouette, reproducible seeds and the artist's growth controls",()=>{
  const form={style:3,seed:35,crown:0};
  const bare=canopy("oak",form);
  expect(bare.attributes.color.array).toEqual(canopy("oak",{...form,hue:155}).attributes.color.array);
  expect(bare.attributes.position.array).not.toEqual(canopy("oak",{...form,seed:36}).attributes.position.array);
  expect(bare.index!.count).toBeLessThan(canopy("oak",{...form,crown:100}).index!.count);
  for(const kind of ["pine","oak"] as const){
    const source=canopy(kind,{style:3,seed:63});
    const edited=canopy(kind,{style:3,seed:63,height:140,spread:75,lean:20,hue:-45});
    expect(edited.attributes.color.array).not.toEqual(source.attributes.color.array);
    const p=source.attributes.position,q=edited.attributes.position;
    for(let i=0;i<p.count;i++){
      expect(q.getY(i)).toBeCloseTo(1.4*p.getY(i),5);
      expect(q.getX(i)).toBeCloseTo(.75*p.getX(i)+.2*Math.max(0,q.getY(i)),5);
      expect(q.getZ(i)).toBeCloseTo(.75*p.getZ(i),5);
    }
  }
});
