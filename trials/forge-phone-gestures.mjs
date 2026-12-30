// node trials/forge-phone-gestures.mjs <dist> <out> phone  (desk and headset are Library controls)
import assert from "node:assert/strict";
import {mkdirSync,writeFileSync} from "node:fs";
import {resolve,join} from "node:path";
import {chromium} from "playwright-core";
import {SEALED,GRAPHICS} from "./lib.mjs";
import {headset,origin,serveForge} from "./forge-seat-page.mjs";

const [dist,out,device]=process.argv.slice(2);
assert.ok(dist&&out&&["phone","desk","headset"].includes(device));
const phone=device==="phone",xr=device==="headset",errors=[],targets=[];
mkdirSync(out,{recursive:true});
const file=name=>join(out,"gestures-"+device+"-"+name);
const timeout=setTimeout(()=>process.exit(2),190000);
const browser=await chromium.launch({channel:"chrome",headless:true,args:[...SEALED(),...GRAPHICS,"--mute-audio"]});
try{
  const portrait={width:375,height:667},side={width:667,height:375};
  const ctx=await browser.newContext({serviceWorkers:"block",hasTouch:phone,isMobile:phone,viewport:phone?portrait:{width:1440,height:900}});
  await ctx.routeWebSocket(/^wss?:/,s=>s.close());
  await serveForge(ctx,resolve(dist));
  if(xr)await headset(ctx);
  const page=await ctx.newPage();
  page.setDefaultTimeout(7000);
  page.on("pageerror",e=>errors.push(e.message));
  page.on("console",m=>{if(m.type()==="error"||/GL_INVALID|shader error|THREE.WebGLProgram/i.test(m.text()))errors.push(m.text().slice(0,400));});
  const wait=ms=>page.waitForTimeout(ms);
  const shot=async name=>{await wait(260);await page.screenshot({path:file(name+".png")});};
  const dock=page.getByLabel("Forge workspace",{exact:true}),panel=page.getByLabel("Forge inspector",{exact:true});
  const library=page.getByRole("dialog",{name:"Library",exact:true});
  const tool=name=>dock.locator('[data-tool="'+name+'"]:visible').first();
  const press=async b=>{
    await b.scrollIntoViewIfNeeded();
    const box=await b.boundingBox();
    assert.ok(box);
    const {width,height}=page.viewportSize();
    targets.push({text:(await b.innerText()).slice(0,50),width,height,box});
    assert.ok(box.x>=-1&&box.y>=-1&&box.x+box.width<=width+1&&box.y+box.height<=height+1,JSON.stringify(targets.at(-1)));
    if(phone)await b.tap();else await b.click();
    await wait(160);
  };
  const settle=()=>page.waitForFunction(()=>{const f=window.__forge.theForge();return f.ready&&!f.pending&&!f.switching&&!f.transitioning;},null,{timeout:12000});
  const state=()=>page.evaluate(()=>{
    const f=window.__forge.theForge();
    return {poses:(f.blockout.state.models??[]).flatMap(m=>m.poses).length,edits:f.recipe().edits.length,scale:f.group.scale.x};
  });
  await page.goto(origin+"/",{timeout:35000});
  await page.waitForFunction(()=>window.__nswpTest?.state["forge-ready"],null,{timeout:35000});
  if(phone)await press(page.getByRole("button",{ name: /^(Start creating|Continue on mobile)$/ }));
  await settle();
  if(xr){
    if(!await page.evaluate(()=>window.__nswpTest.state.xr==="presenting"))await tool("VR").click();
    await page.waitForFunction(()=>window.__nswpTest.state.xr==="presenting");
    await page.evaluate(()=>{
      const left=window.__xr.controllers.left;
      left.position.set(.17,1.24,-.43);left.quaternion.set(-.270598,-.653281,.270598,.653281);
      window.__nswpTest.controls.signal("show:forge");
    });
    for(const label of ["Library","Models"]){
      await page.waitForFunction(l=>window.__nswpTest.console.sheet?.whereIs(l),label);
      assert.ok(await page.evaluate(l=>window.__nswpTest.console.pressLabelled(l),label));
    }
    await shot("wrist");
  }else{
    await press(tool("Library"));
    await press(library.getByRole("button",{name:"Models",exact:true}).first());
    const field=library.getByRole("searchbox");
    await press(field);await field.fill("chair");
    await shot("search");
    if(phone){
      // A shorter visual area probes fit only. Desktop Chrome has no real phone keyboard or address bar.
      await page.setViewportSize({width:375,height:360});
      await shot("short");
      assert.ok(await field.evaluate(e=>{
        const r=e.getBoundingClientRect(),v=visualViewport;
        return r.top>=v.offsetTop&&r.bottom<=v.offsetTop+v.height&&e.value==="chair"&&e.matches(":focus");
      }));
      await page.setViewportSize(side);await shot("side");
      await page.setViewportSize(portrait);
      await press(library.getByRole("button",{name:/^(Oak seat|Spindle chair)$/}).first());
      await page.waitForFunction(()=>!!window.__forge.theForge().placing);
      const cdp=await ctx.newCDPSession(page);
      const touch=async(type,...touchPoints)=>{await cdp.send("Input.dispatchTouchEvent",{type,touchPoints});await wait(55);};
      const a={x:150,y:330,id:1},b={x:220,y:350,id:2};
      const drag=async()=>{
        await touch("touchStart",a);
        for(let i=1;i<=5;i++)await touch("touchMove",{...a,x:a.x+10*i,y:a.y+5*i});
        await touch("touchEnd");
      };
      const before=await state();
      await touch("touchStart",a);await touch("touchStart",a,b);
      await touch("touchMove",a,{...b,x:241});await touch("touchEnd");
      await drag();await settle();
      const pinched=await state();
      assert.notEqual(pinched.scale,before.scale);
      assert.equal(pinched.poses,before.poses);
      await shot("pinch");
      await page.touchscreen.tap(182,341);await settle();
      assert.equal((await state()).poses,before.poses+1);
      await press(tool("Clear"));await press(tool("Undo"));await settle();
      assert.equal((await state()).poses,before.poses);
      await press(tool("Raise"));await drag();await settle();
      assert.equal((await state()).edits,before.edits+1);
      await shot("stroke");
      await press(tool("Undo"));await settle();
      assert.equal((await state()).edits,before.edits);
      await press(tool("Explore"));await page.waitForFunction(()=>window.__forge.theForge().exploring);
      await settle();
      const head=()=>page.evaluate(()=>{
        const camera=window.__forge.theForge().camera,p=camera.getWorldPosition(camera.position.clone());
        return {x:p.x,z:p.z,yaw:window.__nswpTest.headLook().yaw};
      });
      const facing=await head();
      await drag();await wait(250);
      const from=await head();
      assert.notEqual(from.yaw,facing.yaw,"drag looks around");
      await page.touchscreen.tap(249,553);await wait(1800);
      const to=await head();
      assert.ok(Math.hypot(to.x-from.x,to.z-from.z)>.1,"tap walks");
      await shot("walk");
      await press(tool("Explore")); // now labeled Edit
      await page.waitForFunction(()=>window.__forge.theForge().view.active);
      await settle();assert.equal((await state()).edits,before.edits);
      await page.setViewportSize(side);
      const dismiss=async()=>{if(await panel.isVisible())await press(panel.getByRole("button",{name:"Close",exact:true}));};
      await press(tool("Sky"));await panel.waitFor();await shot("sky");await dismiss();
      for(const name of ["Build","World"]){
        await press(dock.locator(".mode-pick"));
        await press(dock.locator('.bm.menu [data-build="'+name+'"]'));
        await shot(name);await dismiss();
      }
      await page.setViewportSize(portrait);
      await press(tool("Raise"));await drag();await settle();
      await press(tool("Worlds"));
      const worlds=page.getByLabel("Forge worlds",{exact:true});
      await worlds.waitFor();await shot("worlds");
      const save=worlds.locator('[data-id="fg-save"]:visible');
      if(await save.count())await press(save);
      else assert.match(await worlds.innerText(),/saved|kept|this browser|this device/i);
      await wait(600);await shot("kept");
    }
  }
  assert.deepEqual(errors,[]);
}finally{
  writeFileSync(file("results.json"),JSON.stringify({targets,errors},null,2));
  await browser.close();clearTimeout(timeout);
}
