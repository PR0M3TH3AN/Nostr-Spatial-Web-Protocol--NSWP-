import * as T from "three";
import { afterEach, expect, it, vi } from "vitest";

afterEach(()=>{vi.unstubAllGlobals();vi.resetModules();});

function trial(enabled=true){
  vi.stubGlobal("__waterMirror",true);
  vi.stubGlobal("__x10Try",enabled);
  vi.stubGlobal("location",{pathname:"/x10/",search:"?mirrorAtlas=visible&surfacePits=visible"});
}

it("leaves ordinary worlds and the normal X10 shader unchanged",async()=>{
  for(const enabled of [false,true]){
    trial(enabled);
    if(enabled)vi.stubGlobal("location",{pathname:"/x10/",search:""});
    const {waterMirrorPars}=await import("../src/mirror-light.js");
    const {CloseUp}=await import("../src/surface-close.js");
    expect(waterMirrorPars).toContain("uniform float bankPlaneWide;");
    expect(waterMirrorPars).not.toContain("bankPlaneCrop");
    expect(CloseUp.relief).not.toContain("closeDot<.00766");
    vi.resetModules();
  }
});

it("omits only fully faded pit work without moving any gradients into its branch",async()=>{
  trial();
  const {CloseUp}=await import("../src/surface-close.js");
  const code=CloseUp.relief;
  const at=code.indexOf("if(closeDot<.00766 || dot(q,q)<.00051)");
  expect(at).toBeGreaterThan(code.indexOf("float ring="));
  expect(at).toBeLessThan(code.indexOf("float crowd="));
  expect(code.slice(at,code.indexOf("if(closeHole.z>0.)sheetUV"))).not.toMatch(/dFd[xy]|texture/);
  expect(.0225**2).toBeLessThan(.00051);
  expect(code).toContain(".0022,.0085)");
  expect(code).toContain("smoothstep(.35,.9,closeDot/pit.w)");
  expect(Math.fround(Math.fround(.00766)/Math.fround(.0085))).toBeGreaterThan(.9);
});

it("keeps a full transparent texel beyond clipped edges at each sampled mip and avoids allocation chatter",async()=>{
  const {MirrorRows}=await import("../src/mirror-atlas.js");
  const rows=new MirrorRows();
  const crop=new T.Vector4(0,180,1424,200);
  const first=rows.fit(752,crop);
  expect(first.height).toBeLessThan(400);
  for(let i=0;i<120;i++){
    crop.y=180+i%55;
    crop.w=200+i%3;
    const {start,height}=rows.fit(752,crop);
    expect(height).toBe(first.height);
    expect(start%8+height%8).toBe(0);
    expect(start+8).toBeLessThanOrEqual(crop.y);
    expect(start+height-8).toBeGreaterThanOrEqual(crop.y+crop.w);
  }
  expect(rows.fit(752,undefined)).toEqual({height:752,start:0});
  expect(rows.fit(752,crop).height).toBe(752);
  for(let i=0;i<120;i++)rows.fit(752,crop);
  expect(rows.fit(752,crop).height).toBe(first.height);
  expect(rows.fit(513,crop)).toEqual({height:513,start:0});
});

it("keeps every bilinear tap in the same row through mip 3, including clear rows beyond the stored texture",async()=>{
  const {MirrorRows}=await import("../src/mirror-atlas.js");
  const full=752;
  const next=(rows:number[])=>Array.from({length:rows.length/2},(_,i)=>(rows[2*i]!+rows[2*i+1]!)*.5);
  const read=(rows:number[],v:number)=>{
    const t=v*rows.length-.5,lo=Math.floor(t),f=t-lo;
    const tap=(i:number)=>rows[Math.max(0,Math.min(rows.length-1,i))]!;
    return tap(lo)*(1-f)+tap(lo+1)*f;
  };
  let worst=0;
  for(const [y,count] of [[0,380],[371,381],[99,231],[610,2],[0,752]] as const){
    const {start,height}=new MirrorRows().fit(full,new T.Vector4(0,y,1424,count));
    let original=Array.from({length:full},(_,i)=>i<y || i>=y+count?0:((73*i+5)%103)/103);
    let stored=original.slice(start,start+height);
    for(let level=0;level<=3;level++){
      for(let i=0;i<=full*2;i++){
        const v=i/(2*full);
        for(const dy of [-7.75/full,0,7.75/full]){
          const cropped=(v*full-start)/height+dy*full/height;
          worst=Math.max(worst,Math.abs(read(original,v+dy)-read(stored,cropped)));
        }
      }
      original=next(original);stored=next(stored);
    }
  }
  expect(worst).toBeLessThan(1.e-10);
});

