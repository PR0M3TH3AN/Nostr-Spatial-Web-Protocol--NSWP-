import { expect, it, vi } from "vitest";
import * as T from "three";
import { createBulletHoles, holeMaterial, HOLES } from "../../../packages/sdk/src/bullet-holes.js";
import { createStrikes, madeOf } from "../../../packages/sdk/src/bullets.js";
import { ViewInstances, TerrainMesh } from "../src/visibility.js";
import { Shade } from "../src/shade.js";

const way = new T.Vector3(0,0,-1);
function setup(mesh: T.Mesh) {
  const scene = new T.Scene();
  scene.add(mesh);
  const first = (a = new T.Vector3(0,0,1), b = new T.Vector3(0,0,-1)) => {
    scene.updateMatrixWorld();
    return new T.Raycaster(a,b.clone().sub(a).normalize(),0,a.distanceTo(b)).intersectObjects(scene.children)[0]!;
  };
  const holes = createBulletHoles(scene,first);
  const drain = () => { for(let i=0;i<300 && holes.info.waiting;i++)holes.update(); expect(holes.info.waiting).toBe(0); };
  const xs = () => {
    const g = holes.mesh.geometry;
    return Array.from({length:g.drawRange.count},(_,i)=>g.getAttribute("position").getX(g.index!.getX(i)));
  };
  return {scene,first,holes,drain,xs};
}

it("splits a cold dense cut within a shot and rejects stale work if cut away in between",()=>{
  const wall = new T.Mesh(new T.PlaneGeometry(2,2,180,180));
  const {first,holes,drain} = setup(wall);
  holes.add(first(),way,"concrete");
  let tick=0;
  const time = vi.spyOn(performance,"now").mockImplementation(()=>tick+=.11);
  try {
    holes.update();
    expect(holes.info.waiting).toBe(1);
    expect(holes.info.holes).toBe(0);
  } finally {time.mockRestore();}
  wall.geometry = new T.PlaneGeometry(2,2).translate(3,0,0);
  drain();
  expect(holes.info.holes).toBe(0);
  wall.geometry = new T.PlaneGeometry(2,2);
  holes.update();drain();
  expect(holes.info.holes).toBe(1);
});

it("hides all obsolete cuts together even when only one can be checked this frame, then restores after Undo",()=>{
  const wall = new T.Mesh(new T.PlaneGeometry(2,2));
  const {first,holes,drain,scene} = setup(wall);
  for(let i=0;i<8;i++)holes.add(first(),way,"metal");
  drain();
  const g=wall.geometry, old=g.getAttribute("position");
  g.setAttribute("position",new T.PlaneGeometry(2,2).translate(3,0,0).getAttribute("position"));
  holes.update();
  expect(holes.info.holes).toBe(0);
  scene.remove(wall);
  for(let i=0;i<10;i++)holes.update();
  g.setAttribute("position",old);
  scene.add(wall);
  for(let i=0;i<16;i++)holes.update();
  drain();
  expect(holes.info.holes).toBe(8);
});

it("does not replace missing triangles by a square between the shot and the first cut",()=>{
  const wall = new T.Mesh(new T.PlaneGeometry(2,2));
  const {first,holes,drain} = setup(wall);
  holes.add(first(),way,"metal");
  wall.geometry.setDrawRange(0,0);
  drain();
  expect(holes.mesh.visible).toBe(false);
});

it("keeps a plant's hit through view swaps, movement and removal",()=>{
  const batch = new ViewInstances(new T.PlaneGeometry(),new T.MeshLambertMaterial(),2);
  batch.setMatrixAt(0,new T.Matrix4());
  batch.setMatrixAt(1,new T.Matrix4().makeTranslation(5,0,0));
  const {first,holes,xs,drain}=setup(batch);
  holes.add(first(),way,"wood");drain();
  expect(batch.select({intersectsObject:()=>true,intersectsSphere:(s:T.Sphere)=>s.center.x>2} as unknown as T.Frustum)).toBe(1);
  batch.resetView();holes.update();
  expect(Math.max(...xs())).toBeLessThan(.1);
  batch.setMatrixAt(1,new T.Matrix4().makeTranslation(2,0,0));
  batch.instanceMatrix.needsUpdate=true;
  holes.update();
  expect(Math.min(...xs())).toBeGreaterThan(1.9);
  batch.count=1;holes.update();
  expect(xs()).toEqual([]);
});

