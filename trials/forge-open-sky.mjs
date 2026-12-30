// node --import tsx trials/forge-open-sky.mjs <dist built with --open-sky> <out> desk|headset
// Keep each published door at its own address. Its post and the editor start
// come from the build. Each picture is a fresh visit with empty storage.
import assert from "node:assert/strict";
import {mkdirSync,readFileSync,writeFileSync} from "node:fs";
import {join,resolve} from "node:path";
import {gunzipSync} from "node:zlib";
import {chromium} from "playwright-core";
import {hasChosenSky} from "../sites/forge/src/open-sky.ts";
import {GRAPHICS,SEALED,fulfill,siteRules} from "./lib.mjs";
import {headset,origin,serveForge} from "./forge-seat-page.mjs";

const [folder,out,device]=process.argv.slice(2);
assert.ok(folder&&out&&["desk","headset"].includes(device));
const dist=resolve(folder),xr=device==="headset",began=Date.now();
mkdirSync(out,{recursive:true});
const file=name=>join(out,"open-sky-"+device+"-"+name);
const catalog=JSON.parse(readFileSync(new URL("../sites/forge/door/catalog.json",import.meta.url),"utf8"));
assert.equal(catalog.length,7);
const choices=catalog.map(({slug,post,root})=>{
  const event=JSON.parse(readFileSync(join(dist,"posts",post+".json"),"utf8"));
  const encoded=event.tags.filter(t=>t[0]==="forge-v1").map(t=>t[1]).join("");
  const doc=JSON.parse(gunzipSync(Buffer.from(encoded,"base64")));
  assert.equal(doc.info.root,root);
  const s=doc.recipe.studio,starting=!hasChosenSky(s);
  console.log(slug,starting?"at starting values":"maker chose a sky",s?.sky?.toString(16));
  return {slug,starting,color:s?.sky,bearing:s?.azimuth,sun:s?.sun,fill:s?.fill,elevation:s?.elevation};
});
const errors=[],shots=[];
let browser,passed=false;
const save=()=>writeFileSync(file("results.json"),JSON.stringify({device,choices,shots,errors,passed,elapsed:Date.now()-began},null,2));
const timer=setTimeout(()=>{errors.push("Exceeded 190 seconds");save();process.exit(2);},190000);
async function visit(slug,mode,first){
  const ctx=await browser.newContext({serviceWorkers:"block",viewport:{width:xr?1600:1360,height:900}});
  try{
    await ctx.routeWebSocket(/^wss?:/,ws=>ws.close());
    if(xr)await headset(ctx);
    await serveForge(ctx,dist);
    // The published build rewrites these seven paths to its own index.
    if(slug)await ctx.route(origin+"/"+slug+"?*",route=>fulfill(route,{status:200,headers:siteRules(dist)("/index.html"),
      contentType:"text/html",body:readFileSync(join(dist,"index.html"))}));
    const page=await ctx.newPage(),label=(slug||"new")+"-"+["before","afternoon","late"][mode];
    page.setDefaultTimeout(25000);
    page.on("pageerror",e=>errors.push([label,e.message]));
    page.on("console",m=>{if(m.type()==="error"||/THREE\.WebGLProgram|GL_INVALID|shader error/i.test(m.text()))errors.push([label,m.text().slice(0,400)]);});
    await page.goto(origin+"/"+slug+"?newSky="+mode+(slug?"":"&seed=7"));
    await page.waitForFunction(()=>window.__nswpTest?.state?.["forge-ready"]&&window.__forge?.theForge()?.ready);
    const start=page.getByRole("button",{name:"Start creating",exact:true});
    if(await start.isVisible())await start.click();
    if(xr){
      await page.evaluate(()=>{
        window.__xr.position.set(0,1.6,0);
        if(window.__nswpTest.state.xr!=="presenting")window.__nswpTest.controls.run("vr");
      });
      await page.waitForFunction(()=>window.__forge.theForge().inXR);
    }
    await page.waitForFunction(()=>!window.__forge.theForge().transitioning);
    await page.evaluate(()=>{
      const f=window.__forge.theForge(),t=window.__nswpTest;
      if(f.view.active)t.controls.run("forge-view");
    });
    await page.waitForFunction(()=>!!window.__forge.theForge().standing);
    await page.evaluate(spot=>{
      const t=window.__nswpTest;
      t.console.setOpen(false);
      if(spot)t.teleport(spot.x,spot.z);
      t.face(0,10);
      if(window.__xr)window.__xr.quaternion.set(Math.sin(Math.PI/36),0,0,Math.cos(Math.PI/36));
    },first?.spot);
    await page.waitForFunction(()=>{
      const f=window.__forge.theForge();
      return !!f.standing&&f.ready&&!f.transitioning&&!f.busyDrawing;
    });
    await page.waitForTimeout(750);
    const observation=await page.evaluate(()=>{
      const f=window.__forge.theForge(),b=f.blockout;
      return {spot:f.standing,root:f.root,published:f.published,mode:b.skyMode,day:b.skyState.atmosphere,
        bearing:b.skyState.azimuth,reading:b.atmosphere.reading()};
    });
    shots.push({label,...observation});
    await page.screenshot({path:file(label+".png")});
    assert.equal(observation.mode,mode,"Use a Forge built with --open-sky");
    assert.equal(observation.published,!!slug);
    if(slug)assert.equal(observation.root,catalog.find(k=>k.slug===slug).root);
    if(first){
      assert.equal(observation.root,first.root);
      for(const k of ["x","y","z"])assert.ok(Math.abs(observation.spot[k]-first.spot[k])<.1,label+" moved "+k);
      if(slug&&!choices.find(k=>k.slug===slug).starting){
        assert.deepEqual(observation.day,first.day);
        assert.deepEqual(observation.reading.sun,first.reading.sun);
      }else{
        assert.equal(observation.day?.shadows,true);
        assert.ok(observation.reading.visible);
      }
    }else if(!slug)assert.equal(observation.day,undefined);
    assert.deepEqual(errors,[]);
    return observation;
  }finally{await ctx.close();}
}
try{
  browser=await chromium.launch({channel:"chrome",headless:true,args:[...SEALED(),...GRAPHICS,"--mute-audio"]});
  for(const slug of ["","woodland","emberwick","afterlight","switchyard"]){
    const before=await visit(slug,0);
    await visit(slug,1,before);
    if(!slug)await visit(slug,2,before);
  }
  assert.deepEqual(errors,[]);
  passed=true;
}finally{save();await browser?.close();clearTimeout(timer);}
