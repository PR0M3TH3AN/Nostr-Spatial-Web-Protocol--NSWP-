// What the water shows stands in the light and the shade of the things themselves.
import {expect,it,vi} from "vitest";
import * as T from "three";
vi.hoisted(()=>vi.stubGlobal("__waterMirror",true));
import {MirrorGround} from "../src/mirror-ground.js";
import {BankCamera} from "../src/mirror-capture.js";
import {Shade} from "../src/shade.js";
import {Blockout,groundMaterial} from "../src/blockout.js";
import {leafOf,leafSky,turnedUp} from "../src/leaf-light.js";

it("gives the mirrored ground the shade of its wood and crowns, its bare earth and its hollows, and renews it when the crowns change",()=>{
  const g=new T.BufferGeometry();
  // Left in the open, right under a crown inside a wood.
  g.setAttribute("position",new T.BufferAttribute(new Float32Array([-12,1,0,12,1,0,12,2,1]),3));
  g.setAttribute("normal",new T.BufferAttribute(new Float32Array([0,1,0,0,1,0,0,1,0]),3));
  g.setAttribute("exposureMask",new T.BufferAttribute(new Float32Array([.2,0,1]),1));
  g.setAttribute("landLayers",new T.BufferAttribute(new Float32Array([0,0,.4,0, 0,0,0,0, 0,0,1,0]),4));
  g.setIndex([0,1,2]);g.computeBoundingBox();g.userData.fullCount=3;
  const shade=new Shade();
  shade.clear(64);shade.canopy(12,0,6);shade.finish();
  const side=64,data=new Float32Array(4*side*side);
  for(let i=0;i<side*side;i++)data[4*i]=i%side<side/2?1:.4;
  shade.wood.map={side,width:64,data};
  const ground=new MirrorGround(),center=new T.Vector3(),[mesh]=ground.collect([new T.Mesh(g)],center,0,shade);
  const wear=[0,1,2].map(i=>[0,1,2,3].map(k=>mesh.geometry.attributes.wear.array[4*i+k]/255));
  expect(wear[0][0]).toBe(0);expect(wear[1][0]).toBeCloseTo(.6,2);
  expect(wear.map(w=>w[1])).toEqual([.2,0,1]);
  expect(wear.map(w=>+w[2].toFixed(2))).toEqual([.4,0,1]);
  expect(wear[0][3]).toBe(0);
  expect(wear[1][3]).toBeGreaterThan(.8);expect(wear[1][3]).toBeCloseTo(shade.crownAt(12,0),2);
  expect(shade.leaves).toBeCloseTo(.68);
  // The same crowns keep the mesh, a felled one makes it anew.
  expect(ground.collect([new T.Mesh(g)],center,0,shade)[0]).toBe(mesh);
  shade.recanopy([[12,0,6]],[]);
  const [open]=ground.collect([new T.Mesh(g)],center,0,shade);
  expect(open).not.toBe(mesh);
  expect(open.geometry.attributes.wear.array[7]).toBe(0);
  ground.dispose();
});

it("takes the sky's light from where it comes for the scene itself, however the model stands",()=>{
  const model=new T.Group(),b=new Blockout(new T.Scene(),model,groundMaterial()),camera=new BankCamera();
  const inside=camera as unknown as {light:{skyward:{value:T.Vector3}};collect(b:Blockout,model:T.Group,ground:T.Mesh[],range:number):void};
  const looks=(set:()=>void)=>{set();model.updateMatrixWorld(true);inside.collect(b,model,[],0);
    // As Three.js works it out for the scene: the light's place in the world is its direction.
    const world=new T.Vector3().setFromMatrixPosition(b.roomFill.matrixWorld).normalize();
    const mine=inside.light.skyward.value.clone().transformDirection(model.matrixWorld);
    expect(mine.distanceTo(world)).toBeLessThan(1e-5);
    return inside.light.skyward.value.y;};
  expect(looks(()=>{})).toBeCloseTo(1);
  looks(()=>{model.position.y=-4;});
  looks(()=>{model.position.set(3,-2,1);model.rotation.set(.3,1,0);model.scale.setScalar(.1);});
  camera.dispose();
});

it("gives two eyes a plant's own shade once for both, and leaves the scene's buffers alone when it goes",()=>{
  const plant=new T.InstancedMesh(new T.BoxGeometry(),new T.MeshStandardMaterial(),3),of=plant.geometry;
  of.setAttribute("forgeFade",new T.InstancedBufferAttribute(new Float32Array([1,.4,6, 1,.7,6, 1,1,6]),3));
  plant.computeBoundingSphere();
  const camera=new BankCamera(),inside=camera as unknown as {stereo:boolean;scene:T.Scene;include(o:T.Mesh,kind:string,model:T.Group):void};
  inside.stereo=true;
  const model=new T.Group();model.add(plant);
  const range={frusta:[{intersectsSphere:()=>true}],aperture:undefined};
  Object.assign(inside,range);
  (camera as unknown as {light:{clipLevel:{value:number}}}).light.clipLevel.value=-99;
  inside.include(plant,"solid",model);
  const twin=inside.scene.children[0] as T.InstancedMesh,fade=twin.geometry.attributes.forgeFade as T.InstancedBufferAttribute;
  expect([twin.count,fade.meshPerAttribute,twin.instanceMatrix.meshPerAttribute]).toEqual([6,2,2]);
  expect(fade.array).toBe(of.attributes.forgeFade.array);
  expect(twin.geometry.attributes.position).toBe(of.attributes.position);
  let gone:string[]|undefined;
  twin.geometry.addEventListener("dispose",()=>{gone=Object.keys(twin.geometry.attributes);});
  camera.dispose();
  expect(gone).toEqual(["forgeFade"]);
  expect(Object.keys(of.attributes)).toContain("position");
});

it("lights leaves in the water as softly as the leaves themselves, and nothing that is no plant",()=>{
  const camera=new BankCamera(),inside=camera as unknown as {scene:T.Scene;materials:Map<string,T.ShaderMaterial>;include(o:T.Mesh,kind:string,model:T.Group):void};
  const plant=new T.InstancedMesh(new T.BoxGeometry(),new T.MeshStandardMaterial(),1);
  plant.geometry.setAttribute("forgeFade",new T.InstancedBufferAttribute(new Float32Array([1,1,6]),3));plant.computeBoundingSphere();
  const model=new T.Group();
  for(const kind of ["solid","leaf"])inside.include(plant,kind,model);
  inside.include(new T.Mesh(new T.BoxGeometry(),new T.MeshStandardMaterial()),"solid",model);
  const all=[...inside.materials.values()],only=(s:string)=>[...s.matchAll(/#ifdef PLANT([^]*?)#endif/g)].map(m=>m[1]).join("");
  expect(all.map(m=>!!m.defines?.PLANT)).toEqual([true,true,false]);
  // The very arithmetic of the scene's leaves, and only where a plant is drawn.
  expect(leafSky).toContain(turnedUp("facing"));expect(leafSky).toContain(leafOf("diffuseColor"));
  for(const m of all){
    expect(only(m.vertexShader)).toContain(turnedUp("facing"));expect(only(m.fragmentShader)).toContain(leafOf("own"));
    expect(m.vertexShader.split("softer").length).toBe(only(m.vertexShader).split("softer").length);
    expect(m.fragmentShader.split("softer").length).toBe(only(m.fragmentShader).split("softer").length);
  }
  camera.dispose();
});
