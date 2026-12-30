import {expect,it,vi} from "vitest";
import * as T from "three";
import {BankCamera} from "../src/mirror-capture.js";
import {terrainMesh} from "../src/terrain-batches.js";

const renderer={} as T.WebGLRenderer,scene=new T.Scene();

it("builds one set of ground planes per identical eye and model transform",()=>{
  const camera=new T.PerspectiveCamera(80,1,.05,100),mat=new T.MeshLambertMaterial();
  const data={bounds:[-1,-1,-6,1,1,-5],positions:new Float32Array(9),normals:new Float32Array(9),wear:new Uint8Array(3),
    paint:new Uint8Array(24),indices:new Uint16Array([0,1,2]),fullCount:3,
    bands:new Float32Array([-1,-1,-6,1,1,-5]),worn:false};
  const build=()=>terrainMesh("0,0,0",data,{chunkCells:32,cellMm:250,fieldEncoding:"i16-mm-v1"},mat);
  const a=build(),b=build();
  function draw(m:T.Mesh){
    const args=[renderer,scene,camera,m.geometry,mat,null as unknown as T.Group] as const;
    m.onBeforeRender(...args);
    const n=m.geometry.drawRange.count;
    m.onAfterRender(...args);
    expect(m.geometry.drawRange.count).toBe(3);
    return n;
  }
  const planes=vi.spyOn(T.Frustum.prototype,"setFromProjectionMatrix");
  try{
    expect([draw(a),draw(b)]).toEqual([3,3]);
    expect(planes).toHaveBeenCalledTimes(1);
    b.matrixWorld.makeTranslation(12,0,0);
    expect(draw(b)).toBe(0);
    camera.matrixWorldInverse.makeTranslation(-12,0,0);
    expect([draw(b),draw(a)]).toEqual([3,0]);
    camera.fov=160;
    camera.updateProjectionMatrix();
    expect(draw(a)).toBe(3);
  }finally{planes.mockRestore();}
});

it("only forces another reflection upload when the input changes, including in-place tint edits",()=>{
  const bank=new BankCamera(),model=new T.Group(),camera=new T.PerspectiveCamera();
  const map=new T.Texture(),other=new T.Texture(),geometry=new T.BoxGeometry();
  const a=new T.MeshBasicMaterial({color:0x445566,map}),b=a.clone();
  function draw(source:T.MeshBasicMaterial,kind:"leaf"|"card"="leaf"){
    bank["include"](new T.Mesh(geometry,source),kind,model);
    const copy=bank["scene"].children.at(-1) as T.Mesh;
    const m=copy.material as T.ShaderMaterial;
    m.uniformsNeedUpdate=false; // Three clears this after each upload.
    copy.onBeforeRender(renderer,scene,camera,geometry,m,model);
    expect(m.uniforms.dye.value.equals(source.color)).toBe(true);
    expect(m.uniforms.picture.value).toBe(source.map);
    return m.uniformsNeedUpdate;
  }
  try{
    expect(draw(a)).toBe(true);
    expect(draw(b)).toBe(false);
    b.color.setRGB(.25,.3,.4);
    expect(draw(b)).toBe(true);
    expect(draw(b)).toBe(false);
    b.map=other;
    expect(draw(b)).toBe(true);
    expect(draw(a)).toBe(true);
    const card=Object.assign(a,{bankCard:{phase:{value:1}}});
    expect(draw(card,"card")).toBe(true);
    card.bankCard.phase.value++;
    expect(draw(card,"card")).toBe(true);
  }finally{bank.dispose();geometry.dispose();a.dispose();b.dispose();map.dispose();other.dispose();}
});
