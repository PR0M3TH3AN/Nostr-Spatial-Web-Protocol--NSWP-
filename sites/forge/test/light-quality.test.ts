import * as T from "three";
import { afterEach, expect, it, vi } from "vitest";
import { Flashlight } from "../src/flashlight.js";
import { torchUniforms } from "../src/flashlight-shader.js";
import { gleamMask, PlaceLight, placeChunk } from "../src/place-light.js";
import { CloseUp } from "../src/surface-close.js";
import { PackedMaps, sampleMaps } from "../src/packed-maps.js";
import { TorchDepth } from "../src/torch-depth.js";
import { ViewInstances } from "../src/visibility.js";
import { PlacedModels } from "../src/studio-instances.js";
import { putModel } from "../src/studio-assets.js";
import { lift } from "../src/timeline.js";
import { Blockout, groundMaterial } from "../src/blockout.js";
import { footprint, layout, studio } from "../src/voxel/studio.js";

vi.mock("../src/quality-trials.js",async load=>{const actual=await load<typeof import("../src/quality-trials.js")>();return {...actual,quality:{...actual.quality,sun:1,flash:2,materials:2,lights:2,torch:2}};});
afterEach(()=>vi.restoreAllMocks());

it("keeps the full near and steep kernel, with the same slope gate across both cascades",()=>{
  const source=T.ShaderChunk.shadowmap_pars_fragment;
  expect(source).toContain("dot(vViewPosition,vViewPosition) > 64. && dot(slope,slope) < .0025");
  expect(source).toContain("local,slope/scale,compactSun");
  expect(source).toContain("bias,at,slope,compactSun");
  expect(source).toContain("dot(slope,q/size-at.xy)");
  for(let i=-50;i<=50;i++){
    const x=i/100,l=.5*(.5-x)**2,c=.75-x*x,r=.5*(.5+x)**2;
    const a=l+c/2,b=r+c/2;
    expect(a*(1-l/a)+b*(1-r/b)).toBeCloseTo(c,12);
    expect(a+b).toBeCloseTo(1,12);
  }
});

it("keeps two-times depth up close and decodes missing imported layers exactly",()=>{
  expect(CloseUp.pars).toContain("eyeDistance>1.6 && abs(det)>1.e-12 && dot(pixels,pixels)<.25*det*det");
  const pack=new PackedMaps(),p={slot:"gray" as const,repeat:100,mix:30};
  pack.set({...p,maps:{Color:btoa("x".repeat(3072))}});
  expect(pack.uniforms.fgPack.value.w).toBe(18);
  expect(sampleMaps).toContain("128./255.,128./255.,1.,0.");
  pack.set({...p,maps:{Roughness:btoa("x".repeat(1024)),Opacity:btoa("a".repeat(1024))}});
  expect(pack.uniforms.fgPack.value.w).toBe(7);
  expect(pack.cut).toBe(true);
  pack.set();
});

it("tests an entire bound against rounded opening planes and keeps grazing light",()=>{
  const rows=new Float32Array(24);
  rows.set([0,0,0,8,1,1,1,-(4*16+1),0,0,0,1,1,1,1,0,1,0,0,2]);
  expect(gleamMask(rows,0,2,[3,0,0],[1,1,1])).toBe(1);
  expect(gleamMask(rows,0,2,[3.01,0,0],[1,1,1])).toBe(0);
  expect(gleamMask(rows,0,2,[0,0,0],[1,1,1])).toBe(3);
  expect(placeChunk("if (any(notEqual(pointLight.color,vec3(0.))) && true)")).toContain("all(lessThanEqual(fgRoomP,high))");
});

it("keeps separate masks across a doorway without overwriting the next room search",()=>{
  const light=new PlaceLight(),dims=[1,1,1] as [number,number,number];
  const rooms=[0,10].map((x,i)=>({min:[x,0,0],max:[x+10,4,4],key:String(i),pitch:.1,main:i,lamp:[x+1,1,1],air:dims,airAt:[0,0,0]}));
  const pieces=[{origin:[9,1,1],min:[8,1,1],size:[150,10,10],at:[0,0,0]}];
  const tex=new Uint8Array(4);
  light.add({book:{key:"",mood:"built",rooms,sheets:[],pieces,walls:dims,furniture:dims,air:dims},walls:tex,furniture:tex,air:tex} as never,
    undefined,[1000,10500].map(x=>({x,y:1000,z:1000,power:255,range:2000,color:0xffffff})) as never);
  light.show("built");
  const first=light.uniforms.fgPlaceAt.value.z, book=light.uniforms.fgPlaceBook.value!.image.data as Float32Array;
  const entry=Array.from({length:256},(_,i)=>4*(first+2*i)).find(i=>book[i]===9)!;
  expect(book[entry+3]>>7).toBe(1+128*2);
  expect(book[entry+7]).toBe(-8388608);
  const bounds=4*(first+512);
  expect(book[bounds+3]).toBe(0);
  expect(book[bounds+11]).toBe(1);
  light.dispose();
});

