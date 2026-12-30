import {expect,it,vi} from "vitest";
import * as T from "three";
vi.hoisted(()=>{vi.stubGlobal("__waterMirror",true);vi.stubGlobal("__thingMirrors",true);});
import {reachesWater,BankCamera,bankTarget,bankBytes} from "../src/mirror-capture.js";
import {Surroundings,bankPlaces,bankStamp,bankWalls} from "../src/surroundings.js";
import {MirrorGround} from "../src/mirror-ground.js";
import {PlaneMirror,mirrorEye} from "../src/mirror-plane.js";
import {surroundInputs,waterMirrorPars} from "../src/mirror-light.js";
import {site} from "../src/fx-data.js";
import {materialStand,steps,mirrorScene} from "../src/mirror-scene.js";
import {LocalReflection} from "../src/local-reflection.js";
import {Blockout,groundMaterial} from "../src/blockout.js";
import {checked} from "../src/library.js";
import {fieldReader} from "../src/voxel/field.js";
import {recipeText} from "../src/voxel/recipe.js";
import {TestClock} from "../src/test-readout.js";
import {Forge} from "../src/forge.js";

function setup(){
  const recipe=checked(mirrorScene());
  const model=new T.Group(),b=new Blockout(new T.Scene(),model,groundMaterial());
  model.scale.setScalar(.1);model.position.y=5;
  b.soil=b.bed=()=>4000;
  b.apply(recipe.studio!);
  b.refreshPlants(true);
  model.updateMatrixWorld();
  const old=new T.WebGLRenderTarget(8,8);
  let current:T.WebGLRenderTarget|null=old,index=2,level=1;
  const draws:{face:number;from:number[];geo:T.BufferGeometry[];mips:boolean}[]=[];
  const clear=new T.Color(0x998877);
  let alpha=1;
  const r={autoClear:true,autoClearColor:true,autoClearDepth:true,
    getClearColor:(out:T.Color)=>out.copy(clear),getClearAlpha:()=>alpha,
    setClearColor:(c:T.ColorRepresentation,a:number)=>{clear.set(c);alpha=a;},
    xr:{enabled:true,isPresenting:false},shadowMap:{enabled:true},
    getRenderTarget:()=>current,getActiveCubeFace:()=>index,getActiveMipmapLevel:()=>level,
    setRenderTarget(t:T.WebGLRenderTarget|null,i=0,l=0){current=t;index=i;level=l;},
    render(s:T.Scene,c:T.Camera){
      expect(r.xr.enabled||r.shadowMap.enabled).toBe(false);
      expect([clear.getHex(),alpha]).toEqual([0,0]);
      draws.push({face:index,from:c.getWorldPosition(new T.Vector3()).toArray(),
        geo:s.children.map(m=>(m as T.Mesh).geometry),mips:current!.texture.mipmapsAutoUpdate});
    }};
  return {renderer:r as unknown as T.WebGLRenderer,b,model,recipe,draws,old};
}

it("uses a checked drawing and places the red post in water at the foot of the bank",()=>{
  const r=checked(mirrorScene()),post=r.studio!.blocks[0],soil=fieldReader(r).top;
  expect(checked(JSON.parse(recipeText(r)))).toEqual(r);
  expect(post.y).toBeLessThan(3950);
  expect(soil(post.x+post.w/2,post.z+post.d)).toBeLessThan(3950);
  expect(soil(post.x+post.w/2,post.z-250)).toBeGreaterThan(3950);
  expect(waterMirrorPars).toContain("textureLod(bankPlane");
  expect(waterMirrorPars).not.toMatch(/bankRead|samplerCube bank[AB]/);
  expect(waterMirrorPars).not.toContain("bankDepth");
  const wall=bankWalls(r,bankPlaces(r)[0])[0];
  expect(wall.x).toBe(0);
  expect(wall.y+13).toBeCloseTo(7.42);
  expect(wall.z).toBeCloseTo(0);
  expect(wall.w).toBeCloseTo(.3);
  expect(bankBytes(256)).toBe(3670008);
  expect(bankBytes(512)).toBe(14680056);
});

it("reflects each off-axis eye about the drawing's own plane, even on a tilted table",()=>{
  const model=new T.Group();
  model.scale.setScalar(.16);model.rotation.set(.7,.2,-.1);model.position.set(.2,1.3,-.75);
  model.updateMatrixWorld();
  const inverse=model.matrixWorld.clone().invert(),level=3.95;
  const foot=new T.Vector3(-14,level,7.42),top=foot.clone().setY(7.15);
  for(const x of [-.032,.032]){
    const eye=new T.PerspectiveCamera(80,1,.01,100),reflection=new T.PerspectiveCamera();
    eye.setViewOffset(1000,1000,Math.sign(x)*45,0,1000,1000);
    eye.position.set(-14+x,5.62,21.4).applyMatrix4(model.matrixWorld);
    eye.lookAt(model.localToWorld(foot.clone()));
    eye.updateMatrixWorld();
    mirrorEye(eye,reflection,inverse,level);
    for(const point of [foot,top]){
      const expected=point.clone().setY(2*level-point.y).applyMatrix4(model.matrixWorld).project(eye);
      expect(point.clone().project(reflection).distanceTo(expected)).toBeLessThan(1e-10);
      // The wider picture: this eye's own view, all four sides moved outward alike.
      mirrorEye(eye,reflection,inverse,level,1.12);
      const wider=point.clone().project(reflection);
      expect(wider.x*1.12).toBeCloseTo(expected.x,10);
      expect(wider.y*1.12).toBeCloseTo(expected.y,10);
      mirrorEye(eye,reflection,inverse,level);
    }
  }
});

