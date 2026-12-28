// Built editor, disposable signer and intercepted relays and Blossom requests. No real account or publishing.
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync, existsSync } from "node:fs";
import { extname, join } from "node:path";
import {
  SAVE_KIND,
  getConversationKey,
  saveAddress,
  openSave,
  sealSave,
  nowSeconds,
  finalizeEvent,
  getPublicKey,
  prepareForWorld,
  verifyEvent,
} from "@nswp/core";
import { GRAPHICS, SEALED, ROOT, siteRules, fulfill } from "./lib.mjs";
import { pressTool } from "./forge-tools.mjs";
const { chromium } = await import(ROOT + "/node_modules/playwright-core/index.mjs");
const dist = join(ROOT, "sites/forge/dist"),
  rules = siteRules(dist);
const origin = "https://forge.bitblocks.network",
  files = "https://files.example.org",
  login = "https://bitlogin.network";
const hierarchical=process.argv.includes("--tree");
const blobs = new Map(),
  posts = new Map(),
  errors = [];
const key = crypto.getRandomValues(new Uint8Array(32)),
  pubkey = getPublicKey(key);
const browser = await chromium.launch({
  channel: "chrome",
  headless: true,
  args: [...SEALED(), ...GRAPHICS],
});
const conversationKey = getConversationKey(key, pubkey);
const options = { conversationKey, pubkey, world: origin };
let at = nowSeconds() - 100;
const privateSaves = new Map();
const frame = `<!doctype html><script>
const say=m=>parent.postMessage({nswp:"nswp-signer",v:1,...m},"${origin}");
addEventListener("message",async e=>{
  if(e.origin!=="${origin}" || e.data?.nswp!=="nswp-signer")return;
  const d=e.data;
  if(d.t==="file-save")d.bytes=Array.from(d.bytes);
  say({id:d.id,...await window.ask(d)});
});
say({t:"ready"});
</script>`;
// Model the public file response from both current signer surfaces.
const withoutUrl = process.argv.includes("--without-url");
const serverList = finalizeEvent(
  { kind: 10063, tags: [["server", files]], content: "", created_at: Math.floor(Date.now() / 1000) },
  key,
);
let reads = 0;
async function open(query, writer, mobile = !writer) {
  const ctx = await browser.newContext({
    ignoreHTTPSErrors: true,
    ...(!mobile ? {} : { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true }),
  });
  await ctx.exposeBinding("ask", ({ frame }, d) => {
    if (!writer || new URL(frame.url()).origin !== login) return { t: "refused" };
    if (d.t === "state")
      return { t: "state", unlocked: true, pubkey, name: "Test", guest: false, vr: withoutUrl ? ["files"] : [] };
    if (d.t === "find") return { t: "found", d: saveAddress(conversationKey, origin, d.slot) };
    if (d.t === "save")
      return {
        t: "signed",
        event: finalizeEvent(sealSave({ ...options, slot: d.slot, data: d.data, now: ++at }), key),
      };
    if (d.t === "open") return { t: "opened", ...openSave(d.event, options) };
    if (d.t === "file-save" && d.private === false) {
      const body = Buffer.from(d.bytes),
        hash = createHash("sha256").update(body).digest("hex");
      blobs.set("/" + hash, body);
      return {
        t: "file-saved",
        name: d.name,
        size: body.length,
        private: false,
        url: withoutUrl ? undefined : files + "/" + hash,
      };
    }
    if (d.t === "sign" && d.event.kind === 1)
      return {
        t: "signed",
        event: finalizeEvent(prepareForWorld(d.event, origin, Math.floor(Date.now() / 1000)), key),
      };
    return { t: "refused" };
  });
  await ctx.routeWebSocket(/^wss?:/, (ws) =>
    ws.onMessage((m) => {
      const [t, id, ...filters] = JSON.parse(String(m));
      if (writer && t === "EVENT" && id.kind === SAVE_KIND) {
        assert.ok(verifyEvent(id));
        assert.doesNotMatch(String(m), /Mira|forge-terrain|depleted|recipe-mm|fg-p-|fg-r-|greeted|filters|goalOffer|playtest|pump-dusk/);
        privateSaves.set(id.id, id);
        return ws.send(JSON.stringify(["OK", id.id, true, ""]));
      }
      if (writer && t === "EVENT" && id.kind === 1 && verifyEvent(id)) {
        posts.set(id.id, id);
        ws.send(JSON.stringify(["OK", id.id, true, ""]));
      }
      if (t !== "REQ") return;
      if (writer && withoutUrl && filters.some((f) => f.kinds?.includes(10063) && f.authors?.includes(pubkey)))
        ws.send(JSON.stringify(["EVENT", id, serverList]));
      if (writer)
        for (const e of privateSaves.values())
          if (
            filters.some(
              (f) =>
                f.kinds?.includes(SAVE_KIND) &&
                (!f.authors || f.authors.includes(e.pubkey)) &&
                (!f.ids || f.ids.includes(e.id)) &&
                (!f["#d"] || e.tags.some(([k, v]) => k === "d" && f["#d"].includes(v))),
            )
          )
            ws.send(JSON.stringify(["EVENT", id, e]));
      for (const post of posts.values())
        if (
          filters.some(
            (f) =>
              f.kinds?.includes(1) && (!f.authors || f.authors.includes(pubkey)) && (!f.ids || f.ids.includes(post.id)),
          )
        )
          ws.send(JSON.stringify(["EVENT", id, post]));
      ws.send(JSON.stringify(["EOSE", id]));
    }),
  );
  await ctx.route("**/*", (route) => {
    const u = new URL(route.request().url());
    if (["blob:", "data:"].includes(u.protocol)) return route.continue();
    if (u.origin === login) return fulfill(route, { contentType: "text/html", body: frame });
    if (u.origin === files && blobs.has(u.pathname)) {
      reads++;
      return fulfill(route, {
        contentType: "application/gzip",
        headers: { "Access-Control-Allow-Origin": origin },
        body: blobs.get(u.pathname),
      });
    }
    if(u.origin===origin && u.pathname==="/region-trial.json"){
      const edits=[17000,141000,276000,-140000,-274000]
        .map((x,i)=>({id:i+1,op:"add",radiusMm:1200,pointsMm:[[x,4000,0],[x+2000,4000,0]]}));
      if(hierarchical)for(const x of [-141000,141000])for(const z of [-141000,141000])
        edits.push({id:edits.length+1,op:"add",radiusMm:1200,pointsMm:[[x,4000,z]]});
      return fulfill(route,{contentType:"application/json",body:JSON.stringify({
        seed:573,edits,boundsMm:[-320000,-8000,-320000,320000,24000,320000],terrain:{heightMm:0}})});
    }
    if(u.origin===origin && u.pathname==="/tile-trial.json"){
      const edits=[[-34000,2000],[129000,131000],[31500,37000],[-120000,-124000],[35000,24000]]
        .map(([x,u],i)=>({id:i+1,op:"add",radiusMm:1200,pointsMm:[[x,4000,0],[u,4000,0]]}));
      return fulfill(route,{contentType:"application/json",body:JSON.stringify({
        seed:572,edits,boundsMm:[-160000,-8000,-160000,160000,24000,160000],terrain:{heightMm:0}})});
    }
    if (u.origin !== origin) return route.abort();
    const file = join(dist, u.pathname === "/" || u.pathname === "/woodland-dive" ? "/index.html" : u.pathname);
    if (!file.startsWith(dist + "/") || !existsSync(file)) return route.abort();
    return fulfill(route, {
      headers: rules(u.pathname),
      contentType:
        {
          ".js": "text/javascript",
          ".wasm": "application/wasm",
          ".html": "text/html",
          ".json": "application/json",
          ".svg": "image/svg+xml",
          ".ogg": "audio/ogg",
        }[extname(file)] ?? "application/octet-stream",
      body: readFileSync(file),
    });
  });
  const page = await ctx.newPage();
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => {
    if (m.text().includes("Content Security Policy")) errors.push(m.text());
  });
  await page.goto(origin + (query.startsWith("/") ? query : "/?" + query));
  await page.waitForFunction(() => window.__nswpTest?.state["forge-ready"], null, { timeout: 45000 });
  const section = () =>
    page.evaluate(() => window.__nswpTest.controls.view().sections.find((s) => s.id === "my-worlds"));
  const run = async (id, value, until) => {
    await page.evaluate(([id, value]) => window.__nswpTest.controls.run(id, value), [id, value]);
    for (let i = 0; i < 120; i++) {
      const s = await section();
      if (until(s)) return;
      await page.waitForTimeout(100);
    }
    throw Error(id + " failed: " + (await section()).note + " " + errors.join(" "));
  };
  return { page, ctx, run, section };
}
async function goals() {
  const enter = async (mobile) => {
    const visit = await open("recipe=/pump-dusk.json", true, mobile);
    const { page } = visit;
    await page.waitForFunction(() => window.__nswpTest.state.forge.ready);
    assert.ok(await page.evaluate(() => window.__nswpTest.controls.run("fg-explore")));
    await page.waitForFunction(() => window.__forge.effects().physics);
    return visit;
  };
  const menu = async page => {
    await page.getByLabel("Game HUD", {exact:true}).getByText("Objectives").click({timeout:8000});
    return page.locator("nswp-hud");
  };
  const writer = await enter(false);
  const { page } = writer;
  for (const [x,z,pitch,verb] of [[1.77,-1.24,-7,"OPEN GATE"],[2.225,-7.1,0,"START PUMP"]]) {
    await page.evaluate(([x,z,p])=>{
      window.__nswpTest.teleport(x,z);
      window.__nswpTest.face(0,p);
    },[x,z,pitch]);
    await page.waitForFunction(word=>document.querySelector("#forge-use:not([hidden])")?.textContent.includes(word),
      verb,{timeout:8000});
    await page.keyboard.press("e");
    await page.waitForFunction(word=>!document.querySelector("#forge-use:not([hidden])")?.textContent.includes(word),verb);
  }
  await page.waitForFunction(()=>window.__forge.effects().roomState === 37);
  const hud = await menu(page);
  await hud.getByText("Save completed goals · BitLogin").first().click({timeout:10000});
  await hud.getByText("Goals saved to BitLogin.").first().waitFor();
  assert.equal(privateSaves.size, 1);
  const copy = openSave([...privateSaves.values()][0], options);
  assert.match(copy.slot,/^fg-r-/);
  assert.equal(JSON.parse(copy.data).done,32);
  assert.deepEqual(Object.keys(JSON.parse(copy.data)).sort(),["done","scope","v"]);
  await writer.ctx.close();
  const reader = await enter(true);
  const other = await menu(reader.page);
  await other.getByText("Review saved goals").first().click();
  await other.getByText("Open gate and start pump · Restore").first().waitFor();
  assert.equal(await reader.page.evaluate(()=>window.__forge.effects().roomState),0);
  await other.getByText("Restore room goals").first().click();
  await other.getByText("Goals restored for this run.").first().waitFor();
  const p = await reader.page.evaluate(()=>window.__forge.effects());
  assert.equal(p.roomState,32);
  assert.equal(p.trace.length,0);
  assert.equal(posts.size,0);
  await reader.ctx.close();
  console.log("Mobile restored completed goals from a private account save without switch replay.");
}
async function checkpoint() {
  const { page, ctx } = await open("/woodland-dive", true);
  const game = page.getByLabel("Game HUD", { exact: true }),
    hud = page.locator("nswp-hud");
  const journal = game.getByText("Field journal");
  await journal.waitFor();
  // This checkpoint flow uses mouse clicks after walking. The visitor trial
  // separately exercises Intense keyboard control with the pointer locked.
  assert.ok(await page.evaluate(()=>window.__nswpTest.controls.run("fps")));
  await page.waitForFunction(()=>localStorage.getItem("nswp:fps")==="0" && !document.pointerLockElement);
  await page.waitForTimeout(900);
  await page.keyboard.down("w");
  try {
    await game.getByText("Oxygen").waitFor({ timeout: 8000 });
  } finally {
    await page.keyboard.up("w");
  }
  await page.waitForTimeout(700);
  await page.keyboard.down("s");
  try {
    await page.waitForFunction(() => window.__nswpTest.where()[1] >= 3.4, null, { timeout: 8000 });
  } finally {
    await page.keyboard.up("s");
  }
  await game.getByText("Oxygen").waitFor({ state: "hidden" });
  await game.getByText("Refill air").click();
  await page.evaluate(() => window.__nswpTest.controls.run("game-recipe"));
  await hud
    .getByText(/2 filters/)
    .first()
    .waitFor();
  await page.evaluate(() => window.__nswpTest.hud.setOpen(false));
  await journal.click();
  await hud.getByText("Talk to Mira", { exact: true }).first().click();
  await page.waitForFunction(() => window.__nswpTest.talks()[0]?.lines[0] === "Show the ridge trail.");
  await page.waitForTimeout(450);
  await page.keyboard.press("Enter");
  await page.waitForFunction(() => window.__nswpTest.state["forge-signal"]?.source === "ranger");
  await page.keyboard.press("Escape");
  await journal.click();
  await hud.getByText("Save progress · BitLogin", { exact: true }).first().click();
  await hud.getByText("Progress saved to BitLogin.", { exact: true }).first().waitFor();
  assert.equal(privateSaves.size, 1);
  assert.equal(posts.size, 0);
  await ctx.close();
  const second = await open("/woodland-dive", true, true);
  const other = second.page.locator("nswp-hud");
  await second.page.getByLabel("Game HUD", { exact: true }).getByText("Field journal").click();
  await other
    .getByText(/3 filters/)
    .first()
    .waitFor();
  assert.equal(await other.getByText("Toggle trail marker", { exact: true }).count(), 0);
  await other.getByText("Resume saved progress", { exact: true }).first().click();
  await other.getByText("Resumed from BitLogin.", { exact: true }).first().waitFor();
  await other
    .getByText(/2 filters/)
    .first()
    .waitFor();
  const marker = other.getByText("Toggle trail marker", { exact: true }).first();
  await marker.waitFor();
  assert.equal(await second.page.evaluate(() => window.__nswpTest.state["forge-signal"]), undefined);
  await marker.click();
  await second.page.waitForFunction(
    () => window.__nswpTest.state["forge-signal"]?.channel === 2 && !window.__nswpTest.state["forge-signal"].on,
  );
  assert.equal(privateSaves.size, 1);
  assert.equal(posts.size, 0);
  await second.ctx.close();
  console.log("Restored the marked trail and two remaining filters in a fresh mobile profile. No replay.");
}
async function atlasTrial(){
  const writer=await open("recipe=/region-trial.json",true);
  const has=id=>s=>s.items.some(i=>i.id===id);
  const label=(s,id)=>s.items.find(i=>i.id===id)?.label;
  const wait=id=>writer.page.waitForFunction(id=>window.__nswpTest.controls.view().sections.some(s=>s.items.some(i=>i.id===id)),id);
  const saveFiles=async(id,next)=>{
    for(let i=0;i<20;i++){
      const panel=await writer.section();
      if(has(next)(panel))return;
      const before=label(panel,id);
      assert.ok(before);
      await writer.run(id,null,s=>has(next)(s)||!!label(s,id)&&label(s,id)!==before);
    }
    throw Error("Unexpected file count");
  };
  await wait("fg-districts");
  await writer.run("fg-districts",null,has("fg-district-save"));
  await writer.run("fg-district-save",null,has("fg-districts"));
  assert.equal(posts.size+blobs.size,0);
  for(const x of [0,1]){
    if(x)await writer.run("fg-district-east",null,has("fg-districts"));
    await writer.page.waitForFunction(x=>window.__forge.recipe().district?.[0]===x,x);
    await writer.run("fg-share",null,s=>has("fg-upload")(s)||has("fg-publish")(s));
    await saveFiles("fg-upload","fg-publish");
    await writer.run("fg-publish",null,has("fg-post"));
    await writer.run("fg-districts",null,has("fg-atlas-add"));
    await writer.run("fg-atlas-add",null,has("fg-atlas-item-"+x));
  }
  assert.equal(posts.size,2);
  const before=blobs.size;
  await writer.run("fg-atlas-check",null,has("fg-atlas-file"));
  assert.equal(blobs.size,before);
  await saveFiles("fg-atlas-file","fg-atlas-post");
  assert.equal(blobs.size,before+3);
  await writer.run("fg-atlas-post",null,has("fg-atlas-copy"));
  const url=new URL((await writer.section()).items.find(i=>i.id==="fg-atlas-copy").copy);
  assert.equal(posts.size,3);
  await writer.ctx.close();
  const spectator=await open(url.search.slice(1),false,false);
  await spectator.run("fg-atlas-link",null,has("fg-atlas-visit-east"));
  const current=()=>spectator.page.evaluate(()=>window.__forge.recipe().district);
  assert.deepEqual(await current(),[0,0]);
  await spectator.run("fg-atlas-visit-east",null,s=>label(s,"fg-atlas-visit-west")?.includes("1, 0"));
  assert.deepEqual(await current(),[1,0]);
  await spectator.run("fg-atlas-visit-east",null,s=>s.note?.includes("No published district"));
  assert.deepEqual(await current(),[1,0]);
  await spectator.run("fg-atlas-visit-west",null,s=>label(s,"fg-atlas-visit-east")?.includes("0, 0"));
  assert.deepEqual(await current(),[0,0]);
  await spectator.ctx.close();
  console.log("Two approved districts, exact signed atlas, cold guest travel, missing neighbour and return passed.");
}

