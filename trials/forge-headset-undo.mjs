// B and Y in a made-up headset take the last step back with no tool in hand: in the editor, and in Studio, where the chosen part stays.
// node trials/forge-headset-undo.mjs <a build with --quest-tour> <pictures>
import assert from "node:assert/strict";
import {mkdirSync} from "node:fs";
import {join,resolve} from "node:path";
import {chromium} from "playwright-core";
import {GRAPHICS,SEALED} from "./lib.mjs";
import {headset,origin,serveForge} from "./forge-seat-page.mjs";

const [dist,out]=process.argv.slice(2),errors=[],result={};
assert.ok(dist&&out,"Expected <dist> <pictures>");mkdirSync(out,{recursive:true});
setTimeout(()=>{console.error("Over 110 seconds");process.exit(2);},110000).unref();
const browser=await chromium.launch({channel:"chrome",headless:true,args:[...SEALED(),...GRAPHICS,"--mute-audio"]});
try{
  const ctx=await browser.newContext({serviceWorkers:"block",viewport:{width:1280,height:800}});
  await ctx.routeWebSocket(/^wss?:\/\//,ws=>ws.close());
  await headset(ctx);await serveForge(ctx,resolve(dist));
  const page=await ctx.newPage(),ev=(f,a)=>page.evaluate(f,a),until=(f,a)=>page.waitForFunction(f,a,{polling:50,timeout:15000});
  page.on("pageerror",e=>errors.push(e.message));
  page.on("console",m=>{if(m.type()==="error"||/THREE\.WebGLProgram|shader error/i.test(m.text()))errors.push(m.text().slice(0,300));});
  await page.goto(origin+"/",{timeout:45000});
  await page.waitForFunction(()=>window.__nswpTest?.state["forge-ready"]&&window.__forge?.theForge()?.ready,null,{timeout:60000});
  await ev(()=>{window.__xr.position.set(0,1.6,0);window.__nswpTest.controls.run("vr");});
  await until(()=>window.__nswpTest.state.xr==="presenting");
  /** One press of the upper button, as a thumb does it. */
  const press=async side=>{
    const id=side==="right"?"b-button":"y-button";
    for(const v of [1,0]){await ev(([side,id,v])=>window.__xr.controllers[side].updateButtonValue(id,v),[side,id,v]);await page.waitForTimeout(250);}
    await until(()=>{const f=window.__forge.theForge();return f.ready&&!f.pending;});
  };
  const lamps=()=>ev(()=>(window.__forge.theForge().recipe().studio?.lights??[]).map(l=>l.x));
  const start=await lamps();
  for(const x of [900,1800])await ev(async x=>{const f=window.__forge.theForge();await f.change({...f.blockout.state,lights:[...f.blockout.state.lights,{x,y:6000,z:-2000,color:0xffd9a0,power:40,range:9000}]});},x);
  assert.deepEqual(await lamps(),[...start,900,1800]);
  result.editor=await ev(()=>{const f=window.__forge.theForge();return {mode:f.mode,tool:f.blockout.tool,playing:f.playing,editing:f.editing};});
  await press("right");assert.deepEqual(await lamps(),[...start,900],"B takes the last one back");
  await press("left");assert.deepEqual(await lamps(),start,"Y the one before");
  await page.screenshot({path:join(out,"headset-undo-editor.png")});
  // Studio: a part made wider, another one chosen, then the step back.
  await ev(()=>{window.__xr.controllers.left.position.set(-.65,.8,-.2);if(!window.__nswpTest.console.section)window.__nswpTest.controls.signal("show:forge");});
  const row=async id=>{await until(id=>window.__nswpTest.controls.view().sections.some(s=>s.items.some(i=>i.id===id)),id);await ev(id=>window.__nswpTest.controls.run(id),id);await page.waitForTimeout(200);};
  await row("fg-tab-studio");
  await until(()=>!!window.__forge.theForge().bench?.view);
  const parts=()=>ev(()=>{const d=window.__forge.theForge().bench.draft;return {chosen:d.part.id,parts:d.model.parts.map(p=>[p.id,p.width])};});
  await ev(()=>{const d=window.__forge.theForge().bench.draft;d.add("Box");d.add("Box");window.__forge.theForge().bench.update();});
  const made=await parts(),[a,b]=made.parts.slice(-2).map(p=>p[0]);
  await ev(([a,b])=>{const e=window.__forge.theForge().bench,d=e.draft,choose=n=>{d.index=d.model.parts.findIndex(p=>p.id===n);};choose(a);d.change((_,p)=>{p.width=90;});choose(b);e.update();},[a,b]);
  const wide=await parts();assert.equal(wide.parts.find(p=>p[0]===a)[1],90);assert.equal(wide.chosen,b);
  await press("right");
  assert.deepEqual(await parts(),{chosen:b,parts:made.parts},"B in Studio: the width is back, and the chosen part stays");
  await press("left");
  result.studio=await parts();
  assert.deepEqual(result.studio.parts.map(p=>p[0]),made.parts.slice(0,-1).map(p=>p[0]),"Y in Studio: the last box is gone");
  assert.deepEqual(await lamps(),start,"and nothing of the level went with it");
  await page.screenshot({path:join(out,"headset-undo-studio.png")});
  assert.deepEqual(errors,[]);
  console.log(JSON.stringify({passed:true,...result}));
}finally{if(errors.length)console.log(errors);await browser.close();}
