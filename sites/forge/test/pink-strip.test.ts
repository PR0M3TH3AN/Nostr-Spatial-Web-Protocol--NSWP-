import "../place-switches.js";
import {expect,it,vi} from "vitest";
import * as T from "three";
import {guardScene} from "../bake-place-scene.js";
import {x10} from "../src/x10-spots.js";
import {shaderFunction} from "./run-glsl.js";
vi.hoisted(()=>{vi.stubGlobal("__waterMirror",true);vi.stubGlobal("__questTour",true);vi.stubGlobal("__bedLight",true);});
import {BankCamera} from "../src/mirror-capture.js";
import {mirrorEye} from "../src/mirror-plane.js";
import {waterMirrorLight,waterMirrorPars} from "../src/mirror-light.js";

it("the left eye's bent ray at 195,590 cannot bring the distant hillside in under the pump room wall",async()=>{
  const {model,b,studio}=await guardScene();
  const spot=x10.find(s=>s.id==="flooded")!,level=studio.sea!/1000;
  const eye=new T.PerspectiveCamera(90,640/900,.05,500),below=new T.PerspectiveCamera();
  eye.position.set(spot.x,spot.y+1.6,spot.z);
  eye.rotation.y=spot.yaw*Math.PI/180;
  eye.translateX(-.0315);eye.updateMatrixWorld();
  mirrorEye(eye,below,new T.Matrix4(),level,1.12);
  model.updateMatrixWorld();
  Object.defineProperty(b.water,"visible",{value:true});
  b.water.lamps.frame(b,eye.position,.3);
  const water=b.water.lamps.uniforms;
  const at=new T.Vector3(195.5/320-1,1-590.5/450,0).unproject(eye).sub(eye.position);
  at.multiplyScalar((level-eye.position.y)/at.y).add(eye.position);
  expect(at.x).toBeCloseTo(5.488,3);
  expect(at.z).toBeCloseTo(-27.404,3);
  // Actual planeRead UV at clockS=0 and the first distant terrain crossing on that ray.
  const from=new T.Vector3().setFromMatrixPosition(below.matrixWorld);
  const ray=new T.Vector3(2*.3335-1,2*.3961-1,0).unproject(below).sub(from).normalize();
  const far=from.clone().addScaledVector(ray,127.06);
  const box=new T.Box3().setFromCenterAndSize(far,new T.Vector3(1,1,1));
  const ground=new T.Mesh(new T.BoxGeometry(),new T.MeshBasicMaterial());
  ground.geometry.translate(...far.toArray());ground.geometry.boundingBox=box;
  let shader!:T.ShaderMaterial;
  const renderer={autoClear:true,autoClearColor:true,autoClearDepth:true,xr:{},shadowMap:{},
    getRenderTarget(){},getActiveCubeFace(){},getActiveMipmapLevel(){},setRenderTarget(){},
    getClearColor(){},getClearAlpha(){},setClearColor(){},info:{render:{},autoReset:true},
    render(scene:T.Scene){shader=(scene.children.find(o=>(o as T.Mesh).geometry===ground.geometry) as T.Mesh).material as T.ShaderMaterial;}};
  const camera=new BankCamera(),target=new T.WebGLRenderTarget(8,8);
  const surface={id:-2,x:8,z:-24,radius:22,river:false};
  camera.plane(renderer as unknown as T.WebGLRenderer,target,[below,below],{...surface,y:level+.09,surface},b,model,[ground],false);
  expect(shader.fragmentShader).not.toContain("c=forgeMirrorAir(c)");
  const project=shaderFunction(shader.vertexShader,"roomCrossing");
  const bounds=shader.uniforms.bankRoom.value as T.Vector4;
  const inside=(p:T.Vector3)=>{
    const [x,z,w]=project(p.toArray(),from.toArray(),level) as number[];
    return x>=bounds.x*w&&x<=bounds.z*w&&z>=bounds.y*w&&z<=bounds.w*w;
  };
  expect(inside(far)).toBe(false);
  expect(inside(at)).toBe(true);
  expect(shader.fragmentShader).toContain("bankRoom.xy");
  const edge=shaderFunction(shader.fragmentShader,"wallCover");
  expect(edge(-.001,.01)).toBe(0);
  expect(edge(.005,.01)).toBeCloseTo(.5);
  expect(edge(.015,.01)).toBe(1);
  expect(shader.fragmentShader).toContain("gl_FragColor*=wallFade");
  expect(bounds.toArray()).toEqual([5.3,-27.7,8.7,-24.3]);
  expect(water.waterRoom.value.toArray()).toEqual([5,-28,9,-24]);
});

it("limits the wave at the inside of each wall, leaving nearer supports alone",()=>{
  const travel=shaderFunction(waterMirrorPars,"roomTravel");
  const walls=[5.3,-27.7,8.7,-24.3];
  expect(travel([5.488,-27.404],[-.69,-.66],walls,25)).toBeCloseTo(.272,3);
  expect(travel([5.488,-27.404],[-.69,-.66],walls,.05)).toBe(.05);
  expect(travel([8.6,-26],[1,0],walls,12)).toBeCloseTo(.1);
  expect(travel([7,-24.4],[0,1],walls,12)).toBeCloseTo(.1);
  expect(travel([7,-27.6],[0,-1],walls,12)).toBeCloseTo(.1);
  expect(waterMirrorLight).toContain("if(roof)travel=roomTravel");
});

it("keeps the sky out of body color, foam, glints and bed light even with mirrors turned off",async()=>{
  const {model}=await guardScene();
  const {fragmentShader:f}=(model.getObjectByName("forge-water") as T.Mesh<T.BufferGeometry,T.ShaderMaterial>).material;
  const ambient=shaderFunction(f,"waterAmbient"),sky=[1,.1,.5];
  expect(ambient(sky,1)).toEqual([.097,.088,.078]);
  expect(ambient(sky,0)).toEqual(sky);
  expect(f).toContain("if(!roof&&sunlight.w>=0.)");
  expect(f).toContain("float openSky=roof?0.");
  expect(f).toContain("light=waterAmbient(light,roof)");
});
