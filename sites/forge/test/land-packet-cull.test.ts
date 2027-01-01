import * as T from "three";
import { expect, it } from "vitest";
import { FarLand } from "../src/land-far.js";

function fixture(){
  const land=new FarLand(), group=new T.Group(), view=new T.Frustum();
  const eyes=new T.ArrayCamera([new T.PerspectiveCamera(90),new T.PerspectiveCamera(90)]);
  const mat=new T.MeshLambertMaterial(), g=new T.BufferGeometry();
  // A packet spans the near ground, a backslope, a front and a grazing edge.
  // The eyes straddle the grazing plane at x=0.
  const pos=new Float32Array([0,0,-20,1,0,-20,0,1,-20,0,0,-21,0,0,-1,1,0,-1,0,1,-1]);
  g.setAttribute("position",new T.BufferAttribute(pos,3));
  const faces=[0,2,1,0,1,2,0,2,3,4,6,5];
  const indices=Uint16Array.from({length:36000},(_,i)=>faces[i%faces.length]);
  g.setIndex(new T.BufferAttribute(indices,1));
  g.setDrawRange(0,indices.length);
  g.computeBoundingBox();
  const mesh=new T.Mesh(g,mat);group.add(mesh);
  const draw=(x=0,upload=512*1024)=>{
    for(const [i,c] of eyes.cameras.entries()){
      c.position.x=x+(i-.5)*.064;
      c.updateMatrixWorld();
    }
    land.begin(group,view,eyes,512*1024-land.bytes,upload,[mesh]);
    const result=mesh.geometry;
    land.end();
    expect(mesh.geometry).toBe(g);
    return result;
  };
  return {draw,g,mesh,mat,land,indices};
}

it("bounds work on large packets, preserves both eyes and restores the unchanged source",()=>{
  const {draw,g,mesh,mat,land,indices}=fixture(), original=indices.slice();
  expect(draw()).toBe(g);
  const cut=draw();
  expect(cut.drawRange.count).toBe(27000);
  expect(cut.attributes).toBe(g.attributes);
  expect(cut.index!.array).toEqual(Uint16Array.from({length:27000},(_,i)=>[0,1,2,0,2,3,4,6,5][i%9]));
  expect(draw(3.9)).toBe(cut);
  mat.side=T.DoubleSide; expect(draw()).toBe(g);
  mat.side=T.FrontSide; mat.wireframe=true; expect(draw()).toBe(g);
  mat.wireframe=false; expect(draw(4)).toBe(g); // right eye beyond the cached sphere
  expect(indices).toEqual(original);
  land.forget(mesh);
  expect(land.bytes).toBe(0);
});

it("does not publish a partial cut or reuse an equal-length changed member set",()=>{
  const {draw,g,mesh,land,indices}=fixture();
  g.setDrawRange(0,30000);
  expect(draw()).toBe(g);
  expect(draw(0,0)).toBe(g);
  const cut=draw();
  expect(cut.drawRange.count).toBe(22500);
  for(let i=0;i<30000;i+=12){indices[i+1]=1;indices[i+2]=2;}
  g.index!.needsUpdate=true;
  expect(draw()).toBe(g);
  expect(draw()).toBe(g);
  expect(land.bytes).toBe(0);
  g.setDrawRange(0,36000);
  expect(draw()).toBe(g);
  expect(land.forget(mesh)).toBe(72000);
});

it("waits out unsent partial masks and cancels a stale draft even during a turn",()=>{
  const {draw,g,land,indices}=fixture();
  g.setDrawRange(0,30000);
  g.index!.addUpdateRange(0,30000);
  expect(draw()).toBe(g);
  expect(land.bytes).toBe(0);
  g.index!.clearUpdateRanges();
  expect(draw()).toBe(g);
  expect(land.bytes).toBe(60000);
  for(let i=0;i<18000;i+=12){indices[i+1]=1;indices[i+2]=2;}
  g.index!.needsUpdate=true;
  expect(draw()).toBe(g);
  const cut=draw();
  expect(cut.drawRange.count).toBe(27000);
  expect(cut.index!.array.slice(0,18000)).toEqual(indices.slice(0,18000));
  expect(land.fit(0)).toBe(54000);
  expect(land.bytes).toBe(0);
});

it("filters a small visible subset only after upload and never reuses it for another subset",()=>{
  const {draw,g,land,indices}=fixture();
  g.setDrawRange(0,12000);
  g.index!.addUpdateRange(0,12000);
  expect(draw()).toBe(g);
  expect(land.bytes).toBe(0);
  g.index!.clearUpdateRanges();
  expect(draw(0,0)).toBe(g);
  const cut=draw();
  expect(cut.drawRange.count).toBe(9000);
  expect(draw()).toBe(cut);
  for(let i=0;i<12000;i+=12){indices[i+1]=1;indices[i+2]=2;}
  g.index!.needsUpdate=true;
  expect(draw()).toBe(g);
  expect(land.bytes).toBe(0);
});
