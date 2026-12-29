import {it,expect,vi} from "vitest";
import * as T from "three";
import {NearShapes} from "../src/near-shapes.js";

function setup(){
  const material=new T.MeshLambertMaterial(),bevel=new T.MeshLambertMaterial();
  const boxes=new T.InstancedMesh(new T.BoxGeometry(),material,6),near=new NearShapes(boxes,bevel);
  const scene=new T.Scene(),camera=new T.PerspectiveCamera();
  scene.add(boxes,near.mesh);
  near.mesh.visible=true;
  near.mesh.count=2;
  const prior=vi.fn();
  material.onBeforeRender=prior;
  const draw=vi.fn(),target=vi.fn<()=>unknown>(()=>null);
  const renderer={renderBufferDirect:draw,getRenderTarget:target} as unknown as T.WebGLRenderer;
  const render=()=>material.onBeforeRender(renderer,scene,camera,boxes.geometry,boxes,new T.Group());
  return {prior,material,boxes,near,scene,camera,target,draw,render,renderer};
}

it("shares live room and bevel geometry, priming depth once per eye without changing colour order",()=>{
  const {prior,material,boxes,near,scene,camera,target,draw,render,renderer}=setup();
  render();
  expect(draw).not.toHaveBeenCalled();
  near.primeRoomDepth();
  near.primeRoomDepth();
  render();
  expect(draw).toHaveBeenCalledTimes(2);
  const [edges,flat]=draw.mock.calls;
  expect(edges[4]).toBe(near.mesh);
  expect(edges[2]).toBe(near.mesh.geometry);
  expect(flat[4]).toBe(boxes);
  expect(flat[2]).toBe(boxes.geometry);
  for(const call of [edges,flat]){
    expect(call[3].isMeshDepthMaterial).toBe(true);
    expect(call[3].colorWrite).toBe(false);
    expect(call[3].depthWrite).toBe(true);
  }
  const shader={vertexShader:T.ShaderLib.depth.vertexShader};
  edges[3].onBeforeCompile(shader,renderer);
  expect(shader.vertexShader).toContain("edgeInset*");
  expect(shader.vertexShader).toContain("float endRadius");
  target.mockReturnValue({isXRRenderTarget:true});
  near.mesh.matrixWorld.makeTranslation(2,0,0);
  for(const x of [-.03,.03]){
    camera.matrixWorldInverse.makeTranslation(x,0,0);
    render();
    expect(near.mesh.modelViewMatrix.elements[12]).toBeCloseTo(2+x);
  }
  expect(draw).toHaveBeenCalledTimes(6);
  expect(prior).toHaveBeenCalledTimes(4);
  expect(scene.children).toEqual([boxes,near.mesh]);
  const disposed=vi.fn();
  for(const call of [edges,flat])call[3].addEventListener("dispose",disposed);
  material.dispose();
  expect(disposed).toHaveBeenCalledTimes(2);
});

it("skips offscreen and diagnostic renders and never occludes with hidden edges",()=>{
  const {material,near,scene,target,draw,render,boxes}=setup();
  near.primeRoomDepth();
  target.mockReturnValue({});
  render();
  target.mockReturnValue(null);
  scene.overrideMaterial=new T.MeshBasicMaterial();
  render();
  scene.overrideMaterial=null;
  material.wireframe=true;
  render();
  material.wireframe=false;
  expect(draw).not.toHaveBeenCalled();
  near.mesh.visible=false;
  render();
  near.mesh.visible=true;
  near.mesh.layers.set(2);
  render();
  expect(draw.mock.calls.map(c=>c[4])).toEqual([boxes,boxes]);
});