it("crops the actual stereo target, shifts the scissor and keeps the original projection and reuse cadence",async()=>{
  trial();
  const {surroundInputs,waterMirrorPars}=await import("../src/mirror-light.js");
  const {PlaneMirror}=await import("../src/mirror-plane.js");
  const {BankCamera}=await import("../src/mirror-capture.js");
  const u=surroundInputs(),mirror=new PlaneMirror(u),camera=new BankCamera();
  const model=new T.Group(),scene=new T.Scene();
  scene.add(model);
  const bank={x:0,z:-5,y:.09,radius:20,surface:{x:0,z:-5,id:4,radius:20,river:false}};
  const eyes=[-.032,.032].map(x=>{
    const c=new T.PerspectiveCamera(90,1680/1760,.05,300);
    c.position.set(x,1.6,0);c.updateMatrixWorld();return c;
  });
  const view=new T.ArrayCamera(eyes);
  const draws:{height:number;width:number;viewport:T.Vector4;crop:T.Vector4}[]=[];
  let target:T.WebGLRenderTarget;
  const r={autoClear:true,autoClearDepth:true,autoClearColor:true,xr:{enabled:true,isPresenting:true,getCamera:()=>view},shadowMap:{enabled:true},
    getDrawingBufferSize:(v:T.Vector2)=>v.set(3360,1760),getRenderTarget(){},getActiveCubeFace(){},getActiveMipmapLevel(){},
    setRenderTarget(t:T.WebGLRenderTarget){target=t;},getClearColor(){},getClearAlpha(){},setClearColor(){},info:{render:{},autoReset:true},
    clear(){},render(){draws.push({height:target.height,width:target.width,viewport:target.viewport.clone(),crop:target.scissor.clone()});},
  } as unknown as T.WebGLRenderer;
  vi.spyOn(camera as any,"collect").mockImplementation(()=>{});
  const b={coatings:{},water:{lamps:{uniforms:{waterRoof:{value:new T.Vector2(1,-1)}}}}};
  const frame=()=>{
    mirror.clear();mirror.schedule(r,bank,camera,b as never,model,[]);
    scene.onBeforeRender(r,scene,view,null as never,null as never,null as never);
  };
  try{
    frame();frame();frame();
    expect(draws).toHaveLength(2);
    const {width,height,viewport,crop}=draws[0]!;
    expect(width).toBe(1424);
    expect(height).toBeLessThan(752);
    expect(viewport.toArray()).toEqual([0,0,width,752]);
    expect(crop.toArray()).toEqual([0,0,width,380]);
    expect(waterMirrorPars).toContain("uniform vec3 bankPlaneCrop;");
    expect(waterMirrorPars).not.toContain("uniform float bankPlaneWide;");
    expect(waterMirrorPars).toContain("uv.y=(uv.y*size.y-bankPlaneCrop.y)/storedRows;");
    expect(waterMirrorPars).toContain("dy.y*=size.y/storedRows;");
    // Reverse roll puts the visible half at a nonzero offset.
    eyes.forEach(c=>{c.rotation.z=Math.PI;c.updateMatrixWorld();});
    frame();
    const changed=draws[2]!;
    expect(changed.viewport.y).toBeLessThan(0);
    expect(changed.crop.y+changed.crop.w).toBeLessThanOrEqual(changed.height);
    expect(u.bankPlaneCrop.value.toArray()).toEqual([1.12,-changed.viewport.y,752]);
    mirror.measure="smaller";frame();
    expect(draws[3]!.height).toBe(752);
    expect(draws[3]!.viewport.y).toBe(0);
    const logicalCrop=changed.crop.clone();
    logicalCrop.y-=changed.viewport.y;
    expect(logicalCrop).toEqual(draws[3]!.crop);
  }finally{mirror.dispose();camera.dispose();vi.restoreAllMocks();}
});