function lights(){
  const scene=new T.Scene(),world=new T.Group(),sun=new T.DirectionalLight(),camera=new T.PerspectiveCamera();
  const box=new T.Mesh(new T.BoxGeometry(),new T.MeshStandardMaterial());
  box.position.z=-3;
  world.add(box); scene.add(world,sun);
  sun.shadow.autoUpdate=false;
  const renderer={shadowMap:{type:T.PCFShadowMap,enabled:false},xr:{isPresenting:false}} as T.WebGLRenderer;
  const lamp=new Flashlight(scene,sun,world),model=new T.Group();
  const shoot=()=>lamp.flash(model,new T.Vector3(),new T.Vector3(0,0,-1));
  const frame=()=>{
    lamp.undo(renderer);scene.updateMatrixWorld();
    lamp.before(renderer,camera,undefined,0,true,true);
    const s=sun.shadow;
    s.map??=new T.WebGLRenderTarget(512,512,{depthTexture:new T.DepthTexture(512,512)});
    const views=s.getViewportCount();
    s.updateMatrices(sun);
    for(let i=0;i<views;i++)s.getFrustum(i);
    s.needsUpdate=false;
    return views;
  };
  return {shoot,frame,box,sun,lamp};
}
it("lets the pulse decay on one depth pass until a caster, shot, sun or target changes",()=>{
  const clock=vi.spyOn(performance,"now").mockReturnValue(100);
  const {shoot,frame,box,sun,lamp}=lights();
  shoot();expect(frame()).toBe(1);
  const first=torchUniforms.torchAt.value.w;
  clock.mockReturnValue(140);
  expect(frame()).toBe(0);
  expect(torchUniforms.torchAt.value.w).toBeLessThan(first);
  box.position.y+=.01;
  expect(frame()).toBe(1);
  expect(frame()).toBe(0);
  shoot();expect(frame()).toBe(1);
  sun.shadow.map!.dispose();
  expect(frame()).toBe(1);
  box.material.alphaTest=.1;
  expect(frame()).toBe(1);
  expect(frame()).toBe(1);
  box.material.alphaTest=0;
  sun.shadow.needsUpdate=true;
  expect(frame()).toBe(1);
  clock.mockReturnValue(236);frame();
  expect(lamp.shines).toBe(false);
  expect(lamp.depthStats.firstShot).toMatchObject({frames:1,checks:1,reused:0});
  expect(lamp.depthStats.repeatShots).toMatchObject({frames:1,checks:1,reused:0});
  expect(lamp.depthStats.decay.reused).toBe(2);
  lamp.dispose();
});

it("clips static props outside the emitter room, keeps the opening and restores all depth draws",()=>{
  const scene=new T.Scene(),world=new T.Group(),b=new Blockout(scene,world,groundMaterial());
  scene.add(world);
  const room=footprint("room",[0,0,0],[6,0,5],500,3000,200,"gray");
  const light=new TorchDepth(scene,world,b);
  const eye=new T.PerspectiveCamera(90,1,.1,20);
  eye.position.set(3,1.5,2.5);eye.lookAt(-2,1.5,2.5);eye.updateMatrixWorld();
  const cone=new T.Frustum().setFromProjectionMatrix(new T.Matrix4().multiplyMatrices(eye.projectionMatrix,eye.matrixWorldInverse));
  const target=new T.WebGLRenderTarget(512,512,{depthTexture:new T.DepthTexture(512,512)});
  for(const open of [false,true]){
    b.apply(layout({...studio(),blocks:[{...room,roof:true,...(open?{gone:["-X" as const]}:{})}]}));
    const parts=[0,1].map(()=>{
      const m=new ViewInstances(new T.BoxGeometry(.2,.2,.2),new T.MeshStandardMaterial(),1);
      m.staticStudio=m.castShadow=true;
      m.setMatrixAt(0,new T.Matrix4().makeTranslation(-2,1.5,2.5));
      world.add(m);return m;
    });
    scene.updateMatrixWorld();
    const test=parts[0]!.intersectsFrustum;
    light.inspect(eye,cone,1,target,{},false,true,true);
    expect(parts[0]!.intersectsFrustum(cone)).toBe(false);
    expect(light.stats.clipped).toBe(2);
    expect(light.stats.merged).toBe(Number(open));
    light.activate();light.restore();
    expect(parts[0]!.intersectsFrustum).toBe(test);
    world.remove(...parts);
  }
  light.dispose();target.dispose();
});

