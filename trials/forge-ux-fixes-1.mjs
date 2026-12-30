// node trials/forge-ux-fixes-1.mjs <dist> <out> desk|headset|phone
// Sealed guest. The standard Studio trial hook only reads model state.
import { serveForge } from "./forge-seat-page.mjs";
import { fileURLToPath } from "node:url";
import assert from "node:assert/strict";
import { readFileSync, existsSync, writeFileSync, mkdirSync } from "node:fs";
import { join, resolve, extname } from "node:path";
import { chromium } from "playwright-core";
import { ROOT, SEALED, GRAPHICS, siteRules, fulfill } from "./lib.mjs";
import { reveal } from "./forge-tools.mjs";

const [dir, output, device] = process.argv.slice(2);
assert.ok(dir && output && ["desk","phone","headset"].includes(device));
const dist = resolve(dir), out = resolve(output, device), origin = "https://forge.bitblocks.network";
mkdirSync(out, { recursive: true });
const result = { device, pictures: [], checks: [], errors: [] };
const save = () => writeFileSync(join(out,"results.json"), JSON.stringify(result,null,2)+"\n");
const deadline = setTimeout(() => { result.errors.push("190 second deadline"); save(); process.exit(2); },190000);
const xr = device === "headset", phone = device === "phone";
const types = { ".html":"text/html",".js":"text/javascript",".json":"application/json",".png":"image/png",".jpg":"image/jpeg",
  ".webp":"image/webp",".wasm":"application/wasm",".svg":"image/svg+xml",".ogg":"audio/ogg",".glb":"model/gltf-binary" };
