import * as T from "three";
import { expect, it } from "vitest";
import { Atmosphere } from "../src/atmosphere.js";
import { studio } from "../src/voxel/studio.js";
import { noon } from "../src/environment.js";
import { sunRegion } from "../src/shadow-edge.js";
import { torchBeside } from "../src/flashlight-shader.js";

function setup(far:number, limit:number) {
  const sun = new T.DirectionalLight(), model = new T.Group();
  model.add(sun, sun.target);
  const a = new Atmosphere(new T.Scene(), model, sun, new T.HemisphereLight());
  const s = sun.shadow;
  s.mapSize.setScalar(far);
  a.apply({...studio(), atmosphere: {...noon, minutes: 850}}, new T.Color(), new T.Vector4());
  const r = {capabilities:{maxTextureSize:limit},shadowMap:{enabled:true}} as T.WebGLRenderer;
  function move(x:number) {
    a.follow(new T.Vector3(x, 2, 0),32);
    model.updateMatrixWorld();
    a.before(r,false);
  }
  move(0);
  return {a,s,sun,r,model,move};
}

it.each([[1024,4096,1024],[1024,2048,512],[2048,4096,1024],[2048,8192,2048],[2048,3072,0]])("fits %i far and the lamp before near on a %i chip", (far,limit,near)=>{
  const {s,r,move}=setup(far,limit);
  expect(s.getFrameExtents().x*far).toBe(far+near);
  expect(s.mapSize.toArray()).toEqual([far,far]);
  Object.assign(r.capabilities,{maxTextureSize:16384});
  move(1);
  expect(s.getFrameExtents().x*far).toBe(far+near);
});

it("gives the sun, cone coordinates and lamp bias their actual rectangles",()=>{
  const source=T.ShaderChunk.shadowmap_pars_fragment;
  expect(source).toContain("sunRegion");
  for(const program of [source,torchBeside]){
    expect(program).toContain("whole.x-sunRegion.w");
    expect(program).toContain("points=sunRegion.w");
    expect(program).not.toMatch(/whole.x-whole.y|size.x-size.y/);
  }
});

it.each([2048,4096])("keeps a wall on fixed 2 cm cells while only near follows the visitor, limit %i",limit=>{
  const {a,s,sun,move,model}=setup(1024,limit);
  const width=a.nearSun.points;
  s.map=new T.WebGLRenderTarget(1024+width,1024);
  const corner = new T.Vector3(1.55,1.8,-.1);
  function pass(full:boolean){
    expect(s.getViewportCount()).toBe(full?2:1);
    s.updateMatrices(sun);
    const cam=a.nearSun.camera;
    expect((cam.right-cam.left)/width).toBeCloseTo(.02,10);
    expect(s.getCamera(full?1:0)).toBe(cam);
    expect(s.map!.scissor.toArray()).toEqual(full?[0,0,1024+width,1024]:[1024,0,width,1024]);
    const world=corner.clone().applyMatrix4(model.matrixWorld);
    const far=world.clone().applyMatrix4(s.matrix), near=world.clone().project(cam).multiplyScalar(.5).addScalar(.5);
    expect(near.z).toBeCloseTo(far.z,6);
    expect(near.x).toBeCloseTo(.5+(far.x-sunRegion[0])*94/(width*.02),5);
    expect(near.y).toBeCloseTo(.5+(far.y-sunRegion[1])*94/(width*.02),5);
    s.needsUpdate=false;
    return near.multiplyScalar(width);
  }
  const first=pass(true);
  for(let i=1;i<=16;i++){
    model.position.y=-.05*i;
    move(i/2);
    expect(s.needsUpdate).toBe(false);
    expect(s.autoUpdate).toBe(i%4===0);
    if(s.autoUpdate){
      const d=pass(false).sub(first);
      expect(d.x).toBeCloseTo(Math.round(d.x),6);
      expect(d.y).toBeCloseTo(Math.round(d.y),6);
    }
  }
  expect(a.nearSun.counts).toEqual({far:1,near:5,moves:4});
  a.stirs(1000);
  move(8);
  pass(true);
});

it("shares the live region across Three's cloned material uniforms",()=>{
  for(const lib of [T.ShaderLib.lambert,T.ShaderLib.phong,T.ShaderLib.standard]){
    expect(T.UniformsUtils.clone(lib.uniforms).sunRegion.value).toBe(sunRegion);
  }
  expect(T.ShaderChunk.shadowmap_pars_fragment).toContain("smoothstep(0., 2., sunRegion.z * .01");
});