it("reserves smaller tiles for distant beams and invalidates an instance pose before upload",()=>{
  const scene=new T.Scene(),world=new T.Group(),lamp=new TorchDepth(scene,world);
  const eye=new T.PerspectiveCamera(68,1,.1,20),cone=new T.Frustum().setFromProjectionMatrix(eye.projectionMatrix);
  const caster=new ViewInstances(new T.BoxGeometry(),new T.MeshStandardMaterial(),1);
  const target=new T.WebGLRenderTarget(512,512,{depthTexture:new T.DepthTexture(512,512)});
  scene.add(world);world.add(caster);caster.castShadow=true;
  const draw=()=>lamp.inspect(eye,cone,1,target,eye,false,false,false);
  caster.setMatrixAt(0,new T.Matrix4().makeTranslation(0,0,-12));
  expect(lamp.distant(eye,cone,8,1)).toBe(true);
  expect(draw()).toBe(false);
  expect(draw()).toBe(true);
  caster.setMatrixAt(0,new T.Matrix4().makeTranslation(0,0,-4));
  expect(lamp.distant(eye,cone,6,1)).toBe(false);
  expect(draw()).toBe(false);
  expect(draw()).toBe(true);
  eye.position.y=.00001;eye.updateMatrixWorld();
  expect(draw()).toBe(false);
  lamp.dispose();target.dispose();
});

function smallBook(count:number) {
  const place=new PlaceLight(),dims=[1,1,1];
  const rooms=Array.from({length:count},(_,i)=>({min:[i*3,0,0],max:[i*3+3,3,3],pitch:.25,main:i,lamp:[i*3+1,2,1],air:dims,airAt:[0,0,0]}));
  const tex=new Uint8Array(4);
  place.add({book:{key:"",mood:"built",rooms,sheets:[],pieces:[],walls:dims,furniture:dims,air:dims},walls:tex,furniture:tex,air:tex} as never);
  place.show("built");
  return place;
}
it("skips static lighting scans but tracks crate crossings, animation and flicker in the same frame",()=>{
  const place=smallBook(2),u=place.uniforms,models=new PlacedModels(new T.Group());
  const crate=new T.Object3D();
  crate.position.set(1,.5,1);crate.userData.crate=1;
  const fx={fixtures:new Map([[0,new T.Object3D()],[1,crate]]),lightCrates:[crate],list:[{kind:"Valve"},{kind:"Crate"}],models};
  const b={structureRevision:1,state:{blocks:[]}};
  const frame=()=>{place.frame(b as never,fx as never);return [...u.fgPlaceMoves.value.slice(0,4)];};
  expect(frame()).toEqual([0,1,1,0]);
  const texture=u.fgPlaceBook.value!,version=texture.version;
  expect(frame()).toEqual([0,1,1,0]);
  expect(texture.version).toBe(version);
  place.level({x:1,y:2,z:1},.375);frame();
  expect(texture.version).toBe(version+1);
  expect(place.scanStats).toMatchObject({frames:3,fixtureChecks:3,modelScans:1,roomScans:1,steady:2});
  crate.position.x=4;
  expect(frame()).toEqual([0,0,0,1]);
  crate.visible=false;
  expect(frame()).toEqual([0,0,0,0]);
  const asset=putModel(undefined,{version:1,next:2,parts:[{id:1,shape:"Box",finish:"Iron",name:"Cabinet",
    x:0,y:200,z:0,width:500,height:400,depth:300,yaw:0}]},
    {x:500,y:100,z:900,scale:200,yaw:90,track:{...lift,dx:3500,dy:0}});
  models.apply(asset,()=>.1);
  expect(frame()).toEqual([0,1,1,0]);
  models.animate(3,true,()=>true);
  expect(frame()).toEqual([0,0,0,1]);
  models.drop(asset[0]!.hash);
  expect(frame()).toEqual([0,0,0,0]);
  place.dispose();
});

it("coalesces pending changes by book bank and forces a full upload after context recovery",()=>{
  const place=smallBook(18),canvas=new EventTarget();
  place.watch(canvas);
  const book=place.uniforms.fgPlaceBook.value!;
  book.onUpdate!(book);
  place.lampOf(0).w=.1;place.lampOf(16).w=.5;place.send();
  place.lampOf(17).w=.8;place.send();
  expect(book.updateRanges).toEqual([{start:256,count:4},{start:2304,count:8}]);
  canvas.dispatchEvent(new Event("webglcontextrestored"));
  place.lampOf(0).w=1;place.send();
  expect(book.updateRanges).toEqual([]);
  place.dispose();
});

it("separates a first tile submission from repeat shots, decay cache work and beam costs",()=>{
  const lamp=new TorchDepth(new T.Scene(),new T.Group()),pulse={};
  lamp.frame(pulse);lamp.cacheTime(.4);lamp.submitted(3.5);
  lamp.frame(pulse);lamp.cacheTime(.1);
  lamp.frame({});lamp.submitted(1);
  lamp.frame({});lamp.submitted(.5);
  lamp.frame();lamp.submitted(.75);
  expect(lamp.stats.firstShot).toMatchObject({frames:1,submits:1,cacheMs:.4,submitMs:3.5});
  expect(lamp.stats.decay).toMatchObject({frames:1,submits:0,cacheMs:.1});
  expect(lamp.stats.repeatShots).toMatchObject({frames:2,submits:2,submitMs:1.5,maxSubmitMs:1});
  expect(lamp.stats.beam).toMatchObject({frames:1,submits:1,submitMs:.75});
  lamp.dispose();
});