it("changes water in a quarter of a second, never through a picture without a reflection, and skips a steep reach",()=>{
  const recipe=mirrorScene(),places=bankPlaces(recipe);
  const pond=places[0],lake=places.find(p=>p.z<0)!;
  const plane=new PlaneMirror(surroundInputs()),eye=new T.Vector3(pond.x,5,pond.z);
  for(let i=0;i<10;i++)expect(plane.select([pond,lake],eye,.05)).toBe(pond);
  expect(plane.status.share).toBeCloseTo(1);
  eye.set(lake.x,5,lake.z);
  // Down to half with the old one, taken over there, and up again with the new one.
  const seen=Array.from({length:7},()=>[plane.select([pond,lake],eye,.05),+plane.status.share.toFixed(3)]);
  expect(seen).toEqual([[pond,.8],[pond,.6],[pond,.5],[lake,.5],[lake,.7],[lake,.9],[lake,1]]);
  const river=recipe.studio!.marks.find(m=>m.kind==="river")!;
  river.points=[[1000,1000,8500],[11000,1000,3950]];
  expect(bankPlaces(recipe).filter(p=>p.x>0).every(p=>!p.surface)).toBe(true);
  plane.dispose();
});

it("keeps its water while an eye sways midway between two ponds, and changes it once for somebody who walks over",()=>{
  const pool=(id:number,x:number)=>({x,y:4,z:0,radius:2,surface:{id,x,z:0,radius:2,river:false}}) as unknown as ReturnType<typeof bankPlaces>[number];
  const a=pool(1,-5),b=pool(2,5),plane=new PlaneMirror(surroundInputs()),eye=new T.Vector3(-.03,5.6,0);
  let changes=0,least=1,at=plane.select([a,b],eye,1/72);
  const look=(x:number)=>{
    eye.x=x;
    const now=plane.select([a,b],eye,1/72);
    if(now!==at)changes++;
    at=now;least=Math.min(least,plane.status.share);
  };
  // Ten seconds of a head that isn't quite still.
  for(let i=0;i<720;i++)look(.03*Math.sin(i*2*Math.PI/72));
  expect([changes,least]).toEqual([0,1]);
  for(let x=0;x<3;x+=1.4/72)look(x);
  expect([changes,at===b]).toEqual([1,true]);
  expect(least).toBeCloseTo(.5);
  expect(plane.status.share).toBe(1);
  // Out of reach of both it goes by itself, and a step back and forth there doesn't take it either.
  for(let i=0;i<720;i++)look(18.7+.2*Math.sin(i*2*Math.PI/72));
  expect([changes,plane.status.share]).toEqual([1,1]);
  for(let i=0;i<72;i++)look(21);
  expect([at,plane.status.share]).toEqual([undefined,0]);
  plane.dispose();
});

it("counts the mirror into a speed test: its draws and triangles, its graphics time, and whether it was there",()=>{
  type Inside={clockStarts(r:unknown,c:unknown):void;drawnIn(r:unknown):{calls:number;triangles:number}};
  const clock=new TestClock(),begin=vi.spyOn(clock.gpu,"begin").mockImplementation(()=>{});
  const plane={calls:7,triangles:900,count:1},f=Object.assign(Object.create(Forge.prototype),{testClock:clock,surroundings:{plane}}) as unknown as Inside;
  const r={info:{render:{calls:100,triangles:5000}},xr:{isPresenting:false,enabled:true},getRenderTarget:()=>null,getContext:()=>({})};
  expect(f.drawnIn(r)).toEqual({calls:107,triangles:5900});
  // Kept from the picture before: there, but nothing was drawn for it.
  Object.assign(plane,{calls:0,triangles:0});
  expect(f.drawnIn(r)).toEqual({calls:100,triangles:5000});
  plane.count=0;f.drawnIn(r);f.drawnIn(r);
  expect([clock.takeMirrored(),clock.takeMirrored()]).toEqual([.5,null]);
  f.clockStarts(r,{});
  expect(begin).not.toHaveBeenCalled();
  Object.assign(f,{sceneFrame(){}});
  f.clockStarts(r,{});
  expect(begin).toHaveBeenCalledTimes(1);
});

it("packs immutable ground once, drops submerged tiles and refreshes after an edit",()=>{
  const ground=new MirrorGround(),center=new T.Vector3();
  const tile=(y:number)=>{
    const g=new T.BoxGeometry().translate(0,y,0);
    g.computeBoundingBox();
    g.userData.fullCount=g.index!.count;
    return new T.Mesh(g);
  };
  const a=tile(1),b=tile(2),low=tile(-2);
  const first=ground.collect([a,b,low],center,0);
  expect(first).toHaveLength(1);
  expect(first[0].geometry.index!.count).toBe(a.geometry.index!.count*2);
  expect(first[0].geometry.index!.getX(a.geometry.index!.count)).toBe(a.geometry.attributes.position.count);
  expect(ground.collect([a,b,low],center,0)[0]).toBe(first[0]);
  expect(ground.collect([a,tile(3),low],center,0)[0]).not.toBe(first[0]);
  ground.dispose();
});

