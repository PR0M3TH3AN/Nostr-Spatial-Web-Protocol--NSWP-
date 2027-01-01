import * as T from "three";
import { expect, it, vi } from "vitest";
import { TerrainMesh, ViewInstances } from "../src/visibility.js";

it("skips local compositions and world products on identity leaves, including hidden ones",()=>{
  const root=new T.Group(), geometry=new T.BoxGeometry(), material=new T.MeshBasicMaterial();
  const tiles=Array.from({length:320},(_,i)=>i<256 ? new TerrainMesh(geometry,material) : new ViewInstances(geometry,material,4));
  for(let i=0;i<tiles.length;i++)tiles[i].visible=i%2===0;
  root.add(...tiles);
  root.position.set(1,2,3);
  root.rotation.set(.2,-.6,.1);
  root.scale.set(2,1,.5);
  root.updateMatrixWorld();
  const product=vi.spyOn(T.Matrix4.prototype,"multiplyMatrices"), compose=vi.spyOn(T.Matrix4.prototype,"compose");
  try {
    root.position.x=6;
    root.updateMatrixWorld(true);
    expect(product).not.toHaveBeenCalled();
    expect(compose).toHaveBeenCalledTimes(1); // the group itself
  } finally {
    product.mockRestore();
    compose.mockRestore();
  }
  for(const tile of tiles){
    expect(tile.matrixWorld.equals(root.matrixWorld)).toBe(true);
    expect(tile.matrixWorldNeedsUpdate).toBe(false);
  }
});

it("follows Three on pose changes, pivots, parent changes, child meshes and manual matrices",()=>{
  for(const mesh of [new TerrainMesh(),new ViewInstances(new T.BoxGeometry(),new T.MeshBasicMaterial(),1)]){
    const root=new T.Group(), reference=new T.Mesh();
    root.rotation.set(.3,.7,-.4);
    root.scale.set(-1,2,3);
    const both=(change:(m:T.Mesh)=>void,parent=root)=>{
      parent.add(mesh,reference);
      change(mesh);change(reference);
      parent.updateMatrixWorld(true);
      expect(mesh.matrix.equals(reference.matrix)).toBe(true);
      expect(mesh.matrixWorld.equals(reference.matrixWorld)).toBe(true);
      expect(mesh.matrixWorldNeedsUpdate).toBe(reference.matrixWorldNeedsUpdate);
    };
    both(m=>{m.position.x=1;m.rotation.y=.4;m.scale.z=2;m.pivot=new T.Vector3(1,2,3);});
    both(m=>{m.position.set(0,0,0);m.quaternion.identity();m.scale.setScalar(1);m.pivot=null;});
    both(m=>m.matrix.makeTranslation(1,2,3),new T.Group());
    both(m=>{m.matrixAutoUpdate=false;m.matrix.makeScale(2,3,4);});
    both(m=>{m.matrixAutoUpdate=true;m.matrixWorldAutoUpdate=false;m.matrixWorld.makeTranslation(6,7,8);});
    both(m=>{m.matrixWorldAutoUpdate=true;const child=new T.Object3D();child.position.x=2;m.add(child);});
    expect(mesh.children[0].matrixWorld.equals(reference.children[0].matrixWorld)).toBe(true);
  }
});
