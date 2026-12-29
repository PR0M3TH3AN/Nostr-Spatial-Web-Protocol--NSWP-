import * as T from "three";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { surfaceTile } from "../src/finishes.js";
import { FineWalls } from "../src/surface-detail.js";
import { createSurfaceStop } from "../src/surface-stop.js";

async function settled(){for(let i=0;i<6;i++)await Promise.resolve();}
class Job {
  static pending:Job[]=[];
  onmessage?: (message:{data:Uint8Array})=>void;
  onerror?: (error:Event)=>void;
  terminate=vi.fn();
  postMessage(kind:string){
    expect(kind).toBe("close-walls");
    Job.pending.push(this);
  }
  finish(){this.onmessage?.({data:new Uint8Array(10*4*256*256)});return settled();}
}
const labels:string[]=[];
beforeEach(()=>{
  Job.pending=[];
  labels.length=0;
  vi.stubGlobal("Worker",Job);
  vi.stubGlobal("document",{
    baseURI:"https://example.invalid/",
    createElement:(kind:string)=>{
      expect(kind).toBe("canvas");
      return {getContext:()=>({fillRect(){},fillText:(s:string)=>labels.push(s)})};
    },
  });
});
afterEach(()=>{vi.unstubAllGlobals();vi.restoreAllMocks();});

type Stop=ReturnType<typeof createSurfaceStop>;
function parts(stop:Stop){
  const [board,wall,hand]=stop.group.children;
  return {
    board:board as T.Mesh<T.BufferGeometry,T.MeshBasicMaterial>,
    wall:wall as T.InstancedMesh<T.BufferGeometry,T.ShaderMaterial>,
    hand:hand as T.InstancedMesh<T.BufferGeometry,T.ShaderMaterial>,
  };
}
function check(stop:Stop,full:boolean){
  expect(stop.comparing).toBe(full);
  const {board,wall,hand}=parts(stop);
  expect(stop.group.children).toHaveLength(3);
  expect([wall.count,hand.count,board.geometry.drawRange.count]).toEqual(full?[6,2,24]:[3,1,12]);
  const triangles=(wall.count*wall.geometry.index!.count+hand.count*hand.geometry.index!.count+
    board.geometry.drawRange.count)/3;
  expect(triangles).toBe(full?4048:2024);
  expect(!!wall.material.uniforms.fineSheet.value).toBe(full);
  for(const mesh of [wall,hand]){
    expect(mesh.material.lights).toBe(false);
    expect(mesh.receiveShadow||mesh.castShadow).toBe(false);
    const sphere=mesh.boundingSphere!;
    for(let i=0;i<mesh.count;i++){
      const matrix=new T.Matrix4();
      mesh.getMatrixAt(i,matrix);
      const point=new T.Vector3().setFromMatrixPosition(matrix);
      expect(sphere.containsPoint(point)).toBe(true);
    }
  }
}

