// Sealed local route, never visits the live site. X10_OFF=1 also checks a real opt-out.
import { resolve } from "node:path";
import assert from "node:assert/strict";
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { chromium } from "playwright-core";
import { GRAPHICS, SEALED } from "./lib.mjs";
import { headset, origin, serveForge } from "./forge-seat-page.mjs";

const [dist, pictures, mode] = process.argv.slice(2), vr = mode === "headset";
assert.ok(dist && pictures && (vr || mode === "desk"), "Expected <quest-tour build> <pictures> desk|headset");
// Without its rules a folder passes that could send nothing once it is live.
assert.ok(existsSync(resolve(dist, "vercel.json")), "Give the joined folder, with its vercel.json");
mkdirSync(pictures, { recursive: true });
setTimeout(() => { console.log("Out of time"); process.exit(2); }, 79500).unref();
const QUEST = "Mozilla/5.0 (X11; Linux x86_64; Quest 3S) AppleWebKit/537.36 (KHTML, like Gecko) OculusBrowser/41.0 Chrome/146.0.0.0 VR Safari/537.36";
const browser = await chromium.launch({ channel: "chrome", headless: true, args: [...SEALED(), ...GRAPHICS, "--mute-audio"] });
try {
  const ctx = await browser.newContext({ serviceWorkers: "block", viewport: { width: 1280, height: 900 }, ...(vr && { userAgent: QUEST }) }), sent = [], errors = [];
  await ctx.routeWebSocket(/^wss?:\/\//, (w) => w.close());
  if (vr) await headset(ctx);
  await serveForge(ctx, resolve(dist));
  await ctx.route((url) => url.origin !== origin, (route) => {
    const r = route.request();
    if (r.url() !== "https://collect.relay.bitblocks.network/v1/automatic") return route.fallback();
    if (r.method() !== "POST") return route.fallback();
    sent.push(JSON.parse(r.postData()));
    return route.fulfill({ status: 204, headers: { "access-control-allow-origin": origin } });
  });
  const page = await ctx.newPage(), ev = (f, a) => page.evaluate(f, a);
  page.setDefaultTimeout(72000);
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => { if (/THREE\.WebGL|shader error|GL_INVALID|CONTEXT_LOST/i.test(m.text()) && !/KHR_parallel/.test(m.text())) errors.push(m.text().slice(0, 300)); });
  const open = () => page.goto(origin + "/x10/?costs=short");
  const ready = () => page.waitForFunction(() => window.__nswpTest?.state["forge-ready"] && window.__forge.theForge().group.userData.costs);
  const wear = async () => { await ready(); await ev(() => { window.__xr.position.set(0, 1.6, 0); window.__nswpTest.controls.run("vr"); }); await page.waitForFunction(() => window.__nswpTest.state.xr === "presenting"); };
  const off = process.env.X10_OFF === "1", prefix = pictures + "/x10-try-" + mode;
  await ctx.route(origin + "/", r => r.fulfill({contentType:"text/html", body:"<!doctype html><title>Live storage witness</title>"}));
  page.on("console", m => { if (m.type()==="error") errors.push(m.text().slice(0,300)); });
  const witness = async seed => ev(async ({seed,off})=>{
    const root = "a".repeat(64), saved = "forge:user:"+root+":";
    if (seed) {
      for (const [key,value] of Object.entries({
        "forge:last":root,[saved+"library"]:JSON.stringify([{world:"b".repeat(24),root}]),
        [saved+root]:'{"format":35}',"forge:unsent-tests":"[]","forge:share-tests":off?"0":"1",
        "nswp:comfort":"steps","nswp:save:guest:test":"world","nswp:unseen":"0","forge:room-costs":"prior",
        "bitpulse.usage.v1":"0", "future-key":"untouched"
      })) localStorage.setItem(key,value);
      sessionStorage.setItem("forge:saving-test",root+" "+Date.now());
      sessionStorage.setItem("forge:quest-test","untouched");
      sessionStorage.setItem("forge:back-to",saved);
    }
    const db = await new Promise((resolve,reject)=>{
      const r=indexedDB.open("forge-device",1);
      r.onupgradeneeded=()=>r.result.createObjectStore("revisions");
      r.onsuccess=()=>resolve(r.result); r.onerror=()=>reject(r.error);
    });
    const store=db.transaction("revisions",seed?"readwrite":"readonly").objectStore("revisions");
    if (seed) store.put("revision in the real database",saved+root);
    const rows=await new Promise((resolve,reject)=>{
      const r=store.getAll(); r.onsuccess=()=>resolve(r.result); r.onerror=()=>reject(r.error);
    });
    db.close();
    const bucket=await caches.open("forge-assets");
    if (seed) await bucket.put("/sentinel",new Response("original"));
    const snapshot = area => Object.entries(area).filter(([k])=>!k.startsWith("x10-try:")).sort();
    return [snapshot(localStorage),snapshot(sessionStorage),rows,await indexedDB.databases(),await caches.keys(),await (await bucket.match("/sentinel")).text()];
  },{seed,off});
  await page.goto(origin+"/");
  const before=await witness(true);
  await open(); await ready();
  if (vr) await wear();
  await page.waitForFunction(()=>{
    const f=window.__forge.theForge();
    return f.ready && f.group.visible && !f.transitioning && !f.kit.crossingActive?.() && f.blockout.coatings.shade.rooms.place.ready && !f.settling;
  });
  const rows = await ev(()=>{
    const f=window.__forge.theForge(), t=f.group.userData.x10Tour, controls=window.__nswpTest.controls;
    if (!t || t.spots.length!==9 || t.spots[0].id!=="desk") throw Error("Expected the X10 tour");
    if (localStorage.getItem("forge:last") || sessionStorage.getItem("forge:saving-test") ||
        window.indexedDB || window.caches || navigator.locks || window.BroadcastChannel) throw Error("Live storage visible");
    const value=v=>typeof v==="function"?v():v;
    const rows=controls.view().sections.flatMap(s=>s.items).filter(i=>!value(i.hidden)).map(i=>[i.id,value(i.label)]);
    const tabs=controls.view().sections;
    const has=(label,id)=>tabs.some(s=>s.label===label && s.items.some(i=>i.id===id && !value(i.hidden)));
    for(const id of ["fg-x10-depth","fg-x10-shafts","fg-access-trees","fg-access-water-reflections","fg-x10-wet","fg-graphics-reflection","fg-graphics-soft","fg-graphics-smoke","fg-graphics-spill"])
      if(!has("Graphics",id)) throw Error("Missing graphics choice "+id);
    for(const id of ["fg-x10-speed","fg-costs-share","fg-x10-profile","fg-x10-effects-test"])
      if(!has("Tests",id)) throw Error("Missing benchmark control "+id);
    if(rows.some(([id])=>/^fg-(x10-(bench-|bare|choice|compare|restart|look)|close-|evening-time|costs$)/.test(id))) throw Error("Old diagnostics visible");
    if(!controls.run("fg-x10-depth")) throw Error("Cannot select double depth");
    return rows;
  });
  await page.waitForFunction(()=>window.__forge.theForge().group.userData.close.setup.enhanced===2);
  await ev(()=>{
    const t=window.__forge.theForge().group.userData.x10Tour;
    t.spots=t.spots.slice(0,1);
    if (!window.__nswpTest.controls.run("fg-x10-speed")) throw Error("Tests did not start X10");
  });
  await page.waitForFunction(()=>window.__forge.theForge().group.userData.x10Tour.running);
  assert.ok(rows.some(([id])=>id==="back-to-forge"));
  assert.ok(!rows.some(([,name])=>/^(my worlds|publish|save to account|co-op|save world|save as)\b/i.test(name)),JSON.stringify(rows));
  await page.waitForFunction(()=>window.__forge.theForge().group.userData.costs.run?.phase==="count");
  assert.equal(await ev(()=>window.__forge.theForge().group.userData.close.setup.enhanced),true,"Use the reference depth");
  await page.screenshot({path:prefix+"-desk.png"});
  const result=await ev(async()=>{
    const f=window.__forge.theForge(), t=f.group.userData.x10Tour;
    await t.done;
    return {list:t.list, restored:f.group.userData.close.setup.enhanced===2 && !f.standingTest && !f.sceneFrame && !f.frameBudget.holding};
  });
  assert.ok(result.restored && result.list.length===1 && result.list[0].fps>0,JSON.stringify(result));
  const turns=result.list[0].turns;
  assert.ok(turns[0].seconds>=1 && turns[0].seconds<4,"Expected a short test");
  await page.screenshot({path:prefix+"-result.png"});
  if (vr && !off) {
    const count=turns.filter(t=>t.name==="full").length-1;
    for(let i=0;i<20 && sent.length<count;i++) await page.waitForTimeout(50);
    assert.equal(sent.length,count);
    const hex=/^[a-f0-9]{32}$/;
    let first=0;
    for(const b of sent.sort((a,b)=>a.first-b.first)) {
      assert.ok(b.v===16 && b.map==="x10-desk" && b.project==="forge" && b.test==="room-costs" && b.synthetic && b.session==="xr-emulated");
      assert.ok(hex.test(b.build) && hex.test(b.run) && hex.test(b.nonce) && b.run===sent[0].run);
      assert.ok(b.lamps==="finished" && b.load===null && b.picture.length===6 && b.planned===turns.length && b.planned<=48);
      assert.equal(b.first,first);
      assert.ok(b.turns.length>0 && b.turns.length<=10);
      for(const t of b.turns) {
        assert.equal(t[0],turns[first++].name);
        const valid=(n,lo,hi)=>Number.isInteger(n)&&lo<=n&&n<=hi;
        assert.ok(t.length===11 && valid(t[1],1,5000) && valid(t[2],100,2000) && valid(t[3],0,500000));
        assert.deepEqual(t.slice(4,7),[null,null,0]);
        for(const [i,max] of [60000,1e6,1e8,5000].entries()) assert.ok(t[i+7]===null || valid(t[i+7],0,max));
      }
      for (const k of ["x","y","z","yaw","position","head"]) assert.ok(!(k in b));
    }
    assert.equal(first,turns.length);
  } else assert.deepEqual(sent,[]);
  if (vr) {
    await ev(()=>window.__forge.theForge().kit.editorXR().getSession().end());
    await page.waitForFunction(()=>window.__nswpTest.state.xr!=="presenting");
  }
  if (!vr && !off) {
    // Off on this page is off after a reload too, and the live Forge's own switch stays as it was.
    await ev(()=>{ if (localStorage.getItem("forge:share-tests")==="0") throw Error("Off before it was switched off"); if (!window.__nswpTest.controls.run("fg-costs-share")) throw Error("No switch"); });
    await page.waitForFunction(()=>localStorage.getItem("forge:share-tests")==="0");
    await page.reload(); await ready();
    assert.equal(await ev(()=>localStorage.getItem("forge:share-tests")),"0");
  }
  await Promise.all([page.waitForURL(origin+"/"),ev(()=>{window.__nswpTest.controls.run("back-to-forge");})]);
  assert.deepEqual(await witness(false),before);
  writeFileSync(prefix+".json",JSON.stringify({rows,result,sent,errors},null,2));
  assert.deepEqual(errors,[]);
  console.log("PASS",mode,result.list[0].line,sent.length,"pieces, live storage unchanged");
} finally { await browser.close(); }
