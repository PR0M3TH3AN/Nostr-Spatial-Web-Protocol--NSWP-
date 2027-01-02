import * as T from "three";
import { expect,it,vi } from "vitest";
import { muzzleFire,practiceHit } from "../src/practice-rifle.js";
import { Particles } from "../src/particles.js";
import type { Forge } from "../src/forge.js";

it("uses the existing flame particles at the muzzle, with a brief smoke tail and no extra mesh",()=>{
  const batch=new Particles(),at=new T.Vector3(3,1.3,4),aim=new T.Vector3(0,0,-1);
  const add=vi.spyOn(batch,"add");
  muzzleFire({batch} as Forge["fx"],at,aim,33);
  expect(add.mock.calls.map(([layer,,,count])=>[layer.look,count])).toEqual([["Flame",5],["Flame",5],["Soft",2]]);
  expect(batch.live).toBe(12);
  batch.tick(.016,0,0);
  const centres=batch.mesh.geometry.getAttribute("centerFX");
  expect(centres.getZ(0)).toBeLessThan(at.z);
  for(let i=0;i<10;i++)batch.tick(.016,0,0);
  expect(batch.live).toBe(2);
  for(let i=0;i<32;i++)batch.tick(.016,0,0);
  expect(batch.live).toBe(0);
  batch.dispose();
});

it("stops at the nearest visible fixture and cannot shoot through a wall by putting the controller past it",()=>{
  const group=new T.Group(),glass=new T.Mesh(new T.PlaneGeometry()),gate=new T.Mesh(new T.BoxGeometry());
  group.position.y=-5;
  glass.position.set(2,7,-1);
  gate.position.set(2,7,-4);
  group.add(gate,glass);
  group.updateMatrixWorld();
  const impact=vi.fn(),hit=vi.fn(),obstructed=vi.fn(()=>false);
  const f={group,impact,fx:{fixtures:new Map([[0,gate],[1,glass]]),list:[{kind:"Gate"},{kind:"Glass"}],hit},
    localEye:new T.Vector3(2,7,1),blockout:{captureObjects:()=>[],obstructed}} as unknown as Forge;
  const ray=new T.Raycaster(new T.Vector3(2,2,0),new T.Vector3(0,0,-1));
  expect(practiceHit(f,ray)).toBe("Glass");
  expect(impact).toHaveBeenCalledWith(glass,new T.Vector3(2,2,-1),new T.Vector3(2,7,0));
  glass.visible=false;
  expect(practiceHit(f,ray)).toBe("Gate");
  expect(hit).toHaveBeenCalledOnce();
  obstructed.mockReturnValue(true);
  expect(practiceHit(f,ray)).toBeUndefined();
  expect(impact).toHaveBeenCalledTimes(2);
});