it("lets go of the old world's hills in the first picture of another one, and of nothing where the same world is edited",()=>{
  const ground=new MirrorGround(),center=new T.Vector3();
  const world=(y:number)=>Array.from({length:6},(_,i)=>{
    const g=new T.BoxGeometry().translate(40*i,y,0);
    g.computeBoundingBox();
    g.userData.fullCount=g.index!.count;
    return new T.Mesh(g);
  });
  const height=(m:T.Mesh)=>m.geometry.boundingSphere!.center.y;
  // As the Forge hands them over: they can be gone through only once.
  const old=world(1),collect=(tiles:T.Mesh[])=>ground.collect(new Set(tiles).values(),center,0);
  const before=collect(old);
  expect(before.length).toBeGreaterThan(2);
  expect(before.every(m=>height(m)===1)).toBe(true);
  // A stroke replaces two tiles: the rest stays as it was packed, and one piece is renewed in each picture.
  const edited=old.slice();
  edited[0]=world(3)[0];edited[5]=world(3)[5];
  const kept=collect(edited);
  expect(kept.filter(m=>before.includes(m))).toHaveLength(before.length-1);
  // Another world in the same page.
  const next=collect(world(2));
  expect(next.map(height)).toEqual(before.map(()=>2));
  ground.dispose();
});

it("draws the whole hill behind the shore, its far part from the coarser cuts",()=>{
  const ground=new MirrorGround(),center=new T.Vector3(0,0,0);
  // 8 triangles in full, then 4 for the middle distance, then 2 far away.
  const tile=(z:number,errors=[.01,.02])=>{
    const n=8+4+2,pos=new Float32Array(9*n).map((_,i)=>i%3===2?z:i%3===1?1+i%5:i%4);
    const g=new T.BufferGeometry();
    g.setAttribute("position",new T.BufferAttribute(pos,3));
    g.setAttribute("normal",new T.BufferAttribute(new Float32Array(9*n),3));
    g.setIndex(Array.from({length:3*n},(_,i)=>i));
    g.computeBoundingBox();
    Object.assign(g.userData,{fullCount:24,horizon:36,errors});
    return new T.Mesh(g);
  };
  const count=(list:T.Mesh[])=>list.reduce((n,m)=>n+m.geometry.index!.count/3,0);
  // One piece is renewed in each picture.
  const triangles=(...tiles:T.Mesh[])=>{for(let i=0;i<8;i++)ground.collect(tiles,center,0);return count(ground.collect(tiles,center,0));};
  expect(triangles(tile(-20))).toBe(8);
  expect(triangles(tile(-70))).toBe(2);
  expect(triangles(tile(-500))).toBe(2);
  // A rough hill keeps as much of its shape as the distance shows.
  expect(triangles(tile(-70,[.05,.4]))).toBe(4);
  expect(triangles(tile(-70,[.3,.9]))).toBe(8);
  expect(triangles(tile(-20),tile(-70),tile(-90))).toBe(12);
  // No swapping back and forth for one who stands on the edge of the near ring.
  const edge=tile(-47);
  expect(triangles(edge)).toBe(8);
  center.z=5;expect(triangles(edge)).toBe(8);
  center.z=12;expect(triangles(edge)).toBe(2);
  center.z=5;expect(triangles(edge)).toBe(2);
  ground.dispose();
  // A walk toward the hill: never more than one new piece in a picture, and never a hole.
  const hill=Array.from({length:30},(_,i)=>tile(-10-i*7));
  let before=ground.collect(hill,center.set(0,0,0),0),most=0,changes=0;
  for(let z=0;z>-150;z-=.5){
    const now=ground.collect(hill,center.set(0,0,z),0),fresh=now.filter(m=>!before.includes(m)).length;
    most=Math.max(most,fresh);changes+=fresh;
    const drawn=new Set(now.flatMap(m=>Array.from({length:m.geometry.attributes.position.count},(_,i)=>m.geometry.attributes.position.getZ(i))));
    for(let i=0;i<30;i++)expect(drawn.has(-10-i*7)).toBe(true);
    before=now;
  }
  expect(most).toBe(1);
  expect(changes).toBeGreaterThan(10);
  ground.dispose();
});

