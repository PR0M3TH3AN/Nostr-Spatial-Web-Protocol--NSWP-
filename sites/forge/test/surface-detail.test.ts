import {afterEach, expect, it, vi} from "vitest";
import * as T from "three";
import {fineTiles, side} from "../src/surface-tiles.js";
import {sheetBytes} from "../src/close-tiles.js";
import {starterMaterials} from "../src/finish-presets.js";

afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); vi.restoreAllMocks(); });

it("makes four repeatable, distinct sheets with neutral filtered slopes and visible relief", () => {
  const pixels = fineTiles();
  expect(pixels.length).toBe(4*4*256*256);
  expect(Buffer.compare(pixels, fineTiles())).toBe(0);
  const n = side*side, energies: number[] = [];
  for (let k=0; k<4; k++) {
    const sum=[0,0,0,0], energy=[0,0,0,0];
    let seam=0, inside=0;
    const macro=new Float32Array(256);
    for (let i=0; i<n; i++) {
      const p = 4*(k*n+i);
      for (let c=0; c<4; c++) {
        const d = pixels[p+c]-128;
        sum[c] += d/n;
        energy[c] += d*d/n;
      }
      // Average out features smaller than 31 mm. Grain alone fails here.
      macro[((i>>12)<<4)+((i%side)>>4)]+=(pixels[p+2]-128)/256;
      const l = i%side ? -4 : (side-1)*4, u = i>=side ? -side*4 : (side-1)*side*4;
      const dx = Math.abs(pixels[p+2]-pixels[p+2+l]), dy = Math.abs(pixels[p+2]-pixels[p+2+u]);
      if (i%side===0) seam+=dx;
      if (i<side) seam+=dy;
      inside+=dx+dy;
    }
    expect(Math.sqrt(macro.reduce((s,d)=>s+d*d/256,0))).toBeGreaterThan(8);
    expect(seam/side).toBeLessThan(1.5*inside/n);
    for (const mean of sum) expect(Math.abs(mean)).toBeLessThan(1);
    for (const value of energy) expect(value).toBeGreaterThan(10);
    if(k===0 || k===2) expect(energy[1]).toBeGreaterThan(3*energy[0]);
    energies.push(energy[2]);
  }
  expect(new Set(energies).size).toBe(4);
});

it("keeps ordinary builds off, and reads existing presets including hidden layers", async () => {
  const {fineKind} = await import("../src/surface-detail.js");
  const {CoatingShader}=await import("../src/coating-shader.js");
  expect(new CoatingShader().fine).toBeUndefined();
  expect(starterMaterials().map(m=>fineKind(m.layer))).toEqual([1,0,2,1]);
  const oak=starterMaterials()[1].layer;
  oak.layers![0].off=true;
  expect(fineKind(oak)).toBe(1);
  expect(fineKind({pattern:"scales"})).toBe(3);
  expect(fineKind()).toBe(1);
});

class FakeWorker {
  static jobs: FakeWorker[]=[];
  terminated=false;
  onmessage?: (event:{data:Uint8Array})=>void;
  postMessage(request:string) {
    expect(request).toBe("close-walls");
    FakeWorker.jobs.push(this);
  }
  terminate(){this.terminated=true;}
}
const sheets=()=>new Uint8Array(10*sheetBytes);
/** The worker's answer, and until the walls have it. */
async function answer(job:FakeWorker,data=sheets()){
  job.onmessage!({data});
  await settle();
}
async function settle(){for(let i=0;i<8;i++)await Promise.resolve();}
function setup() {
  FakeWorker.jobs=[];
  vi.stubGlobal("document",{baseURI:"https://example.invalid/"});
  vi.stubGlobal("Worker",FakeWorker);
  return FakeWorker.jobs;
}

it("cancels preparation, ignores a stale reply, recovers from failure and sheds work in XR",async()=>{
  const {FineWalls}=await import("../src/surface-detail.js");
  const jobs=setup(), detail=new FineWalls(), m=new T.MeshLambertMaterial();
  detail.register(m);
  let pressure=0;
  let ready=false,frame=0;
  detail.automatic(()=>ready,()=>pressure);
  const view=(isPresenting:boolean)=>{
    (m.onBeforeRender as Function)({xr:{isPresenting},getRenderTarget:()=>null,info:{render:{frame:frame++}}});
    return detail.uniforms.fineRange.value.toArray();
  };
  view(true);
  expect(jobs).toHaveLength(0);
  ready=true;
  view(true);
  expect(detail.preparing).toBe(true);
  pressure=1;
  view(true);
  expect(jobs[0].terminated).toBe(true);
  pressure=0;
  view(true);
  await answer(jobs[0]);
  expect(detail.on).toBe(false);
  vi.useFakeTimers();
  await answer(jobs[1],new Uint8Array(1));
  view(true);
  expect(jobs).toHaveLength(2);
  expect([detail.preparing,detail.told]).toEqual([true,{state:"coming",why:"not-made",tries:1}]);
  await vi.advanceTimersByTimeAsync(1500);
  vi.useRealTimers();
  await answer(jobs[2]);
  expect(detail.on).toBe(true);
  const sheet=detail.uniforms.fineSheet.value!;
  expect(sheet.image.depth).toBe(10);
  expect(sheet.generateMipmaps).toBe(true);
  expect(sheet.minFilter).toBe(T.LinearMipmapLinearFilter);
  expect(sheet.wrapS).toBe(T.RepeatWrapping);
  expect(sheet.wrapT).toBe(T.RepeatWrapping);
  expect(view(false)).toEqual([3,1]);
  expect(view(true)).toEqual([2.6,1]);
  pressure=.5;
  expect(view(true)).toEqual([1.8,.5]);
  pressure=1;
  expect(view(true)).toEqual([1,0]);
  expect(detail.on).toBe(false);
  pressure=.85;
  view(true);
  expect(detail.on).toBe(false);
  expect(view(false)).toEqual([3,1]);
  expect(detail.on).toBe(true);
  expect(detail.uniforms.fineSheet.value).toBe(sheet);
  expect(jobs).toHaveLength(3);
});

function program(m:T.Material) {
  const shader={...T.ShaderLib.lambert,uniforms:{},defines:m.defines} as T.WebGLProgramParametersWithUniforms;
  m.onBeforeCompile(shader,{} as T.WebGLRenderer);
  return {key:m.customProgramCacheKey(),v:shader.vertexShader,f:shader.fragmentShader};
}

