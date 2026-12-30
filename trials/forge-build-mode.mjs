// node trials/forge-build-mode.mjs <dist built with --build-mode> <out> desk|headset
import assert from "node:assert/strict";
import { mkdirSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { chromium } from "playwright-core";
import { SEALED, GRAPHICS } from "./lib.mjs";
import { headset, origin, serveForge } from "./forge-seat-page.mjs";
import { pressTool,roomPage } from "./forge-tools.mjs";

const [dist,out,device]=process.argv.slice(2);
assert.ok(dist&&out&&["desk","headset"].includes(device),"Give dist, out and desk or headset");
mkdirSync(out,{recursive:true});
const xr=device==="headset",start=Date.now(),result={device,errors:[],shots:[],elapsed:0,passed:false};
const path=(name,ext="png")=>join(out,"build-mode-"+device+"-"+name+"."+ext);
const browser=await chromium.launch({channel:"chrome",headless:true,args:[...SEALED(),...GRAPHICS,"--mute-audio"]});
const timeout=setTimeout(()=>void browser.close(),240000);
try{
  const ctx=await browser.newContext({serviceWorkers:"block",viewport:{width:xr?1600:1440,height:900}});
  await ctx.routeWebSocket(/^wss?:/,ws=>ws.close());
  await serveForge(ctx,resolve(dist));
  if(xr)await headset(ctx);
  const page=await ctx.newPage();
  page.setDefaultTimeout(9000);
  page.on("pageerror",e=>result.errors.push(e.message));
  page.on("console",m=>{if(m.type()==="error"||/THREE\.WebGLProgram|shader error|GL_INVALID/i.test(m.text()))result.errors.push(m.text().slice(0,500));});
  const settle=async()=>{
    await page.waitForTimeout(300);
    await page.waitForFunction(()=>{const f=window.__forge.theForge();return f.ready&&!f.refining&&!f.transitioning&&!f.pending&&!f.switching;},null,{timeout:20000});
  };
  // Notes, the account's line and the strips never lie on one another.
  const apart=async name=>{
    const {seen,over}=await page.evaluate(()=>{
      const seen={},over=[];
      for(const root of [document,...[...document.querySelectorAll("*")].map(el=>el.shadowRoot).filter(Boolean)])
        for(const key of [".top",".told",".bm.recent",".bm.bar",".steer",".options","output",'[aria-label="Forge inspector"]',".says:not(.sheet>*)"])for(const el of root.querySelectorAll(key)){
          const {left,top,right,bottom}=el.getBoundingClientRect();
          if(right>left&&bottom>top&&el.checkVisibility({opacityProperty:true,visibilityProperty:true}))seen[key]=[left,top,right,bottom].map(Math.round);
        }
      const all=Object.entries(seen);
      all.forEach(([a,p],i)=>all.slice(i+1).forEach(([b,q])=>{if(p[0]<q[2]&&q[0]<p[2]&&p[1]<q[3]&&q[1]<p[3])over.push([a,p,b,q]);}));
      return {seen,over};
    });
    assert.deepEqual(over,[],name);
    for(const key in seen)(result.seen??={})[key]=(result.seen[key]??0)+1;
  };
  const shot=async name=>{
    await settle();await page.screenshot({path:path(name)});result.shots.push(name);
    if(!xr)await apart(name);
  };
  const dock=page.getByLabel("Forge workspace",{exact:true}),panel=page.getByLabel("Forge inspector",{exact:true});
  const data=()=>page.evaluate(()=>{
    const f=window.__forge.theForge(),b=f.blockout;
    return {mode:f.panel==="studio"?"Studio":b.building?"Build":"World",selected:b.pick?.index,style:b.state.blocks[0].profile,
      dots:b.handles.mesh.visible?b.handles.mesh.count:0,blocks:JSON.stringify(b.state.blocks),position:f.group.position.toArray(),
      draws:f.renderer.info.render.calls,triangles:f.renderer.info.render.triangles};
  });
  await page.goto(origin+"/?example=cabin",{timeout:50000});
  await page.waitForFunction(()=>window.__nswpTest?.state?.["forge-ready"],null,{timeout:50000});
  await settle();
  if(xr){
    await page.evaluate(()=>window.__xr.position.set(0,1.6,0));
    if(!await page.evaluate(()=>window.__nswpTest.state.xr==="presenting"))await pressTool(dock,"VR");
    await page.waitForFunction(()=>window.__nswpTest.state.xr==="presenting");
    await page.waitForTimeout(1400);
  }
  await page.evaluate(()=>{
    window.__forge.theForge().groundOffset=.1;
    window.__nswpTest.teleport(-2,-2.5);
    window.__nswpTest.face(90,0);
  });
  await settle();
  const wait = ms => page.waitForTimeout(ms);
  const wrist = async up => {
    await page.evaluate(up => {
      const l = window.__xr.controllers.left;
      if (up) { l.position.set(.17, 1.24, -.43); l.quaternion.set(-.270598, -.653281, .270598, .653281); }
      else { l.position.set(-.25, 1.05, -.2); l.quaternion.set(0, 0, 0, 1); }
    }, up);
    await wait(1100);
    if (!up) return;
    for (let i = 0; i < 3; i++) {
      if (await page.evaluate(() => window.__nswpTest.console.describe().open)) break;
      await page.evaluate(() => window.__nswpTest.console.pressLabelled("Forge"));
      await wait(1000);
    }
  };
  const point = async target => {
    const aimed = await page.evaluate(target => {
      const f = window.__forge.theForge(), con = window.__nswpTest.console;
      let top = con.group;
      while (top.parent) top = top.parent;
      let camera;
      top.traverse(o => { if (!camera && o.isPerspectiveCamera && o.parent && o.parent !== top) camera = o; });
      const rig = camera.parent;
      rig.updateMatrixWorld(true);
      const eyes = camera.getWorldPosition(camera.position.clone());
      const at = Array.isArray(target) ? f.group.localToWorld(eyes.clone().set(...target)).toArray() : con.sheet.whereIs(target);
      if (!at) return false;
      const origin = rig.worldToLocal(eyes.clone().set(eyes.x+.2, eyes.y-.2, eyes.z-.1));
      const direction = rig.worldToLocal(eyes.clone().set(...at)).sub(origin).normalize();
      const q = camera.quaternion.clone().setFromUnitVectors(eyes.clone().set(0,0,-1), direction);
      const r = window.__xr.controllers.right;
      r.position.set(origin.x,origin.y,origin.z);
      r.quaternion.set(q.x,q.y,q.z,q.w);
      return true;
    }, target);
    assert.ok(aimed, "No ray target for " + target);
    await wait(380);
  };
  const trigger=async value=>{await page.evaluate(v=>window.__xr.controllers.right.updateButtonValue("trigger",v),value);await wait(500);};
  const press=async(label,desk)=>{
    if(xr){await point(label);await trigger(1);await trigger(0);}
    else if(desk)await desk();
    else await dock.locator('[data-build="'+label+'"]:visible').first().click();
    await settle();
  };
  const old=name=>press(name,()=>pressTool(dock,name));
  const switchMode=async(from,to)=>{
    await press(from+" ▾",()=>dock.locator(".mode-pick").click());
    await press(to,()=>dock.locator('.bm.menu [data-build="'+to+'"]').click());
    assert.equal((await data()).mode,to);
  };
  if(xr)await wrist(true);
  await old("Select");
  const wall=[-4.8,1.65,-2.5];
  if(xr){await wrist(false);await press(wall);await wrist(true);}
  else{
    const xy=await page.evaluate(p=>{
      const f=window.__forge.theForge(),r=f.renderer.domElement.getBoundingClientRect();
      const v=f.group.localToWorld(f.camera.position.clone().set(...p)).project(f.camera);
      return [r.left+(v.x+1)*r.width/2,r.top+(1-v.y)*r.height/2];
    },wall);
    await page.mouse.move(...xy);await wait(220);await page.mouse.click(...xy);await settle();
  }
  const before=await data();
  assert.equal(before.selected,0);
  // Keep the actual references in the page. A second cabin with identical
  // recipe bytes or a fresh camera at the same coordinates must still fail.
  const live=await page.evaluateHandle(()=>{
    const f=window.__forge.theForge(),b=f.blockout,camera=f.editorCamera,world=f.group,scene=world.parent;
    const drawing=f.recipe(),state=b.state,rooms=state.blocks.slice(),water=b.water,sky=b.atmosphere;
    const pond=world.getObjectByName("forge-water"),boxes=b.boxes,land=[...f.meshes];
    const lights=world.children.filter(o=>o.isLight),lamps=state.lights.slice();
    if(!camera||!scene||!pond||!boxes?.count||!land.length||rooms.filter(r=>r.type==="room").length<2||
       !lights.some(o=>o.isDirectionalLight)||!lights.some(o=>o.isPointLight))throw Error("Missing live cabin objects");
    const pose=camera.matrixWorld.clone(),map=world.matrixWorld.clone(),table=f.view.active,session=f.headset;
    const steady=(a,b)=>a.elements.every((v,i)=>Math.abs(v-b.elements[i])<1e-5);
    return ()=>{
      const same=window.__forge.theForge();
      // The sun, waves and weather may animate. Check the light objects and
      // their source settings, not transient values such as a flickering lamp.
      const checks={
        camera:same.editorCamera===camera&&steady(camera.matrixWorld,pose)&&same.headset===session,
        world:same===f&&same.group===world&&world.parent===scene&&world.visible&&steady(world.matrixWorld,map)&&f.view.active===table,
        drawing:same.recipe()===drawing&&same.blockout===b&&b.state===state&&!f.bench?.active,
        buildings:b.boxes===boxes&&boxes.parent===world&&rooms.every((r,i)=>state.blocks[i]===r),
        terrain:land.every(([key,m])=>f.meshes.get(key)===m&&m.parent===world),
        water:b.water===water&&world.getObjectByName("forge-water")===pond,
        light:b.atmosphere===sky&&lights.every(o=>o.parent===world)&&lamps.every((l,i)=>state.lights[i]===l),
      };
      const lost=Object.keys(checks).filter(key=>!checks[key]);
      if(lost.length)throw Error("Changed during mode switch: "+lost.join(", "));
      return {checks,lights:lights.length,tiles:land.length};
    };
  });
  if(xr){await point("World ▾");await trigger(1);}
  else{
    const r=await dock.locator(".mode-pick").boundingBox();
    await page.mouse.move(r.x+r.width/2,r.y+r.height/2);await page.mouse.down();
  }
  await shot("01-menu");
  if(xr){await point("Build");await trigger(0);}
  else{
    const r=await dock.locator('.bm.menu [data-build="Build"]').boundingBox();
    await page.mouse.move(r.x+45,r.y+18,{steps:8});await page.mouse.up();
  }
  await settle();
  const entered=await data();
  assert.equal(entered.mode,"Build");assert.equal(entered.selected,0);
  assert.deepEqual(entered.position,before.position);assert.equal(entered.blocks,before.blocks);
  result.liveWorld=[await live.evaluate(check=>check())];
  await switchMode("Build","World");
  result.liveWorld.push(await live.evaluate(check=>check()));
  await switchMode("World","Build");
  result.liveWorld.push(await live.evaluate(check=>check()));
  await live.dispose();
  await press("Object");
  if(!xr)await roomPage(panel,"Room");
  await shot("02-room");
  await press("Tower",()=>panel.locator('[data-id="fg-room-card-look-tower"]').click());
  assert.equal((await data()).style,"tower");
  await press("Move");
  assert.ok((await data()).dots>=5);
  // Turning has the ring to itself.
  await press("Rotate");
  assert.equal((await data()).dots,0);
  await press("View ▾");
  await press("Top");
  await shot("03-turn");
  await press("Face");
  await shot("04-face");
  // A menu isn't lit, and what keeps a pattern in place belongs to the finishes.
  if(!xr){
    assert.equal(await dock.locator('[data-build="View ▾"]').getAttribute("aria-pressed"),null);
    assert.equal(await dock.getByText(/^Stays /).count(),0);
  }
  const stay="Stays in the world";
  const there=()=>page.evaluate(label=>!!window.__nswpTest.console.sheet.whereIs(label),stay);
  if(xr)for(let i=0;i<14&&!await there();i++){
    await page.evaluate(()=>window.__xr.controllers.right.updateAxes("thumbstick",0,.6));await wait(300);
    await page.evaluate(()=>window.__xr.controllers.right.updateAxes("thumbstick",0,0));await wait(200);
  }
  await press(stay,()=>panel.locator('[data-id="fg-skin-stay-world"]').click());
  if(!xr)assert.equal(await panel.locator('[data-id="fg-skin-stay-world"]').getAttribute("aria-pressed"),"true");
  await shot("04-pattern");
  await switchMode("Build","World");
  await old("Undo");
  assert.equal((await data()).blocks,before.blocks);
  await old("Redo");
  assert.equal((await data()).style,"tower");
  await switchMode("World","Build");
  assert.equal((await data()).selected,0);
  await shot("05-return");
  // Studio works over the map. Nobody is moved by it.
  const here=()=>page.evaluate(()=>{
    const f=window.__forge.theForge(),d=f.editorCamera.getWorldDirection(f.localEye.clone());
    const {x,y,z}=f.standing??{};
    return {table:f.view.active,at:[x,y,z],look:[d.x,d.y,d.z]};
  });
  const studioAndBack=async menu=>{
    await switchMode("Build","Studio");
    await page.waitForFunction(()=>window.__forge.theForge().bench?.active);
    await shot("06-studio");
    assert.equal((await here()).table,true);
    // Once through the menu, which lies over Studio's own panels, and once by its key.
    if(xr||menu)await switchMode("Studio","Build");
    else{await page.keyboard.press("Shift+2");await settle();}
    await wait(600);await settle();
  };
  const stood=await here();
  assert.equal(stood.table,false);
  await studioAndBack(true);
  const back=await here();
  assert.equal(back.table,false,"Studio left them at the table");
  for(const key of ["at","look"])back[key].forEach((v,i)=>assert.ok(Math.abs(v-stood[key][i])<.02,key+" "+JSON.stringify([stood,back])));
  result.stood=[stood,back];
  const after=await data();
  assert.equal(after.mode,"Build");assert.equal(after.style,"tower");
  if(xr)assert.equal(await page.evaluate(()=>window.__nswpTest.state.xr),"presenting");
  await shot("07-back");
  // The east study already has a legacy joint. Put an independent room up
  // against the west wall for the two-wall test. All cuts use real presses.
  await page.evaluate(async()=>{
    const f=window.__forge.theForge(),s=structuredClone(f.blockout.state);
    s.blocks.push({type:"room",x:-11000,y:100,z:-5600,w:6000,d:6200,h:3000,thickness:200,
      finish:"gray",roof:true,windows:true});
    const {aboveSoil,...lamp}=s.lights[0];
    s.lights.push({...lamp,x:-8000,y:2600,z:-2500});
    await f.change(s);
  });
  await settle();
  const plain=await data();
  assert.equal(plain.selected,0);
  const openings=async()=>page.evaluate(()=>{
    const {blocks}=window.__forge.theForge().blockout.state;
    return [blocks[0].openings?.filter(o=>o.wall==="-X")??[],blocks.at(-1).openings??[]];
  });
  const fit=async(name,key,z,n)=>{
    await press(name,()=>panel.locator('[data-id="fg-room-wall-'+key+'"]').click());
    const p=[-4.8,1.6,z];
    if(xr){await wrist(false);await point(p);}
    else{
      const xy=await page.evaluate(p=>{
        const f=window.__forge.theForge(),r=f.renderer.domElement.getBoundingClientRect();
        const v=f.group.localToWorld(f.camera.position.clone().set(...p)).project(f.camera);
        return [r.left+(v.x+1)*r.width/2,r.top+(1-v.y)*r.height/2];
      },p);
      await page.mouse.move(...xy);await wait(250);
    }
    const frame=await page.evaluate(()=>{
      const b=window.__forge.theForge().blockout;
      return {depth:b.opening.scale.z,shown:b.opening.visible,hint:b.fitOpening?.hint};
    });
    assert.ok(frame.shown&&frame.depth>.4&&/both walls/.test(frame.hint),JSON.stringify(frame));
    // The line below says what the frame shows, before the press.
    if(!xr)assert.match(await dock.locator("output").textContent(),/both walls/);
    await shot("07-"+key+"-frame");
    if(xr){await trigger(1);await trigger(0);}
    else{await page.mouse.down();await wait(100);await page.mouse.up();}
    await settle();
    const [a,b]=await openings();
    assert.equal(a.length,n);assert.equal(b.length,n);
    assert.deepEqual(b,a.map(o=>({...o,wall:"+X"})));
    assert.equal(a.at(-1).sill>0,key==="window");
    if(xr)await wrist(true);
    return {frame,a,b};
  };
  await press("Doors & windows");
  result.door=await fit("Doorway","passage",-1.55,1);
  result.window=await fit("Window","window",-3.45,2);
  await press("Object");
  const cut=await data();
  await old("Undo");
  assert.deepEqual((await openings()).map(a=>a.length),[1,1]);
  await old("Redo");
  assert.equal((await data()).blocks,cut.blocks);
  await shot("07-cuts");
  await press("On the table");
  const table=await page.evaluateHandle(()=>{
    const f=window.__forge.theForge(),world=f.group,view=world.matrixWorld.clone(),session=f.headset;
    const camera=f.editorCamera,lights=world.children.filter(c=>c.isLight),water=world.getObjectByName("forge-water");
    const drawing=f.recipe();
    if(!f.view.active||world.scale.x>=1||!water||!lights.length)throw Error("Missing world on the table");
    return active=>{
      if(f.view.active!==active||f.headset!==session||f.group!==world||f.recipe()!==drawing||
        f.editorCamera!==camera||!lights.every(c=>c.parent===world)||world.getObjectByName("forge-water")!==water||
        (active&&!view.equals(world.matrixWorld)))throw Error("Changed world at the table");
      return world.scale.x;
    };
  });
  await shot("07-table");
  if(!xr){
    // From the narrowest desk on: every button of the bar there, and where a strip goes on its edge is soft.
    result.widths=[];
    for(const width of [941,1024,1080,1081,1211,1440]){
      await page.setViewportSize({width,height:width===1440?900:800});
      await page.evaluate(()=>window.__forge.theForge().kit.controls.say("A short notice"));
      await shot("07-table-"+width);
      const row=await dock.evaluate(async el=>{
        const [bar,strip,told,says,view]=[".bm.bar",".bm.recent",".told",".says",'[data-build="View ▾"]'].map(key=>(key===".says"?document.querySelector("nswp-hud"):el).shadowRoot.querySelector(key));
        const r=view.getBoundingClientRect(),more=strip.scrollWidth-strip.clientWidth,edges=()=>["data-before","data-after"].map(k=>strip.hasAttribute(k)),first=edges();
        strip.dispatchEvent(new WheelEvent("wheel",{deltaY:900,cancelable:true}));
        await new Promise(done=>setTimeout(done,200));
        const last=edges();strip.scrollLeft=0;
        return {cut:bar.scrollWidth-bar.clientWidth,reach:view.contains(el.shadowRoot.elementFromPoint(r.left+r.width/2,r.top+r.height/2)),
          more,first,last,look:getComputedStyle(strip).scrollbarWidth,note:(told.offsetHeight?told:strip).getBoundingClientRect().top-says.getBoundingClientRect().bottom};
      });
      result.widths.push([width,row]);
      const goes=row.more>1;
      assert.ok(row.cut<=0&&row.reach&&row.look==="none"&&row.note>=0&&row.note<20,JSON.stringify([width,row]));
      assert.deepEqual([row.first,row.last],[[false,goes],[goes,false]],width+" px");
    }
    await settle();
  }
  await switchMode("Build","World");
  result.scale=await table.evaluate(check=>check(true));
  await switchMode("World","Build");
  await table.evaluate(check=>check(true));
  // World keeps one row for what moved to Build. It leads here with the room tool in hand.
  const byRow=async name=>{
    const row=dock.getByRole("button",{name:"Walls and rooms",exact:true});
    if(xr)await point("Walls and rooms");
    else if(!await row.isVisible())await dock.locator('.rail section:has([data-tool="Room"]) .fold').click();
    await shot(name);
    await press("Walls and rooms",()=>row.click());
    assert.deepEqual([(await data()).mode,await page.evaluate(()=>window.__forge.theForge().blockout.tool)],["Build","room"]);
  };
  const chosen=(await data()).selected;
  await switchMode("Build","World");await byRow("06-world-row");
  await press("Object");
  assert.equal((await data()).selected,chosen);
  if(!xr){
    // One switch for the grid: its size, and Off.
    const grid=()=>page.evaluate(()=>{const b=window.__forge.theForge().blockout;return [b.free,b.snap];}),was=await grid();
    const choose=async name=>{await dock.locator('.bm.bar [data-build^="Grid"]').click();await dock.locator('.bm.menu [data-build="'+name+'"]').click();await settle();};
    assert.equal(await dock.getByRole("button",{name:/^(Snap|Free)$/}).count(),0);
    await choose("Off");assert.equal((await grid())[0],true);
    await choose("0.25 m");assert.deepEqual(await grid(),[false,250]);
    assert.equal(await dock.locator('.bm.bar [data-build="Grid 0.25 m"]').count(),1);
    await choose(was[1]/1000+" m");assert.deepEqual(await grid(),was);
  }
  // Whoever came from the table comes back to it, and a tool in hand says how to reach a wall.
  await studioAndBack();
  assert.equal((await here()).table,true);
  // Studio's own ways out give back what was chosen as well.
  const held=()=>page.evaluate(()=>{const f=window.__forge.theForge(),b=f.blockout;return [f.panel,b.building,b.tool,b.pick?.index];}),had=await held();
  await switchMode("Build","Studio");
  await page.evaluate(()=>window.__forge.theForge().closeStudio());
  await wait(600);await settle();
  assert.deepEqual(await held(),had);
  await press("Doors & windows");
  await press("Doorway",()=>panel.locator('[data-id="fg-room-wall-passage"]').click());
  assert.match(await page.evaluate(()=>window.__forge.theForge().blockout.fitOpening?.hint),/press Stand inside$/);
  await press("Doorway",()=>panel.locator('[data-id="fg-room-wall-passage"]').click());
  await press("Object");
  await press("Stand inside");
  assert.equal(await table.evaluate(check=>check(false)),1);
  await table.dispose();
  if(xr)await wrist(false);
  await shot("07-inside");
  assert.equal((await data()).selected,0);
  if(xr)assert.equal(await page.evaluate(()=>window.__nswpTest.state.xr),"presenting");

  if(!xr){
    // Same live editor at portrait width. Hit testing must reach the canvas
    // before, during and after a press, including the release coordinate.
    await page.setViewportSize({width:375,height:812});
    await settle();
    const dismiss=async()=>{
      if(await panel.isVisible())await panel.getByRole("button",{name:"Close",exact:true}).click();
      await settle();
    };
    await dismiss();
    const drawer=dock.locator(".drawer-toggle"),rack=dock.locator(".bm.rack"),strips=dock.locator(".bm:is(.bar,.recent)");
    // At rest every word at the top is whole, or not there at all.
    const cut=()=>dock.evaluate(el=>{
      const lines=[...el.shadowRoot.querySelectorAll("nav,.bm.bar,.bm.recent,.bm.rack")].filter(n=>n.checkVisibility());
      const box=el.getBoundingClientRect(),bad=[];
      for(const line of lines){
        const r=line.getBoundingClientRect();
        for(const b of line.querySelectorAll("button")){
          const q=b.getBoundingClientRect();
          if(!q.width||q.left>=r.right-7||q.right<=r.left)continue;
          if(q.right>r.right+1||q.left<r.left-1||q.bottom>box.bottom+1||b.scrollWidth>b.clientWidth+1)bad.push(b.textContent);
        }
      }
      const name=el.shadowRoot.querySelector(".where");
      if(name.checkVisibility()&&name.getBoundingClientRect().bottom>box.bottom+1)bad.push(name.textContent);
      return bad;
    });
    await shot("08-closed");
    // Undo stands in the bar without scrolling it sideways.
    const undoStands=async()=>{
      const [bar,button]=await Promise.all([dock.locator("nav").boundingBox(),dock.locator("[data-tool=Undo]").boundingBox()]);
      assert.ok(button.width>30&&button.x>=bar.x&&button.x+button.width<=bar.x+bar.width+1,JSON.stringify([bar,button]));
    };
    await undoStands();
    // The plan opened at the desk stays closed here.
    const plan=dock.locator(".bm.plan");
    assert.equal(await plan.isVisible(),false);
    // The longest word the grid can have fits its place as well.
    const snap=value=>page.evaluate(v=>{const f=window.__forge.theForge(),had=f.blockout.snap;f.blockout.snap=v;f.note();return had;},value);
    const usual=await snap(250);await settle();
    assert.equal(await dock.locator('.bm.bar [data-build="Grid 0.25 m"]').count(),1);
    assert.deepEqual(await cut(),[]);
    await snap(usual);await settle();
    assert.deepEqual(await cut(),[]);
    assert.equal(await strips.first().isVisible()&&await strips.last().isVisible(),true);
    await drawer.click();
    assert.equal(await rack.isVisible(),true);
    await shot("08-tools");
    assert.deepEqual(await cut(),[]);
    assert.equal(await strips.first().isVisible()||await strips.last().isVisible(),false);
    result.rack=await rack.evaluate(el=>{
      const all=[...el.querySelectorAll("button")].map(b=>b.getBoundingClientRect());
      return {across:new Set(all.map(r=>Math.round(r.left))).size,bottom:Math.max(...all.map(r=>r.bottom)),tools:all.length};
    });
    assert.ok(result.rack.across===4&&result.rack.bottom<812&&result.rack.tools===14,JSON.stringify(result.rack));
    await rack.locator('[data-build="Wall"]').click();
    await settle();
    // Nothing lies over the ground one is about to draw on.
    assert.equal(await panel.isVisible(),false);
    assert.equal(await rack.isVisible(),false);
    const center=()=>page.evaluate(()=>{
      const f=window.__forge.theForge(),hit=document.elementFromPoint(187,406);
      return hit===f.renderer.domElement? "canvas":hit?.tagName;
    });
    // The account's line is told for 20 seconds, once. Show it again below the note that follows.
    const told=dock.locator(".told");
    await told.evaluate(el=>el.style.setProperty("display","flex","important"));
    const hits=[await center()];
    await page.mouse.move(187,406);
    await page.mouse.down();
    await page.waitForTimeout(160);
    hits.push(await center());
    const drawn=()=>page.evaluate(()=>{const f=window.__forge.theForge(),b=f.blockout,{x,z}=f.standing;return [b.state.blocks.length,b.tool,b.pick?.index,[x,z]];}),had=await drawn();
    await page.mouse.move(194,407,{steps:3});
    await page.mouse.move(187,406);
    hits.push(await center());
    await page.mouse.up();
    await settle();
    const pressed=await drawn();
    result.portrait=[...hits,had,pressed];
    // A press on a piece, by a finger that trembles, draws nothing and takes that piece.
    assert.deepEqual([pressed[0],pressed[1],pressed[2]>=0],[had[0],"select",true]);
    assert.deepEqual(hits,["canvas","canvas","canvas"]);
    await shot("09-drawing");
    await dismiss();
    await dock.locator('[data-build="View ▾"]').click();
    await dock.locator('.bm.menu [data-build="Top"]').click();
    assert.equal(await plan.isVisible(),true);
    await shot("10-plan");
    assert.equal(await told.isVisible(),true);
    await told.evaluate(el=>el.style.removeProperty("display"));
    assert.ok(result.seen[".told"]&&result.seen[".says:not(.sheet>*)"]&&result.seen[".bm.recent"],JSON.stringify(result.seen));
    // Two fingers move the view and cut nothing. One that taps cuts as it lets go.
    // The window cut at the desk stands where the finger will tap.
    await page.evaluate(()=>window.__forge.theForge().undo());
    await settle();
    await page.evaluate(()=>{const f=window.__forge.theForge();f.setMode("off","select");f.blockout.pick={index:0,light:false};f.blockout.highlight();});
    await drawer.click();
    await rack.locator('[data-build="Doors & windows"]').click();
    await settle();
    await panel.locator('[data-id="fg-room-wall-window"]').click();
    await dismiss();
    const spot=await page.evaluate(()=>{
      const f=window.__forge.theForge(),r=f.renderer.domElement.getBoundingClientRect();
      const v=f.group.localToWorld(f.camera.position.clone().set(-4.8,1.6,-3.45)).project(f.camera);
      return {x:Math.round(r.left+(v.x+1)*r.width/2),y:Math.round(r.top+(1-v.y)*r.height/2)};
    });
    const cdp=await ctx.newCDPSession(page);
    const touch=(type,...touchPoints)=>cdp.send("Input.dispatchTouchEvent",{type,touchPoints});
    const count=async()=>(await openings()).map(a=>a.length);
    const uncut=await count();
    const second=dx=>({x:spot.x+dx,y:spot.y+60,id:2}),first={...spot,id:1};
    await touch("touchStart",first);await wait(80);
    await touch("touchStart",first,second(50));await wait(80);
    await touch("touchMove",first,second(90));await wait(80);
    await touch("touchEnd");await settle();
    assert.deepEqual(await count(),uncut);
    assert.equal(await page.evaluate(()=>window.__forge.theForge().blockout.fitOpening?.id),"window");
    await touch("touchStart",first);await wait(80);
    assert.deepEqual(await count(),uncut);
    await touch("touchEnd");await settle();
    result.touch={spot,uncut,cut:await count()};
    assert.deepEqual(result.touch.cut,uncut.map(n=>n+1));
    await dismiss();
    // On its side the drawer holds all that has no room below the bar.
    await page.setViewportSize({width:812,height:375});
    await settle();
    await shot("11-side-closed");
    await undoStands();
    assert.deepEqual(await cut(),[]);
    await drawer.click();
    await shot("12-side-open");
    const within=async el=>{
      await el.scrollIntoViewIfNeeded();
      const r=await el.boundingBox();
      return r&&r.x>=0&&r.y>=0&&r.x+r.width<=812&&r.y+r.height<=375;
    };
    for(const name of ["Object","Face","Edge","Point","Move","Scale","Rotate","On the table","View ▾","Wall","Materials"])
      assert.ok(await within(dock.locator('[data-build="'+name+'"]:visible').first()),name);
    assert.ok(await within(dock.locator(".bm.recent button").nth(3)));
    // The plan was open. It closes and opens from here, and is on the screen at once.
    await dock.locator('[data-build="View ▾"]').click();
    await dock.locator('.bm.menu [data-build="Top"]').click();
    await settle();
    assert.equal(await plan.isVisible(),false);
    await dock.locator('[data-build="View ▾"]').click();
    await dock.locator('.bm.menu [data-build="Top"]').click();
    const box=await plan.boundingBox();
    assert.ok(box&&box.y>=0&&box.y+box.height<=375,JSON.stringify(box));
    await shot("13-side-plan");
    await dock.locator('[data-build="Face"]').click();
    await settle();
    assert.equal(await rack.isVisible(),false);
    assert.equal(await page.evaluate(()=>window.__forge.theForge().blockout.handles.focus),"Face");
    await page.setViewportSize({width:375,height:812});
    await settle();
    // A drag draws, and the tool stays in hand.
    await dismiss();
    await drawer.click();
    await rack.locator('[data-build="Wall"]').click();
    await settle();
    assert.equal(await panel.isVisible(),false);
    const start=await drawn();
    await page.mouse.move(100,600);await page.mouse.down();await wait(160);
    await page.mouse.move(280,640,{steps:8});await page.mouse.up();await settle();
    const end=await drawn();
    result.wall=[start,end];
    assert.deepEqual(end.slice(0,3),[start[0]+1,"wall",start[0]]);
    // This device remembers it.
    await page.reload();
    await page.waitForFunction(()=>window.__nswpTest?.state?.["forge-ready"],null,{timeout:50000});
    await settle();
    await dismiss();
    await dock.locator(".mode-pick").click();
    await dock.locator('.bm.menu [data-build="Build"]').click();
    await settle();
    await dismiss();
    assert.equal(await plan.isVisible(),true);
    await plan.getByRole("button").click();
    await settle();
    assert.equal(await plan.isVisible(),false);
    assert.equal(await page.evaluate(()=>localStorage.getItem("forge:phone-plan")),null);
    await dock.locator(".mode-pick").click();await dock.locator('.bm.menu [data-build="World"]').click();await settle();
    for(const name of ["Wall","Room","Floor"])assert.equal(await dock.getByRole("button",{name,exact:true}).count(),0,name);
    await byRow("08-phone-world-row");
  }
  result.cost=[before,entered,after].map(({mode,dots,draws,triangles})=>({mode,dots,draws,triangles}));
  assert.deepEqual(result.errors,[]);
  result.passed=true;
}catch(e){
  result.failure=String(e);throw e;
}finally{
  clearTimeout(timeout);
  await browser.close();
  result.elapsed=Date.now()-start;
  writeFileSync(path("results","json"),JSON.stringify(result,null,2));
  console.log(result);
}