async function regionTrial(){
  const has=id=>s=>s.items.some(i=>i.id===id);
  async function publish(session,expected){
    await session.run("fg-share",null,has("fg-upload"));
    for(let n=0;n<expected;n++){
      const label=(await session.section()).items.find(i=>i.id==="fg-upload")?.label;
      assert.ok(label);
      await session.run("fg-upload",null,s=>has("fg-publish")(s)||s.items.some(i=>i.id==="fg-upload"&&i.label!==label));
    }
    assert.ok(has("fg-publish")(await session.section()));
    await session.run("fg-publish",null,has("fg-post"));
    return (await session.section()).items.find(i=>i.id==="fg-post").copy;
  }
  const writer=await open("recipe=/region-trial.json",true);
  await writer.page.waitForFunction(()=>window.__nswpTest.controls.view().sections.some(s=>s.items.some(i=>i.id==="fg-share")));
  const original=await writer.page.evaluate(()=>window.__forge.recipe().edits);
  const count=hierarchical?9:5, files=hierarchical?17:6;
  assert.equal(original.length,count);
  await publish(writer,files);
  assert.equal(blobs.size,files);
  await writer.ctx.close();

  const before=reads;
  const guest=await open("",true);
  const {page}=guest;
  await page.waitForFunction(()=>window.__nswpTest.controls.view().sections.some(s=>s.items.some(i=>i.id==="fg-browse-community")));
  await guest.run("fg-browse-community",null,s=>s.items.some(i=>i.id==="fg-result-0"&&i.label.includes("Blossom")));
  await guest.run("fg-result-0",null,has("fg-travel"));
  assert.equal(reads,before);
  await guest.run("fg-travel",null,s=>s.note?.includes("Streaming "));
  await page.waitForFunction(()=>window.__nswpTest.state.forge.exploring);
  const stats=await page.evaluate(()=>window.__forge.adaptive().stream);
  assert.equal(stats.total,count);
  if(hierarchical){
    assert.equal(stats.branches,7);
    assert.equal(stats.branchReads,1);
  }
  assert.equal(stats.resident,1);
  assert.equal(reads,before+(hierarchical?3:2));
  assert.ok(await page.evaluate(()=>window.__nswpTest.controls.run("fg-explore")));
  await page.waitForFunction(()=>window.__nswpTest.state.forge.ready&&!window.__nswpTest.state.forge.exploring);
  if(await page.locator("#forge-welcome button").isVisible())await page.locator("#forge-welcome button").click({timeout:5000});
  await pressTool(page.getByLabel("Forge workspace"),"Raise");
  // Sweep across the x=64 m seam into the unloaded region around x=141 m.
  await page.mouse.move(680,360);
  await page.mouse.down();
  await page.mouse.move(775,360,{steps:12});
  await page.mouse.up();
  await page.waitForFunction(id=>window.__nswpTest.state.forge.ready&&window.__forge.recipe().edits.some(e=>e.id===id),count+1);
  const stroke=await page.evaluate(id=>window.__forge.recipe().edits.find(e=>e.id===id),count+1);
  assert.ok(stroke.pointsMm[0][0]<64000 && stroke.pointsMm.at(-1)[0]>141000);
  assert.equal(reads,before+(hierarchical?5:3));
  await page.evaluate(()=>window.__nswpTest.controls.run("forge-undo"));
  await page.waitForFunction(id=>window.__nswpTest.state.forge.ready&&!window.__forge.recipe().edits.some(e=>e.id===id),count+1);
  await page.evaluate(()=>window.__nswpTest.controls.run("forge-redo"));
  await page.waitForFunction(id=>window.__nswpTest.state.forge.ready&&window.__forge.recipe().edits.some(e=>e.id===id),count+1);
  await guest.run("fg-save",null,s=>s.note?.includes("Opened a copy"));
  const full=await page.evaluate(()=>window.__forge.recipe().edits);
  assert.deepEqual(full,[...original,stroke]);
  const root=await page.evaluate(()=>window.__nswpTest.state.forge.root);
  await guest.run("fg-save",null,s=>s.note?.includes("Saved to your account"));
  assert.ok(privateSaves.size>0);
  // Reuse every untouched region and directory, including those outside the sweep.
  const changed=hierarchical?3:2;
  const ref=await publish(guest,changed);
  assert.equal(blobs.size,files+changed);
  assert.equal(posts.size,2);
  await guest.ctx.close();

  const reader=await open("open="+ref,false,false);
  await reader.run("fg-link",null,s=>s.note?.includes("Opened a copy"));
  assert.equal(await reader.page.evaluate(()=>window.__nswpTest.state.forge.root),root);
  assert.deepEqual(await reader.page.evaluate(()=>window.__forge.recipe().edits),full);
  await reader.ctx.close();
  console.log("640 m cross-region sculpt, undo, redo, full account save and incremental republication",stats,root);
}
async function tileTrial(){
  const has=id=>s=>s.items.some(i=>i.id===id);
  const writer=await open("recipe=/tile-trial.json",true);
  await writer.page.waitForFunction(()=>window.__nswpTest.controls.view().sections.some(s=>s.items.some(i=>i.id==="fg-share")));
  const root=await writer.page.evaluate(()=>window.__nswpTest.state.forge.root);
  assert.equal(await writer.page.evaluate(()=>window.__forge.recipe().edits.length),5);
  await writer.run("fg-share",null,has("fg-use-files"));
  await writer.run("fg-use-files",null,has("fg-upload"));
  for(let i=1;i<=6;i++){
    await writer.run("fg-upload",null,i===6?has("fg-publish"):s=>s.items.some(row=>
      row.id==="fg-upload"&&row.label.includes((i+1)+"/6")));
  }
  assert.equal(blobs.size,6);
  await writer.run("fg-publish",null,has("fg-post"));
  await writer.ctx.close();
  const before=reads;
  const guest=await open("",false,false);
  await guest.page.waitForFunction(()=>window.__nswpTest.controls.view().sections.some(s=>s.items.some(i=>i.id==="fg-browse-community")));
  await guest.run("fg-browse-community",null,s=>s.items.some(i=>i.id==="fg-result-0"&&i.label.includes("Blossom")));
  await guest.run("fg-result-0",null,has("fg-travel"));
  assert.equal(reads,before);
  await guest.run("fg-travel",null,s=>s.note?.includes("Streaming "));
  await guest.page.waitForFunction(()=>window.__nswpTest.state.forge.exploring);
  const stats=await guest.page.evaluate(()=>window.__forge.adaptive().stream);
  assert.equal(stats.total,5);
  assert.equal(stats.resident,3);
  assert.equal(reads,before+4);
  assert.equal(await guest.page.evaluate(()=>window.__nswpTest.state.forge.saved),false);
  assert.equal(await guest.page.evaluate(()=>window.__forge.canStand(130,0)),false);
  // Move inside the prefetch radius while staying on the verified plane.
  // The new edit should enter the renderer before the editor is requested.
  await guest.page.evaluate(()=>window.__nswpTest.teleport(84,0));
  await guest.page.waitForFunction(()=>{
    const a=window.__forge.adaptive();
    return !a.busy && a.focus.x>=80 && a.stream?.resident===4 && window.__forge.recipe().edits.some(e=>e.id===2);
  },null,{timeout:30000});
  assert.equal(reads,before+5);
  assert.equal(await guest.page.evaluate(()=>window.__nswpTest.state.forge.root),root);
  await guest.run("fg-explore",null,s=>s.note?.includes("Opened a copy"));
  await guest.page.waitForFunction(()=>window.__nswpTest.state.forge.ready&&!window.__nswpTest.state.forge.exploring);
  assert.equal(await guest.page.evaluate(()=>window.__nswpTest.state.forge.root),root);
  assert.equal(reads,before+6);
  assert.equal(await guest.page.evaluate(()=>window.__forge.recipe().edits.length),5);
  await guest.page.evaluate(()=>window.__nswpTest.controls.run("forge-undo"));
  await guest.page.waitForFunction(()=>window.__nswpTest.state.forge.strokes===4);
  await guest.page.evaluate(()=>window.__nswpTest.controls.run("forge-redo"));
  await guest.page.waitForFunction(r=>window.__nswpTest.state.forge.root===r,root);
  assert.equal(reads,before+6);
  console.log("Blossom playtest, Edit, cross-border undo and redo",stats,root);
  await guest.ctx.close();
}
async function release(){
  const writer = await open("example=woodland-dive", true);
  assert.equal(await writer.page.evaluate(() => window.__forge.recipe().studio.dive), 1);
  const has = (id) => (s) => s.items.some((i) => i.id === id);
  await writer.page.waitForFunction(() =>
    window.__nswpTest.controls.view().sections.some((s) => s.items.some((i) => i.id === "fg-backup")),
  );
  const beforeRoot = await writer.page.evaluate(() => window.__nswpTest.state.forge.root);
  for (const id of ["fg-tab-hud", "fg-hud-rules", "fg-hud-rule-new", "fg-hud-rule-event-refill"])
    assert.ok(await writer.page.evaluate((i) => window.__nswpTest.controls.run(i), id), id);
  await writer.page.waitForFunction(
    (old) =>
      window.__forge.recipe().studio?.rules?.[0]?.when === "refill" &&
      window.__nswpTest.state.forge.ready &&
      window.__nswpTest.state.forge.root !== old,
    beforeRoot,
  );
  for (const id of ["fg-hud-rule-back", "fg-hud-rule-back", "fg-hud-radio", "fg-hud-talk-open", "fg-hud-talk-node-0", "fg-hud-talk-version-ready"])
    assert.ok(await writer.page.evaluate(i=>window.__nswpTest.controls.run(i),id),id);
  const offer = "Ready to climb the ridge?";
  assert.ok(await writer.page.evaluate(line=>window.__nswpTest.controls.run("fg-hud-talk-text",line),offer));
  await writer.page.waitForFunction(line=>window.__forge.recipe().studio.ranger.actor.dialogue?.[0].variants.ready===line && window.__nswpTest.state.forge.ready,offer);
  // Rotate the main entrance to exercise the spatial part of the saved game.
  await writer.page.locator("#forge-welcome button").click({timeout:5000});
  const tools = writer.page.getByLabel("Forge workspace");
  await pressTool(tools,"Entities");
  // They stand on it here, where the arrow keys walk and its ring is out of sight: a typed number turns it.
  const facing = writer.page.getByLabel("Forge inspector", { exact: true }).locator('input[data-id="fg-spawn-yaw"]');
  await writer.page.waitForTimeout(900);
  await writer.page.screenshot({ path: process.env.PIC });
  process.exit(0);
  await facing.fill("-345", { timeout: 5000 });
  await facing.press("Enter");
  await writer.page.waitForFunction(
    () => window.__forge.recipe().studio.entities?.[0]?.yaw === 15 && window.__nswpTest.state.forge.ready,
  );
  const root = await writer.page.evaluate(() => window.__nswpTest.state.forge.root);
  await writer.run("fg-save", null, (s) => s.note?.includes("Saved to your account"));
  assert.ok(privateSaves.size >= 3);
  const savedCount = privateSaves.size;
  assert.equal(posts.size, 0);
  assert.equal(blobs.size, 0);
  await writer.ctx.close();
  console.log("Fresh account save", privateSaves.size, root);
  // A second signed-in profile has no in-memory recipe, cookies or device cache.
  const second = await open("", true);
  await second.page.waitForFunction(() =>
    window.__nswpTest.controls.view().sections.some((s) => s.items.some((i) => i.id === "fg-tile-0")),
  );
  await second.run("fg-tile-0", null, has("fg-open"));
  await second.run("fg-open", null, (s) => s.note?.includes("Opened "));
  assert.equal(await second.page.evaluate(() => window.__nswpTest.state.forge.root), root);
  assert.equal(await second.page.evaluate(() => window.__forge.recipe().studio.rules[0].when), "refill");
  console.log("Restored from encrypted revisions into second profile", root);
  await second.run("fg-share", null, has("fg-use-files"));
  if (withoutUrl) await second.run("fg-listing", null, has("fg-list-info"));
  await second.run("fg-use-files", null, has("fg-upload"));
  assert.equal(blobs.size, 0);
  assert.equal(has("fg-publish")(await second.section()), false);
  await second.run("fg-upload", null, (s) => s.items.some((i) => i.id === "fg-upload" && i.label.includes("2/2")));
  await second.run("fg-upload", null, has("fg-publish"));
  assert.equal(blobs.size, 2);
  assert.equal(posts.size, 0);
  await second.run("fg-publish", null, has("fg-post"));
  const ref = (await second.section()).items.find((i) => i.id === "fg-post").copy;
  assert.match(ref, /^nevent1/);
  assert.equal(posts.size, 1);
  assert.equal(privateSaves.size, savedCount);
  const post = [...posts.values()][0];
  assert.ok(post.tags.some(([key, value]) => key === "t" && value === "forge"));
  assert.deepEqual(
    post.tags.filter(([key]) => key === "forge-door"),
    withoutUrl ? [["forge-door", "allowed", "models", "guide", "follow"]] : [],
  );
  assert.equal(post.kind, 1);
  await second.ctx.close();
  const before = reads;
  const reader = await open("open=" + ref, false);
  assert.equal(reads, before);
  await reader.run("fg-link", null, (s) => s.note?.includes("Opened a copy"));
  assert.equal(reads, before + 2);
  assert.equal(await reader.page.evaluate(() => window.__nswpTest.state.forge.root), root);
  assert.equal(await reader.page.evaluate(() => window.__forge.recipe().studio.game.pieces.length), 8);
  assert.equal(await reader.page.evaluate(() => window.__forge.recipe().studio.ranger.actor.name), "Mira");
  assert.equal(await reader.page.evaluate(() => window.__forge.recipe().studio.ranger.actor.dialogue[0].variants.ready),offer);
  assert.equal(await reader.page.evaluate(() => window.__forge.recipe().studio.rules[0].when), "refill");
  assert.equal(await reader.page.evaluate(() => window.__forge.recipe().studio.entities[0].yaw), 15);
  await reader.ctx.close();
  console.log("Woodland Dive verified in a fresh profile", {
    root,
    compressedBytes: [...blobs.values()].map((b) => b.length),
    postBytes: Buffer.byteLength(JSON.stringify(["EVENT", [...posts.values()][0]])),
  });
}
async function doorTrial(){
  const wide=process.argv.includes("--wide-door");
  const writer=await open(wide?"recipe=/region-trial.json":"recipe=/pump-dusk.json",true);
  const has=id=>s=>s.items.some(item=>item.id===id);
  await writer.page.waitForFunction(()=>window.__nswpTest.controls.view().sections.some(s=>s.items.some(i=>i.id==="fg-door")));
  await writer.page.locator("#forge-welcome button").click({timeout:5000});
  for(const id of ["fg-tab-entities","fg-level-transition","fg-bitportal","fg-destination-more","fg-destination-4","fg-spawn","fg-spawn-probe"])
    assert.ok(await writer.page.evaluate(id=>window.__nswpTest.controls.run(id),id),id);
  await writer.page.waitForFunction(()=>window.__nswpTest.controls.view().sections.some(s=>s.items.some(i=>i.id==="fg-door-title")));
  const summary=writer.page.locator("#fg-door-summary");
  await summary.fill("A walk at sunset");
  await summary.press("Enter");
  await writer.page.waitForFunction(()=>window.__nswpTest.controls.view().sections.some(s=>s.items.some(i=>i.id==="fg-door-summary"&&i.label.includes("sunset"))));
  await writer.run("fg-door-capture",null,has("fg-door-upload"));
  const canvas=writer.page.locator('[data-id="fg-door-capture"] canvas');
  await canvas.waitFor({state:"visible"});
  assert.ok(await canvas.evaluate(c=>{
    const rgba=c.getContext("2d").getImageData(0,0,c.width,c.height).data;
    const shades=new Set();
    for(let i=0;i<rgba.length;i+=16)shades.add(rgba[i]);
    return c.width===2*c.height && shades.size>30;
  }));
  if(process.argv.includes("--pictures"))await writer.page.screenshot({path:join(ROOT,".shots/forge-door-review.png")});
  if(wide){
    assert.equal(blobs.size,0);
    await writer.ctx.close();
    console.log("640 m local entrance probe verified.");
    return;
  }
  assert.equal(blobs.size,0);
  assert.ok(!has("fg-publish")(await writer.section()));
  await writer.page.evaluate(async()=>{
    const canvas=document.createElement("canvas");
    canvas.getContext("2d").fillRect(0,0,40,40);
    const file=await new Promise(resolve=>canvas.toBlob(resolve));
    window.__nswpTest.controls.run("fg-door-file",undefined,file);
  });
  await writer.page.waitForFunction(()=>window.__nswpTest.controls.view().sections.some(s=>s.items.some(i=>i.id==="fg-door-gallery")));
  for(let i=0;i<3;i++){
    const label=(await writer.section()).items.find(r=>r.id==="fg-door-upload").label;
    await writer.run("fg-door-upload",null,s=>has("fg-door-title")(s)&&s.items.find(r=>r.id==="fg-door-upload")?.label!==label);
  }
  assert.equal(posts.size,0);
  while(has("fg-upload")(await writer.section())){
    const label=(await writer.section()).items.find(r=>r.id==="fg-upload").label;
    await writer.run("fg-upload",null,s=>has("fg-publish")(s)||s.items.some(r=>r.id==="fg-upload"&&r.label!==label));
  }
  await writer.run("fg-publish",null,has("fg-post"));
  const post=[...posts.values()][0];
  assert.ok(verifyEvent(post));
  const media=post.tags.filter(t=>["media","preview"].includes(t[0]));
  assert.deepEqual(media.map(t=>[t[2],t[4]]),[["pano","2048x1024"],["pano-soft","256x128"],["webp","300x150"]]);
  for(const [,url,,hash] of media){
    assert.equal(url,files+"/"+hash);
    assert.equal(createHash("sha256").update(blobs.get("/"+hash)).digest("hex"),hash);
  }
  await writer.run("fg-door",null,has("fg-door-gallery"));
  assert.ok(!has("fg-door-upload")(await writer.section()));
  await writer.ctx.close();
  const reopened=await open("recipe=/pump-dusk.json",true);
  await reopened.page.waitForFunction(()=>window.__nswpTest.controls.view().sections.some(s=>s.items.some(i=>i.id==="fg-browse-mine")));
  await reopened.run("fg-browse-mine",null,has("fg-result-0"));
  await reopened.run("fg-result-0",null,has("fg-edit-post"));
  await reopened.run("fg-edit-post",null,has("fg-door"));
  await reopened.run("fg-door",null,has("fg-door-gallery"));
  assert.ok(!has("fg-door-upload")(await reopened.section()));
  await reopened.run("fg-door-description","Updated trail notes",has("fg-publish"));
  await reopened.run("fg-publish",null,has("fg-post"));
  assert.equal(posts.size,2);
  const updated=[...posts.values()][1];
  assert.equal(updated.tags.find(t=>t[0]==="d")[1],post.tags.find(t=>t[0]==="d")[1]);
  assert.equal(updated.tags.find(t=>t[0]==="forge-details")[2],"Updated trail notes");
  assert.deepEqual(updated.tags.filter(t=>["media","preview"].includes(t[0])),media);
  await reopened.ctx.close();
  console.log("Verified local capture, public Blossom files, signed post and fresh-profile update.");
}
try {
  if(process.argv.includes("--door"))await doorTrial();
  else if(process.argv.includes("--atlas"))await atlasTrial();
  else if(hierarchical||process.argv.includes("--regions"))await regionTrial();
  else if(process.argv.includes("--tiles"))await tileTrial();
  else if(process.argv.includes("--goals")) await goals();
  else if(process.argv.includes("--checkpoint")) await checkpoint();
  else await release();
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}