it("a flat terrain mark does not float after a chunk is cut and returns after Undo",()=>{
  const object=new TerrainMesh(new T.PlaneGeometry(),new T.MeshLambertMaterial());
  object.userData.nswpMadeOf="ground";
  const {scene,first}=setup(object), strikes=createStrikes(scene,first);
  expect(madeOf(first())).toBe("ground");
  strikes.hit(first(),way);
  const marks=scene.children.find(m=>(m as T.InstancedMesh).isInstancedMesh) as T.InstancedMesh;
  const visible=()=>{strikes.update(.01);const m=new T.Matrix4();marks.getMatrixAt(0,m);return m.determinant()!==0;};
  expect(visible()).toBe(true);
  const old=object.geometry;
  object.geometry=new T.PlaneGeometry().translate(0,0,-.5);
  expect(visible()).toBe(false);
  object.geometry=old;
  expect(visible()).toBe(true);
  strikes.dispose();
});

it("shares one history between glass, terrain and deep hits from eight shooters at 15 Hz",()=>{
  const wall = new T.Mesh(new T.PlaneGeometry(2,2));
  const {first,scene}=setup(wall), strikes=createStrikes(scene,first);
  const hit=first();
  for(let round=0;round<15;round++){
    wall.userData.nswpMadeOf=round%2 ? "glass" : "concrete";
    for(let i=0;i<8;i++)strikes.hit(hit,way);
    for(let i=0;i<5;i++)strikes.update(.013);
    expect(strikes.info.marks).toBeLessThanOrEqual(HOLES.most);
  }
  expect(strikes.info.holes?.holes).toBe(16);
  strikes.dispose();
});

it("keeps dust coverage in finished room captures and uses no reversed smoothstep",()=>{
  const m=holeMaterial(), shade=new Shade();
  shade.loose(m);
  const shader={...T.ShaderLib.lambert,uniforms:{},defines:{FG_ROOMS:1,FG_FINISHED:1,FG_PROBES:1}};
  m.onBeforeCompile(shader as T.WebGLProgramParametersWithUniforms,{} as T.WebGLRenderer);
  const s=shader.fragmentShader;
  expect(s).toContain("fgPlaceWalls");
  expect(s).toContain("fgTorchLight");
  expect(s.lastIndexOf("gl_FragColor.a=cover")).toBeGreaterThan(s.lastIndexOf("if(fgRoomCapture)gl_FragColor.a="));
  expect(s.slice(s.indexOf("float holeHash"),s.indexOf("holePaint/="))).not.toMatch(/smoothstep\(1\.,\./);
});

// Conservative pre-link count. Keep both arms of conditional declarations.
// The linked totals come from the GL driver in forge-headset-limits.mjs.
it("fits the finished Lambert receiver with three torches, probes and the room spot",()=>{
  const m=holeMaterial();
  new Shade().loose(m);
  const s={...T.ShaderLib.lambert,uniforms:{},defines:{FG_ROOMS:1,FG_FINISHED:1,FG_PROBES:1}};
  m.onBeforeCompile(s as T.WebGLProgramParametersWithUniforms,{} as T.WebGLRenderer);
  const maps=new Set<string>();
  function rows(source:string){
    let total=0;
    source=source.replace(/\/\*[\s\S]*?\*\/|\/\/[^\n]*/g," ");
    for(const [,type,names] of source.matchAll(/\buniform\s+(?:(?:highp|mediump|lowp)\s+)?(\w+)\s+([^;]+);/g)){
      for(const field of names.split(",")){
        const match=/^(\w+)(?:\[(\d+)\])?$/.exec(field.trim());
        if(!match)throw Error(field);
        const n=Number(match[2]??1);
        if(type.includes("sampler"))for(let i=0;i<n;i++)maps.add(match[1]+i);
        else total+=n*(type.startsWith("mat")?Number(type.at(-1)):1);
      }
    }
    return total;
  }
  // Three header and chunks. Camera in both, four matrices and normal in
  // vertex, two shadow transforms. Spot and sun share no extra torch map.
  const v=rows(s.vertexShader)+4*4+3+2+2*4+2*5;
  // 5 points (4 room + fire), 4 spots, hemisphere, directional, shadows,
  // ambient, receiveShadow, fog, tone mapping and view/camera.
  const f=rows(s.fragmentShader)+5*4+4*7+3+2+2*5+1+1+3+1+6;
  const pictures=maps.size+2;
  console.log("finished hole declaration budget",{v,f,pictures,maps:[...maps]});
  expect([v<=256,f<=224,pictures<=16]).toEqual([true,true,true]);
});
