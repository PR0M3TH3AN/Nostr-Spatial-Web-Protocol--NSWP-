// node trials/forge-survey-van.mjs <built Forge --survey-van> <pictures> desk|headset
// How the van looks and what it costs, near and far. The harness supplies a flat yard, viewpoint and measurements.
import assert from "node:assert/strict";
import {mkdirSync,writeFileSync} from "node:fs";
import {resolve,join} from "node:path";
import {chromium} from "playwright-core";
import {SEALED,GRAPHICS} from "./lib.mjs";
import {headset,origin,serveForge} from "./forge-seat-page.mjs";
import {roomScene} from "./forge-room-scene.mjs";

const [dist,out,mode]=process.argv.slice(2),vr=mode==="headset";
if(!dist||!out||!["desk","headset"].includes(mode))throw Error("Give a build, picture folder, and desk or headset.");
const dir=join(out,mode);
mkdirSync(dir,{recursive:true});
const start=Date.now(),errors=[],results={mode,errors,views:[],files:[]};
const browser=await chromium.launch({channel:"chrome",headless:true,args:[...SEALED(),...GRAPHICS,"--mute-audio"]});
const timer=setTimeout(()=>void browser.close(),190000);
try{
  const ctx=await browser.newContext({serviceWorkers:"block",viewport:{width:vr?1600:1280,height:900}});
  if(vr)await headset(ctx);
  await ctx.routeWebSocket(/^wss?:\/\//,socket=>socket.close());
  await serveForge(ctx,resolve(dist));
  const yard=roomScene(930);
  const shed=yard.studio.blocks[0];
  yard.studio.blocks=[{...shed,x:-12500,z:-5200},{...shed,x:6700,z:-3500},
    {...shed,x:-2800,z:-22200},{...shed,x:-12500,z:-5200,y:3300}];
  yard.studio.lights=[];
  await ctx.route(origin+"/van-yard.json",route=>route.fulfill({json:yard}));
  const page=await ctx.newPage();
  page.setDefaultTimeout(18000);
  page.on("pageerror",e=>errors.push(e.message));
  page.on("console",m=>{
    if(m.type()==="error"||/THREE\.WebGLProgram|GL_INVALID|shader error|context lost/i.test(m.text()))errors.push(m.text().slice(0,1800));
  });
  page.on("response",r=>{
    if(r.url().includes("/survey-van/"))results.files.push([new URL(r.url()).pathname,r.status()]);
  });
  const clean=()=>assert.deepEqual(errors,[]);
  const frames=async(n=4)=>{
    const end=n+await page.evaluate(()=>window.__nswpTest.framesDrawn());
    await page.waitForFunction(k=>window.__nswpTest.framesDrawn()>=k,end,{polling:30});
    clean();
  };
  const run=async id=>{
    assert.ok(await page.evaluate(id=>window.__nswpTest.controls.run(id),id),"Missing control "+id);
    await frames();
  };
  async function open(path,from){
    await page.goto(origin+"/?"+path,{waitUntil:"domcontentloaded"});
    await page.waitForFunction(()=>window.__nswpTest?.state?.["forge-ready"]&&window.__forge.theForge().ready);
    assert.equal(await page.evaluate(()=>window.__nswpTest.state["forge-open"].from),from);
    assert.ok(await page.evaluate(()=>!!window.__forge.theForge().surveyVans),"Build with --survey-van");
    if(vr){
      await page.evaluate(()=>window.__xr.position.set(0,1.6,0));
      if(!await page.evaluate(()=>window.__nswpTest.state.xr==="presenting"))await run("vr");
      await page.waitForFunction(()=>window.__nswpTest.state.xr==="presenting");
    }
    await frames(8);
    if(await page.evaluate(()=>window.__forge.theForge().exploring))await run("fg-explore");
    if(await page.evaluate(()=>window.__forge.theForge().view.active))await run("forge-view");
    await page.waitForFunction(()=>{const f=window.__forge.theForge();return !f.view.active&&f.ready&&!f.switching;});
  }
  const shot=async name=>{
    await page.screenshot({path:join(dir,name+".png")});clean();
  };
  const stand=async(x,z,yaw=0,pitch=0,height=1.6)=>{
    await page.evaluate(({x,z,yaw,pitch,height,vr})=>{
      const t=window.__nswpTest;
      t.teleport(x,z);t.face(yaw,vr?0:pitch);
      if(vr){
        window.__xr.position.set(0,height,0);
        window.__xr.quaternion.set(Math.sin(pitch*Math.PI/360),0,0,Math.cos(pitch*Math.PI/360));
      }
    },{x,z,yaw,pitch,height,vr});
    await frames(5);
  };
  const read=()=>page.evaluate(()=>window.__forge.theForge().recipe().studio.vans??[]);
  await open("recipe=/van-yard.json","recipe");
  await stand(0,-6);
  // Three vans side by side. How a person puts one down from its card: forge-library.mjs, part "van".
  await page.evaluate(async()=>{
    const f=window.__forge.theForge(),s=structuredClone(f.blockout.state),y=f.recipe().terrain.baseMm;
    s.vans=[0,6000,-6000].map(x=>({x,y,z:-11000,yaw:325}));
    await f.change(s);
  });
  await frames();
  assert.equal((await read()).length,3);
  results.saved=await read();
  const root=await page.evaluate(()=>window.__forge.theForge().root);
  assert.match(root,/^[a-f0-9]{64}$/);
  await open("root="+root,"root");
  assert.deepEqual(await read(),results.saved);
  await run("fg-explore");
  await page.evaluate(()=>window.__nswpTest.console.setOpen(false));
  await page.waitForFunction(()=>{
    const f=window.__forge.theForge();
    return f.playing&&!f.view.active&&f.ready&&f.fx.probe.uniforms.roomReady.value;
  });
  const v=results.saved[0],theta=v.yaw*Math.PI/180,c=Math.cos(theta),s=Math.sin(theta);
  const pose=(x,z)=>[v.x/1000+x*c+z*s,v.z/1000+z*c-x*s];
  async function look(name,x,z,tx,tz,ty,level,height=1.6){
    const distance=Math.hypot(x-tx,z-tz),yaw=v.yaw+Math.atan2(x-tx,z-tz)*180/Math.PI;
    const pitch=Math.atan2(ty-(vr?height:1.6),distance)*180/Math.PI;
    await stand(...pose(x,z),yaw,pitch,height);
    await page.waitForFunction(level=>window.__forge.theForge().surveyVans.copies[0]?.level===level,level);
    await frames();
    const stats=await page.evaluate(()=>{
      const f=window.__forge.theForge(),copies=f.surveyVans.copies;
      let triangles=0,draws=0;
      copies[0].root.traverseVisible(m=>{if(m.isMesh){draws++;triangles+=m.geometry.index.count/3;}});
      return {triangles,draws,levels:copies.map(c=>c.level),probe:f.fx.probe.completed,
        shared:copies.every(c=>c.body?.material===copies[0].body?.material&&c.far?.material===copies[0].far?.material),
        packed:f.recipe().format,blocked:!f.blockout.bodyClear(copies[0].root.position.x,copies[0].root.position.y,copies[0].root.position.z,1.6)};
    });
    assert.ok(stats.shared&&stats.blocked&&stats.probe>0);
    assert.ok(stats.triangles>0&&stats.triangles<=({near:45000,middle:12000,far:1500,card:2})[level]);
    assert.ok(stats.draws>0&&stats.draws<=(["near","middle"].includes(level)?3:1));
    results.views.push({name,...stats});
    await shot(name);
  }
  await look("02-front",3.1,4.3,0,.3,1.13,"near");
  await look("03-crack-left",.27,2.56,.45,2.2,1.68,"near");
  await look("04-crack-right",.61,2.56,.45,2.2,1.68,"near");
  await look("05-broken",-1.36,1.24,-.91,1.27,1.53,"near");
  await look("06-door",1.48,1.1,1.04,1,1.14,"near",1.2);
  await look("07-lamp",.67,2.68,.6,2.33,.9,"near",.95);
  await look("08-plate",.09,2.72,0,2.35,.59,"near",.69);
  await look("09-sill",1.3,-.61,.92,-.64,.67,"near",.68);
  await look("10-rear",2.5,-4.1,0,-.72,1.08,"near");
  await look("11-middle",5,8.66,0,0,1,"middle");
  await look("12-far",12,21,0,0,1,"far");
  await look("13-card",21,34.5,0,0,1,"card");
  await look("14-return",3,4,0,.3,1,"near");
  clean();
  results.ok=true;
}catch(e){
  results.failure=String(e);
  throw e;
}finally{
  clearTimeout(timer);
  results.seconds=(Date.now()-start)/1000;
  writeFileSync(join(dir,"results.json"),JSON.stringify(results,null,2));
  console.log(JSON.stringify(results));
  await browser.close();
}