it("draws both smaller eyes in one pass before the main visibility pass",()=>{
  const {renderer,b,model,recipe,old}=setup();
  const scene=new T.Scene();scene.add(model);
  const u=surroundInputs(),plane=new PlaneMirror(u),camera=new BankCamera(bankTarget(256));
  const pool=bankPlaces(recipe)[0];
  expect(pool.surface?.radius).toBe(7.4);
  expect(bankPlaces(recipe).filter(p=>p.x>0).every(p=>p.surface?.river)).toBe(true);
  expect(bankPlaces(recipe).filter(p=>p.z<0).every(p=>p.surface&&!p.surface.river)).toBe(true);
  // Mirror geometry in drawing space, immediately in front of both eyes.
  model.position.y=0;model.scale.setScalar(1);model.updateMatrixWorld();
  pool.x=pool.surface!.x=0;pool.z=pool.surface!.z=-9;
  const eyes=[new T.PerspectiveCamera(),new T.PerspectiveCamera()];
  eyes.forEach((eye,i)=>{
    eye.viewport=new T.Vector4(800*i,0,800,900);
    eye.position.set(i*.064,5.45,0);eye.updateMatrixWorld();
  });
  const pair=new T.ArrayCamera(eyes);
  Object.assign(renderer.xr,{isPresenting:true,getCamera:()=>pair});
  Object.assign(renderer,{info:{autoReset:true,render:{calls:0,triangles:0}},getDrawingBufferSize:(v:T.Vector2)=>v.set(1600,900)});
  let visits=0;
  const prior=scene.onBeforeRender=()=>{visits++;};
  const seen:number[][]=[];
  const tile=new T.Mesh(new T.BoxGeometry().translate(0,5,-5));
  const tree=new T.InstancedMesh(new T.BoxGeometry(),new T.MeshBasicMaterial(),2);
  for(let i=0;i<2;i++)tree.setMatrixAt(i,new T.Matrix4().makeTranslation(i,5,-6));
  b.planting.batches.set("pair test",tree);
  renderer.render=(scene)=>{
    if(!seen.length)expect(visits).toBe(0);
    expect(renderer.xr.enabled||renderer.shadowMap.enabled).toBe(false);
    const target=renderer.getRenderTarget()!;
    expect(target.texture.generateMipmaps).toBe(true);
    expect(target.texture.minFilter).toBe(T.LinearMipmapLinearFilter);
    for(const source of [tile,tree]){
      const pair=scene.children.find(m=>(m as T.Mesh).geometry===source.geometry) as T.InstancedMesh;
      expect(pair.count).toBe(source===tile?2:4);
      expect(pair.instanceMatrix.meshPerAttribute).toBe(2);
      expect((pair.material as T.ShaderMaterial).vertexShader).toContain("gl_InstanceID");
    }
    expect(tree.instanceMatrix.meshPerAttribute).toBe(1);
    seen.push(target.viewport.toArray());
    renderer.info.render.calls=7;renderer.info.render.triangles=900;
    times.push("mirror");
  };
  // The clock of a speed test runs before the mirror draws, and before the main picture asks for it.
  const times:string[]=[];
  plane.starts=(r,eye)=>{expect(r===renderer&&eye===pair).toBe(true);times.push("clock");};
  plane.schedule(renderer,pool,camera,b,model,[tile]);
  const render=()=>scene.onBeforeRender(renderer,scene,pair,new T.BufferGeometry(),new T.MeshBasicMaterial(),new T.Group());
  render();render();
  expect(seen).toEqual([[0,0,688,384]]);
  expect(times).toEqual(["clock","mirror"]);
  expect(plane.triangles).toBe(900);
  expect(visits).toBe(2);
  expect(plane.status).toMatchObject({eyes:2,frames:1,calls:7,width:688,height:384});
  expect(u.bankPlaneWide.value).toBe(1.12);
  expect(renderer.getRenderTarget()).toBe(old);
  expect(renderer.xr.enabled&&renderer.shadowMap.enabled).toBe(true);
  expect(u.bankPlane.value).toBeTruthy();
  expect(u.bankPlaneArea.value.y).toBeCloseTo(3.95);
  const frame=()=>{
    plane.clear();
    plane.schedule(renderer,pool,camera,b,model,[tile]);
    render();
  };
  frame();
  expect(plane.status).toMatchObject({frames:1,calls:0,reused:true});
  expect(plane.triangles).toBe(0);
  expect(u.bankPlaneArea.value.w).toBeGreaterThan(0);
  frame();
  expect(plane.status.frames).toBe(2);
  for(const eye of eyes){eye.position.x+=.02;eye.updateMatrixWorld();}
  frame();
  expect(plane.status.frames).toBe(3);
  for(const eye of eyes){eye.rotation.y=Math.PI;eye.updateMatrixWorld();}
  frame();
  expect(plane.status).toMatchObject({frames:3,calls:0,reused:false});
  expect(u.bankPlaneArea.value.w).toBe(0);
  // A small pond behind us is nearer, and the long river's broad
  // enclosing disc surrounds the eye. Only the far pond is visible.
  const behind={...pool,z:-3,surface:{id:3,x:0,z:-3,radius:1,river:false}};
  const river={...pool,z:-2,surface:{id:2,x:0,z:-2,radius:18,river:true,
    reach:[{x:0,z:-4,radius:1},{x:0,z:-9,radius:1}]}};
  const far={...pool,z:9,surface:{id:4,x:0,z:9,radius:3,river:false}};
  const pick=new PlaneMirror(surroundInputs());
  let selected;
  plane.clear();
  plane.schedule(renderer,visible=>{
    selected=pick.select([behind,river,far],eyes[0].position,.05,visible);
    return undefined;
  },camera,b,model,[]);
  render();
  expect(selected).toBe(far);
  pick.dispose();
  plane.dispose();camera.dispose();
  expect(u.bankPlane.value).toBeNull();
  expect(scene.onBeforeRender).toBe(prior);
});

