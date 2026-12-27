import {afterEach, expect, it, vi} from "vitest";
import * as T from "three";
import {fineTiles, side} from "../src/surface-tiles.js";
import {starterMaterials} from "../src/finish-presets.js";

afterEach(() => { vi.unstubAllGlobals(); });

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
    expect(request).toBe("fine-walls");
    FakeWorker.jobs.push(this);
  }
  terminate(){this.terminated=true;}
}
function setup() {
  FakeWorker.jobs=[];
  vi.stubGlobal("document",{baseURI:"https://example.invalid/"});
  vi.stubGlobal("Worker",FakeWorker);
  return FakeWorker.jobs;
}

it("cancels preparation, ignores a stale reply, recovers from failure and sheds work in XR",async()=>{
  const {FineWalls}=await import("../src/surface-detail.js");
  const jobs=setup(), detail=new FineWalls(), m=new T.MeshLambertMaterial(), notify=vi.fn();
  detail.register(m);
  let pressure=0;
  const row=detail.action(()=>pressure,notify);
  expect(row.kind).toBe("tile");
  expect(jobs).toHaveLength(0);
  row.act();
  expect(detail.preparing).toBe(true);
  row.act();
  expect(jobs[0].terminated).toBe(true);
  row.act();
  jobs[0].onmessage!({data:fineTiles()});
  expect(detail.on).toBe(false);
  jobs[1].onmessage!({data:new Uint8Array(1)});
  expect(notify).toHaveBeenLastCalledWith(expect.stringContaining("Try again"));
  expect(detail.preparing).toBe(false);
  detail.set(true);
  jobs[2].onmessage!({data:fineTiles()});
  expect(detail.on).toBe(true);
  const sheet=detail.uniforms.fineSheet.value!;
  expect(sheet.image.depth).toBe(4);
  expect(sheet.generateMipmaps).toBe(true);
  expect(sheet.minFilter).toBe(T.LinearMipmapLinearFilter);
  expect(sheet.wrapS).toBe(T.RepeatWrapping);
  expect(sheet.wrapT).toBe(T.RepeatWrapping);
  const view = (isPresenting:boolean) => {
    (m.onBeforeRender as Function)({xr:{isPresenting}});
    return detail.uniforms.fineRange.value.toArray();
  };
  expect(view(false)).toEqual([3,1]);
  expect(view(true)).toEqual([2.6,1]);
  pressure=1;
  expect(view(true)).toEqual([1,0]);
  expect(view(false)).toEqual([3,1]);
  row.act();
  expect(detail.on).toBe(false);
  row.act();
  expect(detail.uniforms.fineSheet.value).toBe(sheet);
  expect(jobs).toHaveLength(3);
});

function program(m:T.Material) {
  const shader={...T.ShaderLib.lambert,uniforms:{}} as T.WebGLProgramParametersWithUniforms;
  m.onBeforeCompile(shader,{} as T.WebGLRenderer);
  return {key:m.customProgramCacheKey(),v:shader.vertexShader,f:shader.fragmentShader};
}

it("uses one extra building sampler on boxes and traces, never on terrain, and restores both programs", async () => {
  vi.stubGlobal("__roomFittings",true);
  const {Blockout}=await import("../src/blockout.js");
  const b=new Blockout(new T.Scene(),new T.Group(),new T.MeshBasicMaterial());
  const {boxes,ground,wornGrid}=b as unknown as {boxes:T.Mesh<T.BoxGeometry,T.Material>,ground:T.Material,wornGrid:T.Material};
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
  jobs[0].onmessage!({data:fineTiles()});
  expect(fine.uniforms.fineKind.value[7]).toBe(0);
  fine.apply({finishes:{gray:{pattern:"scales"}}});
  expect(fine.uniforms.fineKind.value[7]).toBe(3);
  const {concrete, paintedMetal}=await import("../src/bunker-materials.js");
  fine.apply({finishes:{gray:concrete,orange:paintedMetal},effects:{assign:{gray:"Concrete",orange:"Metal"}}});
  expect([...fine.uniforms.fineKind.value.slice(7,9)]).toEqual([1,2]);
  expect(fine.uniforms.fineFinish.value[7]).toBeGreaterThan(1);
  fine.apply({effects:{assign:{gray:"Plaster"}}});
  expect(fine.uniforms.fineFinish.value[7]).toBeLessThan(.6);
  for(const m of mats) {
    const {key,f,v}=program(m);
    expect(key).toMatch(/-fine$/);
    expect(f.match(/uniform highp sampler2DArray fineSheet/g)).toHaveLength(1);
    expect(f.match(/textureGrad\(fineSheet/g)).toHaveLength(1);
    expect(f).toContain("smoothstep(.65,fineRange.x,fineDistance)");
    expect(f.indexOf("dFdx(fineUV)")).toBeLessThan(f.indexOf("discard;"));
    expect(f).toContain("fineSlope = micro.rg");
    expect(f).toContain("if(boards && k.x<.5)detail*=1.-fineClose;");
    expect(f).toContain("min(2.,fineRange.x)");
    expect(f).toContain("fineUV*2.+fineOffset");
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
      "fgRoomDepth","fgRoomFlux","fgMaps","coatTile","coatStack","buildingTiles","fineSheet"].sort());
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
it("the same Materials tile works on the desk and wrist, and leaves the recipe alone", async () => {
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
  const press=async()=>{
    expect(controls.run("fg-mat-fine")).toBe(true);
    await Promise.resolve();
    await Promise.resolve();
  };
  await press();
  expect(FakeWorker.jobs.length).toBe(1);
  FakeWorker.jobs[0].onmessage!({data:fineTiles()});
  expect(f.blockout.coatings.fine?.on).toBe(true);
  xr=true;
  await press();
  expect(f.blockout.coatings.fine?.on).toBe(false);
  await press();
  expect(f.blockout.coatings.fine?.on).toBe(true);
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
  expect(JSON.stringify(f.recipe())).toBe(unchanged);
},20000);

it("keeps the old wall drawing through compile and four separate uploads, and cancels without installing",async()=>{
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
    xr, getRenderTarget:()=>null,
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
  async function tick(){expect(queue.length).toBe(1);queue.shift()!();await Promise.resolve();}
  const pixels=fineTiles();
  fine.set(true);
  jobs[0].onmessage!({data:pixels});
  expect(fine.preparing).toBe(true);
  await tick();
  expect(events).toEqual(["compile"]);
  fine.set(false);
  release();
  await Promise.resolve();
  expect(events).toEqual(["compile","dispose"]);
  expect(fine.on).toBe(false);
  expect(fine.uniforms.fineSheet.value).toBeNull();
  fine.set(true);
  jobs[1].onmessage!({data:pixels});
  await tick();
  release();
  await Promise.resolve();
  await tick();
  expect(events.at(-1)).toBe("locations");
  for(let i=0;i<4;i++){await tick();expect(events.at(-1)).toBe("upload "+i);}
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
    expect(f).toContain("localReflection(vViewPosition,normal,dressRough");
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
    expect(f).not.toContain("float coatD=");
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
