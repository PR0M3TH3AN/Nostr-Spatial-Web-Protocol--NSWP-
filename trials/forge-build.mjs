// After node sites/forge/build.mjs --fittings: node --import tsx trials/forge-build.mjs [desk|phone|headset] [floors|close]
// DIST selects the build. SHOTS selects the picture directory. No account or relay.
// Only the viewpoint and observations use the test harness. Edits use the visible controls.
import assert from "node:assert/strict";
import { mkdirSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { chromium } from "playwright-core";
import { ROOT, SEALED, GRAPHICS, SHOTS } from "./lib.mjs";
import { headset, origin, serveForge } from "./forge-seat-page.mjs";
import { reveal, roomPage } from "./forge-tools.mjs";

const dist = resolve(process.env.DIST ?? join(ROOT, ".shots", "forge-cuts"));
mkdirSync(SHOTS, { recursive: true });
const floors=process.argv.includes("floors"), closeUps=process.argv.includes("close");
const devices = ["desk", "phone", "headset"].filter(d => !process.argv[2] || ["floors","close"].includes(process.argv[2]) || d === process.argv[2]);
assert.ok(devices.length, "Choose desk, phone or headset");
const browser = await chromium.launch({ channel: "chrome", headless: true, args: [...SEALED(), ...GRAPHICS, "--mute-audio"] });

async function run(device) {
  const started = Date.now();
  const xr = device === "headset", phone = device === "phone";
  const ctx = await browser.newContext({ serviceWorkers: "block", isMobile: phone, hasTouch: phone,
    viewport: phone ? { width: 375, height: 812 } : { width: xr ? 1600 : 1280, height: 900 } });
  await ctx.routeWebSocket(/^wss?:\/\//, ws => ws.close());
  if (xr) await headset(ctx);
  await serveForge(ctx, dist);
  const page = await ctx.newPage(), errors = [];
  page.setDefaultTimeout(12000);
  page.on("pageerror", e => errors.push(e.message));
  page.on("console", m => { if (/THREE\.WebGLProgram|shader error|GL_INVALID/i.test(m.text())) errors.push(m.text().slice(0, 500)); });
  const wait = ms => page.waitForTimeout(ms);
  const path = name => join(SHOTS, (closeUps?"forge-close-":floors?"forge-floors-":"forge-build-") + device + "-" + name + ".png");
  const shot = async name => { await wait(180); await page.screenshot({ path: path(name) }); console.log(path(name)); };
  const settle = async () => {
    await wait(140);
    await page.waitForFunction(() => {
      const f = window.__forge.theForge();
      return f.ready && !f.switching && !f.refining && !f.pending && !f.transitioning;
    }, null, { timeout: 30000 });
  };
  const load = async example => {
    await page.goto(origin + "/?example=" + example, { timeout: 90000 });
    await page.waitForFunction(() => window.__nswpTest?.state?.["forge-ready"], null, { timeout: 90000 });
    await settle();
    await wait(450);
    const mobile = page.getByRole("button", { name: /^(Start creating|Continue on mobile)$/ });
    if(phone)await mobile.tap();
    assert.equal(await page.evaluate(() => window.__forge.theForge().blockout.state.blocks[0]?.type), "room");
  };
  const stand = async (x, z, yaw, pitch = 0, floor = 0.1) => {
    await page.evaluate(([x,z,yaw,pitch,floor]) => {
      const f = window.__forge.theForge();
      f.groundOffset = floor;
      window.__nswpTest.teleport(x, z);
      window.__nswpTest.face(yaw, pitch);
    }, [x,z,yaw,pitch,floor]);
    await wait(400);
  };
  const panel = page.getByLabel("Forge inspector", { exact: true });
  const action = id => panel.locator('[data-id="' + id + '"]');
  const press = async button => { if (phone) await button.tap(); else await button.click(); await settle(); };
  const dock = page.getByLabel("Forge workspace", { exact: true });
  const tool = async name => { await reveal(dock, name); await press(dock.locator('[data-tool="' + name + '"]')); };
  const pageOf = async name => { await roomPage(panel, name, phone); await settle(); };
  const choose = id => press(action("fg-skin-" + id));
  const nudge = async name => { await panel.getByRole("slider", { name, exact: true }).press("ArrowRight"); await settle(); };
  const faces = () => page.evaluate(() => window.__forge.theForge().blockout.state.blocks[0].skins);
  const face = async (on, side) => (await faces()).find(k => k.on === on && k.side === side);
  const pixel = async (x,y,z) => {
    const point = await page.evaluate(p => {
      const f = window.__forge.theForge(), rect = f.renderer.domElement.getBoundingClientRect();
      const v = f.group.localToWorld(f.camera.position.clone().set(...p)).project(f.camera);
      return [rect.left + (v.x + 1)*rect.width/2, rect.top + (1 - v.y)*rect.height/2];
    }, [x,y,z]);
    assert.ok(await page.evaluate(([x,y]) => document.elementFromPoint(x,y) === window.__forge.theForge().renderer.domElement, point), "Surface obscured at " + point);
    return point;
  };
  const aim = async (...p) => {
    const point=await pixel(...p);
    if (phone) await page.touchscreen.tap(...point);
    else { await page.mouse.move(...point); await wait(200); await page.mouse.click(...point); }
    await settle();
  };
  const touch=phone?await ctx.newCDPSession(page):null;
  const drag=async (from,to,picture)=>{
    const a=await pixel(...from),b=await pixel(...to);
    const finger=(type,x,y)=>touch.send("Input.dispatchTouchEvent",{type,touchPoints:type==="touchEnd"?[]:[{x,y,id:1}]});
    if(phone)await finger("touchStart",...a);
    else{await page.mouse.move(...a);await page.mouse.down();}
    for(let i=1;i<=5;i++){
      const p=a.map((v,j)=>v+(b[j]-v)*i/5);
      if(phone)await finger("touchMove",...p);else await page.mouse.move(...p);
    }
    await shot(picture);
    if(phone)await finger("touchEnd");else await page.mouse.up();
    await settle();
  };
  const levels=()=>page.evaluate(()=>window.__forge.theForge().blockout.state.blocks[0].floors);
  const digCount=()=>page.evaluate(()=>window.__forge.theForge().recipe().edits.length);
  const roomTab=async()=>{
    if(!await panel.locator(".build-tabs, .folds").first().isVisible())await tool("Surfaces");
    await pageOf("Room");
  };
  const floorButton=id=>press(action("fg-room-floor-"+id));
  const close=async()=>{if(await panel.isVisible())await press(panel.getByRole("button",{name:"Close",exact:true}));};
  const niche=()=>page.evaluate(()=>window.__forge.theForge().blockout.state.blocks[0].cuts?.[0]?.points[0][1]);
  const cuts=()=>page.evaluate(()=>window.__forge.theForge().blockout.state.blocks[0].cuts?.length??0);
  try {
    await load("cabin-cuts");
    assert.equal(await cuts(),4,"Build with node sites/forge/build.mjs --fittings");
    const fittings=()=>page.evaluate(()=>window.__forge.theForge().blockout.state.blocks[0].fittings);
    assert.deepEqual(await fittings(),["skirting","door"],"Build with node sites/forge/build.mjs --fittings");
    const placed=()=>page.evaluate(()=>window.__forge.theForge().blockout.state.blocks[0].placed.map(p=>p.kind));
    assert.deepEqual(await placed(),["shelf","shelf","lamp"]);
    if (xr) {
      await page.evaluate(() => window.__xr.position.set(0, 1.6, 0));
      if (!await page.evaluate(() => window.__nswpTest.state.xr === "presenting")) await tool("VR");
      await page.waitForFunction(() => window.__nswpTest.state.xr === "presenting", null, { timeout: 30000 });
      await wait(1500);
    }
    if(closeUps){
      // Hold the camera still. Remove only the fine geometry in the comparison
      // frame. The override lives in this test page until the context closes.
      await page.evaluate(()=>{
        const b=window.__forge.theForge().blockout;
        const viewer=b.viewer.bind(b);
        b.viewer=(eye,...args)=>{
          viewer(eye,...args);
          window.__compared=window.__simple;
          if(window.__simple){
            b.near.restore();
            b.details.viewer(eye,[],false);
          }
        };
      });
      const views=[
        ["shelf",d=>[-4.2,-4.5+d,0,4]],
        ["lamp",d=>[.1,-4.57+d,0,2]],
        ["wood",d=>[-.62,-.2-d,180,-9]],
        ["stone",d=>[-4.8+d,-3.73,90,-7]],
        ["door",d=>[-2.96,d-.04,0,3]],
      ];
      for(const [name,position] of views)for(const d of [.5,1.5,4]){
        await stand(...position(d));
        if(name==="door")await wait(600);
        for(const simple of [true,false]){
          await page.evaluate(coarse=>{
            window.__simple=coarse;
            window.__forge.theForge().blockout.detailSample.invalidate();
          },simple);
          await page.waitForFunction(value=>window.__compared===value,simple);
          const label=name+"-"+d+"m-"+(simple?"before":"after");
          await shot(label);
          const cost=await page.evaluate(()=>{
            const b=window.__forge.theForge().blockout,m=b.near.mesh;
            let draws=0,triangles=0;
            for(const mesh of [b.boxes,m,...b.roofs.meshes])if(mesh.visible&&mesh.count){
              draws++;
              triangles+=mesh.count*(mesh.geometry.index?.count??mesh.geometry.attributes.position.count)/3;
            }
            const pieces=b.details.mesh.geometry.drawRange.count/3;
            return {boxes:b.boxes.count,bevels:m.count,pieces,draws:draws+Number(pieces>0),triangles:triangles+pieces};
          });
          console.log(label,cost);
          if(simple)assert.equal(cost.bevels,0);
          else if(d===.5)assert.ok(cost.bevels>0);
        }
      }
    }else if(xr){
      await stand(-2, floors?-2.12:-2.5, 90);
      await handTrial(page, shot, path);
      if(floors){
        await settle();
        assert.deepEqual(await levels(),{above:"+Z",below:"-Z"});
        await stand(-4.15,-1.92,-90,24);
        await shot("04-flight");
        await stand(-2,-2.95,0,0,3.28);
        await shot("05-bedroom");
      }else{
        assert.equal((await face("-X","in"))?.tint, 0xa45c46);
        assert.equal((await face("-X","in"))?.cladding, "stone");
      }
    } else if(floors){
      await stand(-2,-2.12,90);
      await tool("Select");
      await aim(-4.8,1.65,-2.12);
      await roomTab();
      await shot("01-room");
      await floorButton("above");
      assert.deepEqual(await levels(),{above:"+Z"});
      await roomTab();
      await floorButton("above-0");
      assert.deepEqual(await levels(),{above:"-Z"});
      await shot("02-moved");
      await close();
      await tool("Undo");
      assert.deepEqual(await levels(),{above:"+Z"});
      await tool("View");
      await roomTab();
      await floorButton("view-ground");
      assert.equal(await page.evaluate(()=>window.__forge.theForge().blockout.floorName),"Ground floor");
      await shot("03-ground");
      await floorButton("view-upper");
      await shot("04-upstairs");
      await floorButton("view-all");
      await close();
      await tool("View");
      await roomTab();
      const before=await digCount();
      await floorButton("below");
      assert.deepEqual(await levels(),{above:"+Z",below:"-Z"});
      assert.ok(await digCount()>before);
      await close();
      await stand(.22,-3.6,90,-36);
      await shot("05-cellar-stairs");
      await stand(-4.15,-3.6,-90,23,-2.9);
      await shot("06-cellar");
      await stand(-2,-2.12,90);
      await tool("Undo");
      assert.equal(await digCount(),before);
      assert.deepEqual(await levels(),{above:"+Z"});
      await load("cabin-floors");
      await stand(-4.15,-1.92,-90,24);
      await shot("07-flight");
      await stand(.21,-2.8,65,-13,3.28);
      await shot("08-landing");
      await stand(-2,-2.95,0,0,3.28);
      await shot("09-lake");
      await stand(0,11,0,12,0);
      await shot("10-house");
      await load("bunker-floors");
      await stand(-2.4,-3.5,90,-32,0);
      await shot("11-plant");
      await stand(-8.3,-3.5,-90,20,-3);
      await shot("12-below");
    } else {
      await stand(0, 9, 0, 6, 0);
      await shot("01-approach");
      await stand(-2, -2.5, 90);
      await shot("01a-hearth");
      await tool("Select");
      await aim(-4.8, 1.65, -2.5);
      if (phone) await tool("Surfaces");
      await action("fg-skin-face-3").waitFor();
      for (const id of ["face-3","side-in"]) assert.equal(await action("fg-skin-" + id).getAttribute("aria-pressed"), "true", id);
      assert.equal(await panel.locator(".build-grid canvas").count(), 8);
      assert.ok(await panel.locator("main").evaluate(m => m.scrollWidth <= m.clientWidth + 1));
      await shot("02-pictures");
      const before = await faces();
      await choose("look-brick");
      await choose("color-Slate");
      assert.equal((await face("-X","in"))?.cladding, "stone");
      assert.deepEqual((await faces()).filter(k => k.on !== "-X" || k.side !== "in"), before.filter(k=>k.on!=="-X"||k.side!=="in"));
      for (const label of ["Move across","Move up or along","Turn pattern","Pattern size"]) await nudge(label);
      assert.deepEqual(await face("-X","in"), { on: "-X", side: "in", finish: "cobble", cladding: "stone", x: 50, y: 50, turn: 5, scale: 65, tint: 0x91877a });
      await shot("03-placement");
      const prior = await faces();
      await choose("face-0");
      await choose("line");
      const lined = await faces(), next = await face("-Z","in");
      assert.equal(next.finish, "cobble");
      assert.equal(next.turn, 5);
      assert.equal(next.scale, 65);
      await press(panel.getByRole("button", { name: "Close", exact: true }));
      await tool("Undo");
      assert.deepEqual(await faces(), prior);
      await tool("Redo");
      assert.deepEqual(await faces(), lined);
      await tool("Surfaces");
      await pageOf("Draw & pull");
      await shot("03-pull-tools");
      await choose("draw-Rectangle");
      await press(panel.getByRole("button",{name:"Close",exact:true}));
      await drag([-4.8,1.25,-2.95],[-4.8,1.95,-2.05],"03a-rectangle");
      assert.equal(await cuts(),4);
      await drag([-4.8,1.6,-2.5],[-4.8,1.97,-2.5],"03b-depth");
      assert.equal(await cuts(),5);
      await shot("03c-ledge");
      await tool("Undo");assert.equal(await cuts(),4);
      await tool("Redo");assert.equal(await cuts(),5);
      await stand(-2,-3.75,90);
      await aim(-4.8,1.68,-3.75);
      assert.equal(await page.evaluate(()=>window.__forge.theForge().blockout.penFace.selected?.index),0);
      await shot("03d-select-niche");
      await drag([-4.8,1.68,-3.75],[-4.8,1.93,-3.75],"03e-slide");
      assert.ok((await niche())>950);
      await shot("03f-moved");
      await tool("Delete");
      assert.equal(await cuts(),4);
      assert.equal(await niche(),875);
      await shot("03g-deleted");
      await tool("Undo");assert.ok((await niche())>950);
      await tool("Undo");assert.equal(await niche(),950);
      await stand(-1.5, -1.3, 42, -4);
      await shot("04-corner");
      await tool("Surfaces");
      await pageOf("Materials");
      await choose("face-floor");
      await choose("look-bare-wood");
      assert.equal((await face("floor")).finish, "gray");
      await choose("face-ceiling");
      await choose("look-tile");
      assert.equal((await face("ceiling")).cladding, "panels");
      await shot("05-ceiling");
      await pageOf("Openings");
      await nudge("Entrance width");
      await nudge("Entrance height");
      const door = await page.evaluate(() => window.__forge.theForge().blockout.state.blocks[0]);
      assert.deepEqual([door.doorWidth, door.doorHeight], [1550,2250]);
      await shot("06-entrance");
      await press(action("fg-room-wall-window"));
      await press(panel.getByRole("button", { name: "Close", exact: true }));
      await stand(-2, -1.2, 90);
      await aim(-4.8,1.65,-1.2);
      assert.equal(await page.evaluate(()=>window.__forge.theForge().blockout.state.blocks[0].openings.length),2);
      await shot("06-window");
      await tool("Undo");
      await tool("Surfaces");
      await pageOf("Pieces");
      await shot("06-pieces");
      assert.equal(await page.evaluate(()=>!!window.__forge.theForge().blockout.wallTarget),false);
      await press(action("fg-fitting-place-shelf"));
      await press(panel.getByRole("button",{name:"Close",exact:true}));
      await aim(-4.8,1.65,-1.2);
      assert.deepEqual(await placed(),["shelf","shelf","lamp","shelf"]);
      await shot("06-added-shelf");
      await tool("Undo");
      assert.deepEqual(await placed(),["shelf","shelf","lamp"]);
      await tool("Surfaces");
      await pageOf("Pieces");
      await press(action("fg-fitting-door"));
      await press(action("fg-fitting-frames"));
      assert.deepEqual(await fittings(),["skirting","frames"]);
      await press(panel.getByRole("button",{name:"Close",exact:true}));
      await stand(-2,-3,180);
      await shot("06-framed");
      await tool("Undo");await tool("Undo");
      assert.deepEqual(await fittings(),["skirting","door"]);
      await shot("06-heavy-door");
      await tool("Clear");
      await stand(-1.8, -1.4, -58, -38);
      await shot("06a-floor");
      await stand(-1.8, -1.4, -58, 42);
      await shot("06b-ceiling");
      await stand(-2, -0.65, 0, 7);
      await shot("07-lake");
      await stand(1.7, -2.5, -55, 0);
      await shot("08-study");
      await stand(-2, -3, 202, -9);
      await shot("08a-counter");
      await load("bunker-cuts");
      await stand(4.5, 5.65, 65, -3, 0);
      await shot("09-guard");
      await stand(4.8, 7.2, 0, 4, 0);
      await shot("09a-guard-light");
      await stand(-5, -1, -90, -5, 0);
      await shot("09b-steel-door");
      await stand(0, -4, 35, -4, 0);
      await shot("10-corridor");
      await stand(0,-15.4,0,-34,0);
      await shot("11-stairs");
    }
    assert.deepEqual(errors, []);
    const seconds=(Date.now()-started)/1000;
    console.log(device,seconds,"seconds");
    assert.ok(seconds<60,"Device took "+seconds+" seconds");
  } catch (e) {
    await shot("failure").catch(() => {});
    console.error(device, errors);
    throw e;
  } finally { await ctx.close(); }
}

// A controller points either at a place in the model or at the centre of a visible wrist button.
async function handTrial(page, shot, path) {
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
  const pull=async(target,to,picture)=>{
    await point(target);
    for (const value of [1,0]) {
      await page.evaluate(v => window.__xr.controllers.right.updateButtonValue("trigger", v), value);
      await wait(value ? 250 : 600);
      if(value && to){await point(to);await shot(picture);}
    }
  };
  await wrist(true);
  await pull("Select");
  await wrist(false);
  await pull([-4.8, 1.65, floors?-2.12:-2.5]);
  await shot("01-wall");
  await wrist(true);
  await pull("Surfaces");
  if(floors){
    await pull("Room details ›");
    await shot("02-room");
    await pull("Add a floor above");
    await page.waitForFunction(()=>window.__forge.theForge().blockout.state.blocks[0].floors?.above);
    await shot("03-upstairs");
    await pull("Add a cellar");
    await page.waitForFunction(()=>window.__forge.theForge().blockout.state.blocks[0].floors?.below);
    await wrist(false);
    return;
  }
  await shot("02-pictures");
  // The looks stand further down that page. The stick scrolls it, with the ray on the list, as anybody does.
  const scroll = async way => {
    for (let i = 0; i < 3; i++) for (const y of [way, 0]) {
      await page.evaluate(y => window.__xr.controllers.right.updateAxes("thumbstick", 0, y), y);
      await wait(250);
    }
  };
  await point("Lacquered oak");
  await scroll(1);
  await pull("Brick");
  await shot("03-stone");
  const png = await page.evaluate(() => {
    let best;
    window.__nswpTest.console.group.traverse(o => {
      const c = o.material?.map?.image;
      if (o.visible && c?.toDataURL && (!best || best.width*best.height < c.width*c.height)) best = c;
    });
    return best?.toDataURL();
  });
  assert.ok(png);
  writeFileSync(path("04-wrist"), Buffer.from(png.split(",")[1], "base64"));
  await scroll(-1);
  await pull("Pieces ›");
  await shot("04-pieces");
  await pull("Shelf");
  await wrist(false);
  await pull([-4.8,1.65,-1.2]);
  assert.equal(await page.evaluate(()=>window.__forge.theForge().blockout.state.blocks[0].placed.length),4);
  await shot("04-shelf");
  await wrist(true);
  await pull("Surfaces");
  await pull("Draw & pull ›");
  await shot("04-pull-tools");
  await pull("Rectangle");
  await wrist(false);
  await pull([-4.8,1.25,-2.95],[-4.8,1.95,-2.05],"04a-rectangle");
  await pull([-4.8,1.6,-2.5],[-4.8,1.97,-2.5],"04b-depth");
  assert.equal(await page.evaluate(()=>window.__forge.theForge().blockout.state.blocks[0].cuts.length),5);
  await shot("05-result");
  await pull([-4.8,1.68,-3.75]);
  assert.equal(await page.evaluate(()=>window.__forge.theForge().blockout.penFace.selected?.index),0);
  await shot("06-select-niche");
  await pull([-4.8,1.68,-3.75],[-4.8,1.93,-3.75],"07-slide");
  assert.ok(await page.evaluate(()=>window.__forge.theForge().blockout.state.blocks[0].cuts[0].points[0][1]>950));
  await shot("08-moved");
  await wrist(true);
  await pull("Delete");
  assert.equal(await page.evaluate(()=>window.__forge.theForge().blockout.state.blocks[0].cuts[0].points[0][1]),875);
  await wrist(false);
  await shot("09-deleted");
}

try {
  for (const device of devices) {
    try { await run(device); console.log("ok", device); }
    catch (e) { console.error(e); process.exitCode = 1; }
  }
} finally { await browser.close(); }