it("borrows scenery in drawing space and restores the active face even on failure",()=>{
  const {renderer,b,model,recipe,draws,old}=setup();
  const target=bankTarget(128),camera=new BankCamera(target),site=bankPlaces(recipe)[0];
  const hand=new T.Mesh(),land=new T.Mesh();
  model.add(hand,land);
  const box=b.captureObjects()[0],matrix=box.matrixWorld.clone();
  camera.face(renderer,target,3,site,b,model,[land]);
  const frame=draws[0];
  // The ground has the floor of the woods and the paint of the real one, from the same map.
  const inks=()=>(camera as unknown as {light:Record<string,{value:any}>}).light;
  expect(inks().landLayers.value).toBe(b.pigments.layers.value);
  expect(inks().landPainted.value).toBe(true);
  expect(inks().landSlopes.value).toEqual(b.pigments.slopes);
  expect(inks().landPlain.value.w).toBe(b.state.surface==="natural"?0:1);
  expect(frame.from).toEqual([site.x,site.y,site.z]);
  expect(frame.geo).toContain(box.geometry);
  expect(frame.geo).toContain(land.geometry);
  expect(frame.geo).not.toContain(hand.geometry);
  expect(frame.geo).not.toContain((model.getObjectByName("forge-water") as T.Mesh).geometry);
  expect(box.matrixWorld).toEqual(matrix);
  renderer.render=()=>{throw Error("capture failed");};
  expect(()=>camera.face(renderer,target,0,site,b,model,[land])).toThrow("capture failed");
  expect(renderer.getRenderTarget()).toBe(old);
  expect(renderer.getClearColor(new T.Color()).getHex()).toBe(0x998877);
  expect(renderer.getClearAlpha()).toBe(1);
  expect(renderer.getActiveCubeFace()).toBe(2);expect(renderer.getActiveMipmapLevel()).toBe(1);
  expect(renderer.xr.enabled&&renderer.shadowMap.enabled).toBe(true);
});

it("takes no cube for water alone",()=>{
  const {renderer,b,model,recipe,draws}=setup(),m=new Surroundings(b,model,new LocalReflection());
  const eye=new T.Vector3(-14,5.6,21);
  for(let i=0;i<48;i++)m.step(renderer,[],recipe,eye,1/72,false);
  expect(m.status.wanted).toHaveLength(0);
  expect(draws).toHaveLength(0);
  m.dispose();
});

it("keeps the tree whose tip reflects in the pond and rejects a tree far to the side",()=>{
  const pool={x:0,y:.09,z:-5,radius:1,surface:{id:1,x:0,z:-5,radius:1,river:false}};
  const eye=new T.Vector3(0,-2,0);
  const tree=new T.Sphere(new T.Vector3(0,2,-10),.5);
  expect(reachesWater(eye,tree,pool)).toBe(true);
  tree.center.x=16;
  expect(reachesWater(eye,tree,pool)).toBe(false);
});

it("waits through edits, never shows a partial cube, then idles and replaces the missing tree",()=>{
  const {renderer,b,model,recipe,draws}=setup(),room=new LocalReflection(),inputs=room.outside!,m=new Surroundings(b,model,room);
  const eye=new T.Vector3(-14,5.6,21);
  b.atmosphere.rain.uniforms.rainMap.value=new T.Texture();
  let current=recipe;
  const tick=(blocked=false)=>m.step(renderer,[],current,eye,1/72,blocked);
  tick();
  for(let i=0;i<12;i++)tick(true);
  expect(draws.length).toBe(0);
  for(let i=0;i<32&&draws.length<5;i++)tick();
  expect(draws.length).toBe(5);
  expect(inputs.bankA.value).toBeNull();
  tick();tick();
  expect(draws.slice(0,6).map(d=>d.face)).toEqual([0,1,2,3,4,5]);
  expect(draws.slice(0,6).map(d=>d.mips)).toEqual([false,false,false,false,false,true]);
  const first=inputs.bankA.value;
  expect(first).toBeTruthy();
  for(let i=0;i<90;i++)tick();
  const count=draws.length;
  eye.x+=3;
  for(let i=0;i<24;i++)tick();
  expect(draws.length).toBe(count);
  const from=bankPlaces(recipe)[0];
  current=structuredClone(recipe);
  current.studio!.plants!.push({kind:"pine",x:70000,z:0,scale:100});
  expect(bankStamp(current,from)).toBe(bankStamp(recipe,from));
  const dusk=structuredClone(current);
  dusk.studio!.atmosphere!.minutes=1100;
  expect(bankStamp(dusk,from)).not.toBe(bankStamp(current,from));
  for(let i=0;i<24;i++)tick();
  expect(draws.length).toBe(count);
  current=structuredClone(current);
  current.studio!.plants!.shift();
  expect(bankStamp(current,from)).not.toBe(bankStamp(recipe,from));
  for(let i=0;i<10;i++)tick();
  expect(draws.length).toBe(count);
  for(let i=0;i<72;i++)tick();
  expect(inputs.bankA.value).not.toBe(first);
  expect(m.status.side).toBe(512);
  expect(m.bytes).toBeLessThanOrEqual(3*bankBytes(512));
  // Both devices can compare both sizes without a partial picture,
  // then go back to their own default.
  for(const xr of [true,false]){
    renderer.xr.isPresenting=xr;
    for(const override of [undefined,xr?512:256,undefined] as const){
      const side=override??(xr?256:512);
      m.trialSide=override;
      tick();
      expect(m.status.side).toBe(side);
      expect(inputs.bankA.value).toBeNull();
      for(let i=0;i<40;i++)tick();
      expect(inputs.bankA.value?.image).toMatchObject(Array.from({length:6},()=>({width:side,height:side})));
      expect(inputs.bankStrength.value.x).toBe(1);
      expect(m.bytes).toBeLessThanOrEqual(3*bankBytes(side));
    }
  }
  m.dispose();
  expect(m.bytes).toBe(0);
});

