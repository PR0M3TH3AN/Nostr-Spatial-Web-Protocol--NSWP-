// Local, two-eye pixel parity and actual GL draw counts. No emulated FPS.
import {build} from "esbuild";
import {chromium} from "playwright-core";
import {SEALED,GRAPHICS} from "./lib.mjs";
import assert from "node:assert/strict";

const source=await build({bundle:true,write:false,stdin:{resolveDir:process.cwd(),contents:`
import * as T from "three";
import {StereoDraw} from "./sites/forge/src/stereo-draw.ts";
import {ViewInstances} from "./sites/forge/src/visibility.ts";
const scene=new T.Scene(),group=new T.Group();
scene.add(group);
const eyes=[-.062,.062].map((x,i)=>{
  const c=new T.PerspectiveCamera(90,1,.01,50);
  c.position.x=x;
  c.layers.enable(i+1);
  c.viewport=new T.Vector4(i*320,0,320,320);
  c.updateMatrixWorld();
  return c;
});
const xr=new T.ArrayCamera(eyes);
xr.layers.mask=7;
const m=new T.MeshStandardMaterial({color:0xfab55d,roughness:.6});
scene.add(new T.HemisphereLight(0xffecf0,0x5c8aff,3));
const light=new T.DirectionalLight(0xffbb88,2);
light.position.set(-1,2,2);
scene.add(light);
const renderer=new T.WebGLRenderer({antialias:true,preserveDrawingBuffer:true});
renderer.setSize(640,320);
const gl=renderer.getContext();
for(const x of [-2,-.6,.6,2]){
  const edge=Math.abs(x)>1;
  const g=new T.BoxGeometry(edge?.04:.55,1,edge?.04:.42);
  g.clearGroups();
  const obj=new ViewInstances(g,m,1);
  obj.staticStudio=true;
  obj.setMatrixAt(0,new T.Matrix4().makeRotationY(edge?0:x).setPosition(x,0,-2));
  obj.computeBoundingSphere();
  obj.computeBoundingBox();
  group.add(obj);
}
const draw=new StereoDraw(true,true);
let active=false;
scene.onBeforeRender=()=>{if(active)draw.begin(group,xr);};
scene.onAfterRender=()=>draw.end();
function capture(){
  renderer.render(scene,xr);
  const bytes=new Uint8Array(640*320*4);
  gl.readPixels(0,0,640,320,gl.RGBA,gl.UNSIGNED_BYTE,bytes);
  if(gl.getError()!==gl.NO_ERROR)throw Error("WebGL error");
  return {bytes,calls:renderer.info.render.calls};
}
const baseline=capture();
active=true;
for(let i=0;i<3;i++)renderer.render(scene,xr);
const trial=capture();
active=false;
const restored=capture(),hits=[0,0],changes=[0,0];
baseline.bytes.forEach((b,i)=>{
  const eye=(i>>2)%640<320?0:1;
  if(i%4===0&&b)hits[eye]++;
  if(b!==trial.bytes[i]||b!==restored.bytes[i])changes[eye]++;
});
window.result={hits,changes,counts:[baseline.calls,trial.calls,restored.calls],...draw.stats};
renderer.dispose();
`}});
const browser=await chromium.launch({channel:"chrome",headless:true,args:[...SEALED(),...GRAPHICS]});
try {
  const p=await browser.newPage();
  p.on("pageerror",e=>console.error(e.message));
  await p.addScriptTag({content:source.outputFiles[0].text});
  const result=await p.evaluate(()=>window.result);
  console.log(result);
  assert.ok(result.hits.every(n=>n>1500));
  assert.deepEqual(result.changes,[0,0]);
  assert.deepEqual(result.counts,[8,4,8]);
  assert.equal(result.oneEye,2);
  assert.equal(result.saved,1);
}finally{await browser.close();}