it("shows matched rows with the wall shader, lacquer and the optical hand in three draws",async()=>{
  const stop=createSurfaceStop();
  check(stop,false);
  expect(Job.pending).toHaveLength(1);
  await Job.pending[0].finish();
  stop.update();
  check(stop,true);
  expect(labels).toEqual(["Wood","Stone","Bare oak","Skin","Fine grain","Soft joints","Lacquered oak","Backlit skin"]);
  const {wall,hand,board}=parts(stop);
  expect(board.material.map!.image).toMatchObject({width:1024,height:96});
  expect(wall.material.uniforms.tile.value).toBe(surfaceTile());
  expect(wall.material.fragmentShader).toContain("if(blocks)amount=.55;");
  expect(wall.material.fragmentShader.match(/textureGrad\(fineSheet/g)).toHaveLength(1);
  expect(wall.material.fragmentShader).toContain("column==2 && !targetWall");
  expect(hand.geometry.attributes.depthMM.count).toBe(hand.geometry.attributes.position.count);
  expect(hand.material.fragmentShader.match(/textureLod\(thinCurve/g)).toHaveLength(1);
  expect(hand.material.fragmentShader).toContain("smoothstep(.10,.34,pass)");
  expect(hand.material.uniforms.thinCurve.value.image.data.byteLength).toBe(64);
  expect(hand.material.uniforms.skin.value.getHex()).toBe(0xc88361);
  stop.dispose();
});

it("borrows a live sheet without changing its uniforms, starting a job or disposing shared textures",async()=>{
  const fine=new FineWalls();
  fine.set(true);
  await Job.pending[0].finish();
  fine.uniforms.fineRange.value.set(2,.6);
  const sheet=fine.uniforms.fineSheet.value!;
  const release=vi.fn();
  sheet.addEventListener("dispose",release);
  const tile=vi.spyOn(surfaceTile(),"dispose");
  const stop=createSurfaceStop(fine);
  const {wall}=parts(stop);
  check(stop,true);
  expect(wall.material.uniforms.fineSheet.value).toBe(sheet);
  expect(wall.material.uniforms.fineRange.value.toArray()).toEqual([2,.6]);
  stop.update(1);
  check(stop,false);
  stop.update(.8);
  check(stop,false);
  stop.update(.5);
  check(stop,true);
  expect(wall.material.uniforms.fineRange.value.toArray()).toEqual([1.8,.5]);
  expect(fine.uniforms.fineRange.value.toArray()).toEqual([2,.6]);
  fine.set(false);
  stop.update();
  check(stop,false);
  fine.set(true);
  stop.update();
  check(stop,true);
  stop.dispose();
  expect(fine.on).toBe(true);
  expect(fine.uniforms.fineSheet.value).toBe(sheet);
  expect(Job.pending).toHaveLength(1);
  expect(release).not.toHaveBeenCalled();
  expect(tile).not.toHaveBeenCalled();
  sheet.dispose();
});

it("runs the shared governor when the comparison is the only surface in view",async()=>{
  const fine=new FineWalls();
  let pressure=0;
  fine.automatic(()=>true,()=>pressure);
  const stop=createSurfaceStop(fine);
  const {wall}=parts(stop);
  const renderer={info:{render:{frame:0}},getRenderTarget:()=>null,xr:{isPresenting:true}};
  let now=1;
  vi.spyOn(performance,"now").mockImplementation(()=>now);
  const draw=()=>{
    now+=13;
    renderer.info.render.frame++;
    stop.update(pressure);
    for(let eye=0;eye<2;eye++)(wall.material.onBeforeRender as Function)(renderer);
  };
  draw();
  expect(Job.pending).toHaveLength(1);
  await Job.pending[0].finish();
  draw();
  check(stop,true);
  pressure=1;
  draw();
  check(stop,false);
  expect(fine.on).toBe(false);
  pressure=.5;
  draw();
  draw();
  draw();
  check(stop,true);
  expect(wall.material.uniforms.fineRange.value.y).toBeCloseTo(13/800);
  expect(Job.pending).toHaveLength(1);
  stop.dispose();
  pressure=1;
  draw();
  expect(fine.on).toBe(true);
  fine.uniforms.fineSheet.value!.dispose();
});

it("borrows an extended array without importing a wall-only shader or skipping the recovery fade",async()=>{
  const fine=new FineWalls();
  fine.set(true);
  await Job.pending[0].finish();
  const original=fine.uniforms.fineSheet.value!;
  // A room variant can require extra varyings and lights the panels lack.
  for(const key of ["pars","coordinates","sample"] as const)
    Object.defineProperty(fine,key,{value:fine[key]+"\n#error wall_only\n"});
  const stop=createSurfaceStop(fine);
  const {wall}=parts(stop);
  expect(wall.material.fragmentShader).not.toContain("wall_only");
  expect(wall.material.fragmentShader.match(/textureGrad\(fineSheet/g)).toHaveLength(1);
  stop.update(1);
  check(stop,false);
  const extended=new T.DataArrayTexture(null,256,256,10);
  const release=vi.spyOn(extended,"dispose");
  fine.uniforms.fineSheet.value=extended;
  original.dispose();
  fine.uniforms.fineRange.value.set(1.8,.01625);
  stop.update(.5);
  check(stop,true);
  expect(wall.material.uniforms.fineSheet.value).toBe(extended);
  expect(wall.material.uniforms.fineRange.value.y).toBe(.01625);
  stop.dispose();
  expect(release).not.toHaveBeenCalled();
  extended.dispose();
});

it("uses only the standard row when disabled or the worker fails, without retrying each picture",async()=>{
  const base=createSurfaceStop(null);
  check(base,false);
  expect(Job.pending).toHaveLength(0);
  expect(parts(base).wall.material.fragmentShader).not.toContain("fineSheet");
  base.dispose();
  const stop=createSurfaceStop();
  Job.pending[0].onerror!(new Event("error"));
  for(let i=0;i<72;i++)stop.update();
  check(stop,false);
  expect(Job.pending).toHaveLength(1);
  expect(Job.pending[0].terminate).toHaveBeenCalledOnce();
  stop.dispose();
});

it("remains usable without a document or worker",async()=>{
  vi.stubGlobal("document",undefined);
  vi.stubGlobal("Worker",undefined);
  const stop=createSurfaceStop();
  check(stop,false);
  expect(parts(stop).board.material.map).toBeNull();
  stop.dispose();
});

it("cancels a pending sheet on pressure or exit and ignores both late transfers",async()=>{
  const stop=createSurfaceStop("standalone",1);
  expect(Job.pending).toHaveLength(0);
  stop.update(0);
  stop.update(1);
  expect(Job.pending[0].terminate).toHaveBeenCalledOnce();
  stop.update(.8);
  expect(Job.pending).toHaveLength(1);
  stop.update(.3);
  await Job.pending[0].finish();
  stop.update();
  check(stop,false);
  stop.dispose();
  expect(Job.pending[1].terminate).toHaveBeenCalledOnce();
  await Job.pending[1].finish();
  stop.update();
  expect(stop.comparing).toBe(false);
  expect(Job.pending).toHaveLength(2);
});

it("releases each owned GPU resource once and leaves the parent intact",async()=>{
  const host=new T.Group(),sibling=new T.Group();
  const stop=createSurfaceStop();
  host.add(sibling,stop.group);
  await Job.pending[0].finish();
  stop.update();
  const {board,wall,hand}=parts(stop);
  const resources=[board.geometry,board.material,board.material.map!,wall,wall.geometry,wall.material,
    hand,hand.geometry,hand.material,hand.material.uniforms.thinCurve.value,wall.material.uniforms.fineSheet.value];
  const events=resources.map(resource=>{
    const log=vi.fn();
    resource.addEventListener("dispose",log);
    return log;
  });
  stop.update(1);
  stop.dispose();
  stop.dispose();
  stop.update();
  expect(stop.group.parent).toBeNull();
  expect(stop.group.children).toHaveLength(0);
  expect(host.children).toEqual([sibling]);
  for(const log of events)expect(log).toHaveBeenCalledOnce();
});