it("does not wait forever for a disabled outdoor capture and resumes it when enabled",()=>{
  const {renderer,b,model,recipe}=setup(), m=new Surroundings(b,model,new LocalReflection());
  b.atmosphere.rain.uniforms.rainMap.value=new T.Texture();
  const eye=new T.Vector3(-14,5.62,21.4);
  const tick=()=>m.step(renderer,[],recipe,eye,1/15,false);
  m.enabled=false;
  for(let i=0;i<30;i++)tick();
  expect(m.status.wanted.length).toBeGreaterThan(0);
  expect(m.busy).toBe(false);
  m.enabled=true;
  expect(m.busy).toBe(true);
  for(let i=0;i<10;i++)tick();
  expect(m.busy).toBe(false);
  expect(m.status.photos).toHaveLength(1);
  m.dispose();
});

it("settles the trial views including the wet road, then reuses the pool on returning to the post",()=>{
  const {renderer,b,model,recipe,draws}=setup(),probe=new LocalReflection();
  const m=new Surroundings(b,model,probe);
  const rain=b.atmosphere.rain;
  rain.uniforms.rainMap.value=new T.Texture();
  const eye=new T.Vector3();
  for(const [x,z] of [[-14,21.4],[-11,21.4],[-14,17.7],[-6.4,20.2],[-22,21.1],
    [14.9,22],[17.9,22],[-15.3,-2.8],[-12.3,-2.8],[14.3,-10.1],[17.3,-10.1],[-14,21.4]]){
    eye.set(x,5.62,z);
    const tick=()=>m.step(renderer,[],recipe,eye,1/72,false);
    for(let i=0;i<42;i++)tick();
    expect(m.busy).toBe(false);
    expect(m.status.wanted.length).toBeGreaterThan(0);
    expect(m.status.photos.length).toBeLessThanOrEqual(2);
    expect(m.u.bankStrength.value.x).toBe(1);
    expect(rain.mirror!.rainBank.value).toBe(m.u.bankA.value);
    const n=draws.length;
    eye.y=4.76;
    for(let i=0;i<16;i++)tick();
    expect(draws).toHaveLength(n);
  }
  expect(m.u.bankFromA.value.toArray()).toEqual([-14,4.04,13,7.4]);
  m.dispose();
});

it("takes one outdoor picture for rain, then borrows each kind of room picture without recapturing",()=>{
  const {renderer,b,model,recipe,draws}=setup(),room=new LocalReflection(),inputs=room.outside!,m=new Surroundings(b,model,room);
  const eye=new T.Vector3(14.9,5.62,22),u=room.uniforms;
  const rain=b.atmosphere.rain,wet=rain.mirror!;
  const water=(model.getObjectByName("forge-water") as T.Mesh).material;
  const uniforms=((Array.isArray(water)?water[0]:water) as T.ShaderMaterial).uniforms;
  rain.uniforms.rainMap.value=new T.Texture();
  const tick=()=>m.step(renderer,[],recipe,eye,1/72,false);
  const places=bankPlaces(recipe);
  expect(places.filter(p=>p.x<0&&p.z<0).length).toBeGreaterThan(1);
  expect(places.filter(p=>p.x>0).length).toBeGreaterThan(1);
  for(let i=0;i<48;i++)tick();
  expect(draws.length).toBe(6);
  expect(inputs.bankStrength.value.toArray()).toEqual([1,0]);
  expect(inputs.bankA.value).toBeTruthy();
  expect(wet.rainBank.value).toBe(inputs.bankA.value);
  expect(uniforms.rainBank.value).toBeNull();
  const cube=new T.CubeTexture();
  u.roomCube.value=cube;u.roomReady.value=true;
  u.roomCentre.value.copy(eye);u.roomExtent.value.set(3,2,4);
  tick();
  expect(wet.rainBank.value).toBe(cube);
  expect(uniforms.rainBank.value).toBe(cube);
  expect(inputs.bankA.value).not.toBe(cube);
  expect(wet.rainHalf.value.toArray()).toEqual([3,2,4]);
  u.roomReady.value=false;u.roomAuto.value=true;
  u.roomBox.value.copy(eye);u.roomHalf.value.set(2,3,4);
  u.roomTurn.value.set(0,1,0,0);u.roomOffsetNow.value.set(.25,0,0);
  tick();
  expect(wet.rainFrom.value.x).toBeCloseTo(eye.x+.25);
  expect(wet.rainTurn.value.toArray()).toEqual([0,1]);
  expect(u.roomBox.value).toEqual(eye);
  expect(draws.length).toBe(6);
  m.enabled=false;tick();
  expect(wet.rainBank.value).toBeNull();
  expect(u.roomCube.value).toBe(cube);
  u.roomAuto.value=false;
  m.enabled=true;tick();
  expect(wet.rainBank.value).toBe(inputs.bankA.value);
  expect(uniforms.rainBank.value).toBeNull();
  expect(draws.length).toBe(6);
  m.dispose();
  expect(wet.rainBank.value).toBeNull();
  expect(wet.rainFrom.value.w).toBe(0);
  expect(u.roomCube.value).toBe(cube);
});

