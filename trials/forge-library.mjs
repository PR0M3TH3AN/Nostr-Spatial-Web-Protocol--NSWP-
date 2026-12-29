// node --import tsx sites/forge/build.mjs --library
// node trials/forge-library.mjs <dist> <out> desk|headset
import assert from "node:assert/strict";
import {mkdirSync,writeFileSync} from "node:fs";
import {join,resolve} from "node:path";
import {chromium} from "playwright-core";
import {GRAPHICS,SEALED,releaseRead} from "./lib.mjs";
import {headset,origin,serveForge} from "./forge-seat-page.mjs";

const [dist,out,device]=process.argv.slice(2);
assert.ok(dist&&out&&["desk","headset"].includes(device),"Expected <dist> <out> desk|headset");
mkdirSync(out,{recursive:true});
const xr=device==="headset",start=Date.now(),result={device,errors:[],pictures:[],presses:[]};
const file=name=>join(out,"forge-library-"+device+"-"+name);
const record=()=>writeFileSync(file("results.json"),JSON.stringify({...result,ms:Date.now()-start},null,2));
const deadline=setTimeout(()=>{result.errors.push("Over 190 seconds");record();process.exit(2);},190000);
let browser;
try{
  browser=await chromium.launch({channel:"chrome",headless:true,args:[...SEALED(),...GRAPHICS,"--mute-audio"]});
  const ctx=await browser.newContext({serviceWorkers:"block",viewport:{width:1280,height:800}});
  await ctx.routeWebSocket(/^wss?:\/\//,ws=>ws.close());
  if(xr)await headset(ctx);
  await serveForge(ctx,resolve(dist));
  const page=await ctx.newPage(),ev=(f,arg)=>page.evaluate(f,arg);
  page.setDefaultTimeout(12000);
  page.on("pageerror",e=>result.errors.push(e.message));
  page.on("console",m=>{
    if(m.type()==="error"||/THREE\.WebGLProgram|shader error|GL_INVALID/i.test(m.text()))result.errors.push(m.text().slice(0,500));
  });
  const dock=page.getByLabel("Forge workspace",{exact:true}),panel=page.getByRole("dialog",{name:"Library",exact:true});
  const key=name=>dock.locator('[data-tool="'+name+'"]');
  async function settle(){
    await page.waitForTimeout(180);
    await page.waitForFunction(()=>{
      const f=window.__forge?.theForge();
      return window.__nswpTest?.state["forge-ready"]&&f?.ready&&!f.pending&&!f.transitioning&&!f.refining&&!f.switching&&!f.library?.choosing;
    },null,{timeout:35000});
  }
  async function enter(query){
    await page.goto(origin+"/?"+query,{timeout:45000});
    await settle();
    if(xr){
      await ev(()=>window.__xr.position.set(0,1.6,0));
      if(!await ev(()=>window.__nswpTest.state.xr==="presenting"))await key("VR").click();
      await page.waitForFunction(()=>window.__nswpTest.state.xr==="presenting");
    }
    await ev(()=>{
      window.__forge.theForge().groundOffset=.1;
      window.__nswpTest.teleport(-2,-1.25);
      window.__nswpTest.face(90,0);
    });
    await settle();
  }
  async function shot(name){
    await page.waitForTimeout(300);
    await page.screenshot({path:file(name+".png")});result.pictures.push(name);
  }
  async function press(label,tool=false){
    if(xr){
      await page.waitForFunction(l=>window.__nswpTest.console.sheet?.whereIs(l),label);
      assert.ok(await ev(l=>window.__nswpTest.console.pressLabelled(l),label),label);
    }else if(tool)await key(label).click();
    else await panel.getByRole("button",{name:label,exact:true}).first().click();
    result.presses.push(label);
    await settle();
  }
  async function workspace(){
    if(xr)await ev(()=>{
      const l=window.__xr.controllers.left;
      l.position.set(.17,1.24,-.43);l.quaternion.set(-.270598,-.653281,.270598,.653281);
      window.__nswpTest.controls.signal("show:forge");
    });
  }
  async function open(){
    await workspace();
    await press("Library",true);
    await page.waitForFunction(()=>window.__forge.theForge().library?.active);
    if(!xr)await panel.waitFor();
  }
  async function find(query){
    if(xr)assert.ok(await ev(q=>window.__nswpTest.controls.run("fg-library-search",q),query));
    else await panel.getByRole("searchbox").fill(query);
    await settle();
  }
  const rows=()=>ev(()=>window.__forge.theForge().library.page.items.map(c=>c.title));
  async function layout(columns){
    const cards=panel.locator("[data-card]");
    await panel.locator('canvas[data-loaded="false"]').first().waitFor({state:"detached",timeout:20000});
    const metrics=await cards.evaluateAll(nodes=>{
      const rect=n=>n.getBoundingClientRect(),r=rect(nodes[0]);
      const broken=nodes.filter(node=>{
        const title=node.querySelector("strong"),label=rect(title),figure=rect(node.querySelector("figure")),canvas=node.querySelector("canvas");
        return !canvas||!canvas.width||!canvas.height||!title.textContent.trim()||figure.height<95||
          rect(node).height<figure.height+28||label.top<figure.bottom-1||label.bottom>rect(node).bottom+1;
      });
      return {columns:nodes.filter(n=>rect(n).top===r.top).length,height:r.height,broken:broken.map(n=>n.dataset.card)};
    });
    assert.equal(metrics.columns,columns);
    assert.deepEqual(metrics.broken,[]);
    return metrics;
  }
  async function tap(point){
    if(!xr){
      const xy=await ev(p=>{
        const f=window.__forge.theForge(),r=f.renderer.domElement.getBoundingClientRect();
        const v=f.group.localToWorld(f.camera.position.clone().set(...p)).project(f.camera);
        return [r.left+(v.x+1)*r.width/2,r.top+(1-v.y)*r.height/2];
      },point);
      await page.mouse.move(...xy);await page.waitForTimeout(220);await page.mouse.click(...xy);
    }else{
      await ev(p=>{
        const f=window.__forge.theForge(),cam=f.camera,rig=cam.parent;
        rig.updateMatrixWorld(true);
        const eyes=cam.getWorldPosition(cam.position.clone()),from=eyes.clone().set(eyes.x+.25,eyes.y-.25,eyes.z);
        const a=rig.worldToLocal(from),d=rig.worldToLocal(f.group.localToWorld(eyes.clone().set(...p))).sub(a).normalize();
        const w=1-d.z,n=Math.hypot(d.y,d.x,w)||1,r=window.__xr.controllers.right;
        r.position.set(a.x,a.y,a.z);r.quaternion.set(d.y/n,-d.x/n,0,w/n);
      },point);
      await page.waitForTimeout(300);
      await ev(()=>window.__xr.controllers.right.updateButtonValue("trigger",1));
      await releaseRead(page,"right");
    }
    await settle();
  }
  await enter("example=cabin-cuts");
  await open();
  assert.deepEqual((await rows()).slice(1,4),["Brick","Light without a lamp","Fire"]);
  if(!xr){
    result.desk=await layout(4);
    await shot("front");
    const main=panel.locator("main");
    const top=await main.evaluate(m=>m.scrollTop=135);
    await press("Close Library");
    await page.setViewportSize({width:375,height:812});
    await settle();
    const first=await dock.locator("nav [data-tool]").evaluateAll(all=>all.filter(n=>n.getBoundingClientRect().width)
      .sort((a,b)=>a.getBoundingClientRect().left-b.getBoundingClientRect().left)[0]?.dataset.tool);
    assert.equal(first,"Library");
    await open();
    assert.equal(await main.evaluate(m=>m.scrollTop),top);
    result.phone=await layout(2);
    await shot("phone");
    await press("Close Library");
    await page.setViewportSize({width:1280,height:800});
    await open();
  }else await shot("front");
  await press("Plants");
  const plant=(await rows())[0];
  await shot("plants");await press(plant);
  assert.equal(await ev(()=>window.__forge.theForge().blockout.tool),"plant");
  await open();await press("Lights");await shot("lights");await press("Light without a lamp");
  assert.equal(await ev(()=>window.__forge.theForge().blockout.tool),"light");
  const lights=()=>ev(()=>window.__forge.theForge().blockout.state.lights.length);
  const initial=await lights();
  await tap([-4.8,.63,-1.65]);
  assert.equal(await lights(),initial+1);
  await shot("placed");
  await open();await press("Effects");await shot("effects");await press("Smoke");
  assert.equal(await ev(()=>window.__forge.theForge().fx.draft.burst),"Smoke");
  await open();await press("Materials");await shot("materials");await press("Brick");
  assert.ok(await ev(()=>window.__forge.theForge().library.painting));
  await tap([-4.8,1.2,-1.25]);
  await page.waitForFunction(()=>window.__forge.theForge().blockout.state.blocks[0].skins?.some(s=>s.tint===0xa45c46));
  await shot("brick");
  const climate=()=>ev(()=>window.__forge.theForge().blockout.state.climate?.kind??"Clear");
  const before=await climate();
  await open();await press("Sky and weather");await shot("sky");
  await find("volumetric");assert.deepEqual(await rows(),["Fog"]);await press("Fog");
  assert.equal(await climate(),"Fog");
  await workspace();await press("Undo",true);assert.equal(await climate(),before);
  await press("Redo",true);assert.equal(await climate(),"Fog");
  const root=await ev(()=>window.__forge.theForge().root);
  await enter("resume=1");
  assert.equal(await ev(()=>window.__forge.theForge().root),root);
  assert.equal(await lights(),initial+1);
  assert.equal(await climate(),"Fog");
  assert.ok(await ev(()=>window.__forge.theForge().blockout.state.blocks[0].skins?.some(s=>s.tint===0xa45c46)));
  await open();
  assert.deepEqual(await rows(),["Fog"]);
  assert.equal(await ev(()=>window.__forge.theForge().library.browse.section),"Sky and weather");
  await press("All");
  result.recent=await ev(()=>window.__forge.theForge().library.page.recent.map(c=>c.title));
  assert.deepEqual(result.recent,["Fog","Brick","Smoke","Light without a lamp"]);
  await shot("last-used");await press(xr?"All tools":"Close Library");
  assert.deepEqual(result.errors,[]);
  result.passed=true;
}catch(e){
  result.failure=String(e);throw e;
}finally{
  await browser?.close();clearTimeout(deadline);record();console.log(JSON.stringify(result));
}