it("keeps the ordinary building pass on its original layer, normal and texture path",async()=>{
  vi.stubGlobal("__roomFittings",false);
  const {Blockout}=await import("../src/blockout.js");
  const {normalGLSL,layerGLSL}=await import("../src/coating-shader.js");
  const b=new Blockout(new T.Scene(),new T.Group(),new T.MeshBasicMaterial());
  const boxes=(b as unknown as {boxes:T.Mesh<T.BoxGeometry,T.Material>}).boxes;
  const jobs=setup();
  b.coatings.apply({finishes:{gray:{pattern:"grain",rough:60}}});
  expect(b.coatings.fine).toBeUndefined();
  expect(b.coatings.wallNormal(false,false)).toBe("if(coatOn||fgPack.x>=0.){"+normalGLSL);
  for(const material of [boxes.material,b.sketches.mesh.material as T.Material]){
    const {f,v,key}=program(material);
    expect(f).toContain(layerGLSL);
    expect(f).toContain("if(coatOn||fgPack.x>=0.){"+normalGLSL);
    expect(f).toContain("diffuseColor.rgb*=shade*1.16;");
    expect(f).toMatch(/vec2 g=textureGrad\((coatNoise|buildingTiles),/);
    expect(f+v).not.toMatch(/fineSheet|fineWeight|fineScale|dressMix|protectPlaster|figureRange/);
    expect(key).toMatch(/^(building|trace)-grid$/);
  }
  expect(jobs).toHaveLength(0);
},20000);

it("uses one extra building sampler on boxes and traces, never on terrain, and restores both programs", async () => {
  vi.stubGlobal("__roomFittings",true);
  const {Blockout}=await import("../src/blockout.js");
  const b=new Blockout(new T.Scene(),new T.Group(),new T.MeshBasicMaterial());
  const {boxes,ground,wornGrid}=b as unknown as {boxes:T.Mesh<T.BoxGeometry,T.Material>,ground:T.Material,wornGrid:T.Material};
  // With all that a wall can carry: the light in rooms and the probe view too.
  b.coatings.shade.rooms.enabled=b.coatings.shade.probes.asked=true;
  b.coatings.shade.programs.touch();
  const mats=[boxes.material,b.sketches.mesh.material as T.Material];
  const fine=b.coatings.fine!;
  const paint={finishes:{gray:{pattern:"wood" as const}}};
  fine.apply(paint);
  const {LocalReflection}=await import("../src/local-reflection.js");
  b.coatings.reflection=new LocalReflection();
  const before=JSON.stringify(b.state);
  const normal=mats.map(program), terrain=[ground,wornGrid].map(program);
  expect(normal[0].f).not.toContain("fineSheet");
  expect(normal[0].key).not.toContain("fine");
  const jobs=setup();
  fine.set(true);
  await answer(jobs[0]);
  expect(fine.uniforms.fineKind.value[7]).toBe(0);
  fine.apply({finishes:{gray:{pattern:"scales"}}});
  expect(fine.uniforms.fineKind.value[7]).toBe(3);
  const {concrete, paintedMetal}=await import("../src/bunker-materials.js");
  fine.apply({finishes:{gray:concrete,orange:paintedMetal},effects:{assign:{gray:"Concrete",orange:"Metal"}}});
  expect([...fine.uniforms.fineKind.value.slice(7,9)]).toEqual([1,2]);
  expect(fine.uniforms.fineFinish.value[7]).toBeCloseTo(.638);
  fine.apply({effects:{assign:{gray:"Plaster"}}});
  expect(fine.uniforms.fineFinish.value[7]).toBeLessThan(.6);
  for(const m of mats) {
    const {key,f,v}=program(m);
    expect(key).toMatch(/-fine$/);
    expect(f.match(/uniform highp sampler2DArray fineSheet/g)).toHaveLength(1);
    expect(f.match(/textureGrad\(fineSheet/g)).toHaveLength(1);
    expect(f).toContain("smoothstep(.65,fineRange.x,fineDistance)");
    expect(f.indexOf("dFdx(sheetUV)")).toBeLessThan(f.indexOf("discard;"));
    expect(f).toContain("fineSlope = micro.rg");
    expect(f).toContain("if(boards && k.x<.5)detail*=1.-fineClose;");
    expect(f).toContain("min(2.,fineRange.x)");
    expect(f).toContain("plaster ? plasterUV(fineUV)");
    expect(f).toContain("sheetUV+fineOffset");
    expect(f).toContain("jointHash(id)");
    expect(f).toContain("if(finishLight.z>0.)outgoingLight");
    expect(f).toMatch(/k.x>11.5 \? vec2\(0.\) : textureGrad\((coatNoise|buildingTiles),/);
    expect(f).not.toContain("sin(along");
    expect(f).toContain("if(blocks)amount=.55;");
    expect(f).toContain("mod(cell.y*5.+3.,16.)<5.");
    expect(f).toContain("length(radial)");
    expect(f).toContain("protectPlaster");
    expect(f).toContain("width-aa,width+aa");
    expect(f).toContain("dot(fineSlope,fineX)");
    expect(f).toContain("plane.yx : plane");
    expect(v).not.toContain("fineScale");
  }
  b.skins.on=true;
  const {mesh:near}=(b as any).near;
  expect(near.morphTexture).toBeNull();
  expect(near.geometry.morphAttributes.position).toBeUndefined();
  expect(program(near.material).v).toContain("edgeInset*");
  for (const m of [...mats,near.material]) {
    const {f,v}=program(m);
    expect(v).toContain("fineScale=inversesqrt");
    // All room textures, including both cubes during a reflection handoff.
    const names=(source:string)=>[...source.matchAll(/uniform (?:highp )?sampler\w+ ([^;]+);/g)].flatMap(m=>m[1].split(","));
    expect(names(v).sort()).toEqual(["skinRows","woodField"]);
    expect(names(f).sort()).toEqual(["contactMap","roomField","fgProbes","roomCube","roomPrior",
      "fgRoomDepth","fgRoomFlux","fgMaps","coatTable","coatStack","buildingTiles","fineSheet"].sort());
    expect(f).not.toMatch(/forgeTile|coatNoise/);
    const shadows=2; // one directional, one spot
    expect(names(f).length+shadows).toBe(14);
    expect(names(v).length+names(f).length+shadows).toBeLessThanOrEqual(16);
    expect(f).toContain("#define FG_FINE_SKIN");
    expect(f).toContain("fineUV *= fineScale");
  }
  b.skins.on=false;
  expect([ground,wornGrid].map(program)).toEqual(terrain);
  fine.set(false);
  expect(mats.map(program)).toEqual(normal);
  expect(JSON.stringify(b.state)).toBe(before);
}, 20000);

// Use the actual authoring controls with a screenless Forge. No browser or relay.
it("automatic detail needs no tile on desk or wrist and previews leave the recipe alone", async () => {
  vi.stubGlobal("__roomFittings",true);
  const {createControls}=await import("nswp-sdk/three");
  const {Forge}=await import("../src/forge.js");
  const {authoring}=await import("../src/tools.js");
  const {newRecipe,normalize}=await import("../src/voxel/recipe.js");
  const {memory}=await import("./device-memory.js");
  const empty=(own:object={}):any=>new Proxy(own,{get:(o:any,k)=>k in o?o[k]:k==="then"||typeof k==="symbol"?undefined:()=>undefined});
  const screen=()=>empty({width:1,height:1,style:{},dataset:{},getContext:()=>empty({measureText:()=>({width:10})})});
  vi.stubGlobal("document",empty({baseURI:"https://example.invalid/",createElement:screen,querySelector:()=>null}));
  vi.stubGlobal("window",empty());
  vi.stubGlobal("localStorage",memory().store);
  vi.stubGlobal("location",new URL("https://example.invalid/"));
  vi.stubGlobal("Worker",class { postMessage(){} terminate(){} });
  const controls=createControls({title:"Forge"});
  const kit:any={sound(){},note(){},scene:new T.Scene(),camera:new T.PerspectiveCamera(),head:new T.Vector3(0,1.6,0),controls,
    sign:()=>new T.Sprite(),editView:(cb:()=>void)=>cb(),audio:empty({context:empty(),voices:[]})};
  const f=new Forge(kit,normalize(newRecipe(7)));
  controls.addSection({id:"my-worlds",label:"My Worlds"});
  controls.addSection({id:"world-settings",label:"World Settings"});
  authoring(kit,f,[]);
  const before=JSON.stringify(f.recipe());
  let xr=false;
  Object.defineProperty(f,"inXR",{get:()=>xr});
  f.panel="terrain";
  f.materialsOpen=true;
  f.wrist.open("materials");
  FakeWorker.jobs=[];
  vi.stubGlobal("Worker",FakeWorker);
  expect(controls.run("fg-mat-fine")).toBe(false);
  xr=true;
  expect(controls.run("fg-mat-fine")).toBe(false);
  expect(FakeWorker.jobs).toHaveLength(0);
  expect(JSON.stringify(f.recipe())).toBe(before);
  const {lakeside}=await import("../src/lakeside.js");
  const b=f.blockout;
  b.apply(lakeside().studio!);
  const unchanged=JSON.stringify(f.recipe());
  b.tool="select";
  b.pick={index:0,light:false};
  f.panel="build";
  f.wrist.open("skins");
  const run=async(id:string,value?:string)=>{
    expect(controls.run("fg-skin-"+id,value),id).toBe(true);
    await Promise.resolve();await Promise.resolve();
  };
  await run("face-2");
  await run("side-in");
  await run("coat-brush");
  const coats=b.coatings.fine!.coats;
  expect(coats.preview).toMatchObject({kind:"brush",wall:"+Z",side:"in"});
  await run("coat-angle","90");
  expect(coats.preview?.values.angle).toBe(90);
  expect(controls.run("fg-skin-coat-clear","40")).toBe(false);
  await run("face-1");
  expect(controls.run("fg-skin-coat-metal","75")).toBe(false);
  await run("face-2");
  await run("coat-keep");
  xr=false;
  await run("face-3");
  await run("side-out");
  await run("coat-lacquer");
  expect(coats.preview).toMatchObject({kind:"lacquer",wall:"-X",side:"out"});
  await run("coat-clear","71");
  expect(coats.preview?.values.coat).toBe(71);
  await run("coat-back");
  expect(coats.preview?.kind).toBe("brush");
  await run("coat-undo");
  expect(coats.preview).toBeUndefined();
  for(const finish of ["leather","linen"]){
    await run("coat-"+finish);
    expect(coats.preview?.kind).toBe(finish);
    expect(controls.run("fg-skin-coat-angle","26")).toBe(false);
    expect(controls.run("fg-skin-coat-clear","50")).toBe(false);
    await run("coat-back");
    expect(coats.preview).toBeUndefined();
  }
  expect(JSON.stringify(f.recipe())).toBe(unchanged);
},20000);

it("keeps the old wall drawing through compile and separate uploads, and cancels without installing",async()=>{
  vi.stubGlobal("__roomFittings",true);
  const {Blockout}=await import("../src/blockout.js");
  const scene=new T.Scene(),camera=new T.PerspectiveCamera();
  const b=new Blockout(scene,new T.Group(),new T.MeshBasicMaterial());
  const boxes=(b as any).boxes, live=boxes.material as T.Material;
  const fine=b.coatings.fine!, jobs=setup();
  const queue:(()=>void)[]=[];
  const xr={isPresenting:true,getSession:()=>({requestAnimationFrame:(cb:()=>void)=>queue.push(cb)})};
  let release!:()=>void;
  const events:string[]=[];
  const renderer={
    xr, info:{render:{frame:1}}, getRenderTarget:()=>null,
    properties:{get:()=>({currentProgram:{getUniforms:()=>events.push("locations")}})},
    compileAsync(proxy:T.Mesh,view:T.Camera,world:T.Scene){
      expect(view).toBe(camera);
      expect(world).toBe(scene);
      expect(proxy.geometry).toBe(boxes.geometry);
      expect((proxy as T.InstancedMesh).isInstancedMesh).toBe(true);
      const copy=proxy.material as T.Material;
      expect(copy).not.toBe(live);
      expect(program(copy).f).toContain("fineSheet");
      expect(program(copy).key).toMatch(/-fine$/);
      expect(program(live).f).not.toContain("fineSheet");
      copy.addEventListener("dispose",()=>events.push("dispose"));
      events.push("compile");
      return new Promise<void>(r=>{release=r;});
    },
    initTexture(sheet:T.DataArrayTexture){
      expect(fine.on).toBe(false);
      expect(sheet.layerUpdates.size).toBe(1);
      events.push("upload "+[...sheet.layerUpdates][0]);
      sheet.clearLayerUpdates();
    },
  };
  (live.onBeforeRender as Function)(renderer,scene,camera,boxes.geometry,boxes);
  async function tick(){expect(queue.length).toBe(1);queue.shift()!();await settle();}
  fine.set(true);
  await answer(jobs[0]);
  expect(fine.preparing).toBe(true);
  await tick();
  expect(events).toEqual(["compile"]);
  fine.set(false);
  release();
  await settle();
  expect(events).toEqual(["compile","dispose"]);
  expect(fine.on).toBe(false);
  expect(fine.uniforms.fineSheet.value).toBeNull();
  fine.set(true);
  await answer(jobs[1]);
  await tick();
  release();
  await settle();
  await tick();
  expect(events.at(-1)).toBe("locations");
  for(let i=0;i<10;i++){await tick();expect(events.at(-1)).toBe("upload "+i);}
  expect(fine.on).toBe(false);
  await tick();
  expect(fine.on).toBe(true);
  expect(program(live).key).toMatch(/-fine$/);
  await tick();await tick();
  expect(events.at(-1)).toBe("dispose");
  expect(fine.preparing).toBe(false);
});

it("limits the new light response to a chosen wall and compiles only the selected lobe",async()=>{
  vi.stubGlobal("__roomFittings",true);
  const {Blockout}=await import("../src/blockout.js");
  const {lakeside}=await import("../src/lakeside.js");
  const {LocalReflection}=await import("../src/local-reflection.js");
  const b=new Blockout(new T.Scene(),new T.Group(),new T.MeshBasicMaterial());
  const s=lakeside().studio!;
  b.apply(s);
  b.coatings.reflection=new LocalReflection();
  const coats=b.coatings.fine!.coats,room=s.blocks[0];
  const mesh=(b as any).boxes, mats=[mesh.material,b.sketches.mesh.material] as T.Material[];
  const old=mats.map(program),ground=program((b as any).ground);
  await expect(coats.tryOn(room,99,"out","lacquer")).rejects.toThrow();
  await coats.tryOn(room,"+Z","in","lacquer");
  expect(program(mats[1])).toEqual(old[1]);
  {
    const m=mats[0];
    const {key,f,v}=program(m);
    expect(key).toMatch(/-lacquer$/);
    expect(v).toContain("dot(dressN.xz,wallN)");
    expect(f).toContain("abs(dressPosition.z)<.0015");
    expect(f).toContain("float coatD=");
    expect(f).not.toContain("dressTangent");
    expect(f).toContain("#define RE_Direct wallDirect");
    expect(f).toContain("RE_Direct_Lambert(light");
    expect(f).toContain("localReflection(vViewPosition,dressNormal,dressRough");
    expect(f).not.toContain("fineSheet");
    expect(f.match(/uniform (?:highp )?sampler/g)).toHaveLength(old[0].f.match(/uniform (?:highp )?sampler/g)!.length);
  }
  const u={} as Record<string,{value:T.Vector4}>;
  coats.bind(mesh.material,{...T.ShaderLib.lambert,uniforms:u} as T.WebGLProgramParametersWithUniforms);
  expect(u.dressLine.value.toArray()).toEqual([.8,-.2,-1,0]);
  expect(u.dressSize.value.toArray().slice(0,3)).toEqual([5.6,.1,3]);
  coats.keep();
  await coats.tryOn(room,"-X","out","brush");
  expect(()=>coats.adjust("metal",-1)).toThrow();
  expect(()=>coats.adjust("angle",180)).toThrow();
  expect(()=>coats.adjust("rough",NaN)).toThrow();
  coats.adjust("angle",90);
  coats.budget(true,1);
  expect(u.dressBudget.value.toArray()).toEqual([1,0]);
  expect(u.dressAngle.value.y).toBeCloseTo(1);
  expect(program(mats[1])).toEqual(old[1]);
  {
    const m=mats[0];
    const {key,f,v}=program(m);
    expect(key).toMatch(/-brush$/);
    expect(v).toContain("dressTangent");
    expect(f).toContain("float ratio=");
    expect(f).toContain("grad=vec3(0.)");
    expect(f.indexOf("coarseN=normal;")).toBeLessThan(f.indexOf("grad=vec3(0.)"));
    expect(f).toContain("vec3 n=dressNormal;");
    expect(f).toContain("normal=normalize(mix(coarseN,dressNormal,dressMix))");
    expect(f).not.toContain("float coatD=");
    expect(f).not.toContain("fwidth(across)");
    const jobs=setup();
    b.coatings.fine!.set(true);
    await answer(jobs[0]);
    const steel=program(m).f;
    expect(steel).toContain("#define FG_OVERLAY");
    expect(steel).toContain("if(targetWall){fineWeight=0.;fineClose=0.;}");
    expect(steel.indexOf("bool targetWall")).toBeLessThan(steel.indexOf("if(targetWall){fineWeight"));
    expect(steel.indexOf("fwidth(across)")).toBeLessThan(steel.indexOf("discard;"));
    expect(steel).toContain("2.2+brushStretch");
    for(const kind of ["leather","linen"] as const){
      await coats.tryOn(room,"-X","out",kind);
      const cloth=program(m);
      expect(cloth.f).toContain(kind==="leather" ? "fabric(4," : "fabric(6,");
      if(kind==="leather"){
        expect(cloth.f).toContain("float edge=min(inset.x,inset.y)");
        expect(cloth.f).not.toContain("scuff");
      }else{
        expect(cloth.f).toContain("gain*=threadFade(length(vViewPosition));");
        expect(cloth.f).toContain("return small*vec3(weave,.04*weave,.10)");
        expect(cloth.f).not.toContain("127.,28.,117.");
      }
      expect(cloth.f).not.toContain("dressTangent");
      expect(cloth.f).not.toContain("coatD=");
      expect(cloth.f.match(/sampler\w+/g)).toEqual(steel.match(/sampler\w+/g));
    }
    await coats.tryOn(room,"-X","out","brush");
    b.coatings.fine!.set(false);
  }
  expect(program((b as any).ground)).toEqual(ground);
  coats.keep();
  coats.undo();
  expect(mats.map(program)[0].key).toMatch(/-lacquer$/);
  await coats.tryOn({...room,sketch:{points:[[0,0],[6000,0],[6000,5000],[0,5000]]}},0,"in","brush");
  expect(program(mats[0])).toEqual(old[0]);
  expect(program(mats[1]).key).toMatch(/-brush$/);
  b.coatings.apply({});
  expect(mats.map(program)).toEqual(old);
});


it("keeps both original 128px sheets intact in their own mip chains",async()=>{
  const {buildingTiles}=await import("../src/building-program.js");
  const {surfaceTile}=await import("../src/finishes.js");
  const {weatherTile}=await import("../src/weathering.js");
  const pair=buildingTiles(),{width,height,depth,data}=pair.image;
  expect([width,height,depth]).toEqual([128,128,2]);
  for(const [i,t] of [surfaceTile(),weatherTile()].entries()){
    const n=t.image.data.length;
    expect(Buffer.compare(data.subarray(n*i,n*(i+1)),t.image.data)).toBe(0);
    expect([pair.wrapS,pair.wrapT,pair.minFilter,pair.magFilter,pair.generateMipmaps])
      .toEqual([t.wrapS,t.wrapT,t.minFilter,t.magFilter,t.generateMipmaps]);
  }
});
it("shares the building texture with projected Studio finishes and releases each hook",async()=>{
  const {FineWalls}=await import("../src/surface-detail.js");
  const jobs=setup(),fine=new FineWalls();
  const stock=["Oak","Walnut","Steel","Cloth"].map(name=>new T.MeshStandardMaterial({name}));
  const keys=stock.map(m=>m.customProgramCacheKey());
  for(const material of stock){
    fine.studio(material);
    expect(fine.studio(material)).toBeUndefined();
  }
  expect(fine.studio(new T.MeshStandardMaterial({name:"Glass"}))).toBeUndefined();
  fine.set(true);
  await answer(jobs[0]);
  stock.forEach((material,i)=>{
    const shader={...T.ShaderLib.standard,uniforms:{}} as T.WebGLProgramParametersWithUniforms;
    material.onBeforeCompile(shader,{} as T.WebGLRenderer);
    expect(shader.uniforms.fineSheet).toBe(fine.uniforms.fineSheet);
    expect(shader.uniforms.stockScale.value.z).toBe([0,0,2,3][i]);
    expect(shader.fragmentShader.match(/textureGrad\(fineSheet/g)).toHaveLength(1);
    expect(material.customProgramCacheKey()).toBe(keys[i]+"-studio-fine");
    material.dispose();
    expect(material.customProgramCacheKey()).toBe(keys[i]);
  });
  expect(jobs.length).toBe(1);
  expect(fine.on).toBe(true);
});

it("keeps the direct lamp study and the builder's lamp below white on plain plaster",async()=>{
  const {lakeside}=await import("../src/lakeside.js");
  const {roomLooks}=await import("../src/room-looks.js");
  const {Blockout}=await import("../src/blockout.js");
  const s=lakeside().studio!;
  const b=new Blockout(new T.Scene(),new T.Group(),new T.MeshBasicMaterial());
  const lamp=s.lights.find(l=>l.x===3000)!;
  // Keep the original overexposed case even if the furnished example moves a lamp.
  const direct=(light:typeof b.light,y=lamp.y,z=lamp.z)=>{
    const depth=Math.abs(z*.001+.2),d=Math.hypot(depth,y*.001-1.7);
    return new T.Color(roomLooks.Plaster.tint).multiply(new T.Color(light.color))
      .multiplyScalar(light.power*depth*(1-(d*1000/light.range)**4)**2/(Math.PI*d**3));
  };
  const bright=direct({...lamp,power:25},1720,-2050);
  expect(Math.min(...bright.toArray())).toBeGreaterThan(1);
  expect(Math.min(...direct(b.light).toArray())).toBeGreaterThan(1);
  for(const rgb of [bright,direct(lamp),direct(b.light)]){
    const peak=Math.max(...rgb.toArray()),high=peak-.52;
    expect(peak).toBeGreaterThan(1);
    const after=rgb.clone().multiplyScalar((.52+.38*high/(.38+high))/peak);
    expect(Math.max(...after.toArray())).toBeLessThan(.9);
    expect(after.g/after.r).toBeCloseTo(rgb.g/rgb.r);
  }
  expect(direct({...lamp,power:6}).r).toBeLessThan(.52);
  vi.stubGlobal("__roomFittings",true);
  const {FineWalls}=await import("../src/surface-detail.js");
  const fine=new FineWalls();
  const {slots}=await import("../src/environment.js");
  fine.apply(s.paint!);
  expect(fine.uniforms.plasterSlot.value[slots.indexOf("sidewalk")]).toBe(1);
  expect(fine.uniforms.plasterSlot.value[slots.indexOf("gray")]).toBe(0);
  fine.apply({effects:{assign:{gray:"Plaster"}}});
  expect(fine.uniforms.plasterSlot.value[slots.indexOf("gray")]).toBe(1);
});

it("gathers driver data over frames and starts compilation before the sheet arrives",async()=>{
  const {FineWalls}=await import("../src/surface-detail.js");
  const fine=new FineWalls(),jobs=setup();
  const m=new T.MeshLambertMaterial(),o=new T.Mesh(new T.BufferGeometry(),m);
  fine.register(m);
  fine.automatic(()=>true,()=>0);
  const queue:(()=>void)[]=[],calls:string[]=[];
  const gl={
    LINK_STATUS:1,ACTIVE_UNIFORMS:2,ACTIVE_ATTRIBUTES:3,
    getProgramParameter:(_:unknown,k:number)=>[0,1,67,4][k],
    getProgramInfoLog(){calls.push("log");},
    getActiveUniform:(_:unknown,i:number)=>({name:"u"+i}),
    getActiveAttrib:(_:unknown,i:number)=>({name:"a"+i}),
    getUniformLocation:(_:unknown,n:string)=>calls.push(n),
    getAttribLocation:(_:unknown,n:string)=>calls.push(n),
  };
  const renderer={
    info:{render:{frame:1}},getContext:()=>gl,getRenderTarget:()=>null,
    xr:{isPresenting:true,getSession:()=>({requestAnimationFrame:(fn:()=>void)=>queue.push(fn)})},
    properties:{get:()=>({currentProgram:{program:{},getUniforms:()=>calls.push("locations")}})},
    async compileAsync(){calls.push("compile");},
    initTexture(t:T.DataArrayTexture){t.clearLayerUpdates();},
  };
  const frame=async()=>{queue.shift()!();await Promise.resolve();await Promise.resolve();};
  (m.onBeforeRender as Function)(renderer,new T.Scene(),new T.PerspectiveCamera(),o.geometry,o);
  await frame();
  expect(calls).toEqual(["compile"]);
  await answer(jobs[0]);
  for(let n=0;n<30 && queue.length;n++)await frame();
  expect(fine.on).toBe(true);
  expect(calls).toContain("u66");
  expect(calls).toContain("a3");
  expect(calls.at(-1)).toBe("locations");
  const steps=fine.prepare.steps;
  const at=(task:string)=>steps.find(s=>s.task===task)!.frame;
  expect(at("link status")).toBeLessThan(at("program log"));
  expect(at("program log")).toBeLessThan(at("uniforms 32"));
  expect(at("attributes")).toBeLessThan(at("locations"));
  expect(new Set(steps.filter(s=>s.task.startsWith("upload")).map(s=>s.frame)).size).toBe(10);
});

it("uses one filtered thickness curve for wax, skin and leaves after direct lighting",async()=>{
  const {Shade}=await import("../src/shade.js");
  const {thinSample}=await import("../src/surface-samples.js");
  const shade=new Shade(),range={value:new T.Vector2(2.6,1)};
  for(const kind of ["candle","hand","leaf"] as const){
    const example=thinSample(kind,shade,range);
    const g=(example.group.children[0] as T.Mesh).geometry;
    expect(g.attributes.depthMM.count).toBe(g.attributes.position.count);
    expect(g.index!.count/3).toBeLessThan(4500);
    const mm=Array.from(g.attributes.depthMM.array);
    expect(Math.min(...mm)).toBeGreaterThan(0);
    expect(Math.max(...mm)).toBeGreaterThan(3*Math.min(...mm));
    expect(Array.from(g.attributes.normal.array).every(Number.isFinite)).toBe(true);
    const base=program(example.material);
    expect(base.f).not.toContain("thinCurve");
    example.set(true);
    const shader={...T.ShaderLib.lambert,uniforms:{}} as T.WebGLProgramParametersWithUniforms;
    example.material.onBeforeCompile(shader,{} as T.WebGLRenderer);
    const f=shader.fragmentShader;
    expect(f.match(/textureLod\(thinCurve/g)).toHaveLength(1);
    expect(f.indexOf("textureLod(thinCurve")).toBeGreaterThan(f.indexOf("#include <lights_fragment_end>"));
    expect(f).toContain("lightBehind+=light.color*back");
    if(kind==="hand"){
      expect(example.material.color.getHex()).toBe(0xc88361);
      expect(f).toContain("*max(0.,-dot(v,light.direction))");
      expect(f).toContain("smoothstep(.10,.34,pass)");
      expect(example.material.customProgramCacheKey()).toBe("thin-sample-hand");
    }else expect(f).not.toContain("smoothstep(.10,.34,pass)");
    expect(shader.uniforms.thinRange).toBe(range);
    const table=shader.uniforms.thinCurve.value as T.DataTexture;
    const data=table.image.data!;
    expect(data.byteLength).toBe(64);
    expect(data[0]).toBe(255);
    expect(data[63]).toBe(0);
    for(let i=1;i<64;i++)expect(data[i]).toBeLessThanOrEqual(data[i-1]);
    example.set(false);
    expect(program(example.material)).toEqual(base);
    const dispose=vi.fn();
    table.addEventListener("dispose",dispose);
    example.dispose();
    expect(dispose).toHaveBeenCalledOnce();
  }
});

it("waits for play to be ready and spends recovery time only on main stereo pictures",async()=>{
  const {FineWalls}=await import("../src/surface-detail.js");
  const jobs=setup(),fine=new FineWalls(),material=new T.MeshLambertMaterial();
  let pressure=0,ready=true,now=1;
  vi.spyOn(performance,"now").mockImplementation(()=>now);
  fine.register(material);
  fine.automatic(()=>ready,()=>pressure);
  let frame=0;
  const draw=(gap:number,main=true)=>{
    now+=gap;
    const renderer={info:{render:{frame:++frame}},xr:{isPresenting:true},
      getRenderTarget:()=>({isXRRenderTarget:main})};
    (material.onBeforeRender as Function)(renderer);
    return fine.uniforms.fineRange.value.y;
  };
  draw(13);
  await answer(jobs[0]);
  pressure=1;
  expect(draw(13)).toBe(0);
  pressure=.65;
  draw(13);
  expect(fine.on).toBe(false);
  ready=false;
  pressure=0;
  expect(draw(1200)).toBe(0);
  ready=true;
  draw(13,false);
  expect(fine.on).toBe(false);
  expect(draw(13)).toBe(0);
  expect(fine.on).toBe(true);
  expect(draw(1000)).toBeCloseTo(40/800);
  expect(draw(13,false)).toBeCloseTo(40/800);
  pressure=1;
  expect(draw(13)).toBe(0);
  pressure=0;
  draw(13);
  expect(draw(13)).toBeCloseTo(13/800);
  for(let i=0;i<62;i++)draw(13);
  expect(fine.uniforms.fineRange.value.toArray()).toEqual([2.6,1]);
  expect(jobs).toHaveLength(1);
  fine.uniforms.fineSheet.value!.dispose();
  material.dispose();
});

it("sheds detail in a slow stereo editor, then reuses the sheet when it recovers",async()=>{
  const {FineWalls}=await import("../src/surface-detail.js");
  const jobs=setup(),fine=new FineWalls(),material=new T.MeshLambertMaterial();
  let now=1;
  vi.spyOn(performance,"now").mockImplementation(()=>now);
  fine.register(material);
  fine.automatic(()=>true,()=>undefined);
  const renderer={info:{render:{frame:0}},getRenderTarget:()=>null,
    xr:{isPresenting:true,getSession:()=>({frameRate:72})}};
  const draw=(gap:number)=>{
    now+=gap;
    renderer.info.render.frame++;
    for(let eye=0;eye<2;eye++)(material.onBeforeRender as Function)(renderer);
  };
  draw(13);
  await answer(jobs[0]);
  const sheet=fine.uniforms.fineSheet.value;
  expect(fine.on).toBe(true);
  for(let i=0;i<95;i++)draw(33);
  expect(fine.on).toBe(false);
  expect(fine.uniforms.fineRange.value.y).toBe(0);
  // At half a metre plaster, timber and stone all get the full range.y
  // multiplier. Include the switch back to the cached shader in the bound.
  let previous=0,largest=0;
  for(let i=0;i<550;i++){
    draw(13);
    const gain=fine.on ? fine.uniforms.fineRange.value.y : 0;
    largest=Math.max(largest,gain-previous);
    previous=gain;
  }
  expect(largest).toBeLessThanOrEqual(13/800+1e-9);
  expect(fine.on).toBe(true);
  expect(fine.uniforms.fineRange.value.toArray()).toEqual([2.6,1]);
  expect(jobs).toHaveLength(1);
  expect(fine.uniforms.fineSheet.value).toBe(sheet);
});

it("lets warm light through all three webs, a little palm and the upper third of the wax",async()=>{
  const {Shade}=await import("../src/shade.js");
  const {thinSample}=await import("../src/surface-samples.js");
  const {thinProfiles,falloffTable}=await import("../src/surface-thin.js");
  const shade=new Shade(),range={value:new T.Vector2(3,1)};
  const table=falloffTable(),curve=table.image.data!;
  for(const kind of ["hand","candle"] as const){
    const sample=thinSample(kind,shade,range),mesh=sample.group.children[0] as T.Mesh;
    const pass=(x:number,y:number)=>{
      const ray=new T.Raycaster(new T.Vector3(x/1000,y/1000,1),new T.Vector3(0,0,-1));
      const hit=ray.intersectObject(mesh)[0],{a,b,c}=hit.face!;
      const mm=new T.Vector3(...[a,b,c].map(i=>mesh.geometry.attributes.depthMM.getX(i))).dot(hit.barycoord!);
      const t=Math.min(63,mm/thinProfiles[kind].distance*63/8);
      return T.MathUtils.lerp(curve[Math.floor(t)],curve[Math.ceil(t)],t%1)/255;
    };
    if(kind==="hand"){
      const palm=pass(0,-30);
      expect(palm).toBeGreaterThan(.04);
      expect(palm).toBeLessThan(.1);
      for(const x of [-18.5,2.5,22.5])expect(pass(x,12)).toBeGreaterThan(palm*3);
      expect(pass(40,-6)).toBeGreaterThan(palm*2);
      expect(pass(-10,43)).toBeGreaterThan(palm*1.5);
      expect(pass(-8,96)).toBeLessThan(.4);
    }else{
      expect(pass(0,-30)).toBeLessThan(.01);
      expect(pass(0,8)).toBeGreaterThan(.05);
      expect(pass(0,20)).toBeGreaterThan(.1);
      expect(pass(0,36)).toBeGreaterThan(.2);
      expect(pass(0,46)).toBeGreaterThan(.3);
    }
    sample.dispose();
  }
  table.dispose();
});

it("carries all seven figure finishes in one draw without a texture, UVs or a second tint",async()=>{
  const {FineWalls}=await import("../src/surface-detail.js");
  const {figureMaterials}=await import("../src/surface-fabric.js");
  const fine=new FineWalls(),sample=fine.figureSample(fine.uniforms.fineRange);
  expect(sample.group.children).toHaveLength(1);
  const {geometry:g,material}=sample.group.children[0] as T.Mesh<T.BufferGeometry,T.MeshPhongMaterial>;
  expect(material).toBe(sample.material);
  expect(g.groups).toHaveLength(0);
  expect(g.attributes.uv).toBeUndefined();
  const {chrSurfaceId:ids,color}=g.attributes;
  expect(ids.array).toBeInstanceOf(Uint8Array);
  expect(ids.normalized).toBe(false);
  expect(color.normalized).toBe(true);
  expect([...new Set(ids.array)]).toEqual([1,2,3,4,5,6,7]);
  for(let i=0;i<g.index!.count;i+=3){
    const start=g.index!.getX(i),id=ids.getX(start);
    expect(ids.getX(g.index!.getX(i+1))).toBe(id);
    expect(ids.getX(g.index!.getX(i+2))).toBe(id);
    expect(Array.from(color.array.slice(start*3,start*3+3))).toEqual(figureMaterials[id].rgb);
  }
  const shader=()=>({...T.ShaderLib.phong,uniforms:{}} as T.WebGLProgramParametersWithUniforms);
  const character=shader();
  fine.figure(character);
  expect(character.uniforms.figureRange).toBe(fine.uniforms.fineRange);
  expect(character.vertexShader).toContain("attribute float chrSurfaceId;");
  const plain=shader();
  material.onBeforeCompile(plain,{} as T.WebGLRenderer);
  expect(plain.vertexShader).not.toContain("restPoint");
  sample.set(true);
  const detail=shader();
  material.onBeforeCompile(detail,{} as T.WebGLRenderer);
  expect(detail.uniforms.figureRange).toBe(fine.uniforms.fineRange);
  expect(detail.vertexShader.indexOf("restPoint=position")).toBeLessThan(detail.vertexShader.indexOf("#include <skinning_vertex>"));
  expect(detail.fragmentShader).toContain("flat in int surfaceId");
  expect(detail.fragmentShader).toContain("fabric(surfaceId,restPoint,footprint)");
  expect(detail.fragmentShader).toContain("RE_Direct_BlinnPhong(light");
  expect(detail.fragmentShader+detail.vertexShader).not.toMatch(/sampler|texelFetch|texture\w*\(/);
  sample.dispose();
});

it("gives a room its close-up walls before its first picture, in one go, and keeps them on a slow headset while they are asked for",async()=>{
  const {FineWalls}=await import("../src/surface-detail.js");
  const jobs=setup(),fine=new FineWalls(),material=new T.MeshLambertMaterial();
  let pressure=0,frame=0,came=false;
  fine.register(material);
  // Not ready yet: the ground is still on its way.
  fine.automatic(()=>false,()=>pressure);
  fine.closeUp(true);
  const begun=fine.begin().then(()=>{came=true;});
  expect(jobs).toHaveLength(1);
  await Promise.resolve();
  expect(came).toBe(false);
  await answer(jobs[0]);
  await begun;
  expect([fine.on,fine.close.uniforms.closeSheets.value,jobs.length]).toEqual([true,true,1]);
  await fine.begin();
  const draw=()=>{(material.onBeforeRender as Function)({info:{render:{frame:++frame}},xr:{isPresenting:true},getRenderTarget:()=>null});return [fine.on,...fine.uniforms.fineRange.value.toArray()];};
  fine.kept=true;pressure=1;
  expect(draw()).toEqual([true,2.6,1]);
  // Without the switch the walls' own fine surface goes first, as in any other room.
  fine.kept=false;
  draw();
  expect(fine.on).toBe(false);
  fine.uniforms.fineSheet.value!.dispose();
  material.dispose();
});

it("lets a room open all the same when its walls' pictures can't be made, after three tries, and tries again when asked",async()=>{
  const {FineWalls}=await import("../src/surface-detail.js");
  vi.useFakeTimers();
  const jobs=setup(),fine=new FineWalls();
  let open=false;
  fine.closeUp(fine.kept=true);
  void fine.begin().then(()=>{open=true;});
  for(const [tries,pause] of [[1,1500],[2,5000]]){
    await answer(jobs[tries-1],new Uint8Array(3));
    expect([fine.told,open]).toEqual([{state:"coming",why:"not-made",tries},false]);
    await vi.advanceTimersByTimeAsync(pause);
    expect(jobs).toHaveLength(tries+1);
  }
  // The third never answers at all.
  await vi.advanceTimersByTimeAsync(30_000);
  expect([fine.told,open,fine.on,fine.preparing]).toEqual([{state:"failed",why:"too-late",tries:3},true,false,false]);
  await fine.begin();
  await vi.advanceTimersByTimeAsync(60_000);
  expect(jobs).toHaveLength(3);
  fine.again();
  expect(fine.state).toBe("coming");
  await answer(jobs[3]);
  expect([fine.on,fine.close.uniforms.closeSheets.value]).toEqual([true,true]);
});

it("fetches the pictures that the build made, and makes them here when they don't come",async()=>{
  const {FineWalls}=await import("../src/surface-detail.js");
  vi.stubGlobal("__wallSheets","walls/sheets-0123456789abcdef.bin");
  const packed=new Blob([sheets()]).stream().pipeThrough(new CompressionStream("gzip")),file=await new Response(packed).arrayBuffer();
  const asked:string[]=[];
  let status=200;
  vi.stubGlobal("fetch",async(url:URL)=>{asked.push(url.href);return new Response(status===200 ? file : "Not found",{status});});
  const jobs=setup(),fine=new FineWalls();
  await fine.begin();
  expect([fine.on,fine.uniforms.fineSheet.value!.image.depth,jobs.length,asked]).toEqual([true,10,0,["https://example.invalid/walls/sheets-0123456789abcdef.bin"]]);
  status=404;
  const other=new FineWalls(),begun=other.begin();
  await vi.waitFor(()=>expect(jobs).toHaveLength(1),{timeout:4000});
  expect(other.told).toEqual({state:"coming",why:"not-fetched",tries:2});
  await answer(jobs[0]);
  await begun;
  expect(other.on).toBe(true);
});

/** A headset that draws a wall: its programs come and link, or don't. */
async function headset(o:{stuck?:boolean;links?:boolean}={}){
  const {FineWalls}=await import("../src/surface-detail.js");
  const jobs=setup(),fine=new FineWalls(),m=new T.MeshLambertMaterial(),mesh=new T.Mesh(new T.BufferGeometry(),m);
  const gl={LINK_STATUS:1,ACTIVE_UNIFORMS:2,ACTIVE_ATTRIBUTES:3,getProgramParameter:(p:{fine:boolean},k:number)=>k===1 ? !p.fine || o.links!==false : 0,getProgramInfoLog:()=>"",isContextLost:()=>false};
  const renderer={
    info:{render:{frame:0}},getContext:()=>gl,getRenderTarget:()=>null,xr:{isPresenting:true,getSession:()=>({requestAnimationFrame:(f:()=>void)=>setTimeout(f,14)})},
    properties:{get:(x:T.Material)=>({__version:x.version,currentProgram:{program:{fine:x!==m || fine.on},getUniforms(){}}})},
    compileAsync:()=>new Promise<void>(done=>{if(!o.stuck)done();}),initTexture(t:T.DataArrayTexture){t.clearLayerUpdates();},
  };
  const draw=()=>{renderer.info.render.frame++;(m.onBeforeRender as Function)(renderer,new T.Scene(),new T.PerspectiveCamera(),mesh.geometry,mesh);};
  fine.register(m);
  fine.automatic(()=>true,()=>0);
  fine.closeUp(fine.kept=true);
  return {fine,jobs,draw};
}

it("draws the layer the plain way when a preparation beside the picture never ends",async()=>{
  vi.useFakeTimers();
  const {fine,jobs,draw}=await headset({stuck:true});
  draw();
  await answer(jobs[0]);
  await vi.advanceTimersByTimeAsync(5000);
  expect([fine.on,fine.state]).toEqual([false,"coming"]);
  await vi.advanceTimersByTimeAsync(6500);
  expect(fine.on).toBe(true);
  // "Drawn" is said of a picture, not of an intention.
  expect(fine.state).toBe("coming");
  draw();
  expect(fine.state).toBe("drawn");
});

it("never leaves a hole for a wall whose program the graphics chip turns down",async()=>{
  vi.useFakeTimers();
  const {fine,jobs,draw}=await headset({links:false});
  draw();
  for(let i=0;i<3;i++){
    if(jobs[i])await answer(jobs[i]);
    await vi.advanceTimersByTimeAsync(5500);
    expect(fine.on).toBe(false);
  }
  expect(fine.told).toEqual({state:"failed",why:"refused",tries:3});
  // Asked for before anything was drawn, nothing could be tried beside the picture: it is seen in the second one.
  const other=await headset({links:false});
  void other.fine.begin();
  await answer(other.jobs[0]);
  expect(other.fine.on).toBe(true);
  other.draw();
  expect([other.fine.on,other.fine.told.state,other.fine.told.why]).toEqual([false,"failed","refused"]);
});

it("goes on when VR begins, though the page itself then gets no more pictures",async()=>{
  const {frame}=await import("../src/surface-prepare.js");
  const heard=new Set<()=>void>();
  vi.stubGlobal("window",{requestAnimationFrame(){}});
  let came=false;
  void frame({xr:{getSession:()=>null,addEventListener:(_:string,f:()=>void)=>heard.add(f),removeEventListener:(_:string,f:()=>void)=>heard.delete(f)}} as never).then(()=>{came=true;});
  await Promise.resolve();
  expect(came).toBe(false);
  for(const f of [...heard])f();
  await Promise.resolve();
  expect([came,heard.size]).toEqual([true,0]);
});