let browser, page, touch;
function check(message, ok) {
  assert.ok(ok,message);
  result.checks.push(message);
}
async function shot(name, wrist=false) {
  const path = join(out,name+".png");
  if (wrist) {
    const data = await page.evaluate(()=>{
      let best;
      window.__nswpTest.console.group.traverse(o=>{
        const c=o.material?.map?.image;
        if(o.visible && c?.toDataURL && (!best || c.width*c.height>best.width*best.height)) best=c;
      });
      return best?.toDataURL("image/png");
    });
    assert.ok(data,"wrist canvas");
    writeFileSync(path,Buffer.from(data.split(",")[1],"base64"));
  } else await page.screenshot({ path, timeout:8000 });
  result.pictures.push(name+".png");
}
const settle = () => page.waitForTimeout(350);
const state = () => page.evaluate(()=>window.__nswpTest.state.forge);
const run = async id => {
  check("Press "+id,await page.evaluate(id=>window.__nswpTest.controls.run(id),id));
  await settle();
};
const press = async loc => { await (phone ? loc.tap() : loc.click()); await settle(); };
const overlap = (a,b)=>a && b && a.x<b.x+b.width && b.x<a.x+a.width && a.y<b.y+b.height && b.y<a.y+a.height;
async function drag(x,y,dx,dy,held) {
  if (phone) {
    const finger=(type,points)=>touch.send("Input.dispatchTouchEvent",{type,touchPoints:points});
    await finger("touchStart",[{x,y,id:1}]);
    try {
      for(let i=1;i<=6;i++)await finger("touchMove",[{x:x+dx*i/6,y:y+dy*i/6,id:1}]);
      if(held)await held();
    } finally { await finger("touchEnd",[]); }
    await settle();
    return;
  }
  await page.mouse.move(x,y);
  await page.mouse.down();
  try {
    await page.mouse.move(x+dx,y+dy,{steps:8});
    await settle();
    if (held) await held();
  } finally { await page.mouse.up(); }
  await settle();
}
async function openWrist() {
  await page.evaluate(()=>{window.__xr.position.set(0,1.6,0);window.__nswpTest.controls.run("vr");});
  await page.waitForFunction(()=>window.__nswpTest.state.xr==="presenting",null,{timeout:30000});
  await page.waitForTimeout(1500);
  await page.evaluate(()=>{window.__nswpTest.console.setOpen(true);window.__nswpTest.controls.signal("show:forge");});
  await settle();
}
async function wrist() {
  await openWrist();
  const rows = () => page.evaluate(()=>window.__nswpTest.controls.view().sections.find(s=>s.id==="forge").items.map(i=>i.id));
  await shot("first",true);
  check("First stroke can be dismissed",(await rows()).includes("fg-first-close"));
  await run("fg-first-close");
  check("First stroke dismissed",!(await rows()).includes("fg-first-close"));
  const before=await state();
  await run("arm-entities");
  await shot("chooser",true);
  check("Place start available before arming",(await rows()).includes("fg-spawn") && (await state()).tool!=="spawn");
  await run("fg-spawn");
  await shot("armed",true);
  const after=await state();
  check("Armed with entrance marked and original world intact",after.tool==="spawn" && !!after.entrance && before.root===after.root);
  await run("arm-clear");
  await run("arm-hud");
  await run("fg-hud-demo");
  await shot("woodland",true);
  await page.waitForFunction(()=>window.__nswpTest.controls.view().sections.find(s=>s.id==="forge").items.some(i=>i.id==="arm-undo"));
  await run("arm-undo");
  await shot("after-undo",true);
  await page.waitForFunction(()=>window.__nswpTest.controls.view().sections.find(s=>s.id==="forge").items.some(i=>i.id==="arm-redo"));
  await run("arm-redo");
  await shot("after-redo",true);
}
async function flat() {
  const dock=page.getByLabel("Forge workspace",{exact:true}), panel=page.getByLabel("Forge inspector",{exact:true});
  const button=name=>dock.locator('[data-tool="'+name+'"]');
  const tool=async name=>{await reveal(dock,name);await press(button(name));};
  const action=id=>panel.locator('[data-id="'+id+'"]').first();
  const note=dock.locator("#forge-placement");
  const root=(await state()).root;
  await tool("Entities");
  await shot("chooser");
  check("Entities remains disarmed",(await state()).tool!=="spawn" && (await action("fg-spawn").innerText()).includes("Place start"));
  await press(action("fg-spawn"));
  await shot("armed");
  const armed=await state();
  check("Only Place start arms and marks without saving",armed.tool==="spawn" && !!armed.entrance && armed.root===root);
  if (!phone) {
    await tool("Room");
    await drag(580,445,7,6);
    await note.waitFor();
    await shot("too-small");
    const box=await note.boundingBox();
    for (const el of await dock.locator(".where:visible,.told:visible").all())
      check("Refusal clears save area",!overlap(box,await el.boundingBox()));
    await tool("Floor");
    check("Changing tools clears refusal",!await note.isVisible());
    await tool("Room");
    await drag(512,356,138,116,async()=>{
      check("Size visible before release",/×.*m/.test(await note.innerText()));
      await shot("dimensions");
    });
    await page.waitForFunction(()=>window.__nswpTest.state.forge.blocks>0);
    await tool("Undo");
    await page.waitForFunction(()=>!window.__nswpTest.state.forge.blocks);
    await tool("Path");
    await drag(510,420,145,70);
    await page.waitForFunction(()=>window.__nswpTest.state.forge.blocks>0);
    await tool("Select");
    await page.mouse.click(582,455);
    await settle();
    await tool("Delete");
    await page.waitForFunction(()=>!window.__nswpTest.state.forge.blocks);
    check("Undo identifies deleted path",/delete path/i.test(await button("Undo").getAttribute("title")));
    await shot("deleted");
    await tool("Undo");
    await page.waitForFunction(()=>window.__nswpTest.state.forge.blocks>0);
    check("Deleted path note gone and Redo named",!await note.isVisible() && /delete path/i.test(await button("Redo").getAttribute("title")));
    await shot("restored");
    await tool("Redo");
    await page.waitForFunction(()=>!window.__nswpTest.state.forge.blocks);
    await tool("Water");
    await press(action("fg-land-pond"));
    await press(action("fg-water-brush"));
    await drag(520,405,140,90);
    await tool("Select");
    await page.mouse.click(590,450);
    await note.waitFor();
    check("Pond points to Water",/Water/.test(await note.innerText()));
    await shot("pond");
  }
  if(phone)await tool("Clear");
  await tool("HUD");
  await press(action("fg-hud-demo"));
  const preview=page.locator('aside[aria-label="Game HUD"][data-preview]');
  const meter=preview.locator('article[data-id="health"]');
  await meter.waitFor();
  const close=panel.getByRole("button",{name:"Close",exact:true}).first();
  for(const n of [1,3,2,0]){
    const b=await preview.boundingBox(), m=await meter.boundingBox();
    const x=m.x+m.width/2,y=m.y+m.height/2;
    await drag(x,y,b.x+(n%2?b.width-12:12)-x,b.y+(n>=2?b.height-12:12)-y);
    await page.waitForFunction(n=>{const root=document.querySelector('aside[aria-label="Game HUD"][data-preview]')?.shadowRoot;return !!root?.querySelectorAll("section")[n]?.querySelector('article[data-id="health"]');},n);
    const slot=await meter.evaluate(e=>Array.from(e.getRootNode().querySelectorAll("section")).indexOf(e.parentElement));
    check("Meter moved to corner "+n,slot===n);
    for(const target of [button("Select"),button("Clear"),close]){
      if(await target.isVisible()) check("Meter clears "+await target.getAttribute("aria-label"),!overlap(await meter.boundingBox(),await target.boundingBox()));
    }
    await shot("hud-"+n);
  }
  await press(close);
  check("Exit still works",!await preview.isVisible());
}
// Share the sealed guest, graphics failure and recovery checks with the joined walk.
export async function guest(walk) {
try {
  browser=await chromium.launch({channel:"chrome",headless:true,args:[...SEALED(),...GRAPHICS,"--mute-audio"]});
  const ctx=await browser.newContext({serviceWorkers:"block",...(phone ? {hasTouch:true,isMobile:true,viewport:{width:390,height:844}} : {viewport:{width:1280,height:900}})});
  const headers=siteRules(dist);
  await ctx.routeWebSocket("**/*",ws=>ws.close());
  if(walk)await serveForge(ctx,dist);
  else await ctx.route("**/*",route=>{
    const u=new URL(route.request().url());
    if(["data:","blob:"].includes(u.protocol))return route.continue();
    const file=join(dist,u.pathname==="/"?"/index.html":u.pathname);
    if(u.origin!==origin || !file.startsWith(dist+"/") || !existsSync(file))return route.abort();
    return fulfill(route,{headers:headers(u.pathname),contentType:types[extname(file)]??"application/octet-stream",body:readFileSync(file)});
  });
  if(xr)await ctx.addInitScript(readFileSync(join(ROOT,"node_modules/iwer/build/iwer.min.js"),"utf8")+
    ";window.__xr=new IWER.XRDevice(IWER.metaQuest3,{stereoEnabled:true});window.__xr.installRuntime({forceInstall:true});");
  const open=async()=>{
    page=await ctx.newPage();
    page.setDefaultTimeout(8500);
    page.on("console",m=>{if(m.type()==="error")result.errors.push(m.text());});
    page.on("pageerror",e=>result.errors.push(e.message));
  };
  await open();
  if(!xr){
    await page.addInitScript(()=>Object.defineProperty(window,"WebGL2RenderingContext",{value:undefined}));
    await page.goto(origin);
    await page.locator("#forge-start-error").waitFor();
    check("3D failure has two exits",await page.locator("#forge-start-error button").count()===2);
    await shot("no-3d");
    await page.close();
    await open();
  }
  await page.goto(origin);
  await page.waitForFunction(()=>window.__nswpTest?.state["forge-ready"],null,{timeout:65000});
  const start=page.locator("#forge-welcome footer > :first-child");
  if(phone || await start.isVisible()){
    check("Start creating comes first",(await start.innerText()).trim()==="Start creating");
    await shot("start");
    await press(start);
    const tip=page.locator("#forge-stroke-tip");
    await tip.waitFor();
    check("First stroke and Undo",/Raise.*Undo/.test(await tip.innerText()));
    await shot("first-stroke");
    await press(tip.getByRole("button",{name:"Got it"}));
    check("Dismissal saved",await page.evaluate(()=>localStorage.getItem("forge:first-stroke:closed")==="1"));
  }
  await settle();
  if(phone)touch=await ctx.newCDPSession(page);
  if(walk)await walk({page,phone,xr,check,shot,settle,press,drag,state,openWrist});
  else if(xr)await wrist();else await flat();

  // Local failed reopen exercises recovery without a failed network request.
  await page.close();
  await open();
  await page.goto(origin+"/?root=missing");
  await page.waitForFunction(()=>window.__nswpTest?.state["forge-ready"],null,{timeout:40000});
  check("Missing world reached recovery",await page.evaluate(()=>window.__nswpTest.state["forge-open"]?.from==="recovery"));
  const greeting=page.locator("#forge-welcome footer > :first-child");
  if(phone){
    await settle();
    check("Phone introduction stays dismissed after reopening",
      !await greeting.isVisible() && !await page.locator("#forge-stroke-tip").isVisible());
    await shot("returning-phone");
  }else if(await greeting.isVisible())await press(greeting);
  await settle();
  let words;
  if(xr){
    await openWrist();
    words=await page.evaluate(()=>{
      const read=v=>typeof v==="function"?v():v;
      const row=window.__nswpTest.controls.view().sections.find(s=>s.id==="forge").items.find(i=>i.id==="fg-kept");
      return row && !read(row.hidden) ? read(row.label) : "";
    });
  }else{
    const kept=page.getByLabel("Forge workspace",{exact:true}).locator("button.kept");
    await kept.waitFor();
    words=await kept.textContent();
  }
  await shot("missing-world",xr);
  check("Temporary world stays labeled on the save line",/World didn.t open/.test(words) && /Temporary landscape/.test(words));
} catch(error) {
  result.errors.push(String(error.stack??error));
  if(page && !page.isClosed())await shot("failure").catch(()=>{});
} finally {
  await browser?.close().catch(e=>result.errors.push(String(e)));
  clearTimeout(deadline);
  save();
  console.log(result);
  if(result.errors.length)process.exitCode=1;
}
}
if(resolve(process.argv[1])===fileURLToPath(import.meta.url))await guest();
