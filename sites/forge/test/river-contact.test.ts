import { expect, it } from "vitest";
import * as T from "three";
import { Crags } from "../src/crags.js";
import { Landscape } from "../src/landscape.js";
import { Ribbons } from "../src/ribbons.js";
import type { Mark } from "../src/voxel/studio.js";

it("settles shallow ribbons on the edited shelf and keeps a waterfall between supported lips",()=>{
  const group=new T.Group(), ribbons=new Ribbons(group,{value:0},new T.Vector4(),new T.Vector4());
  const mark:Mark={kind:"river",radius:400,points:[[0,0,7100],[0,3000,7100]],falls:{layer:true}};
  const before=structuredClone(mark);
  ribbons.rebuild([mark],undefined,()=>3500);
  expect(ribbons.paths.get(mark)!.every(p=>p.y===3.5)).toBe(true);
  ribbons.rebuild([mark],undefined,()=>NaN);
  expect(group.children[0].visible).toBe(false);
  expect(mark).toEqual(before);
  const cliff:Mark={...mark,points:[[0,0,7100],[0,700,3000]]};
  ribbons.rebuild([cliff],undefined,(_,z)=>z<120?7000:z>600?3000:NaN);
  const rows=ribbons.paths.get(cliff)!;
  expect(rows[0].y).toBe(7);
  expect(rows.at(-1)!.y).toBe(3);
  expect(rows.filter(p=>p.y>4&&p.y<6).length).toBeGreaterThan(2);
  expect(rows.every((p,i)=>!i||rows[i-1].y>=p.y)).toBe(true);
});

it("scatters editable shingle, reserves overrides across dense crossings and bounds geometry",()=>{
  const group=new T.Group(), crags=new Crags(group), plan=new Landscape();
  const mark:Mark={kind:"river",radius:1600,points:[[-7000,0,4000],[7000,0,4000]],falls:{rocks:100,seed:19}};
  const bed=()=>4000;
  crags.rebuild([mark],plan,bed);
  const toe=Array.from({length:60},(_,i)=>crags.find(0,255-i)).find(Boolean)!;
  expect(toe).toBeDefined();
  const edit={id:toe.stone.id,x:10500,z:2400,scale:170};
  const moved={...mark,falls:{...mark.falls,edits:[edit]}};
  const marks=[...Array(15).fill(mark),moved];
  crags.rebuild(marks,plan,bed);
  const piece=crags.find(15,edit.id)!;
  expect(piece.stone).toEqual({...edit,mark:15});
  const mesh=group.children[0] as T.Mesh<T.BufferGeometry>;
  expect(mesh.geometry.index!.count/3).toBeLessThanOrEqual(9792);
  expect(group.children).toHaveLength(1);
  const y=piece.box.max.y;
  crags.rebuild(marks,plan,(x,z)=>x===edit.x&&z===edit.z?4000:3000);
  expect(crags.find(15,edit.id)!.box.max.y).toBeLessThan(y);
  crags.rebuild(marks,plan,bed);
  expect(crags.find(15,edit.id)!.box.max.y).toBe(y);
});
