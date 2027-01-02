// Build first. Exercise real Kit events and controller renderers under a sealed IWER session.
import { chromium } from "playwright-core";
import { SEALED, GRAPHICS } from "../../trials/lib.mjs";
import { headset } from "../../trials/forge-seat-page.mjs";
import { resolve } from "node:path";
import { mkdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import assert from "node:assert/strict";

const root=fileURLToPath(new URL("dist",import.meta.url));
const out=resolve(process.env.SHOTS||".shots/kit-hand-xr");
mkdirSync(out,{recursive:true});
const browser=await chromium.launch({channel:"chrome",headless:true,args:[...SEALED(),...GRAPHICS,"--mute-audio"]});
try {
  const ctx=await browser.newContext({viewport:{width:1400,height:800},serviceWorkers:"block"});
  await ctx.route("**/*",route=>{
    const url=new URL(route.request().url());
    const path=resolve(root,"."+(url.pathname==="/"?"/index.html":url.pathname));
    if(!path.startsWith(root+"/")||url.origin!=="https://localhost")return route.abort();
    return route.fulfill({path}).catch(()=>route.abort());
  });
  await ctx.routeWebSocket(/^wss?:/,w=>w.close());
  await headset(ctx);
  const page=await ctx.newPage(),errors=[];
  page.on("pageerror",e=>errors.push(e.message));
  page.on("console",m=>{if(m.type()==="error")errors.push(m.text().slice(0,220));});
  const read=()=>page.evaluate(()=>window.handBench());
  const frames=async n=>{
    const next=(await read()).frame+n;
    await page.waitForFunction(t=>window.handBench().frame>=t,next,{timeout:5000});
  };
  const snap=async name=>{
    const s=await read();
    console.log(name,s.source,s.tool,s.side,s.role,s.labels,s.visible,s.gapMm);
    await page.screenshot({path:resolve(out,"xr-"+name+".png")});
    return s;
  };
  const place=async(side,xyz)=>{
    await page.evaluate(([side,xyz])=>{
      const c=window.__xr.controllers[side];c.position.set(...xyz);c.quaternion.set(0,0,0,1);
    },[side,xyz]);
    await frames(4);
  };
  const press=async(side,name)=>{
    for(const value of [1,0]){
      await page.evaluate(([side,name,value])=>window.__xr.controllers[side].updateButtonValue(name,value),[side,name,value]);
      await frames(5);
    }
  };
  const squeeze=async value=>{
    await page.evaluate(k=>window.__xr.controllers.left.updateButtonValue("squeeze",k),value);
    await frames(5);
  };
  try{
    await page.goto("https://localhost/");
    await page.waitForFunction(()=>window.handBench?.().visible.right&&!document.querySelector('[data-tool="rifle"]').disabled,null,{timeout:10000});
    await page.click('[data-tool="rifle"]');
    await page.click("#vr");
    await page.waitForFunction(()=>window.handBench().writer==="Presence",null,{timeout:6000});
    const right=[.175,1.36,-.39];
    await place("right",right);
    await place("left",[-.25,1.36,-.55]);
    await page.waitForTimeout(700);
    const far=await snap("far");
    assert.equal(far.visible.left&&far.visible.right,true);
    assert.equal(far.labels.left,false);
    await place("left",[-.086,1.55,-.252]);
    await page.waitForTimeout(650);
    const near=await snap("near");
    assert.equal(near.labels.left,true);
    assert.equal(near.labels.right,false);
    assert.equal(near.visible.right,true);
    // IWER places the ray. Offset it by the measured displacement from the grip.
    const point=near.anchorAt.map((v,i)=>v-near.freeAt[i]+[-.086,1.55,-.252][i]);
    await place("left",point);
    await squeeze(1);
    const support=await snap("support");
    assert.equal(support.role.left,"support");
    assert.equal(support.side,"right");
    await squeeze(0);
    assert.equal((await read()).role.left,"free");
    await place("left",right);
    await squeeze(1);
    await squeeze(0);
    await place("left",[-.19,1.36,-.39]);
    const swap=await snap("swap");
    assert.equal(swap.side,"left");
    assert.equal(swap.instance,far.instance);
    await press("right","b-button");
    await page.waitForFunction(()=>window.handBench().worn==="bulky",null,{timeout:5000});
    const changed=await read();
    assert.equal(changed.instance,swap.instance);
    assert.equal(changed.side,"left");
    await press("left","x-button");
    const lamp=await read();
    assert.equal(lamp.tool,"lamp");
    await press("left","trigger");
    assert.equal((await read()).light,0);
    await press("right","a-button");
    const scanner=await read();
    assert.equal(scanner.tool,"scanner");
    const latch=scanner.anchorAt.map((v,i)=>v-scanner.freeAt[i]+right[i]);
    await place("right",latch);
    // Capture on the stationary latch, then leave the controller there while
    // the lid opens. Physical separation should release the contact.
    await page.evaluate(()=>window.__xr.controllers.left.updateButtonValue("trigger",1));
    await page.waitForFunction(()=>window.handBench().progress>=.2,null,{timeout:5000});
    await page.evaluate(()=>{
      window.__xr.controllers.left.updateButtonValue("trigger",0);
      window.__xr.controllers.right.updateButtonValue("squeeze",1);
    });
    await page.waitForFunction(()=>window.handBench().role.right==="contact",null,{timeout:3000});
    await page.waitForFunction(()=>window.handBench().open===1,null,{timeout:6000});
    assert.equal((await read()).role.right,"free");
    await page.evaluate(()=>window.__xr.controllers.right.updateButtonValue("squeeze",0));
    await place("right",right);
    await snap("scanner");
    await press("left","x-button");
    await page.evaluate(()=>window.__xr.activeSession.end());
    await frames(6);
    const desk=await snap("return");
    assert.equal(desk.writer,"Workshop");
    await page.click('[data-tool="lamp"]',{timeout:2500});
    assert.equal((await read()).tool,"lamp");
    assert.equal(desk.visible.left,true);
    assert.equal(desk.instance,far.instance);
    assert.deepEqual(errors,[]);
  }catch(error){console.error(errors,await read().catch(()=>null));throw error;}
}finally{await browser.close();}
