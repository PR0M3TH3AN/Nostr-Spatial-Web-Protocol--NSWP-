// node trials/forge-ux-fixes-2.mjs <dist> <out> desk|headset|phone
// Sealed guest. The standard Studio trial hook only reads model state.
import { serveForge } from "./forge-seat-page.mjs";
import assert from "node:assert/strict";
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { join, resolve } from "node:path";
import { chromium } from "playwright-core";
import { ROOT, SEALED, GRAPHICS } from "./lib.mjs";
// Build with --painted-models. The wrist drives the registered number gesture in IWER.

const [dir, output, device] = process.argv.slice(2);
assert.ok(dir && output && ["desk","phone","headset"].includes(device));
const dist = resolve(dir), out = resolve(output, device), origin = "https://forge.bitblocks.network";
mkdirSync(out, { recursive: true });
const result = { device, pictures: [], checks: [], errors: [] };
const save = () => writeFileSync(join(out,"results.json"), JSON.stringify(result,null,2)+"\n");
const deadline = setTimeout(() => { result.errors.push("185 second deadline"); save(); process.exit(2); },185000);
const xr = device === "headset", phone = device === "phone";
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

const run = async id => {
  check("Press "+id,await page.evaluate(id=>window.__nswpTest.controls.run(id),id));
  await settle();
};
const press = async loc => { await (phone ? loc.tap() : loc.click()); await settle(); };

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
try {
  browser=await chromium.launch({channel:"chrome",headless:true,args:[...SEALED(),...GRAPHICS,"--mute-audio"]});
  const ctx=await browser.newContext({serviceWorkers:"block",...(phone ? {hasTouch:true,isMobile:true,viewport:{width:390,height:844}} : {viewport:{width:1280,height:900}})});
  await ctx.routeWebSocket("**/*",ws=>ws.close());
  await serveForge(ctx,dist);
  if(xr)await ctx.addInitScript(readFileSync(join(ROOT,"node_modules/iwer/build/iwer.min.js"),"utf8")+
    ";window.__xr=new IWER.XRDevice(IWER.metaQuest3,{stereoEnabled:true});window.__xr.installRuntime({forceInstall:true});");
  const open=async()=>{
    page=await ctx.newPage();
    page.setDefaultTimeout(8500);
    page.on("console",m=>{if(m.type()==="error")result.errors.push(m.text());});
    page.on("pageerror",e=>result.errors.push(e.message));
  };
  await open();
  await page.goto(origin);
  await page.waitForFunction(()=>window.__nswpTest?.state["forge-ready"],null,{timeout:60000});
  const start=page.locator("#forge-welcome footer > :first-child");
  if(await start.isVisible())await press(start);
  const tip=page.locator("#forge-stroke-tip button");
  if(await tip.isVisible())await press(tip);
  const panel=page.getByLabel("Forge inspector",{exact:true});
  const flat=id=>panel.locator('[data-id="'+id+'"]');
  const id=key=>"fg-studio-import-"+key;
  if(phone)touch=await ctx.newCDPSession(page);
  if(xr){
    await openWrist();
    await run("fg-tab-studio");
  }else{
    const studio=page.getByRole("button",{name:"Studio",exact:true}).first();
    const dock=page.getByLabel("Forge workspace",{exact:true});
    if(await dock.locator(".mode-pick").isVisible()){
      await press(dock.locator(".mode-pick"));
      await press(dock.locator('.bm.menu [data-build="Studio"]'));
    }else if(phone && !await studio.isVisible()){
      await press(dock.locator('[data-tool="Entities"]'));
      await press(flat("fg-tab-studio"));
      result.phoneEntry="Entities panel → Studio tab";
    }else await press(studio);
  }
  await page.waitForFunction(()=>window.__forge?.theForge()?.bench?.view);
  if(xr)await run("fg-studio-example-tidekeeper");
  else await press(flat("fg-studio-example-tidekeeper"));
  await page.waitForFunction(()=>!!window.__forge.theForge().bench.importedHistory);
  if(xr)await run("fg-wrist-import-shape");
  const measure=()=>page.evaluate(()=>{
    const bench=window.__forge.theForge().bench;
    const {mesh,ids}=bench.model.dragSelection, p=mesh.geometry.attributes.position;
    let min=Infinity,max=-Infinity;
    for(const i of ids){min=Math.min(min,p.getY(i));max=Math.max(max,p.getY(i));}
    return {x:p.getX(ids[0]),height:max-min,undo:bench.importedHistory.canUndo};
  });
  const axis=async n=>xr?run(id("axis-"+n)):press(flat(id("direction-"+n)));
  const scrub=async(key,pixels)=>{
    if(xr){
      // Use the same callback as the console after it captures a slider ray.
      // The test bypasses physical aiming. The frame test covers grip release.
      await page.evaluate(({row,pixels})=>{
        const f=window.__forge.theForge();
        const slot=f.hands.findIndex(s=>s?.handedness==="right");
        if(slot<0)throw Error("No emulated right hand");
        const drag=f.beginNumber(row,slot);
        if(!drag)throw Error("No number gesture for "+row);
        window.__uxDrag=drag;
        drag(0,"drag");drag(pixels/2000,"drag");drag(pixels/1000,"drag");
      },{row:id(key),pixels});
      await settle();
      await shot(key+"-held",true);
      await page.evaluate(n=>{window.__uxDrag(n/1000,"release");delete window.__uxDrag;},pixels);
      await settle();
    }else{
      const field=flat(id(key));
      await field.scrollIntoViewIfNeeded();
      check(key+" single scrubber",await field.locator("..").evaluate(e=>e.classList.contains("studio-readout")));
      check(key+" no position track",!await flat(id(key+"-track")).count());
      const b=await field.boundingBox(),x=b.x+b.width/2,y=b.y+b.height/2;
      await drag(x,y,pixels,0,async()=>{
        await shot(key+"-held");
        check(key+" preview",Number(await field.inputValue())===(key==="offset"?-12:120));
      });
    }
  };
  const undo=async()=>xr?run("arm-undo"):press(flat(id("undo")));
  await axis(0);
  const before=await measure();
  check("Selected an unedited part with height",!before.undo && before.height>0);
  await shot("selected",xr);
  await scrub("offset",-12);
  const moved=await measure();
  check("Moved X by minus 12 mm",Math.abs(moved.x-before.x+.012)<1e-5);
  await axis(1);
  await scrub("stretch",20);
  const scaled=await measure();
  check("Scaled Y to 120 percent",Math.abs(scaled.height/before.height-1.2)<1e-4 && moved.x===scaled.x);
  await shot("scaled",xr);
  await undo();
  assert.deepEqual(await measure(),moved);
  await undo();
  assert.deepEqual(await measure(),before);
  await shot("restored",xr);
  if(!xr){
    const input=flat(id("offset"));
    await press(input);
    check("Tap opens exact entry",await input.evaluate(e=>e.matches(":focus")));
    await input.fill("17");
    await input.press("Escape");
    await settle();
    check("Escape leaves no edit",!(await measure()).undo);
  }
  result.measurements={before,moved,scaled};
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
