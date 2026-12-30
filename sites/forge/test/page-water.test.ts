import {expect,it,vi} from "vitest";
import * as T from "three";
import {BankCamera,reachesWater} from "../src/mirror-capture.js";
import {MirrorGround} from "../src/mirror-ground.js";

it("shares the water projection scale between candidate meshes for one eye only",()=>{
  const bank=new BankCamera(),model=new T.Group(),camera=new T.PerspectiveCamera(110,1,.05,60);
  const reach=[{x:8,z:-2,radius:1},{x:0,z:-2,radius:1}];
  const site={x:0,y:.09,z:-2,radius:12,surface:{x:0,z:-2,radius:12,river:false,id:1,reach}};
  const shape=new T.BoxGeometry(.1,.1,.1),material=new T.MeshBasicMaterial();
  shape.computeBoundingSphere();
  const objects=Array.from({length:15},(_,i)=>{
    const o=new T.Mesh(shape,material);
    o.position.set((i-7)*.45,1,-4);
    return o;
  });
  // Run the normal plane setup and culling. Omit lighting and GL.
  const groups:number[][]=[];
  const render=vi.spyOn(bank as any,"draw").mockImplementation(()=>{
    const seen:number[]=[];
    groups.push(seen);
    for(const [i,o] of objects.entries()){
      bank["include"](o,"solid",model);
      if(bank["scene"].children.length)seen.push(i);
      bank["scene"].children.length=0;
    }
  });
  const target=new T.WebGLRenderTarget(2,2);
  try{
    for(const x of [0,1]){
      camera.position.set(x,-1,0);
      camera.updateMatrixWorld();
      const expected=objects.flatMap((o,i)=>reachesWater(camera.position,
        new T.Sphere(o.position,shape.boundingSphere!.radius),site)?[i]:[]);
      const hypot=vi.spyOn(Math,"hypot");
      let calls=0;
      try{
        bank.plane({} as T.WebGLRenderer,target,[camera],site,{coatings:{},water:{lamps:{uniforms:{waterRoof:{value:new T.Vector2(1,-1)}}}}} as never,model,[]);
        calls=hypot.mock.calls.length;
      }finally{hypot.mockRestore();}
      expect(groups.at(-1)).toEqual(expected);
      // One projection per test. Only the three discs need two extra lengths each.
      expect(calls).toBeLessThanOrEqual(3*objects.length+6);
    }
    expect(groups[0]).not.toEqual(groups[1]);
  }finally{render.mockRestore();shape.dispose();material.dispose();target.dispose();bank.dispose();}
});

it("skips ring distances on a settled bank, keeps draining edits and observes hiding and movement",()=>{
  const ground=new MirrorGround(),center=new T.Vector3();
  const tile=(x:number,y=1)=>{
    const g=new T.BoxGeometry().translate(x,y,0);
    g.computeBoundingBox();
    g.userData.fullCount=g.index!.count;
    return new T.Mesh(g);
  };
  const rows=[tile(-36),tile(0),tile(36)];
  const read=()=>ground.collect(rows.values(),center,0);
  const first=read();
  const distance=vi.spyOn(rows[0].geometry.boundingBox!,"distanceToPoint");
  try{
    expect(read().every((m,i)=>m===first[i])).toBe(true);
    expect(distance).not.toHaveBeenCalled();
    rows[1]=tile(0,2);rows[2]=tile(36,2);
    expect(read().filter(m=>first.includes(m))).toHaveLength(2);
    expect(read().filter(m=>first.includes(m))).toHaveLength(1);
    rows[1].visible=false;
    expect(read()).toHaveLength(2);
    rows[1].visible=true;
    expect(read()).toHaveLength(3);
    distance.mockClear();
    center.z=90;
    read();
    expect(distance).toHaveBeenCalled();
  }finally{distance.mockRestore();ground.dispose();}
});

it("uploads a copy's own numbers again when its color or its glow changed, and only then",()=>{
  const bank=new BankCamera(),model=new T.Group(),shape=new T.BoxGeometry(),material=new T.MeshStandardMaterial({emissive:0xffffff,emissiveIntensity:.5});
  shape.computeBoundingSphere();
  const o=new T.Mesh(shape,material);
  bank["include"](o,"solid",model);
  const copy=bank["scene"].children[0] as T.Mesh,shader=copy.material as T.ShaderMaterial;
  const glow=shader.uniforms.mirrorGlow={value:new T.Color(0,0,0)};
  const draw=()=>{shader.uniformsNeedUpdate=false;copy.onBeforeRender(null!,null!,null!,shape,shader,null!);return shader.uniformsNeedUpdate;};
  draw();
  expect(glow.value.r).toBeCloseTo(.5);
  expect(draw()).toBe(false);
  material.emissiveIntensity=.25;
  expect(draw()).toBe(true);
  expect(glow.value.r).toBeCloseTo(.25);
  material.color.set(0x804020);
  expect(draw()).toBe(true);
  expect(draw()).toBe(false);
  shape.dispose();material.dispose();bank.dispose();
});