function compile(mesh:T.Mesh,renderer:T.WebGLRenderer,kind:"physical"|"standard"|"phong"){
  const m=mesh.material as T.Material;
  mesh.onBeforeRender(renderer,new T.Scene(),new T.PerspectiveCamera(),mesh.geometry,m,new T.Group());
  const shader={...T.ShaderLib[kind],uniforms:{}} as T.WebGLProgramParametersWithUniforms;
  m.onBeforeCompile(shader,renderer);
  return shader;
}

it("uses a single outdoor read for the finish row, keeps it out of water and bypasses matt paint",()=>{
  const {renderer,b,model,recipe,draws}=setup(),probe=new LocalReflection();
  const u=probe.outside!,surround=new Surroundings(b,model,probe);
  const gallery=materialStand(model,probe,b.water.sky);
  const eye=new T.Vector3(-14,5.6,18);
  b.atmosphere.rain.uniforms.rainMap.value=new T.Texture();
  model.updateMatrixWorld();
  for(const finish of ["Metal","Paint"])for(const v of steps){
    const ball=gallery.getObjectByName(finish+" "+v) as T.Mesh;
    const s=compile(ball,renderer,"standard");
    if(v>=.6){
      expect(s.fragmentShader).not.toContain("bankA");
      continue;
    }
    expect(s.uniforms.bankA).toBe(u.bankA);
    expect(s.fragmentShader.match(/textureLod\(photoMap,/g)).toHaveLength(1);
    expect(s.fragmentShader).toContain("diffuseColor.rgb,metalnessFactor");
    expect(s.fragmentShader).toContain("reflectedLight.indirectSpecular=mix");
    expect(s.fragmentShader).toContain("reflectedLight.directSpecular + reflectedLight.indirectSpecular");
  }
  const pane=gallery.getObjectByName("Glass pane") as T.Mesh<T.PlaneGeometry,T.ShaderMaterial>;
  expect(pane.material.uniforms.roomCube).toBe(probe.uniforms.roomCube);
  expect(pane.material.uniforms.bankA).toBe(u.bankA);
  const water=(model.getObjectByName("forge-water") as T.Mesh).material;
  for(const part of Array.isArray(water)?water:[water]){
    const uniforms=(part as T.ShaderMaterial).uniforms;
    expect(uniforms.bankA).toBeUndefined();
    expect(uniforms.bankPlane).toBe(u.bankPlane);
  }
  for(let i=0;i<36;i++)surround.step(renderer,[],recipe,eye,1/72,false);
  expect(b.atmosphere.rain.mirror!.rainBank.value).toBe(u.bankA.value);
  expect(u.bankOpen.value).toBe(true);
  expect(draws.every(d=>!d.geo.includes(pane.geometry))).toBe(true);
  const count=draws.length;
  for(let i=0;i<12;i++)surround.step(renderer,[],recipe,eye,1/72,false);
  expect(draws).toHaveLength(count);
  surround.dispose();
});

it("picks up a newly glossy part without water, keeps its earlier hooks, and never feeds the outdoor image into a room capture",()=>{
  const {renderer,b,model,recipe,draws}=setup(),probe=new LocalReflection();
  const u=probe.outside!,surround=new Surroundings(b,model,probe);
  const dry=structuredClone(recipe);
  dry.studio!.blocks=[];
  dry.studio!.marks=[];
  dry.studio!.paint=undefined;
  dry.studio!.climate=undefined;
  b.apply(dry.studio!);
  const eye=new T.Vector3(1,5.65,1);
  const run=()=>{for(let i=0;i<32;i++)surround.step(renderer,[],dry,eye,1/72,false);};
  run();
  expect(draws).toHaveLength(0);
  const paint=new T.MeshStandardMaterial({roughness:.8});
  const hook=vi.fn();
  paint.onBeforeCompile=hook;
  const m=new T.Mesh(new T.BoxGeometry(.12,.12,.12),paint);
  m.geometry.computeBoundingSphere();
  model.add(m);
  model.updateMatrixWorld();
  expect(compile(m,renderer,"standard").uniforms.bankA).toBeUndefined();
  paint.roughness=.2;
  const shaded=compile(m,renderer,"standard");
  expect(hook).toHaveBeenCalledTimes(2);
  expect(shaded.uniforms.bankSmall.value).toBe(true);
  expect(shaded.uniforms.bankA).toBe(u.bankA);
  run();
  expect(draws).toHaveLength(6);
  expect(draws[0].from).toEqual([0,5.35,0]);
  expect(u.bankOpen.value).toBe(true);
  const keep=u.bankA.value;
  renderer.clear=()=>{};
  const visible:boolean[]=[];
  renderer.render=()=>{visible.push(u.bankOpen.value);};
  probe.schedule(site("Probe"));
  for(let i=0;i<6;i++)probe.step(renderer,model,1,()=>[m],0);
  expect(visible).toEqual(Array(6).fill(false));
  expect(u.bankOpen.value).toBe(true);
  expect(probe.uniforms.roomReady.value).toBe(true);
  expect(probe.uniforms.roomCube.value).not.toBe(keep);
  expect(u.bankA.value).toBe(keep);
  probe.schedule(undefined,true);surround.dispose();
});

it("reflects from the first picture on: while trees wait for theirs, while ground arrives and during a stroke",()=>{
  const {b,model,recipe,renderer}=setup();
  const scene=new T.Scene();scene.add(model);
  model.scale.setScalar(1);model.position.y=0;model.updateMatrixWorld();
  const probe=new LocalReflection(),outside=new Surroundings(b,model,probe),u=probe.outside!;
  const eye=new T.PerspectiveCamera(65,1,.1,120);
  eye.position.set(-14,5.6,21);eye.lookAt(-14,3.9,13);eye.updateMatrixWorld();
  Object.assign(renderer,{info:{autoReset:true,render:{calls:2}},getRenderTarget:()=>null,
    getDrawingBufferSize:(v:T.Vector2)=>v.set(800,800)});
  let taking=true;
  Object.defineProperty(b.planting.cards,"taking",{get:()=>taking});
  let blocked=false;
  const draw=()=>{
    outside.step(renderer,[],recipe,eye.position,1/72,blocked);
    scene.onBeforeRender(renderer,scene,eye,new T.BufferGeometry(),new T.MeshBasicMaterial(),model);
  };
  // The renderer is only known from the second step on.
  draw();draw();
  expect(outside.plane!.frames).toBe(1);
  expect(u.bankPlaneBlend.value.x).toBe(1);
  for(let i=0;i<20;i++)draw();
  expect(outside.plane!.frames).toBe(21);
  expect(outside.status.faces).toBe(0);
  taking=false;blocked=true;
  for(let i=0;i<20;i++)draw();
  expect(outside.plane!.frames).toBe(41);
  expect(u.bankPlaneArea.value.w).toBeGreaterThan(0);
  expect(outside.status.faces).toBe(0);
  // A jump to the lake while its ground still streams in: there in the next picture, not half a second later.
  eye.position.set(-15.3,5.6,-2.8);eye.lookAt(-16,3.9,-14);eye.updateMatrixWorld();
  draw();
  expect(outside.plane!.status.water).toBe(3);
  expect(u.bankPlaneBlend.value.x).toBe(1);
  // Looking up at the sky for a second and down again: still there.
  eye.lookAt(-15.3,50,-2.9);eye.updateMatrixWorld();
  for(let i=0;i<72;i++)draw();
  expect(u.bankPlaneArea.value.w).toBe(0);
  eye.lookAt(-16,3.9,-14);eye.updateMatrixWorld();
  draw();
  expect(u.bankPlaneArea.value.w).toBeGreaterThan(0);
  expect(u.bankPlaneBlend.value.x).toBe(1);
  outside.dispose();
});

it("offers the rolling sea without a pond, at rest level only, and releases it on dry land",()=>{
  const {b,model,recipe,renderer}=setup();
  const scene=new T.Scene();scene.add(model);
  model.scale.setScalar(1);model.position.y=0;model.updateMatrixWorld();
  const probe=new LocalReflection(),outside=new Surroundings(b,model,probe);
  const s=recipe.studio!;
  s.marks=[];s.sea=4000;s.ocean=true;s.paint!.waterFX!.surf=60;
  b.apply(s);
  b.refreshPlants(true);
  const sea=model.getObjectByName("forge-sea") as T.Mesh<T.BufferGeometry,T.ShaderMaterial>;
  expect(sea?.visible).toBe(true);
  expect(sea.material.uniforms.bankPlane).toBe(probe.outside!.bankPlane);
  const eye=new T.PerspectiveCamera(65,1,.1,120);
  eye.position.set(0,5.6,0);eye.updateMatrixWorld();
  Object.assign(renderer,{info:{autoReset:true,render:{calls:2}},getRenderTarget:()=>null,
    getDrawingBufferSize:(v:T.Vector2)=>v.set(800,800)});
  const draw=()=>{
    outside.step(renderer,[],recipe,eye.position,.05,false);
    scene.onBeforeRender(renderer,scene,eye,new T.BufferGeometry(),new T.MeshBasicMaterial(),model);
  };
  const coast=b.water.coast;
  coast.data.fill(255);coast.texture.needsUpdate=true;
  for(let i=0;i<24;i++)draw();
  expect(outside.plane!.status.water).toBe(-1);
  expect(probe.outside!.bankPlaneArea.value.y).toBeCloseTo(4);
  expect(probe.outside!.bankPlaneBlend.value.toArray()).toEqual([1,2]);
  expect(sea.material.fragmentShader).toContain("planeRead(");
  const frames=outside.plane!.frames;
  coast.data.fill(0);coast.texture.needsUpdate=true;
  draw();
  expect(outside.plane!.frames).toBe(frames);
  expect(probe.outside!.bankPlaneArea.value.w).toBe(0);
  outside.dispose();
});
