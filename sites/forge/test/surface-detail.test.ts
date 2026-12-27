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
    for (let i=0; i<n; i++) {
      const p = 4*(k*n+i);
      for (let c=0; c<4; c++) {
        const d = pixels[p+c]-128;
        sum[c] += d/n;
        energy[c] += d*d/n;
      }
      const l = i%side ? -4 : (side-1)*4, u = i>=side ? -side*4 : (side-1)*side*4;
      const dx = Math.abs(pixels[p+2]-pixels[p+2+l]), dy = Math.abs(pixels[p+2]-pixels[p+2+u]);
      if (i%side===0) seam+=dx;
      if (i<side) seam+=dy;
      inside+=dx+dy;
    }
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
  for(const m of mats) {
    const {key,f,v}=program(m);
    expect(key).toMatch(/-fine$/);
    expect(f.match(/uniform highp sampler2DArray fineSheet/g)).toHaveLength(1);
    expect(f.match(/textureGrad\(fineSheet/g)).toHaveLength(1);
    expect(f).toContain("smoothstep(.65,fineRange.x,fineDistance)");
    expect(f.indexOf("dFdx(fineUV)")).toBeLessThan(f.indexOf("discard;"));
    expect(f).toContain("fineSlope = micro.rg");
    expect(f).toContain("dot(fineSlope,fineX)");
    expect(f).toContain("plane.yx : plane");
    expect(v).not.toContain("fineScale");
  }
  b.skins.on=true;
  for (const m of mats) {
    const {f,v}=program(m);
    expect(v).toContain("fineScale=inversesqrt");
    // Count each declared custom sampler once (including vertex fetches).
    // Allow both a directional shadow and a cached spotlight shadow.
    const textures = [...(v+f).matchAll(/uniform (?:highp )?sampler\w+ ([^;]+);/g)].flatMap(m=>m[1].split(","));
    expect(textures.sort()).toEqual(["woodField","skinRows","contactMap","roomField","fgProbes","roomCube",
      "fgMaps","coatTile","coatNoise","coatStack","forgeTile","fineSheet"].sort());
    expect(textures.length+2).toBeLessThanOrEqual(16);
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
},20000);
