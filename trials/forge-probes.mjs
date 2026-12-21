// Run with npm run trial -- trials/forge-probes.mjs. Real renderer, two
// world scales, an isolated same-origin worker and zero external requests.
import { SEALED, ROOT } from "./lib.mjs";
import { build } from "esbuild";
import { chromium } from "playwright-core";
import assert from "node:assert/strict";
const src=ROOT+"/sites/forge/src";
const solve=await build({entryPoints:[src+"/light-worker.ts"],bundle:true,format:"esm",write:false});
const app=await build({stdin:{resolveDir:src,contents:`
  import * as T from "three";
  import { Blockout, groundMaterial } from "./blockout.ts";
  import { footprint,studio } from "./voxel/studio.ts";
  import { updateProbes } from "./lighting-probes.ts";
  import { EditorPreview } from "./editor-preview.ts";
  const r=new T.WebGLRenderer({preserveDrawingBuffer:true});
  r.setSize(200,160);
  const scene=new T.Scene(),group=new T.Group(),camera=new T.PerspectiveCamera(56,1.25,.01,400);
  const p=new EditorPreview(),ground=groundMaterial(),b=new Blockout(scene,group,ground);
  scene.add(group);
  b.soil=()=>0;
  const room=footprint("room",[-5,0,-5],[5,0,5],500,3000,200,"orange");
  b.apply({...studio(),surface:"natural",blocks:[{...room,roof:true,windows:true}]});
  const plane=new T.PlaneGeometry(100,100);
  plane.rotateX(-Math.PI*.5);
  for(const [name,d] of [["landWeights",4],["landLayers",4],["exposureMask",1]])plane.setAttribute(name,new T.Float32BufferAttribute(new Float32Array(d*4),d));
  group.add(new T.Mesh(plane,ground));
  scene.onBeforeRender=()=>updateProbes(p,b,group,camera,false,false,{x:0,z:0});
  scene.onAfterRender=()=>b.coatings.shade.probes.end();
  const gl=r.getContext();
  window.draw=async(view,scale,eyeLevel)=>{
    group.scale.setScalar(scale);
    camera.position.set(0,(eyeLevel?1.65:7)*scale,12*scale);
    camera.lookAt(0,0,0);
    p.choose("game",view);
    const stop=performance.now()+8000;
    do {
      r.render(scene,camera);
      if(view==="off"||p.lightReadout.startsWith((scale===1?1:8)+" / "))break;
      await new Promise(done=>setTimeout(done,25));
    }while(performance.now()<stop);
    const pixels=new Uint8Array(200*160*4);
    gl.readPixels(0,0,200,160,gl.RGBA,gl.UNSIGNED_BYTE,pixels);
    return {view,scale,label:p.lightReadout,mesh:group.getObjectByName("forge-light-probes")?.count,
      sum:pixels.reduce((a,b,i)=>i%4===3?a:a+b,0),error:gl.getError(),mode:b.coatings.shade.probes.mode.value};
  };
`},write:false,format:"esm",bundle:true});
const browser=await chromium.launch({channel:"chrome",args:[...SEALED(),"--use-angle=swiftshader","--enable-unsafe-swiftshader"]});
try{
  const page=await browser.newPage(),errors=[];
  page.on("pageerror",e=>errors.push(String(e)));
  page.on("console",msg=>{if(msg.type()==="error")errors.push(msg.text());});
  await page.route("**/*",route=>{
    const {pathname,origin}=new URL(route.request().url());
    if(origin!=="https://forge.test")return route.abort();
    if(pathname==="/")return route.fulfill({contentType:"text/html",headers:{"Content-Security-Policy":"default-src 'none'; script-src 'self'; worker-src 'self'; style-src 'unsafe-inline'; img-src 'self' data:"},body:'<script type="module" src="/app.js"></script>'});
    if(pathname==="/favicon.ico")return route.fulfill({status:204});
    if(pathname!=="/app.js"&&pathname!=="/light-worker.js")return route.abort();
    return route.fulfill({contentType:"text/javascript",body:(pathname==="/app.js"?app:solve).outputFiles[0].text});
  });
  await page.goto("https://forge.test/");
  const frame=async(view,scale=1,eyeLevel=false)=>{
    assert.deepEqual(errors,[]);
    const result=await page.evaluate(([v,s,e])=>window.draw(v,s,e),[view,scale,eyeLevel]);
    console.log(result);
    assert.deepEqual(errors,[]);
    assert.equal(result.error,0);
    assert.equal(result.mode,0);
    if(view!=="off")assert.match(result.label,scale===1?/^1 \/ 4 m/:/^8 \/ 32 m/);
    if(view!=="off")assert.match(result.label,/\d+ lit \/ 1728 · worker \d+ ms/);
    return result;
  };
  const base=await frame("off");
  const lit=await frame("bounce");
  assert.notEqual(base.sum,lit.sum);
  assert.ok((await frame("probes")).mesh>0);
  const direct=await frame("direct"),indirect=await frame("indirect");
  assert.notEqual(direct.sum,indirect.sum);
  const eye=await frame("off",1,true);
  const eyeLit=await frame("bounce",1,true);
  assert.notEqual(eye.sum,eyeLit.sum);
  await frame("resolution",.01);
  assert.equal((await frame("off")).mesh,undefined);
}finally{await browser.close();}
