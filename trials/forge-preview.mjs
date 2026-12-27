// node --import tsx sites/forge/build.mjs --preview
// node --import tsx trials/forge-preview.mjs desk|phone|headset
import assert from "node:assert/strict";
import {existsSync,mkdirSync,readFileSync} from "node:fs";
import {extname,join,resolve} from "node:path";
import {chromium} from "playwright-core";
import {ROOT,SHOTS,SEALED,GRAPHICS,fulfill,siteRules} from "./lib.mjs";
import {headset} from "./forge-seat-page.mjs";
import {stairPlan} from "../sites/forge/src/voxel/storeys.ts";

const device=process.argv[2];
assert(["phone","headset","desk"].includes(device),"Choose desk, phone or headset");
const phone=device==="phone",xr=device==="headset";
const origin="https://localhost",dist=resolve(process.env.DIST??join(ROOT,"sites/forge/dist-preview"));
const types={".js":"text/javascript",".html":"text/html",".json":"application/json",".svg":"image/svg+xml",
  ".ogg":"audio/ogg",".png":"image/png",".wasm":"application/wasm",".webp":"image/webp",".glb":"model/gltf-binary"};
const errors=[],started=Date.now();
mkdirSync(SHOTS,{recursive:true});
const browser=await chromium.launch({channel:"chrome",headless:true,args:[...SEALED(),...GRAPHICS,"--mute-audio"]});
try{
  const ctx=await browser.newContext({serviceWorkers:"block",isMobile:phone,hasTouch:phone,
    viewport:phone?{width:375,height:812}:{width:xr?1600:1280,height:900}});
  await ctx.routeWebSocket(/.*/,ws=>{errors.push(ws.url());return ws.close();});
  await ctx.route("**/*",route=>{
    const req=route.request(),u=new URL(req.url());
    if(["data:","blob:"].includes(u.protocol))return route.continue();
    // The kit asks this of a server on localhost only. The preview's own address never sees it.
    if(u.origin===origin&&u.pathname==="/.well-known/nswp-local.json")return fulfill(route,{status:200,contentType:"application/json",body:"{}"});
    const file=resolve(dist,"."+u.pathname+(u.pathname.endsWith("/")?"index.html":""));
    if(u.origin!==origin||!["GET","HEAD"].includes(req.method())||!file.startsWith(dist+"/")||!existsSync(file)){
      errors.push(req.method()+" "+u.href);return route.abort();
    }
    return fulfill(route,{status:200,headers:siteRules(dist)(u.pathname),contentType:types[extname(file)]??"application/octet-stream",body:readFileSync(file)});
  });
  if(xr)await headset(ctx);
  await ctx.addInitScript(()=>{window.__shortPreview=true;});
  const page=await ctx.newPage();
  page.setDefaultTimeout(10000);
  page.on("pageerror",e=>errors.push(e.stack??e.message));
  page.on("console",m=>{if(m.type()==="error")errors.push(m.text().slice(0,500));});
  const shot=name=>page.screenshot({path:join(SHOTS,"forge-preview-"+device+"-"+name+".png")});
  const wait=fn=>page.waitForFunction(fn,null,{timeout:18000});
  const press=async id=>{
    if(xr||!id.startsWith("preview-")){
      assert(await page.evaluate(id=>window.__nswpTest.controls.run(id),id),"Unavailable control "+id);
    }else{
      const b=page.locator('[aria-label="Preview worlds"] [data-id="'+id+'"]');
      if(phone)await b.tap();else await b.click();
    }
  };
  const worlds=async()=>{
    if(xr)await page.evaluate(()=>window.__nswpTest.controls.signal("show:my-worlds"));
    else{
      const b=page.locator('[aria-label="Forge workspace"] [data-tool="Worlds"]');
      if(await b.isVisible())await b.click();
      else await page.evaluate(()=>window.__previewTrial.editor.openWorlds());
    }
  };
  const ids=()=>page.evaluate(()=>window.__nswpTest.controls.view().sections.find(s=>s.id==="my-worlds")?.items.map(i=>i.id));
  const ready=()=>wait(()=>!window.__previewTrial.menu.busy&&window.__previewTrial.editor.ready&&!window.__previewTrial.editor.transitioning);
  async function walk(index,dir){
    const block=await page.evaluate(i=>window.__previewTrial.editor.blockout.state.blocks[i],index);
    const {start,run,lane,box,base,rise}=stairPlan(block,dir);
    const route=Array.from({length:201},(_,i)=>{
      const p=box(start-520+i*(run+1040)/200,lane+500,0,0,0,0);
      return [p.x/1000,p.z/1000];
    });
    if(dir==="below")route.reverse();
    // Replay stick-sized steps through the game's walking check and foot smoothing
    // at 72 Hz. Only the initial and final rig placement use the trial harness.
    const height=await page.evaluate(({route,y})=>{
      const f=window.__previewTrial.editor,t=window.__nswpTest;
      t.teleport(...route[0]);f.groundOffset=y;
      f.lastHead=f.lastFoot=f.walkingTarget=null;
      for(let i=0;i<route.length+36;i++){
        const [x,z]=route[Math.min(i,route.length-1)];
        if(!f.canStand(x,z))throw Error("Blocked on stair at "+[x,z]);
        f.follow(f.group.position.clone().set(x,1.7,z),1/72);
      }
      t.teleport(...route.at(-1));
      return f.groundOffset;
    },{route,y:(base+(dir==="above"?0:rise))/1000});
    assert(Math.abs(height-(base+(dir==="above"?rise:0))/1000)<.04,"Wrong landing "+height);
  }
  try{
    await page.goto(origin+"/");
    await wait(()=>window.__previewTrial?.editor.ready);
    await shot("01-home");
    if(xr){
      await page.evaluate(()=>window.__xr.position.set(0,1.6,0));
      await page.locator('[aria-label="Preview worlds"]').getByText("Enter VR",{exact:true}).click();
      await wait(()=>window.__nswpTest.state.xr==="presenting");
      await worlds();
    }
    assert.deepEqual(await ids(),["preview-cabin","preview-bunker","preview-models","preview-speed"]);
    assert(await page.evaluate(()=>["fg-login","fg-studio-public","fg-tab-comments","fg-tab-team","fg-agent-seat","fg-share"]
      .every(id=>!window.__nswpTest.controls.run(id))));
    await press("preview-models");
    assert.equal((await ids()).length,7);
    await shot("02-models");
    await press("preview-desk");
    await wait(()=>window.__previewTrial.editor.bench?.active&&!window.__previewTrial.menu.busy);
    const draft=()=>page.evaluate(()=>JSON.stringify(window.__previewTrial.editor.bench.draft.model));
    const before=await draft();
    assert.equal(await page.evaluate(()=>window.__previewTrial.editor.bench.draft.name),"Steel desk");
    await shot("03-studio");
    await press("fg-studio-finish");
    assert.notEqual(await draft(),before);
    await press("forge-undo");
    assert.equal(await draft(),before);
    await worlds();
    await press("preview-cabin");
    await ready();
    await walk(0,"above");await shot("04-bedroom");
    await walk(0,"below");await shot("05-cellar");
    await worlds();
    await press("preview-speed");
    await page.waitForFunction(()=>!!window.__previewTrial.menu.result,null,{timeout:30000});
    const report=await page.evaluate(()=>window.__previewTrial.menu.result);
    assert.equal(report.test,"Trial only");
    assert.equal(report.rows.length,20);
    for(const r of report.rows){
      assert(r.calls>0&&r.triangles>0);
      console.log(r.name,r.without,r.calls,"draws",r.triangles,"triangles");
    }
    await shot("06-speed");
    await press("preview-done");
    await press("preview-bunker");await ready();
    await shot("07-desk");
    await walk(4,"below");
    assert.equal(await page.evaluate(()=>window.__previewTrial.menu.level),"bunker");
    // Somebody in a headset may never see the browser's "Leave site?".
    assert.equal(await page.evaluate(()=>dispatchEvent(new Event("beforeunload",{cancelable:true}))),true,"The way back is questioned");
    if(xr){
      // The row in the Forge brings people here with their headset on: no press may be needed.
      const arrival=Buffer.from(JSON.stringify({v:"nswp/arrival/0.3",immersive:true})).toString("base64url");
      const next=await ctx.newPage();
      next.on("pageerror",e=>errors.push(e.stack??e.message));
      await next.goto(origin+"/#nswp="+arrival);
      await next.waitForFunction(()=>window.__previewTrial?.editor.ready&&window.__nswpTest.state.xr==="presenting",null,{timeout:18000});
      await next.waitForTimeout(500);
      await next.screenshot({path:join(SHOTS,"forge-preview-headset-08-arrived.png")});
      assert.equal(await next.evaluate(()=>location.hash),"");
      await next.close();
    }
    if(xr)assert.equal(await page.evaluate(()=>window.__nswpTest.state.xr),"presenting");
    assert.deepEqual(errors,[]);
    const seconds=(Date.now()-started)/1000;
    console.log(device,seconds,"s");
    assert(seconds<60,"Preview route took over a minute");
  }catch(error){console.error(errors);await shot("failed").catch(()=>{});throw error;}
}finally{await browser.close();}
