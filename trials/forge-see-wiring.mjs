// node trials/forge-see-wiring.mjs <dist> <out> desk|phone|headset
// Open the emitted X10 drawing in the editor. The tour itself is read-only.
import assert from "node:assert/strict";
import { mkdirSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { chromium } from "playwright-core";
import { SEALED, GRAPHICS } from "./lib.mjs";
import { origin, headset, serveForge } from "./forge-seat-page.mjs";
import { reveal } from "./forge-tools.mjs";

const [dist,out,mode]=process.argv.slice(2);
assert(dist&&out&&["desk","phone","headset"].includes(mode));
const xr=mode==="headset",phone=mode==="phone",start=Date.now(),dir=resolve(out,mode);
mkdirSync(dir,{recursive:true});
const report={mode,ok:false,errors:[],pictures:[]};
const save=()=>writeFileSync(join(dir,"wiring.json"),JSON.stringify({...report,elapsedMs:Date.now()-start},null,2));
const deadline=setTimeout(()=>{report.errors.push("190 second deadline");save();process.exit(2);},190000);
let browser;
try {
  browser=await chromium.launch({channel:"chrome",headless:true,args:[...SEALED(),...GRAPHICS,"--mute-audio"]});
  const ctx=await browser.newContext({viewport:phone?{width:390,height:844}:{width:1440,height:900},
    isMobile:phone,hasTouch:phone,serviceWorkers:"block"});
  await ctx.routeWebSocket(/^wss?:/,ws=>ws.close());
  if(xr)await headset(ctx);
  await serveForge(ctx,resolve(dist));
  const page=await ctx.newPage(),ev=(fn,arg)=>page.evaluate(fn,arg),wait=ms=>page.waitForTimeout(ms);
  const dock=page.getByLabel("Forge workspace",{exact:true}),panel=page.getByLabel("Forge inspector",{exact:true});
  page.setDefaultTimeout(10000);
  page.on("pageerror",e=>report.errors.push(e.message));
  page.on("console",m=>{if(m.type()==="error"||/THREE\.WebGLProgram|GL_INVALID|CONTEXT_LOST_WEBGL/i.test(m.text()))report.errors.push(m.text().slice(0,500));});
  await page.goto(origin+"/?recipe=/tour-guard.json",{waitUntil:"domcontentloaded",timeout:35000});
  await page.waitForFunction(()=>window.__nswpTest?.state?.["forge-ready"],null,{timeout:60000});
  const create=page.getByRole("button",{name:"Start creating",exact:true});
  if(await create.isVisible())await create.click();
  if(xr){
    await ev(()=>{
      window.__xr.position.set(0,1.6,0);
      if(window.__nswpTest.state.xr!=="presenting")window.__nswpTest.controls.run("vr");
    });
    await page.waitForFunction(()=>window.__nswpTest.state.xr==="presenting");
  }
  await ev(()=>{
    const f=window.__forge.theForge(),c=window.__nswpTest.controls;
    if(f.exploring)c.run("fg-explore");
    if(f.view.active)c.run("forge-view");
  });
  await page.waitForFunction(()=>{const f=window.__forge.theForge();return f.ready&&!f.view.active&&!f.transitioning&&!f.playing;});
  const before=await ev(()=>{
    const f=window.__forge.theForge(),r=f.renderer,submit=r.renderBufferDirect;
    const frame=window.wiringFrame={draws:0,total:0};
    r.renderBufferDirect=function(camera,scene,g,m,o,...args){
      if(f.inXR?r.xr.getCamera().cameras.includes(camera):!r.getRenderTarget()&&camera.isPerspectiveCamera){
        frame.total++;
        if(o.name==="Logic marks"||o.name==="Logic links")frame.draws++;
      }
      return submit.call(this,camera,scene,g,m,o,...args);
    };
    return {root:f.root,rules:f.blockout.state.rules?.length,trace:f.displays.signals.trace.length};
  });
  assert.equal(before.rules,6,"Expected the joined X10 drawing");
  async function wrist(up){
    await ev(up=>{
      const left=window.__xr.controllers.left;
      if(up){
        left.position.set(.17,1.24,-.43);left.quaternion.set(-.270598,-.653281,.270598,.653281);
        window.__nswpTest.controls.signal("show:forge");
      }else{
        left.position.set(-.25,1.05,-.2);left.quaternion.set(0,0,0,1);
        window.__nswpTest.controls.signal("hide:forge");
      }
    },up);
    await wait(900);
  }
  const tap=locator=>phone?locator.tap():locator.click();
  async function press(target){
    if(xr){
      if(typeof target==="string")await page.waitForFunction(label=>!!window.__nswpTest.console.sheet?.whereIs(label),target);
      for(let n=0;n<2;n++){
        await ev(target=>{
          const f=window.__forge.theForge(),con=window.__nswpTest.console;
          let top=con.group;
          while(top.parent)top=top.parent;
          let camera;
          top.traverse(o=>{if(!camera&&o.isPerspectiveCamera&&o.parent&&o.parent!==top)camera=o;});
          const rig=camera.parent;
          rig.updateMatrixWorld(true);
          const eyes=camera.getWorldPosition(camera.position.clone());
          const at=typeof target==="string"?eyes.clone().set(...window.__nswpTest.console.sheet.whereIs(target)):
            f.group.localToWorld(eyes.clone().set(...target));
          const p=rig.worldToLocal(eyes.clone().set(eyes.x+.2,eyes.y-.2,eyes.z-.1));
          const d=rig.worldToLocal(at).sub(p).normalize();
          const q=camera.quaternion.clone().setFromUnitVectors(eyes.clone().set(0,0,-1),d);
          const right=window.__xr.controllers.right;
          right.position.set(p.x,p.y,p.z);right.quaternion.set(q.x,q.y,q.z,q.w);
        },target);
        await wait(320);
      }
      for(const value of [1,0]){await ev(v=>window.__xr.controllers.right.updateButtonValue("trigger",v),value);await wait(350);}
    }else if(target==="Logic"){
      await reveal(dock,target);
      await tap(dock.locator('[data-tool="Logic"]:visible').first());
    }else if(typeof target==="string"){
      await tap(panel.getByRole("button",{name:target,exact:true}));
    }else{
      const xy=await ev(p=>{
        const f=window.__forge.theForge(),rect=f.renderer.domElement.getBoundingClientRect();
        const v=f.group.localToWorld(f.camera.position.clone().set(...p)).project(f.camera);
        const x=rect.left+(1+v.x)*rect.width/2,y=rect.top+(1-v.y)*rect.height/2;
        if(document.elementFromPoint(x,y)!==f.renderer.domElement)throw Error("Mark is covered at "+[x,y]);
        return [x,y];
      },target);
      if(phone)await page.touchscreen.tap(...xy);else await page.mouse.click(...xy);
    }
    await wait(400);
  }
  async function picture(name,open){
    const stats=await ev(async()=>{
      const f=window.__forge.theForge(),r=f.renderer,session=r.xr.getSession();
      const tick=()=>new Promise(done=>session?session.requestAnimationFrame(done):requestAnimationFrame(done));
      await tick();
      const samples=[];
      for(let i=0;i<4;i++){
        window.wiringFrame.total=window.wiringFrame.draws=0;
        await tick();samples.push({...window.wiringFrame});
      }
      return {samples,eyes:session?r.xr.getCamera().cameras.length:1,root:f.root,trace:f.displays.signals.trace.length,
        batches:f.logic?.batches.length??0,link:f.logic?.current,ends:f.logic?.ends};
    });
    await page.screenshot({path:join(dir,name+".png")});
    report.pictures.push({name,...stats});save();
    assert.deepEqual(report.errors,[]);
    assert.equal(stats.eyes,xr?2:1);
    assert.equal(stats.root,before.root);
    assert.equal(stats.trace,before.trace);
    assert.equal(stats.batches,open?2:0);
    const live=stats.samples.filter(s=>s.total>0);
    assert(live.length&&live.every(s=>s.draws===(open?2*stats.eyes:0)),JSON.stringify(stats));
    return stats;
  }
  for(const [name,x,z,ch] of [["lower",0,-22.5,2],["vault",7.5,-22.5,13]]){
    const target=await ev(([x,z,ch])=>{
      const f=window.__forge.theForge(),t=window.__nswpTest;
      const door=f.blockout.state.effects.find(e=>e.kind==="Gate"&&e.channel===ch);
      const to=[door.x/1000,door.y/1000,door.z/1000],dx=to[0]-x,dz=to[2]-z;
      const pitch=Math.atan2(to[1]+1.4,Math.hypot(dx,dz));
      t.teleport(x,z);t.face(Math.atan2(-dx,-dz)*180/Math.PI,window.__xr?0:pitch*180/Math.PI);
      f.groundOffset=-3;f.lastFoot=f.settle=f.walkingTarget=null;
      if(window.__xr)window.__xr.quaternion.set(Math.sin(pitch/2),0,0,Math.cos(pitch/2));
      return to;
    },[x,z,ch]);
    await wait(900);
    if(xr)await wrist(true);
    await picture(name+"-closed",false);
    await press("Logic");
    await picture(name+"-open",true);
    if(xr)await wrist(false);
    else if(phone)await press("Close");
    await press(target);
    await page.waitForFunction(()=>!!window.__forge.theForge().logic?.current);
    if(xr)await wrist(true);
    const shot=await picture(name+"-chain",true);
    assert.equal(shot.link.kind,"unlock");
    assert.equal(shot.link.channel,ch===2?9:16);
    if(!xr)await panel.getByText(shot.link.text,{exact:true}).waitFor();
    await press("Show both ends");
    assert((await picture(name+"-ends",true)).ends);
    await press("Next link");await press("Back");await press("Back");
    await page.waitForFunction(()=>!window.__forge.theForge().logic);
  }
  await picture("closed-again",false);
  report.ok=true;
} catch(error){report.errors.push(String(error));throw error;}
finally{clearTimeout(deadline);save();await browser?.close();}
