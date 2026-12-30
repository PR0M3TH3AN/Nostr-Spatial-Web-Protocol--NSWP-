// The Forge (sites/forge), as built by its own build (node sites/forge/build.mjs), under its own rules: sculpted at a
// desk by real mouse presses and in a made-up headset (iwer) by its trigger, undone and redone, and reopened from
// its hash, on this device and in a clean one.
//
//   - Desk: Add ground and Dig by real presses on its toolbar; a drag on the hills adds a hill, another digs a cave; the
//     state root changes with each stroke and goes back with Ctrl+Z, forward with Ctrl+Y; a big stroke over the
//     visitor's own head brings them up out of the rock.
//   - Walking: the terrain is followed (eased) while they move, and kept while they stand and sculpt.
//   - Headset: into it by a real press of Enter VR; the right hand points at the hills and its trigger is held while
//     it sweeps: one stroke, and the visitor is not stepped to where it points.
//   - Reopen: the same page again with ?root=<hash> (kept on this device) gives the same root; a clean context given
//     the recipe as a file (?recipe=) gives the same root and the same terrain, sample for sample (a digest of every
//     chunk's field).
//   - No page errors anywhere; the laptop's mesh times are printed (each chunk, each stroke).
//
// What is real: the Forge as built, its rules, the kit, the presses. Made up: the headset, and every relay (nothing
// is sent anywhere: every address but the made-up site is refused, every socket answered here).
//
//   node sites/forge/build.mjs && npm run trial -- trials/forge.mjs
//   npm run trial -- trials/forge.mjs --test-links   (My Worlds benchmarks and draft recovery)
//   npm run trial -- trials/forge.mjs --orbit    (airless sky and free flight)
//   npm run trial -- trials/forge.mjs --sky      (editor orbit, lighting and stereo)
//   npm run trial -- trials/forge.mjs --budget   (stereo draw counts, blank, oak and dive)
import {isDeepStrictEqual} from "node:util";
import {
  buildItem,
  finalizeEvent,
  getConversationKey,
  getPublicKey,
  getTagValue,
  openSave,
  saveAddress,
  sealSave,
  SAVE_KIND,
  verifyEvent, parseItem, howHeld,
} from "@nswp/core";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { extname, join, normalize } from "node:path";
import { GRAPHICS, SEALED, SOFTWARE, ROOT as NSWP, SHOTS, siteRules, fulfill } from "./lib.mjs";
import { wristWay, goTo, onGrid, reveal, pressTool, takeEntrance, openPart, roomPage, transform } from "./forge-tools.mjs";
const pw = await import(`${NSWP}/node_modules/playwright-core/index.mjs`);

const LARGE=process.argv.includes("--stress640");
const STRESS=LARGE||process.argv.includes("--stress");
// The browser is sealed. Serve local files at the exact opt-in origin.
const WORLD = STRESS || process.argv.includes("--test-links") || process.argv.includes("--editor-errors") ? "https://forge.bitblocks.network" : "https://forge.test";
const DIST = process.env.FORGE_BENCH_DIST || join(NSWP, "sites", "forge", "dist");
const IWER = readFileSync(join(NSWP, "node_modules", "iwer", "build", "iwer.min.js"), "utf8");
const TYPES = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".json": "application/json",
  ".css": "text/css",
  ".png": "image/png",
  ".svg": "image/svg+xml",
  ".glb": "model/gltf-binary",
  ".ogg": "audio/ogg",
  ".webp": "image/webp",
};
if (!existsSync(join(DIST, "app.js"))) throw new Error("Build the Forge first: node sites/forge/build.mjs");
mkdirSync(SHOTS, { recursive: true });

/** STEREO=1: the made-up headset draws both eyes, as a Quest does (twice the drawing; the default draws one). */
const STEREO = STRESS || process.env.STEREO === "1" || process.argv.includes("--sky") || process.argv.includes("--highlands") || process.argv.includes("--split") || process.argv.includes("--budget") || process.argv.includes("--pump");
const results = {};
const fail = [];
const shots = [];
const check = (name, ok, got) => {
  results[name] = ok ? "ok" : { failed: got ?? null };
  if (!ok) fail.push(name);
  // As it goes, so that a run cut short still says how far it came. The full answer is printed at the end.
  console.error((ok ? "ok   " : "FAIL ") + name);
};
const asked = new Set();
/** Recipes served as files, by path: what a clean context is given. */
const files = new Map();

setTimeout(
  () => {
    console.error("forge: over nine minutes, stopped: something waited with no end");
    process.exit(2);
  },
  9 * 60 * 1000,
).unref();

const fernBench=process.argv.includes("--fern-bench");
if(fernBench&&(!process.argv.includes("--fern-falls")||!process.argv.includes("--vulkan")||STRESS||process.env.FORGE_BENCH_OUT))
  throw Error("Use --fern-bench with --fern-falls --vulkan only");
// Optional local GPU run. Keep the same origin seal and assertions on either backend.
const graphics = [...(process.argv.includes("--vulkan") ? GRAPHICS : SOFTWARE)];
// Uncapped throughput is a separate diagnostic. Never mix it into the
// calibrated Bellwater route or change the settings in a user's browser.
if (process.argv.includes("--uncapped-spawn")) {
  if (!process.argv.includes("--loaded-map") || !process.argv.includes("--spawn-timing") ||
      !process.argv.includes("--vulkan") || process.env.FORGE_BENCH_OUT || STRESS)
    throw Error("Use --uncapped-spawn only with --loaded-map FILE --spawn-timing --vulkan");
  graphics.push("--disable-frame-rate-limit");
  console.log("Uncapped desktop throughput only");
}
if(fernBench)graphics.push("--disable-frame-rate-limit");
const browser = await pw.chromium.launch({ channel: "chrome", headless: true, args: [...SEALED(), ...graphics] });

// Two independent browser profiles. Only the test signer and the encrypted events are shared.
const secret = crypto.getRandomValues(new Uint8Array(32));
const pubkey = getPublicKey(secret);
const conversationKey = getConversationKey(secret, pubkey);
const events = new Map();
const testSigner = `<!doctype html><script>
const say=m=>parent.postMessage({nswp:"nswp-signer",v:1,...m},"https://forge.test");
addEventListener("message",async e=>{
  if(e.origin!=="https://forge.test" || e.data?.nswp!=="nswp-signer")return;
  const d=e.data;
  const answer=await window.__forgeSigner(d);
  say({id:d.id,...answer});
});
say({t:"ready"});
</script>`;
const itemRequests=[];
async function context(headset = false, mobile = false, account = false) {
  const ctx = await browser.newContext({
    ignoreHTTPSErrors: true,
    ...(mobile ? { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true } : { viewport: { width: headset && process.env.FORGE_BENCH_OUT && process.env.FORGE_BENCH_PROFILE?.startsWith("wide-") ? 1400 : 1100, height: 700 } }),
  });
  if (account)
    await ctx.exposeBinding("__forgeSigner", ({ frame }, d) => {
      if (new URL(frame.url()).origin !== "https://bitlogin.network") return { t: "refused" };
      if (d.t === "state") return { t: "state", unlocked: true, pubkey, name: "Test", guest: false };
      if(d.t==="item"){
        const bytes=Buffer.from(Object.values(d.model.bytes));
        const sha256=createHash("sha256").update(bytes).digest("hex");
        const note=buildItem({...d.item,model:{sha256,url:"https://files.test/"+sha256+".glb"},now:Math.floor(Date.now()/1000)});
        if(!note||bytes.toString("ascii",0,4)!=="glTF")throw Error("Bad Studio item");
        const event=finalizeEvent(note,secret);
        itemRequests.push(event);
        return {t:"signed",event};
      }
      if (d.t === "find") return { t: "found", d: saveAddress(conversationKey, WORLD, d.slot) };
      if (d.t === "save")
        return {
          t: "signed",
          event: finalizeEvent(sealSave({ conversationKey, world: WORLD, slot: d.slot, data: d.data, now: Date.now() / 1000 }), secret),
        };
      if (d.t === "open" && verifyEvent(d.event)) {
        const value = openSave(d.event, { conversationKey, world: WORLD, pubkey });
        if (value) return { t: "opened", ...value };
      }
      return { t: "refused" };
    });
  if (headset)
    await ctx.addInitScript(
      `${IWER}; window.__xr = new IWER.XRDevice(IWER.metaQuest3, { stereoEnabled: ${STEREO || process.argv.includes("--stereo")} }); window.__xr.installRuntime({ forceInstall: true }); ${process.env.FORGE_BENCH_OUT?"("+timeApp.toString()+")()":""}`,
    );
  function timeApp(){
    // Time the app's XR callback independently of IWER's own GL readbacks.
    const original=XRSession.prototype.requestAnimationFrame;
    XRSession.prototype.requestAnimationFrame=function(cb){
      return original.call(this,function(...args){
        const m=window.__routeMeter, start=performance.now(), count=m?.frames.length;
        try{return cb.apply(this,args);}
        finally{if(m && m.frames.length>count)m.frames.at(-1)[4]=performance.now()-start;}
      });
    };
  }
  await ctx.routeWebSocket(/^wss?:\/\//, (ws) =>
    ws.onMessage((m) => {
      let msg;
      try {
        msg = JSON.parse(String(m));
      } catch {
        return;
      }
      if (account && msg[0] === "EVENT" && msg[1].kind === SAVE_KIND && verifyEvent(msg[1])) {
        const event = msg[1];
        events.set(getTagValue(event, "d"), event);
        ws.send(JSON.stringify(["OK", event.id, true, ""]));
      }
      if (account && msg[0] === "REQ") {
        for (const e of events.values()) {
          if (
            msg
              .slice(2)
              .some(
                (f) =>
                  f.kinds?.includes(e.kind) &&
                  f.authors?.includes(e.pubkey) &&
                  (!f.ids || f.ids.includes(e.id)) &&
                  (!f["#d"] || f["#d"].includes(getTagValue(e, "d"))),
              )
          )
            ws.send(JSON.stringify(["EVENT", msg[1], e]));
        }
      }
      if (msg[0] === "REQ") ws.send(JSON.stringify(["EOSE", msg[1]]));
    }),
  );
  await ctx.route("**/*", (route) => {
    const url = new URL(route.request().url());
    if (url.protocol === "data:" || url.protocol === "blob:") return route.continue();
    if (account && url.origin === "https://bitlogin.network") return fulfill(route, { status: 200, contentType: "text/html", body: testSigner });
    if (url.origin !== WORLD) {
      asked.add(url.origin);
      return route.abort();
    }
    if (files.has(url.pathname))
      return fulfill(route, {
        status: 200,
        contentType: "application/json",
        headers: siteRules(DIST)(url.pathname),
        body: files.get(url.pathname),
      });
    const on = normalize(join(DIST, url.pathname.endsWith("/") ? `${url.pathname}index.html` : url.pathname));
    if (!on.startsWith(DIST) || !existsSync(on)) return fulfill(route, { status: 404, contentType: "text/plain", body: "not here" });
    return fulfill(route, {
      status: 200,
      contentType: TYPES[extname(on)] ?? "application/octet-stream",
      headers: siteRules(DIST)(url.pathname),
      body: readFileSync(on),
    });
  });
  return ctx;
}

// The seed field now previews. Only Create may replace the open world.
async function flatFromSeed(h,seed,size=0) {
  const run=(id,value)=>h.ev(([id,v])=>window.__nswpTest.controls.run(id,v),[id,value]);
  const has=id=>h.ev(id=>window.__nswpTest.controls.view().sections.some(s=>s.items.some(i=>i.id===id)),id);
  await h.until(()=>has("fg-flat"));
  await run("fg-flat");await run("fg-terrain-flat");
  await run(["fg-world-size","fg-world-size-320","fg-world-size-640"][size]);await run("fg-seed",String(seed));
  if(await has("fg-save-first"))await run("fg-save-first");
  if(!await h.until(()=>has("fg-new"),30000))throw Error("Flat preview didn't finish");
  await run("fg-new");
  if(!await h.until(()=>h.ev(seed=>window.__forge.recipe().seed===seed,seed),30000))throw Error("Flat map didn't open");
}

async function open(ctx, query = "") {
  const page = await ctx.newPage();
  const errors = [];
  page.on("pageerror", (e) => {
    if(!errors.length) console.error(e.stack?.slice(0,600));
    errors.push(String(e).slice(0, 200));
  });
  // Said where nothing is wrong: an NVIDIA driver on a slow read, a page giving up a WebGL context by itself, and three on a browser
  // without that extension, which only compiles one after the other.
  const harmless = /GL Driver Message \(OpenGL, Performance, [^)]*\): GPU stall due to ReadPixels|loseContext: context lost|^THREE\.WebGLRenderer: KHR_parallel_shader_compile extension not supported\.$/;
  page.on(
    "console",
    (m) =>
      (m.type() === "error" || m.type() === "warning") &&
      !harmless.test(m.text()) &&
      (m.text().includes("[nswp]") || /shader|WebGL|GLSL|Content Security|^(TypeError|ReferenceError|RangeError|Error):/i.test(m.text())) &&
      errors.push(m.text().slice(0, 300)),
  );
  const until = async (ask, ms = 15000) => {
    const end = Date.now() + ms;
    for (;;) {
      const got = await Promise.resolve()
        .then(ask)
        .catch(() => null);
      if (got || Date.now() > end) return got;
      await page.waitForTimeout(100);
    }
  };
  const ev = (fn, arg) => page.evaluate(fn, arg);
  // A new map stays hidden until it is framed as the overview. Shown at life size before that, it would be a real fault.
  await page.addInitScript(() => {
    if (top !== window) return;
    const look = () => {
      let scene = window.__nswpTest?.console?.group;
      while (scene?.parent) scene = scene.parent;
      const map = scene?.getObjectByName("forge-terrain");
      if (map?.visible && window.__nswpTest.state["forge-open"]) window.__shownFirst = map.scale.x === 1 ? "life size" : "overview";
      else requestAnimationFrame(look);
    };
    requestAnimationFrame(look);
  });
  await page.goto(`${WORLD}/${query}`, { timeout: 60000 });
  const ready = await until(() => errors.length || ev(() => window.__nswpTest?.state?.ready === true && window.__nswpTest?.state?.["forge-ready"] === true), 120000);
  if(!ready || errors.length) throw Error("Forge startup failed " + errors.slice(0,2).join(" "));
  const d0 = await ev(() => window.__nswpTest.framesDrawn());
  await until(() => ev((d) => window.__nswpTest.framesDrawn() > d + 20, d0), 90000);
  const forge = () => ev(() => window.__nswpTest.state.forge ?? null);
  /** Frames drawn since now: what is pointed at, a walk and a mesh arriving all go by frames. */
  const frames = async (n) => {
    const d = await ev(() => window.__nswpTest.framesDrawn());
    await until(() => ev(([d, n]) => window.__nswpTest.framesDrawn() > d + n, [d, n]), 30000);
  };
  /** Wait until the Forge has this many strokes and nothing being made. */
  const settled = (strokes) =>
    until(async () => {
      const f = await forge();
      return f && f.ready && f.strokes === strokes && !f.stroking ? f : null;
    }, 30000);
  const press = async (name) => {
    if (name.test("Add ground") || name.test("Dig")) {
      await pressTool(page.getByLabel("Forge workspace"), name.test("Dig") ? "Dig" : "Raise");
      return true;
    }
    const b = await page
      .locator("nswp-hud")
      .getByRole("button", { name })
      .first()
      .boundingBox({ timeout: 10000 })
      .catch(() => null);
    if (b) await page.mouse.click(b.x + b.width / 2, b.y + b.height / 2);
    return !!b;
  };
  const shot = async (name) => {
    const path = join(SHOTS, `forge-${name}.png`);
    await page.screenshot({ path });
    shots.push(path);
  };
  /** What a new map opened as. "Ready" comes one drawn frame before the overview, and on a busy machine that is a while. */
  const opened = async () => {
    await until(async () => (await forge()).overview, 2000);
    const f = await forge(), shownFirst = await ev(() => window.__shownFirst ?? "nothing");
    return { ok: f.overview && shownFirst === "overview", shownFirst, forge: f };
  };
  return { page, errors, until, ev, forge, frames, settled, press, shot, opened };
}

/** A drag across the view by real mouse presses, from (x0, y0) to (x1, y1) in steps. */
async function drag(page, [x0, y0], [x1, y1], steps = 12) {
  await page.mouse.move(x0, y0);
  await page.waitForTimeout(150);
  await page.mouse.down();
  for (let i = 1; i <= steps; i++) {
    await page.mouse.move(x0 + ((x1 - x0) * i) / steps, y0 + ((y1 - y0) * i) / steps);
    await page.waitForTimeout(60);
  }
  await page.mouse.up();
}

// Run just the workbench with STEREO=1 node trials/forge.mjs --studio.
async function studioTrial() {
  for (const xr of [false, true]) {
    const ctx = await context(xr, false, xr);
    const h = await open(ctx);
    const { page, ev, frames, forge } = h;
    const initial = await forge();
    const scene = () => ev(() => {
      let s = window.__nswpTest.console.group;
      while (s.parent) s = s.parent;
      const bench = s.getObjectByName("forge-studio");
      return { visible: !!bench, terrain: s.getObjectByName("forge-terrain").visible, pose: bench?.matrixWorld.toArray() };
    });
    const draft = () => ev(() => JSON.parse(localStorage.getItem("forge/studio/lantern/1")));
    const run = async (id, value) => {
      if (!await ev(([i,v]) => window.__nswpTest.controls.run(i,v), [id,value])) throw Error(id);
      await frames(4);
    };
    const click = async name => {
      await page.getByRole("button", {name, exact:true}).click({timeout:5000});
      await frames(4);
    };
    if (xr) {
      await page.locator("nswp-hud").getByRole("button", { name: "Menu", exact: true }).click();
      await ev(() => window.__nswpTest.hud.setOpen(true, "look"));
      await page.locator("nswp-hud").getByRole("button", {name:/Enter VR/}).first().click({timeout:10000});
      if (!await h.until(() => ev(() => window.__nswpTest.state.xr === "presenting"))) throw Error("XR unavailable");
      await ev(() => window.__xr.position.set(0,1.6,0));
      await frames(10);
      await run("fg-tab-studio");
      const start = await scene();
      check("wrist opens turntable", start.visible && !start.terrain, start);
      const position = () => ev(() => {
        let s = window.__nswpTest.console.group;
        while (s.parent) s = s.parent;
        const items = s.getObjectsByProperty("name", "forge-grip-test");
        return items.map(t => t.matrixWorld.elements[12]);
      });
      await run("fg-wrist-carry");
      await run("fg-studio-held");
      for (const side of ["right","left"]) {
        await run("fg-studio-try-" + side);
        const before = await position();
        await ev(s => {window.__xr.controllers[s].position.x += .13;},side);
        await frames(5);
        const after = await position();
        check(side+" controller moves one handheld Studio preview",before.length===1 && after.length===1 &&
          Math.abs(after[0]-before[0]-.13)<.002,[before,after]);
        await ev(s => {window.__xr.controllers[s].position.x -= .13;},side);
      }
      await ev(() => {window.__xr.controllers.left.quaternion.set(0,0,Math.SQRT1_2,Math.SQRT1_2);});
      await frames(5);
      const up = await ev(() => {
        let s = window.__nswpTest.console.group;
        while (s.parent) s = s.parent;
        return s.getObjectByName("forge-grip-test")?.matrixWorld.elements[5];
      });
      check("side carry stays upright as the wrist rolls",Math.abs(up-1)<.001,up);
      await ev(() => {window.__xr.controllers.left.quaternion.set(0,0,0,1);});
      await run("fg-studio-try-left");
      check("returning to stand clears both palms",!(await position()).length,await position());
      await run("fg-wrist-back");
      await run("fg-wrist-mesh");
      await run("fg-studio-mesh-box");
      await ev(()=>{
        let top=window.__nswpTest.console.group,cam;
        while(top.parent)top=top.parent;
        top.traverse(o=>{if(!cam&&o.isPerspectiveCamera&&o.parent&&o.parent!==top&&!o.parent.isCubeCamera)cam=o});
        const m=top.getObjectByName("Box 25");
        const p=cam.parent.worldToLocal(m.localToWorld(new cam.position.constructor(0,0,.5)));
        const r=window.__xr.controllers.right;
        r.position.set(p.x,p.y,p.z+.19);
        r.quaternion.set(0,0,0,1);
      });
      await frames(6);
      await ev(()=>window.__xr.controllers.right.updateButtonValue("trigger",1));
      await frames(4);
      await ev(()=>{window.__xr.controllers.right.position.y+=.008});
      await frames(5);
      await ev(()=>window.__xr.controllers.right.updateButtonValue("trigger",0));
      await frames(4);
      await run("fg-studio-mesh-Vertex");
      await run("fg-studio-mesh-multi");
      await run("fg-studio-mesh-next");
      await run("fg-studio-mesh-multi");
      await run("fg-studio-mesh-last");
      await run("fg-studio-mesh-Face");
      await run("fg-studio-mesh-Extrude");
      await run("fg-studio-mesh-Edge");
      await run("fg-studio-mesh-cut");
      await run("fg-studio-mesh-Object");
      await run("fg-wrist-back");
      await run("fg-studio-save");
      const cage = (await draft()).parts.at(-1);
      check("controller trigger drags a face",cage.edits?.[0]?.[0]==="Face" && cage.edits[0][3]>0,cage);
      check("wrist merges the selected corners at the last one",JSON.stringify(cage.edits?.[1])===JSON.stringify(["Merge",1,0,1]),cage);
      check("wrist extrudes a face and cuts its edge loop",cage.edits?.at(-2)?.[0]==="Extrude" && cage.edits?.at(-1)?.[0]==="Cut",cage);
      const hands=async (span,angle,pressed,offset=0)=>{
        await ev(([span,angle,pressed,offset])=>{
          for(const sign of [-1,1]){
            const c=window.__xr.controllers[sign<0?"left":"right"];
            c.quaternion.set(0,0,0,1);
            c.position.set(sign*span*Math.cos(angle),1.1+offset,-.44-sign*span*Math.sin(angle));
            c.updateButtonValue("squeeze",pressed);
          }
        },[span,angle,pressed,offset]);
        await frames(7);
      };
      // The emulator offsets grip space from the ray origin. Measure the actual
      // hands from a separate WebXR frame instead of assuming the two coincide.
      const grips=()=>ev(async()=>{
        const session=window.__xr.activeSession;
        const floor=await session.requestReferenceSpace("local-floor");
        return new Promise(resolve=>session.requestAnimationFrame((_,frame)=>{
          const [a,b]=Array.from(session.inputSources).filter(s=>s.gripSpace)
            .map(s=>frame.getPose(s.gripSpace,floor).transform.position);
          resolve({span:Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z),height:(a.y+b.y)/2});
        }));
      });
      await hands(.1,0,1);
      const from=await grips();
      await hands(.15,Math.PI/6,1,.02);
      const to=await grips();
      await hands(.15,Math.PI/6,0,.02);
      await run("fg-studio-save");
      const scaled=(await draft()).parts.at(-1);
      const mm=Math.round(cage.width*to.span/from.span);
      check("two grips scale, turn and lift the part without changing the world",mm>80&&
        scaled.width===mm&&scaled.height===mm&&scaled.depth===mm&&scaled.yaw===30&&
        scaled.y===cage.y+Math.round((to.height-from.height)*1000)&&(await forge()).root===initial.root,{scaled,from,to,mm});
      await run("forge-undo");
      await run("fg-studio-save");
      check("one undo reverses the entire two-hand transform",JSON.stringify((await draft()).parts.at(-1))===JSON.stringify(cage),(await draft()).parts.at(-1));
      await run("fg-studio-next");
      await run("fg-studio-copy");
      await run("fg-wrist-part");
      await run("fg-studio-adjust-x","462");
      await run("fg-wrist-back");
      await run("fg-studio-save");
      const saved = await draft();
      check("wrist edits a copy", saved.parts[24].edits?.length===4 && saved.parts.length === 26 && saved.parts.at(-1).x === 62, saved.parts.at(-1));
      await run("fg-wrist-drafts");
      await run("fg-studio-sync");
      const status = tab => tab.ev(()=>window.__nswpTest.controls.view().sections.flatMap(s=>s.items)
        .find(i=>i.id==="fg-studio-private")?.label);
      check("wrist confirms private Studio draft",await h.until(async()=>(await status(h))?.startsWith("Saved ·"),12000)
        && events.size===1 && !JSON.stringify([...events.values()]).includes("Chimney"),await status(h));
      await run("fg-wrist-back");
      const profile=await context(false,false,true);
      const laptop=await open(profile);
      await dismissWelcome(laptop);
      await goTo(laptop.page,"Studio");
      await laptop.frames(4);
      await laptop.page.getByRole("button",{name:"Open from my account",exact:true}).click({timeout:5000});
      const opened=await laptop.until(async()=>(await status(laptop))?.startsWith("Opened ·"),12000);
      await laptop.page.getByRole("button",{name:"Keep in this browser",exact:true}).click({timeout:5000});
      const restored=await laptop.ev(()=>JSON.parse(localStorage.getItem("forge/studio/lantern/1")));
      check("clean desktop opens exact editable headset draft",opened && JSON.stringify(restored)===JSON.stringify(saved)
        && !laptop.errors.length,[await status(laptop),laptop.errors]);
      const action=name=>laptop.page.getByRole("button",{name,exact:true}).click({timeout:5500});
      await action("Make public …");
      check("a thing without a name isn't looked over: the press asks for one",await laptop.until(()=>laptop.page.getByText("Give it a name first.").first().isVisible(),5000)
        &&!await laptop.page.getByRole("button",{name:"Cancel publishing",exact:true}).isVisible());
      await laptop.page.locator('input[data-id="fg-studio-name"]').fill("Reading lamp");
      await action("Make public …");
      await action("Cancel publishing");
      await action("Make public …");
      await laptop.page.getByRole("button",{name:"Publish Reading lamp",exact:true}).waitFor({timeout:5000});
      check("review and cancel keep the GLB private",itemRequests.length===0,itemRequests.length);
      await action("Publish Reading lamp");
      const accepted=await laptop.until(()=>laptop.page.getByText(/Public item · [0-9a-f]{12}/).first().isVisible(),8000);
      check("Studio sends one reviewed GLB to the stand-in signer",accepted&&itemRequests.length===1&&verifyEvent(itemRequests[0])
        &&itemRequests[0].kind===37303&&events.size===1&&!laptop.errors.length,[accepted,itemRequests.length,laptop.errors]);
      const portable = parseItem(itemRequests[0]);
      check("the item goes out under its own name",portable?.title==="Reading lamp",portable?.title);
      check("reviewed draft has an authored bail grip and supports both hands and placement",
        saved.grip===saved.parts.find(p=>p.name==="Bail").id && portable?.carry==="side" &&
        !howHeld(portable).guessed && portable.grips.length===1 && Math.abs(portable.grips[0].at[1]-.492)<.002 &&
        ["hand-left","hand-right","place"].every(f=>portable.fits.includes(f)),portable?.grips);
      await profile.close();
      await ev(() => window.__xr.position.set(.15,1.6,0));
      await frames(5);
      check("lean leaves turntable fixed", JSON.stringify((await scene()).pose) === JSON.stringify(start.pose), await scene());
      await run("fg-wrist-back");
    } else {
      await goTo(page,"Studio");
      const start = await scene();
      check("desktop opens turntable", start.visible && !start.terrain, start);
      const measure=()=>page.getByLabel("Forge workspace").locator("output strong").textContent({timeout:5000});
      const size=await measure();
      check("Studio shows model dimensions",/Studio .*\d+ × \d+ × \d+ mm/.test(size),size);
      await run("fg-studio-group-scale-down");
      check("Group scaling updates the ruler",await measure()!==size,await measure());
      await click("Undo");
      check("Group undo restores dimensions",await measure()===size,await measure());
      await h.shot("studio");
      await click("Add editable box");
      const corner=await ev(()=>{
        let top=window.__nswpTest.console.group, cam;
        while(top.parent)top=top.parent;
        top.traverse(o=>{if(!cam&&o.isPerspectiveCamera&&o.parent&&o.parent!==top&&!o.parent.isCubeCamera)cam=o});
        const m=top.getObjectByName("Box 25");
        const p=m.localToWorld(new cam.position.constructor(0,0,.5)).project(cam);
        return [(1+p.x)*innerWidth/2,(1-p.y)*innerHeight/2];
      });
      await drag(page,corner,[corner[0],corner[1]-8],5);
      await click("Keep in this browser");
      const moved=(await draft()).parts.at(-1);
      check("one real pointer drag produces one face move",moved.edits?.length===1&&moved.edits[0][0]==="Face"&&moved.edits[0][3]>0,moved);
      await click("Undo");
      await click("Object");await click("Drag part");
      await drag(page,corner,[corner[0]+12,corner[1]-9],6);
      await click("Keep in this browser");
      const positioned=(await draft()).parts.at(-1);
      check("Drag part moves the whole box independently of mesh edits",positioned.x>150&&positioned.y>220&&!positioned.edits,positioned);
      await click("Undo");await click("Drag part");
      await click("Vertex");
      const vertices=await ev(()=>{
        let top=window.__nswpTest.console.group, cam;
        while(top.parent)top=top.parent;
        top.traverse(o=>{if(!cam&&o.isPerspectiveCamera&&o.parent&&o.parent!==top&&!o.parent.isCubeCamera)cam=o});
        const m=top.getObjectByName("Box 25");
        return [-.32,.32].map(x=>{
          const p=m.localToWorld(new cam.position.constructor(x,.32,.5)).project(cam);
          return [(1+p.x)*innerWidth/2,(1-p.y)*innerHeight/2];
        });
      });
      await page.mouse.click(...vertices[0]);await frames(3);
      await page.keyboard.down("Control");
      await page.mouse.click(...vertices[1]);await frames(3);
      await page.keyboard.up("Control");
      const moveY = async () => {
        const panel = page.getByLabel("Forge inspector", {exact:true});
        await panel.getByRole("group",{name:"Local axis"}).getByRole("button",{name:"Y",exact:true}).click();
        const distance = panel.locator('input[data-id="fg-studio-mesh-offset"]');
        await distance.fill("15");
        await distance.press("Enter");
        await frames(4);
      };
      await moveY();
      await h.shot("studio-select");
      await click("Merge");
      await click("Keep in this browser");
      const weld=(await draft()).parts.at(-1).edits;
      check("two projected pointer picks move then weld in one step each",JSON.stringify(weld)===JSON.stringify([["Move",0,250,0,3,2],["Merge",0,3,2]]),weld);
      const mergedFile=page.waitForEvent("download",{timeout:10000});
      await click("Download GLB");
      const welded=(await import("@nswp/core")).makeItem(readFileSync(await (await mergedFile).path()),{title:"Welded lantern",kind:"placed"});
      check("mixed triangle and quad part exports",welded.ok&&welded.count.meshes===4&&welded.count.triangles===3570,welded.ok?welded.count:welded.words);
      await click("Undo");await click("Undo");await click("Face");
      await click("Extrude");
      await click("Inset");
      await click("Keep in this browser");
      const meshDraft = (await draft()).parts.at(-1);
      check("desktop keeps face edits in the draft",meshDraft.shape==="Box" && meshDraft.edits?.length===2,meshDraft);
      await click("Edge");
      await click("Loop cut");
      await click("Vertex");
      await moveY();
      await click("Keep in this browser");
      const meshOps=(await draft()).parts.at(-1).edits;
      check("desktop records a cut and vertex move",meshOps?.[2]?.[0]==="Cut" && meshOps?.[3]?.[0]==="Vertex",meshOps);
      await page.getByRole("button",{name:"Vertex",exact:true}).evaluate(el=>el.scrollIntoView({block:"center"}));
      await frames(2);
      await h.shot("studio-mesh");
      const meshFile=page.waitForEvent("download",{timeout:10000});
      await click("Download GLB");
      const item=(await import("@nswp/core")).makeItem(readFileSync(await (await meshFile).path()),{title:"Lantern with detail",kind:"placed"});
      check("edited mesh bakes to GLB without cage or extra draw",item.ok && item.count.meshes===4 && item.count.triangles>3560,item.ok?item.count:item.words);
      await click("Undo");
      await click("Undo");
      await click("Undo");
      await click("Undo");
      await click("Undo");
      await click("Item · Place only");
      await h.shot("studio-grip");
      await click("Grip selected part");
      await click("Keep in this browser");
      const selected = await draft();
      check("desktop can choose another handle", selected.grip===selected.parts[0].id, selected.grip);
      await click("Undo");
      await click("Undo");
      await click("Keep in this browser");
      check("undo restores a place-only item", !(await draft()).grip, null);
      await click("Duplicate");
      await click("Undo");
      await click("Redo");
      await click("Keep in this browser");
      check("part redo", (await draft()).parts.length === 25, null);
      await click("Remove");
      await click("Open what this browser keeps");
      await click("Keep in this browser");
      check("local draft reopens", (await draft()).parts.length === 25, null);
      await click("Remove");
      const download = page.waitForEvent("download",{timeout:10000});
      await click("Download GLB");
      const glb = await download;
      const { makeItem } = await import("@nswp/core");
      const made = makeItem(readFileSync(await glb.path()), {title:"Lantern",kind:"placed"});
      check("batched portable lantern", made.ok && made.count.meshes === 4 && made.count.texture === 64, made.ok ? made.count : made.words);
      await page.getByLabel("Forge inspector",{exact:true}).getByRole("button",{name:"Close",exact:true}).click();
      await frames(4);
    }
    const end = await scene();
    check((xr ? "wrist" : "desktop")+" returns to unchanged world", !end.visible && end.terrain && (await forge()).root === initial.root && !h.errors.length, [end,h.errors]);
    if(xr) {
      await run("fg-tab-studio");
      await run("fg-wrist-placements");
      await run("fg-studio-physics");
      await run("fg-studio-place");
      check("wrist starts placement", (await forge()).placing, await forge());
    } else {
      await goTo(page,"Studio");
      await click("Placement · Fixed");
      await click("Place in world");
      const {width,height}=page.viewportSize();
      for(const n of [1,2]){
        await page.mouse.click(width/2+40*(n-1),height/2);
        check("desktop places lantern "+n,await h.until(async()=>{const s=await forge();return s.ready && s.models===n;}),await forge());
      }
      await click("Undo");
      check("undo leaves first copy",await h.until(async()=>(await forge()).models===1),await forge());
      const props = () => ev(()=>window.__forge.recipe().studio.effects?.filter(s=>s.studioBody)??[]);
      check("loose placement and undo preserve the first body",(await props()).length===1 && (await props())[0].studioBody.copy===0, await props());
      await run("fg-tab-entities");await run("fg-fx");await run("fg-fx-tab-Rigging");
      await run("fg-fx-prop");await run("fg-fx-loose");
      check("detaching physics preserves the model",await h.until(async()=>!(await props()).length&&(await forge()).models===1),await props());
      await run("fg-fx-loose");
      await h.until(async()=>!!(await props()).length&&(await forge()).ready);
      await run("fg-fx-burn","12");
      check("rigging saves prop flammability",await h.until(async()=>(await props())[0]?.burn===12),await props());
      await run("fg-explore");
      const fx=()=>ev(()=>window.__forge.effects());
      check("Studio prop starts a simulation without timber crates",await h.until(async()=>(await fx()).physics,6500),await fx());
      // Physics can start while editView is still landing the visitor. Wait
      // for the rig handoff so it cannot overwrite the test teleport.
      check("Explore finishes landing before the pickup",await h.until(async()=>{
        const f=await forge();
        return f.exploring&&f.ready&&!f.overview;
      },6500),await forge());
      const [x,,z]=(await fx()).boxes[0];
      await ev(([a,b])=>{window.__nswpTest.teleport(a,b+1.4);window.__nswpTest.face(0,-43)},[x,z]);
      await frames(12);
      const prompt=()=>ev(()=>document.querySelector("#forge-use:not([hidden])")?.textContent??"");
      check("loose lantern has a pickup prompt",/pick up prop/i.test(await prompt()),await prompt());
      await page.keyboard.press("e");await frames(18);
      check("desktop carries the Studio prop", (await fx()).held===0 && (await fx()).boxes[0][1]>4.35,await fx());
      check("pending notices leave the drop prompt clear",await ev(()=>{
        const rect=document.querySelector("#forge-use")?.getBoundingClientRect();
        const stack=document.querySelector("nswp-hud")?.shadowRoot.querySelector(".says:not(.sheet>*)")?.getBoundingClientRect();
        return rect && (!stack || !stack.height || rect.bottom<=stack.top || stack.bottom<=rect.top);
      }),await prompt());
      await h.shot("studio-prop");
      await page.keyboard.press("e");await frames(5);
      check("desktop releases the Studio prop",(await fx()).held===undefined&&!h.errors.length,[await fx(),h.errors]);
    }
    await ctx.close();
  }
}

// Compare the same poses with and without the wrist display. Count submissions,
// never use emulated frame rate as evidence for the headset timing budget.
async function dismissWelcome(h, phone = false) {
  const button = h.page.getByRole("button", {name: /^(Start creating|Continue on mobile)$/});
  if (phone) await button.tap({timeout:5000});
  else await button.click({timeout:5000});
  await h.frames(4);
}

async function welcomeTrial() {
  const visible = h => h.page.locator("#forge-welcome[open]").isVisible();
  const desk = await context(false,false,true);
  await desk.addInitScript(() => localStorage.setItem("nswp:full","1"));
  const first = await open(desk);
  check("welcome: signed in account sees the BitBrowser link", await first.until(() => visible(first),5000)
    && await first.page.locator("#forge-welcome a").getAttribute("href") === "https://browser.bitblocks.network/");
  check("welcome: desktop notice precedes workspace", !await first.page.getByLabel("Forge workspace").isVisible());
  await first.shot("welcome");
  await first.page.keyboard.press("F2");
  await first.frames(4);
  check("welcome: no editor shortcuts behind the dialog", await visible(first) && !(await first.forge()).exploring);
  await dismissWelcome(first);
  check("welcome: first click stays windowed", await first.page.evaluate(()=>!document.fullscreenElement));
  check("welcome: workspace after dismissal", await first.page.getByLabel("Forge workspace").isVisible());
  await first.page.close();
  const again = await open(desk);
  check("welcome: dismissal remembered across tabs", !await visible(again) && !again.errors.length);
  await desk.close();

  const mobile = await context(false,true,true);
  const phone = await open(mobile);
  const workspace = phone.page.getByLabel("Forge workspace");
  check("welcome: phone notice hides tools", await visible(phone) && !await workspace.isVisible());
  await phone.shot("welcome-phone");
  await phone.page.setViewportSize({width:844,height:390});
  await phone.frames(5);
  await phone.shot("welcome-landscape");
  await dismissWelcome(phone,true);
  check("welcome: phone editor accessible without second prompt", await workspace.isVisible() && !await visible(phone) && !phone.errors.length);
  await phone.page.evaluate(() => {
    sessionStorage.setItem("nswp:joined:/", "mic");
    history.replaceState(null, "", "/#room=old-lobby");
  });
  await phone.page.reload();
  await phone.page.waitForFunction(() => window.__nswpTest?.state?.["forge-ready"]);
  await phone.frames(15);
  check("welcome: returning phone editor stays private despite saved room and invite",
    await visible(phone) && !await workspace.isVisible() &&
    await phone.page.evaluate(()=>!window.__nswpTest.state.room && !window.__nswpTest.joinRoom) && !phone.errors.length);
  await phone.page.close();
  const visit = await open(mobile,"?example=highlands");
  check("welcome: phone play link goes straight to the world", !await visible(visit) && !visit.errors.length);
  await mobile.close();

  // The notice must precede editor readiness even if the VR row never arrives.
  const offline = await context(false,true);
  await offline.addInitScript(() => Object.defineProperty(navigator, "xr", {value:undefined}));
  await offline.route("**/*.wasm*", route => route.abort());
  const early = await offline.newPage();
  await early.goto(WORLD + "/", { waitUntil:"domcontentloaded" });
  await early.locator("#forge-welcome.phone[open]").waitFor({timeout:5000});
  check("welcome: mobile guest before toolbar", await early.getByText("Build on desktop or in VR").isVisible());
  await offline.close();

  const guest = await context();
  const narrow = await open(guest);
  await narrow.page.setViewportSize({width:420,height:750});
  await narrow.frames(5);
  check("welcome: narrow desktop guest goes straight to editing", !await visible(narrow));
  await guest.close();
  const vr = await context(true,true,true);
  const headset = await open(vr);
  check("welcome: headset bypasses both notices", !await visible(headset) && !headset.errors.length);
  await vr.close();
}

function sphereRadius(h) {
  return h.ev(() => {
    let scene = window.__nswpTest.console.group;
    while (scene.parent) scene = scene.parent;
    const b = scene.getObjectByName("forge-brush");
    return b?.visible && b.geometry.type === "SphereGeometry" && b.scale.x === b.scale.z && b.scale.y === b.scale.x
      ? b.scale.x : 0;
  });
}

// A bent upper reach, a shelf, then a steep diagonal plunge. The river ends
// below the pond and well inside its footprint to expose overlapping edges.
async function splitTrial(){
  const ctx=await context(true);
  try {
    const h=await open(ctx,"?recipe=/split-falls.json");
    const {page,frames,ev}=h;
    const inspect=()=>ev(()=>{
      let root=window.__nswpTest.console.group;
      while(root.parent)root=root.parent;
      return ["forge-water","forge-crags","forge-ribbons","forge-spray"].map(name=>{
        const mesh=root.getObjectByName(name);
        return {name,visible:mesh?.visible,triangles:mesh?.geometry.index.count/3,instances:mesh?.geometry.instanceCount};
      });
    });
    await frames(10);
    const batches=await inspect();
    results["water batches"]=batches;
    check("one visible batch per effect",batches.every(b=>b.visible && b.triangles>0) &&
      batches[1].triangles<=9792 && batches[2].triangles<=32768 && batches[3].instances<=320,batches);
    await ev(()=>window.__nswpTest.controls.run("fg-explore"));
    await page.waitForTimeout(4300);
    for(const [name,x,z,yaw,pitch] of [["front",0,-.2,0,5],["near",1.7,-3,20,11],["side",-4.6,-3.5,-46,9]]){
      await ev(([x,z,y,p])=>{window.__nswpTest.teleport(x,z);window.__nswpTest.face(y,p);},[x,z,yaw,pitch]);
      await frames(15);
      await h.shot("split-"+name);
      results[name]=await ev(()=>window.__nswpTest.drawn());
    }
    await page.locator("nswp-hud").getByRole("button",{name:"Menu",exact:true}).click();
    await ev(()=>window.__nswpTest.hud.setOpen(true,"look"));
    await page.locator("nswp-hud").getByRole("button",{name:/Enter VR/}).first().click({timeout:10000});
    if(!await h.until(()=>ev(()=>window.__nswpTest.state.xr==="presenting")))throw Error("Split Falls XR entry");
    await ev(()=>{window.__xr.position.set(0,1.6,0);window.__nswpTest.teleport(0,0);window.__nswpTest.face(0,0);});
    await frames(16);
    const stereo=await ev(()=>window.__nswpTest.drawn());
    results["falls stereo"]=stereo;
    check("stereo water",stereo.views===2 && stereo.triangles>0 && (await inspect()).every(b=>b.visible),stereo);
    await h.shot("split-stereo");
    check("clean water shaders",!h.errors.length,h.errors);
    await page.close();
    const sample=JSON.parse(readFileSync(join(DIST,"split-falls.json"),"utf8"));
    sample.studio.marks=sample.studio.marks.filter(m=>m.kind!=="pond"&&!m.falls?.layer);
    sample.studio.sea=4100;
    files.set("/recipes/tide.json",JSON.stringify(sample));
    const sea=await open(ctx,"?recipe=/recipes/tide.json");
    await sea.ev(()=>window.__nswpTest.controls.run("fg-explore"));
    for(const side of [-1,1]){
      await sea.ev(s=>{window.__nswpTest.teleport(4*s,-1);window.__nswpTest.face(36*s,-14);},side);
      await sea.frames(12);
      await sea.shot(side>0?"split-sea-east":"split-sea-west");
    }
    check("sea level meets river without shader errors",!sea.errors.length,sea.errors);
    await sea.page.close();
    // Four independent, uneven brush strokes across an exposed cliff.
    const routes=[
      [[-4300,-10500,13200],[-1500,-7700,10900],[350,-7600,10500],[100,-6200,7930],[560,-5750,7050],[-300,-4800,4400],[0,-1900,4070]],
      [[-380,-8230,11520],[560,-7030,9670],[3000,-6200,7380],[2800,-5420,5200],[3840,-4220,4020]],
      [[-1540,-8600,11800],[-100,-7600,10650],[-1530,-6400,6930],[-2040,-6050,6350],[-3230,-5250,4770],[-4040,-4540,4050]],
      [[1200,-6880,9850],[650,-6300,7980],[-1360,-5950,6600],[-800,-5750,4080],[-1600,-3100,3910]]
    ];
    const rivers=routes.map((points,i)=>({kind:"river",natural:true,radius:[1330,1170,1190,780][i],depth:460,points}));
    sample.studio.marks=rivers;
    sample.edits=[];
    sample.terrain={preset:"rolling-hills",baseMm:4000,heightMm:0};
    files.set("/recipes/junction.json",JSON.stringify(sample));
    const crossing=await open(ctx,"?recipe=/recipes/junction.json");
    await crossing.ev(()=>window.__nswpTest.controls.run("fg-explore"));
    await crossing.ev(()=>{window.__nswpTest.teleport(0,1);window.__nswpTest.face(0,17);});
    await crossing.frames(16);
    await crossing.shot("split-junction");
    check("crossing streams render",!crossing.errors.length && await crossing.ev(()=>window.__forge.recipe().studio.marks.length===4),crossing.errors);
    await crossing.page.close();
    const desk=await open(ctx,"?recipe=/split-falls.json");
    await desk.ev(()=>{window.__nswpTest.teleport(0,0);window.__nswpTest.face(0,6);});
    const dock=desk.page.getByLabel("Forge workspace"),prop=desk.page.getByLabel("Forge inspector",{exact:true});
    const click=id=>prop.locator('[data-id="'+id+'"]').first().click({timeout:5000});
    await pressTool(dock,"Water",{timeout:4000});
    await desk.frames(4);
    await click("fg-land-river");
    await click("fg-water-mode-layer");
    await click("fg-water-flow-torrent");
    await desk.frames(4);
    await desk.shot("split-tools");
    await click("fg-water-update");
    await desk.frames(12);
    check("last overlay updates",await desk.ev(()=>window.__forge.recipe().studio.marks.at(-1).falls.style==="torrent"));
    await click("fg-water-delete-layer");
    await desk.frames(12);
    check("remove only the last layer",await desk.ev(()=>window.__forge.recipe().studio.marks.filter(m=>m.falls?.layer).length===3));
    await click("fg-water-mode-rock");
    await desk.frames(4);
    check("rock mode hides flow controls",!(await prop.locator('[data-id="fg-water-speed"]').isVisible())&&!desk.errors.length,desk.errors);
  } finally {await ctx.close();}
}

async function fallsTrial() {
  const world = JSON.parse(readFileSync(join(DIST, "woodland.json"), "utf8"));
  world.edits = [
    { id: 1, op: "add", radiusMm: 4300, pointsMm: [[-4200, 4350, -11000], [3800, 4260, -11200]] },
    { id: 2, op: "add", radiusMm: 4500, pointsMm: [[-3700, 6150, -15300], [1900, 6200, -16100]] },
    { id: 3, op: "add", radiusMm: 1240, pointsMm: [[-2060, 3780, -6890]] },
    { id: 4, op: "add", radiusMm: 920, pointsMm: [[1860, 4170, -6860]] },
  ];
  world.studio.marks = [
    { kind: "pond", natural: true, depth: 900, radius: 3250, points: [[0, -4430, 3930]] },
    { kind: "river", natural: true, depth: 630, radius: 1470, points: [
      [-3100, -15800, 10500], [-2790, -13000, 9900], [-1330, -11100, 8040],
      [-640, -9200, 7790], [-410, -8610, 7610], [170, -6900, 3910], [330, -4410, 3600],
    ] },
  ];
  files.set("/recipes/falls.json", JSON.stringify(world));
  const ctx = await context();
  try {
    const h = await open(ctx, "?recipe=/recipes/falls.json");
    const {ev, frames} = h;
    await ev(() => window.__nswpTest.controls.run("fg-explore"));
    await frames(12);
    for (const [name,x,z,yaw,pitch] of [
      ["front",0,-.4,0,6], ["mouth",3.85,-3.6,46,-7], ["bend",-4.3,-4.9,-55,11],
    ]) {
      await ev(([x,z,y,p]) => {
        window.__nswpTest.teleport(x,z);
        window.__nswpTest.face(y,p);
      }, [x,z,yaw,pitch]);
      await frames(12);
      await h.shot("falls-" + name);
      results["falls draw " + name] = await ev(() => window.__nswpTest.drawn());
    }
    const water = await ev(() => {
      let scene = window.__nswpTest.console.group;
      while (scene.parent) scene = scene.parent;
      const surface = scene.getObjectByName("forge-water"), spray = scene.getObjectByName("forge-spray");
      return {
        visible: surface?.visible && spray?.visible,
        finite: surface?.geometry.attributes.position.array.every(Number.isFinite),
        drops: spray?.geometry.instanceCount, radius: spray?.geometry.boundingSphere?.radius,
      };
    });
    check("falls: water and bounded splash batch render together", water.visible && water.finite &&
      water.drops > 0 && water.drops <= 320 && Number.isFinite(water.radius) && water.radius > 0, water);
    check("falls: clean shaders and scene", !h.errors.length, h.errors);
    await h.page.close();

    const editor = await open(ctx);
    const dock = editor.page.getByLabel("Forge workspace");
    for (const [tool, layer] of [["Raise"], ["Dig"], ["Smooth"], ["Erode"], ["Plant"], ["Water","river"], ["Paint","rock"]]) {
      await dock.locator('[data-tool="' + tool + '"]').click({timeout:4000});
      await editor.frames(3);
      if (layer) await editor.ev(id => window.__nswpTest.controls.run(id), "fg-land-" + layer);
      await editor.page.mouse.move(525,335);
      await editor.frames(4);
      check("falls: spherical desktop cursor for " + tool, await sphereRadius(editor) > 0, await editor.forge());
      if (tool === "Dig") await editor.shot("falls-brush");
    }
    check("falls: clean brush previews", !editor.errors.length, editor.errors);
  } finally { await ctx.close(); }
}

async function testLinksTrial() {
  // Serve the actual app locally at its opt-in origin. No live requests.
  for (const vr of [false, true]) {
    const ctx = await context(vr);
    try {
      const h = await open(ctx, "?seed=83&tests=all#discard-me");
      const {page, ev} = h;
      if (!vr) {
        await ev(()=>window.__nswpTest.face(0,-25));
        await h.frames(6);
        await h.press(/Add ground/);
        await h.frames(4);
        await drag(page,[545,356],[553,357],3);
        if (!await h.settled(1)) throw Error("Missing test edit");
      }
      const draft = (await h.forge()).root;
      if (!vr) {
        const refresh = () => ev(() => window.__nswpTest.controls.run("refresh-world"));
        check("refresh is always available", await refresh(), draft);
        check("Later cancels refresh", await ev(() => window.__nswpTest.controls.run("refresh-later")), draft);
        await refresh();
        await Promise.all([page.waitForEvent("load",{timeout:25000}),refresh()]);
        await page.waitForFunction(()=>window.__nswpTest?.state["forge-ready"],null,{timeout:45000});
        check("verified draft survives refresh from an example",(await h.forge()).root===draft && await ev(root=>localStorage.getItem("forge:last")===root && !!localStorage.getItem("forge:"+root),draft),draft);
      }
      let reports=0;
      await ctx.route(/^https:\/\/collect\.relay\.bitblocks\.network\/v1\/(diagnostics|automatic)$/,route=>{reports++;return route.abort();});
      async function wristWorlds() {
        await ev(()=>{
          const l=window.__xr.controllers.left;
          l.position.set(.17,1.24,-.43);
          l.quaternion.set(-.270598,-.653281,.270598,.653281);
          window.__nswpTest.controls.signal("show:forge");
        });
        await h.frames(14);
        await ev(()=>window.__nswpTest.console.pressLabelled("Worlds"));
        await h.frames(5);
        await ev(()=>window.__nswpTest.controls.run("fg-worlds-more"));
        await h.frames(5);
      }
      const dock = page.getByLabel("Forge workspace");
      const panel = page.getByLabel("Forge worlds", {exact:true});
      const ids = () => ev(() => window.__nswpTest.controls.view().sections.flatMap(s=>s.items.map(i=>i.id)));
      if (vr) {
        await dock.locator('[data-tool="VR"]').click({timeout:7000});
        await page.waitForFunction(()=>window.__nswpTest.state.xr==="presenting");
        await wristWorlds();
      } else {
        await dock.getByRole("button",{name:"Worlds",exact:true}).click();
        await panel.locator("details summary").click();
        await panel.getByText("Performance tests",{exact:true}).waitFor();
        await h.shot("test-links");
      }
      const choices=await ids();
      check("private editor has no share action "+vr,!choices.includes("forge-pulse-share")&&!choices.includes("forge-pulse-settings"),choices);
      check("both tests and edit copies "+vr,["fg-test-stress","fg-test-stress640","fg-bellwater","fg-bellwater640","fg-region640"].every(id=>choices.includes(id)),choices);
      for (const example of ["stress", "stress640"]) {
        if(example==="stress640") {
          // Back from the first one there is no ?tests=all: this test has its door in the dev world.
          check("the dev world's page opens "+vr,await ev(()=>window.__nswpTest.controls.run("fg-dev")));
          await ev(()=>window.__nswpTest.controls.run("dev-door-speed-bellwater"));
        } else if(vr) {
          const label="Bellwater 320 m · BitPulse";
          // The builder's own worlds come first, then the tests: both may need a scroll.
          const target=await ev(label=>window.__nswpTest.console.describe().buttons.includes(label),label);
          check("wrist target "+example,target,await ev(()=>window.__nswpTest.console.describe()));
          if(!await ev(label=>window.__nswpTest.console.pressLabelled(label),label))throw Error("Missing wrist button "+label);
        } else {
          if(!await panel.locator("details[open]").count())await panel.locator("details summary").click();
          await panel.locator('[data-id="fg-test-'+example+'"]').click();
        }
        await page.waitForURL(WORLD+"/?example="+example,{timeout:20000});
        await page.waitForFunction(()=>window.__nswpTest?.state["forge-ready"],null,{timeout:45000});
        if(vr)await page.waitForFunction(()=>window.__nswpTest.state.xr==="presenting",null,{timeout:20000});
        const size=example==="stress"?320:640;
        check("read-only "+size+" m "+vr,await dock.count()===0 &&
          await ev(size=>window.__forge.stress().diagnostics.sideM===size,size),page.url());
        const actions=await ids();
        check("both public tests offer VR sharing "+size+" "+vr,actions.includes("forge-pulse-share")===vr && actions.includes("forge-pulse-quick")===vr,actions);
        if(vr){
          await ev(()=>{
            const l=window.__xr.controllers.left;
            l.position.set(.17,1.24,-.43);
            l.quaternion.set(-.270598,-.653281,.270598,.653281);
            window.__nswpTest.controls.signal("show:view");
          });
          await h.frames(12);
          const visible=label=>ev(s=>!!window.__nswpTest.console.sheet.whereIs(s),label);
          check("wrist Share performance "+size,await visible("Share performance"),await ev(()=>window.__nswpTest.console.describe()));
          await ev(()=>window.__nswpTest.console.pressLabelled("Share performance"));
          await h.frames(5);
          check("wrist Record 30 seconds "+size,await visible("Record 30 seconds"),await ev(()=>window.__nswpTest.console.describe()));
          await ev(()=>window.__nswpTest.controls.run("forge-pulse-cancel"));
        }
        await ev(()=>window.__nswpTest.controls.run("back-to-forge"));
        await page.waitForURL(url=>url.pathname==="/"&&!url.searchParams.has("example"),{timeout:20000});
        await page.waitForFunction(()=>window.__nswpTest?.state["forge-ready"]);
        if(vr)await page.waitForFunction(()=>window.__nswpTest.state.xr==="presenting",null,{timeout:20000});
        check("kept editor draft "+size+" "+vr,await ev(()=>localStorage.getItem("forge:last"))===draft);
        if(example==="stress"){
          if(vr) await wristWorlds();
          else await dock.getByRole("button",{name:"Worlds",exact:true}).click();
          await h.until(async()=>(await ids()).includes("fg-dev"));
        }
      }
      if (vr) await ev(()=>window.__nswpTest.controls.run("fg-draft"));
      else await page.getByRole("button",{name:/^Go on with /}).click({timeout:15000});
      check("reopened draft "+vr,!!await h.until(async()=>(await h.forge())?.root===draft,15000),[await h.forge(),h.errors]);
      if(vr && process.argv.includes("--soak")){
        await wristWorlds();
        const run=id=>ev(id=>window.__nswpTest.controls.run(id),id);
        await run("fg-bellwater");
        const editable=await h.until(async()=>(await ids()).includes("forge-pulse-settings"),30000);
        check("clean sample copy is eligible",editable,await h.forge());
        if(editable){
          const sample=async(mode,preview)=>{
            await run("forge-pulse-share");
            await run("forge-pulse-start");
            const done=await h.until(async()=>(await ids()).includes("forge-pulse-send"),85000);
            const row=await ev(()=>window.__nswpTest.controls.view().sections.flatMap(s=>s.items)
              .find(i=>i.id==="forge-pulse-result-1")?.label);
            check("VR report "+mode,done && row?.includes(mode) && row?.includes(preview) &&
              (mode==="editor" ? !row.endsWith(" 1×"):row.endsWith(" 1×")),row??await h.forge());
            await run("forge-pulse-cancel");
          };
          await run("arm-preview"); await run("arm-preview-wire");
          await sample("editor","LOD wireframe");
          await run("fg-explore");
          await h.frames(25);
          await sample("explore","Game lighting");
        }
      }
      check("no unsolicited diagnostic request or page errors "+vr,reports===0&&!h.errors.length,h.errors);
    } finally {await ctx.close();}
  }
}

async function highlandTrial() {
  const ctx=await context(true);
  const reports=[];
  if(STRESS) await ctx.route(/^https:\/\/collect\.relay\.bitblocks\.network\/v1\/(diagnostics|automatic)$/,route=>{
    const r=route.request();
    if(r.method()==="POST") reports.push({body:r.postDataJSON(),headers:r.headers()});
    return route.fulfill({status:204,headers:{"access-control-allow-origin":WORLD,
      "access-control-allow-headers":"Content-Type","access-control-allow-methods":"POST"}});
  });
  try {
    const h=await open(ctx,LARGE?"?example=stress640":STRESS?"?example=stress":"?example=highlands");
    const {page,ev,frames,forge}=h;
    const reading=()=>ev(()=>window.__forge.adaptive());
    const initial=await reading();
    results["initial geometry"]=initial;
    const root=(await forge()).root;
    const start=await ev(()=>({ground:window.__forge.groundHere(),air:window.__forge.eyeClear(),bounds:window.__forge.recipe().boundsMm}));
    check("walkable arrival and expanded bounds",start.air && Number.isFinite(start.ground) &&
      start.bounds.join()===(LARGE?"-320000,-8000,-320000,320000,24000,320000":"-160000,-8000,-160000,160000,24000,160000"),start);
    check("village uses mixed terrain",initial.levels[8]>0 && initial.levels[32]>0 && initial.meshes<800,initial);
    async function visit(x,z,yaw,pitch,name) {
      await ev(([x,z,y,p])=>{window.__nswpTest.teleport(x,z);window.__nswpTest.face(y,p)},[x,z,yaw,pitch]);
      await frames(6);
      const ready=await h.until(async()=>{
        const a=await reading();
        return !a.busy && !a.failed && Math.abs(a.focus.x-x)<7 && Math.abs(a.focus.z-z)<7;
      },10000);
      const a=await reading();
      results[name+" geometry"]={...a,draw:await ev(()=>window.__nswpTest.drawn())};
      check(name+" detail follows the viewer",!!ready && a.meshes<800 && a.bytes<64*1024*1024,a);
      await frames(5);
      // Capturing pixels can block Chromium and inflate the XR frame tail.
      if(!LARGE || !process.argv.includes("--timing-only"))await h.shot(name);
    }
    async function enterStereo(){
    await page.locator("nswp-hud").getByRole("button",{name:"Menu",exact:true}).click();
    await ev(()=>window.__nswpTest.hud.setOpen(true,"look"));
    await page.locator("nswp-hud").getByRole("button",{name:/Enter VR/}).first().click({timeout:10000});
    if(!await h.until(()=>ev(()=>window.__nswpTest.state.xr==="presenting")))throw Error("Highlands XR entry");
    await ev(()=>window.__xr.position.set(0,1.6,0));
    await frames(16);
    }
    async function comparePulse(run){
      // Optional local adapter check with a memory-only sink. No SDK network transport.
      if(process.env.BITPULSE_ADAPTER){
        const {diagnostics}=await import(process.env.BITPULSE_ADAPTER);
        const sink={start:(metric,feature)=>({finish:values=>({metric,feature,values})})};
        const report=diagnostics(sink,run.feature,"standalone_xr").finish(run.activeMs,run.medianFps,run.target,run.loadMs,"none");
        check("BitPulse performance.v1 matches",report.metric===run.metric&&JSON.stringify(report.values)===JSON.stringify(run.values),report);
      }
    }
    if(LARGE && process.argv.includes("--editor-eye")){
      await page.close();
      for (const streamed of [false,true]){
        const editor=await open(ctx);
        const action=id=>editor.ev(id=>window.__nswpTest.controls.run(id),id);
        const read=()=>editor.ev(()=>{
          const f=window.__forge,a=f.adaptive();
          return {focus:a.focus,busy:a.busy,failed:a.failed,swaps:a.swaps,visible:f.visibility(),
            terrain:f.terrainDetail(),reads:a.stream?.readBytes,
            exploring:window.__nswpTest.state.forge.exploring};
        });
        await action(streamed?"fg-region640":"fg-bellwater640");
        if(!await editor.until(()=>editor.ev(()=>window.__forge.recipe().boundsMm[3]===320000&&window.__nswpTest.state.forge.ready),60000))throw Error("640 m load failed");
        if(streamed){
          if(!await editor.until(()=>editor.ev(()=>window.__nswpTest.state.forge.exploring &&
            window.__nswpTest.controls.view().sections.find(s=>s.id==="my-worlds")?.note?.includes("Streaming ")),30000))
            throw Error("No streamed arrival "+JSON.stringify(await read()));
          await action("fg-explore");
        }
        if(!await editor.until(()=>editor.ev(()=>window.__nswpTest.state.forge.ready&&!window.__nswpTest.state.forge.exploring),30000))
          throw Error("Editor entry failed "+JSON.stringify(await read()));
        const notice=editor.page.locator("#forge-welcome button");
        if(await notice.isVisible())await notice.click();
        await editor.frames(12);
        const before=await read(),mouse=editor.page.mouse;
        const {width,height}=editor.page.viewportSize();
        await mouse.move(width/2+190,height/2);
        await mouse.down({button:"middle"});
        await mouse.move(width/2,height/2,{steps:5});
        await mouse.up({button:"middle"});
        await mouse.wheel(0,-1700);
        await editor.frames(15);
        const moved=await editor.until(async()=>{
          const r=await read();
          return !r.busy && Math.abs(r.focus.x-before.focus.x)>100 && r.swaps>before.swaps;
        },30000);
        const after=await read();
        check((streamed?"streamed":"local")+" editor pan refines off-spawn terrain and culls models without a brush",
          moved && !after.failed && after.visible.selected<after.visible.total && after.terrain.triangles>0 &&
          (!streamed || after.reads>before.reads),{before,after});
        results[(streamed?"streamed":"local")+" camera"]={before,after};
        if(!streamed){
          // VR entry refits the table. Look down at it, then lean laterally
          // without moving either controller or the virtual player.
          await editor.page.getByLabel("Forge workspace").locator('[data-tool="VR"]').click({timeout:15000});
          await editor.page.waitForFunction(()=>window.__nswpTest.state.xr==="presenting");
          const look=(x,pitch)=>editor.ev(([x,pitch])=>{
            window.__xr.position.set(x,1.6,0);
            window.__xr.quaternion.set(Math.sin(pitch/2),0,0,Math.cos(pitch/2));
          },[x,pitch]);
          await look(0,0);
          await editor.frames(25);
          await look(0,-.57);
          await editor.frames(15);
          await editor.until(async()=>{const r=await read();return !r.busy && Math.abs(r.focus.x)<12;},20000);
          const centre=await read();
          await look(-.30,-.57);
          await editor.frames(15);
          await editor.until(async()=>{const r=await read();return !r.busy && r.focus.x < -135;},20000);
          const left=await read();
          await look(-.30,.4);
          await editor.frames(15);
          const away=await read();
          results["simulated headset camera"]={centre,left,away};
          check("stereo editor tracks a lean and holds its terrain through a glance away",
            Math.abs(centre.focus.x)<12 && Math.abs(left.focus.x+.30/.0017)<7 && !left.busy &&
            left.focus.x===away.focus.x && left.focus.z===away.focus.z && !editor.errors.length,{centre,left,away,errors:editor.errors});
        }
        await editor.page.close();
      }
      return;
    }
    if(LARGE && process.argv.includes("--districts")){
      await page.close();
      const editor=await open(ctx);
      const action=id=>editor.ev(id=>window.__nswpTest.controls.run(id),id);
      const panel=()=>editor.ev(()=>window.__nswpTest.controls.view().sections.find(s=>s.id==="my-worlds"));
      async function waitFor(test){
        if(!await editor.until(test,45000))throw Error("District failed "+JSON.stringify((await panel())?.note));
      }
      await action("fg-bellwater640");
      await waitFor(()=>editor.ev(()=>window.__forge.recipe().boundsMm[3]===320000&&window.__nswpTest.state.forge.ready));
      const waitPanel=id=>waitFor(async()=>(await panel())?.items.some(i=>i.id===id));
      async function move(id,x){
        await waitPanel("fg-districts");
        await action("fg-districts");
        await waitPanel("fg-district-"+id);
        await action("fg-district-"+id);
        await waitFor(()=>editor.ev(x=>window.__forge.recipe().district?.[0]===x&&window.__nswpTest.state.forge.ready,x));
        await waitPanel("fg-districts");
        return (await editor.forge()).root;
      }
      const first=await move("save",0);
      const east=await move("east",1);
      const west=await move("west",0);
      check("districts verify and restore exact root",first&&first===west&&east!==first,{first,east,west});
      check("private atlas stays local",!reports.length&&!editor.errors.length,editor.errors);
      return;
    }
    if(LARGE && process.argv.includes("--load-steps")){
      // The added-load test: offered in a made-up headset only, and never sent.
      await enterStereo();
      const items=()=>ev(()=>window.__nswpTest.controls.view().sections.flatMap(s=>s.items).filter(i=>/^forge-(route|steps)/.test(i.id)).map(i=>[i.id,i.label]));
      const press=id=>ev(id=>window.__nswpTest.controls.run(id),id);
      const has=async id=>(await items()).some(([i])=>i===id);
      page.on("console",m=>{if(m.text().startsWith("FORGE-PERF tries"))console.log(m.text());});
      await press("forge-steps");
      check("load steps: nothing starts before Start",await h.until(()=>has("forge-route-start"),5000)&&!await has("forge-route-verdict"),await items());
      await press("forge-route-start");
      if(!await h.until(async()=>/forge-route-(verdict|status)/.test(JSON.stringify(await items())),400000))throw Error("Timeout "+JSON.stringify(await items()));
      const lines=Object.fromEntries(await items());
      console.log("Load steps",lines);
      check("load steps: a result, no Send",/^Not a real headset, .+ (3 ms more page work made|No answer)/.test(lines["forge-route-verdict"])&&!Object.keys(lines).some(id=>id.includes("-share-")),lines);
      await h.shot("load-steps");
      const download=page.waitForEvent("download",{timeout:5000});
      await press("forge-route-save");
      const data=JSON.parse(readFileSync(await (await download).path(),"utf8")), r=data.readout.rows;
      const each=k=>[0,4,8].map(i=>[r[i],r[i+1],r[i+2],r[i+3]].map(x=>x[k]));
      console.log("Load steps: loops",data.loops,data.loopsFrom,"work",JSON.stringify(each("workMs")),"graphics",JSON.stringify(each("gpuMs")),"fps",JSON.stringify(each("fps")));
      console.log("Load steps: ground order",JSON.stringify(data.groundOrder?.map(o=>[o.place,o.last,o.frames,o.calls,o.triangles,o.gpuMs])),lines["forge-route-order-0"]);
      check("load steps: the ground in both orders, twice at each of two places",data.groundOrder?.map(o=>o.place+o.last).join()==="firesfalse,firestrue,firestrue,firesfalse,ridgefalse,ridgetrue,ridgetrue,ridgefalse"&&
        ["fires","ridge"].every(p=>{const s=data.groundOrder.filter(o=>o.place===p),same=k=>Math.max(...s.map(o=>o[k]))<=1.01*Math.min(...s.map(o=>o[k]));return same("calls")&&same("triangles");}),lines["forge-route-order-0"]);
      // The middle of the three places: a busy computer's own times drift by milliseconds between one step and the next.
      const grew=(k,step)=>each(k).map(x=>x[step]-(x[0]+x[3])/2).sort((a,b)=>a-b)[1];
      const work=[grew("workMs",1),grew("workMs",2)], drawing=[grew("gpuMs",1),grew("gpuMs",2)];
      check("load steps: twelve, and page work grew by 3 ms where it was added",r.length===12&&Math.abs(work[0]-3)<1.5&&Math.abs(work[1])<1.5,[work,each("workMs")]);
      check("load steps: graphics grew by about 3 ms where it was added",Math.abs(drawing[0])<1.5&&drawing[1]>1.5&&drawing[1]<6,[drawing,each("gpuMs")]);
      // A second run to compare with: the same load, without looking for one.
      await press("forge-route-discard");await press("forge-steps");
      const offered=await items();
      await press("forge-route-again");await h.shot("load-steps-again");await press("forge-route-start");
      if(!await h.until(async()=>/forge-route-(verdict|status)/.test(JSON.stringify(await items())),320000))throw Error("Timeout "+JSON.stringify(await items()));
      const once=page.waitForEvent("download",{timeout:5000}), told=Object.fromEntries(await items())["forge-route-same"];
      await press("forge-route-save");
      const again=JSON.parse(readFileSync(await (await once).path(),"utf8"));
      check("load steps: a second run can use the first one's load",again.loopsFrom==="fixed"&&JSON.stringify(again.loops)===JSON.stringify(data.loops)&&/^Same load/.test(told),[data.loops,again.loops,again.loopsFrom,told,offered]);
      check("load steps: nothing sent, no errors",!reports.length&&!h.errors.length&&data.vr===null&&data.frameParts===null,[reports.length,h.errors]);
      return;
    }
    if(LARGE && process.argv.includes("--route-test")){
      await enterStereo();
      const press=id=>ev(id=>window.__nswpTest.controls.run("forge-route"+id),id);
      const status=()=>ev(()=>window.__nswpTest.controls.view().sections.flatMap(s=>s.items).filter(i=>i.id.startsWith("forge-route")).map(i=>[i.id,i.label]));
      console.log("Local route",await status());
      if(process.argv.includes("--route-send")){
        const station=await ev(()=>window.__forge.recipe().studio.signs.find(s=>s.action==="benchmark"));
        check("comparison station at entrance",!!station,station);
        await ev(()=>{
          const hand=window.__xr.controllers.right;
          hand.position.set(.65,1.36,-.23);
          hand.quaternion.set(0,0,0,1);
        });
        await frames(10);
        const prompt=await ev(()=>[window.__forge.effects().vrPrompt,window.__nswpTest.where()]);
        console.log("Panel",prompt);
        await ev(()=>window.__xr.controllers.right.updateButtonValue("trigger",1));
        await frames(5);
        await ev(()=>window.__xr.controllers.right.updateButtonValue("trigger",0));
        await frames(9);
        const options=await status();
        if(!options.some(([id])=>id==="forge-route-start"))throw Error("No opt-in "+JSON.stringify(options));
        const label=options.find(([id])=>id==="forge-route-start")[1];
        const visible=await ev(s=>!!window.__nswpTest.console.sheet.whereIs(s),label);
        check("station opens a reachable Start without starting",visible && !reports.length,await ev(()=>window.__nswpTest.console.describe()));
        await press("-start");
        if(!await h.until(async()=>JSON.stringify(await status()).includes("forge-route-verdict"),220000))throw Error("Timeout "+JSON.stringify(await status()));
        await h.until(async()=>JSON.stringify(await status()).includes("BitPulse has it"),15000);
        const result=await status();
        console.log("Route result",result);
        const body=reports[0]?.body;
        check("one report, marked as ours, by itself, and no Send left to press",!result.some(([id])=>id==="forge-route-share-send"));
        check("the report",reports.length===1&&body?.v===4&&body.test==="views"&&body.map==="bellwater640"&&body.synthetic&&body.ran?.device==="desktop"&&body.ran.browser==="chrome"&&body.ran.kit&&body.load===null&&
          (body.foveationAsked===null||Number.isInteger(body.foveationAsked)&&body.foveationAsked>=0&&body.foveationAsked<=100)&&typeof body.tileSmoothing==="boolean"&&body.vrMinutes===0&&body.runInVisit===1&&
          body.session==="xr-emulated"&&body.rows?.length===9&&body.rows.every(r=>r.length===15&&(body.hz===null?r[14]===null:r[14].reduce((a,b)=>a+b)===r[0]))&&body.width>0&&body.build===await ev(()=>document.querySelector('meta[name="nswp-build"]').content)&&
          JSON.stringify(result).includes(body.nonce.slice(0,10))&&!h.errors.length,[body,h.errors]);
        if(body && process.env.FORGE_COMPARE_CAPTURE)writeFileSync(process.env.FORGE_COMPARE_CAPTURE,JSON.stringify(body),{mode:0o600});
        return;
      }
      await press("");await press("-start");
      await frames(4); await press("");
      if(!await h.until(async()=>JSON.stringify(await status()).includes("discarded"),15000))throw Error("Cancel failed "+JSON.stringify(await status()));
      const logged=[];
      page.on("console",m=>{if(m.text().startsWith("FORGE-PERF "))logged.push(m.text());});
      await press("");await press("-start");
      if(!await h.until(async()=>/forge-route-(verdict|status)/.test(JSON.stringify(await status())),220000))throw Error("Timeout "+JSON.stringify(await status()));
      if(!JSON.stringify(await status()).includes("forge-route-save"))throw Error(JSON.stringify(await status()));
      // The numbers must be readable in the headset, not only in the file: a screenshot is what comes back.
      const lines=Object.fromEntries(await status());
      const views=Object.keys(lines).filter(id=>id.startsWith("forge-route-view-")).map(id=>lines[id]);
      check("wrist shows the worst view, nine views and the build",/^worst view: \S+ [\d.]+ FPS · p95 .+ · peak .+ · gpu /.test(lines["forge-route-worst"]) && /^Not a real headset, so no answer about 72\. The most a frame costs is /.test(lines["forge-route-verdict"]) &&
        views.length===9 && views.every(v=>/^\S+ [\d.]+ FPS · p95 [\d.]+ · peak [\d.]+ · work [\d.]+ · gpu ([\d.]+|\?) ms( · held 1, 2, 3, 4\+ refreshes: \d+, \d+, \d+, \d+)?$/.test(v)) &&
        /^2 eyes · .+ · level 0 held · build [0-9a-f]{8} · map [0-9a-f]{8} · xr-emulated$/.test(lines["forge-route-identity"]),lines);
      await ev(()=>{
        const l=window.__xr.controllers.left;
        l.position.set(.17,1.24,-.43);
        l.quaternion.set(-.270598,-.653281,.270598,.653281);
        window.__nswpTest.controls.signal("show:forge-compare");
      });
      await frames(14);
      // The lines have no place of their own to ask for (only what can be pressed has): they come in this order from an unscrolled list, and the picture is there to look at.
      const panel=await ev(()=>({lines:window.__nswpTest.console.describe().lines,scroll:window.__nswpTest.console.sheet.state.rowsScroll}));
      check("the answer and the worst view lead the wrist's lines, unscrolled",panel.scroll===0&&panel.lines[0]===lines["forge-route-verdict"]&&panel.lines[1]===lines["forge-route-worst"],panel);
      await h.shot("route-wrist");
      const download=page.waitForEvent("download",{timeout:5000});
      await press("-save");
      const data=JSON.parse(readFileSync(await (await download).path(),"utf8"));
      check("local calibration",data.device==="desktop"&&data.rows.length===9&&reports.length===1&&reports[0].body.synthetic&&!h.errors.length,data.rows.map(r=>[r.name,r.calls,r.triangles]));
      if(process.env.FORGE_READOUT_OUT)writeFileSync(process.env.FORGE_READOUT_OUT,JSON.stringify(data.readout)+"\n");
      const readout=data.readout;
      check("saved readout has BitPulse's shape",readout?.kind==="forge-readout"&&readout.version===1&&readout.test==="bellwater640"&&readout.session==="xr-emulated"&&
        readout.eyes===2&&data.build.startsWith(readout.build)&&readout.level===0&&readout.reach===80&&readout.rows.length===9&&readout.rows.every(r=>r.workMs>0&&r.calls>0&&r.triangles>0),readout);
      const routeLines=logged.splice(0).map(l=>l.split(" "));
      check("the console marks nine views and the result, for the headset's own log",routeLines.length===19&&new Set(routeLines.map(w=>w[2])).size===1&&
        routeLines.filter(w=>w[1]==="start").map(w=>w[3]).join()===readout.rows.map(r=>r.name).join()&&
        JSON.stringify(JSON.parse(routeLines.at(-1).slice(3).join(" ")))===JSON.stringify(readout),routeLines.map(w=>w.slice(1,4).join(" ").slice(0,40)));
      await press("-discard");
      check("local deletion",!JSON.stringify(await status()).includes("forge-route-save"));
      // Test this map, pressed just after a slow spell has lowered the governor. Real slow frames, not a set level.
      const detail=()=>ev(()=>{const a=window.__forge.adaptive();return {level:a.budget,reach:a.stream?.reachMm/1000,failures:a.stream?.failures};});
      const slow=on=>ev(on=>{
        cancelAnimationFrame(window.__slow);
        const spin=()=>{const end=performance.now()+30;while(performance.now()<end);window.__slow=requestAnimationFrame(spin);};
        if(on)spin();
      },on);
      await slow(true);
      check("slow frames lower the governor",await h.until(async()=>(await detail()).level>0,20000),await detail());
      const lowered=await detail();
      const map=id=>ev(id=>window.__nswpTest.controls.view().sections.flatMap(s=>s.items).find(i=>i.id==="fg-access-test-map"+id)?.label,id);
      const run=id=>ev(id=>window.__nswpTest.controls.run("fg-access-test-map"+id),id);
      await run("");
      await page.waitForTimeout(1500);
      const during=await detail();
      check("a streamed map's test starts, and stays at full detail through slow frames",during.level===0&&during.reach===80&&/Stop/.test(await map("")),{lowered,during});
      await slow(false);
      if(!await h.until(()=>map("-result"),80000))throw Error("Map test timeout");
      // The next frame puts it to work.
      check("the lowered level comes back",await h.until(async()=>(await detail()).level>0,2000),{lowered,back:await detail()});
      const said={verdict:await map("-verdict"),result:await map("-result"),identity:await map("-identity"),local:await map("-local")};
      console.log("Test this map",said);
      check("the map's answer, timings and place are on the wrist",/^Not a real headset, so no answer about 72\. The most a frame costs is /.test(said.verdict)&&/ FPS · p95 .+ · gpu /.test(said.result)&&
        /draws · .+ triangles · 2 eyes · .+ · level 0 held · build [0-9a-f]{8} · map [0-9a-f]{8} · xr-emulated$/.test(said.identity),said);
      const saved=page.waitForEvent("download",{timeout:5000});
      await run("-save");
      const scene=JSON.parse(readFileSync(await (await saved).path(),"utf8"));
      if(process.env.FORGE_SCENE_READOUT_OUT)writeFileSync(process.env.FORGE_SCENE_READOUT_OUT,JSON.stringify(scene)+"\n");
      check("Test this map saves the same shape",scene.kind==="forge-readout"&&scene.version===1&&scene.test==="map"&&scene.level===0&&scene.reach===80&&scene.eyes===2&&
        logged.map(l=>l.split(" ")[1]).join()==="start,end,result"&&JSON.stringify(JSON.parse(logged[2].split(" ").slice(3).join(" ")))===JSON.stringify(scene)&&
        scene.rows.length===1&&scene.rows[0].workMs>0&&scene.rows[0].calls>0&&!h.errors.length,[scene,h.errors.slice(0,3),logged.map(l=>l.slice(0,60))]);
      // This one ran on live ground, which no visitor of the finished map sees: it stays here, and its lines say why.
      check("a test on live ground sends nothing and says so",reports.length===1&&/^To share a result, test in Play with .+ baked ground\.$/.test(said.local??""),[reports.length,said.local]);
      // A browser that keeps a test log (BitBrowser) is told which map each stretch was on. On a page of its own: the
      // meter times whole frames, which would keep Forge's graphics timer from running during the tests above.
      await page.close();
      await ctx.addInitScript(()=>{window.__visits=[];window.nswp={can:n=>n==="meter",meter:l=>{window.__visits.push(JSON.parse(l));}};});
      const said2=[];
      ctx.on("console",m=>{if(m.text().startsWith("FORGE-MAP "))said2.push(m.text());});
      const named=await open(ctx,"?example=woodland-dive");
      const titled=want=>named.until(async()=>(await named.page.title()).startsWith(want+" · The Forge · build "),60000);
      const first=await titled("Woodland Dive");
      await named.ev(()=>window.__nswpTest.controls.run("fg-bellwater640"));
      const second=await titled("Bellwater 640 m");
      await flatFromSeed(named,7);
      const third=await titled("own world");
      const visit=await named.ev(()=>{window.dispatchEvent(new Event("pagehide"));return window.__visits.at(-1);});
      console.log("Map names",said2,visit?.label,visit?.startup?.map(s=>s.name));
      check("the page names each of our maps for the browser's log, and a visitor's world only as their own",first&&second&&third&&
        said2.map(l=>l.replace(/ · build [0-9a-f]{8}$/,"")).join()==="FORGE-MAP Woodland Dive,FORGE-MAP Bellwater 640 m,FORGE-MAP own world"&&
        /^Woodland Dive > Bellwater 640 m > own world · build [0-9a-f]{8}$/.test(visit?.label)&&!named.errors.length,
        [first,second,third,said2,visit?.label,named.errors.slice(0,3)]);
      return;
    }
    if(LARGE && process.env.FORGE_BENCH_OUT){
      const {verifyGpu}=await import("../sites/forge/benchmark-gpu.mjs");
      const vulkan=process.argv.includes("--vulkan");
      const verifiedGpu=vulkan && await verifyGpu(browser);
      await enterStereo();
      const {route,sampleStop}=await import("./forge-route.mjs");
      const {writeFileSync}=await import("node:fs");
      const seconds=Number(process.env.FORGE_BENCH_SECONDS??4);
      if(!(seconds>=1&&seconds<=30))throw Error("Expected 1 to 30 seconds per view");
      const rows=[];
      for(const pose of route)rows.push(await sampleStop(h,pose,seconds));
      await page.close();
      const editor=await open(ctx);
      await editor.ev(()=>window.__nswpTest.controls.run("fg-bellwater640"));
      if(!await editor.until(()=>editor.ev(()=>window.__forge.recipe().boundsMm[3]===320000&&window.__nswpTest.state.forge.ready),60000))throw Error("Editor sample not ready");
      await editor.page.getByLabel("Forge workspace").locator('[data-tool="VR"]').click({timeout:15000});
      await editor.page.waitForFunction(()=>window.__nswpTest.state.xr==="presenting");
      await editor.ev(()=>window.__xr.position.set(0,1.6,0));
      await editor.frames(30);
      rows.push(await sampleStop(editor,["overview",0,0,0],seconds,true));
      if(reports.length||h.errors.length||editor.errors.length)throw Error("Benchmark errors "+JSON.stringify([...h.errors,...editor.errors]));
      const build=JSON.parse(readFileSync(join(DIST,"nswp-build.json"),"utf8")).build;
      writeFileSync(process.env.FORGE_BENCH_OUT,JSON.stringify({version:1,route:"bellwater640-2",build,
        device:"desktop-stereo",profile:process.env.FORGE_BENCH_PROFILE,seconds,verifiedGpu,backend:vulkan?"vulkan":"software",
        browser:browser.version(),rows})+"\n");
      check("benchmark complete",true);
      return;
    }
    if(LARGE){
      await enterStereo();
      const probe=process.argv.includes("--profile-swaps")?await ctx.newCDPSession(page):null;
      if(probe){
        await probe.send("Profiler.enable");
        await probe.send("Profiler.start");
      }
      check("sparse spawn",initial.stream.total>=25 && initial.stream.resident<initial.stream.total,initial);
      check("selective index load",initial.stream.branchReads>0 && initial.stream.branchReads<initial.stream.branches,initial);
      for(const [x,z] of [[80,7],[128,0],[192,-15],[260,-4],[260,-37],[296,12]]){
        await visit(x,z,90,0,"east-"+x+"-"+z);
      }
      const end=await reading();
      check("640 m stereo", (await ev(()=>window.__nswpTest.drawn())).views===2);
      check("loads the outer village, evicts old pages and preserves the world",end.stream.reads>initial.stream.reads &&
        end.stream.resident<end.stream.reads && end.stream.failures===0 && (await forge()).root===root &&
        await ev(()=>window.__forge.recipe().studio.blocks.some(b=>b.x>280000)),end);
      await visit(0,0,0,0,"return");
      if(probe){
        const {profile}=await probe.send("Profiler.stop");
        const nodes=new Map(profile.nodes.map(n=>[n.id,n]));
        const parents=new Map(profile.nodes.flatMap(n=>(n.children??[]).map(id=>[id,n.id])));
        const costs=new Map();
        for(const id of profile.samples){
          const stack=[];
          for(let p=id;p;p=parents.get(p)){
            const name=nodes.get(p).callFrame.functionName;
            if(name)stack.push(name);
            if(name==="swapRegion"||name==="installRegion"){
              for(let i=0;i<stack.length;i++){
                const key=stack.slice(i).reverse().join("/");
                costs.set(key,(costs.get(key)??0)+1);
              }
              break;
            }
          }
        }
        results["main thread swap samples"]=[...costs].sort((a,b)=>b[1]-a[1]).slice(0,28);
        await probe.detach();
      }
      const ready=await h.until(()=>ev(ms=>window.__forge.stress().activeMs>=ms,process.argv.includes("--soak")?30000:1),100000);
      const run=await ev(()=>window.__forge.stress());
      results["simulated XR only"]=run;
      await comparePulse(run);
      check("640 m BitPulse remains local without consent",ready&&run.diagnostics.sideM===640&&run.diagnostics.samples>0 &&
        run.maxCalls>0&&run.maxTriangles>0&&!reports.length,run);
      check("no renderer errors",!h.errors.length,h.errors);
      return;
    }
    if(STRESS){
      const start=await ev(()=>window.__forge.stress());
      results["mask allocation"]=start.pages;
      check("water and cover use sparse pages",start.pages.water<10&&start.pages.cover<100&&start.pages.maskBytes<13000000,start);
      for(const x of [3,8,12,19,25,31,40,55,73,85]){
        await ev(x=>{window.__nswpTest.teleport(x,7);window.__nswpTest.face(0,-8)},x);
        await frames(4);
      }
      await visit(80,7,90,0,"stress-village");
      await visit(-4,-4,19,12,"stress-falls");
      await visit(-122,-40,0,0,"stress-forest");
      const far=await ev(()=>window.__forge.stress());
      check("distance simplifies village rooms",far.rooms>=10,far);
      await visit(0,0,-24,0,"stress-fire");
      const fx=await ev(()=>window.__forge.effects());
      check("dynamics and particle emitters",fx.sites===24 && fx.particles>0 && fx.physics,fx);
    }
    await h.shot("highlands-arrival");
    await visit(0,0,0,0,"highlands");
    await visit(-3,-6,18,0,"highlands-pier");
    await visit(-1,-4,-40,5,"highlands-lodge");
    await visit(-93,-76,0,5,"highlands-ridge");
    await visit(101,56,180,0,"highlands-pass");
    await visit(149,-143,135,0,"highlands-edge");
    const edge=await ev(()=>({ground:window.__forge.groundHere(),air:window.__forge.eyeClear(),
      inside:window.__forge.canStand(149,-143),outside:window.__forge.canStand(161,-143)}));
    check("ground and bounds beyond the old 64 m limit",edge.air && Number.isFinite(edge.ground) && edge.inside && !edge.outside,edge);
    // Step across a detail boundary without teleporting across the world.
    for(const x of [145,141,138,134,130,126,122]) {
      await ev(x=>window.__nswpTest.teleport(x,-143),x);
      await frames(2);
    }
    await visit(120,-143,135,0,"highlands-forest");
    // Compare the same residency footprint, including when the arrival
    // point is offset from the village centre.
    await visit(initial.focus.x,initial.focus.z,0,0,"highlands-return");
    const back=await reading();
    check("round trip releases obsolete patches",back.swaps>=4 && back.patches===initial.patches && back.bytes===initial.bytes && back.meshes===initial.meshes && (await forge()).root===root,back);
    await enterStereo();
    const off=await ev(()=>window.__nswpTest.drawn());
    results["village stereo"]=off;
    check("village stereo draws",off.views===2 && off.triangles>0,off);
    const visibility=await ev(()=>window.__forge.visibility());
    results["village plants"]=visibility;
    check("stereo culls distant stands",visibility.total>900 && visibility.selected>0 && visibility.selected<visibility.total,visibility);
    await ev(()=>window.__nswpTest.teleport(-122,110));
    await frames(1);
    await ev(()=>window.__nswpTest.teleport(126,-119));
    const caughtUp=await h.until(async()=>{
      const a=await reading();
      return !a.busy && !a.failed && Math.abs(a.focus.x-126)<7 && Math.abs(a.focus.z+119)<7;
    },16000);
    await frames(8);
    if(STRESS){
      await ev(()=>window.__nswpTest.teleport(0,0));
      const soak=process.argv.includes("--soak");
      const press=id=>ev(key=>window.__nswpTest.controls.run("forge-pulse-"+key),id);
      const rows=()=>ev(()=>Object.fromEntries(window.__nswpTest.controls.view().sections
        .flatMap(s=>s.items).filter(i=>i.id.startsWith("forge-pulse")).map(i=>[i.id.slice(12),i.label])));
      check("sharing stays off until consent",!reports.length && !(await press("start")),await rows());
      await press("share");
      const review=await rows();
      check("review precedes permission",review["info-3"]?.includes("Cloudflare") && review.start && review.cancel,review);
      await press("cancel");
      await press("share");
      await press("start");
      await frames(5);
      check("discard is available",!!(await rows()).stop,await rows());
      await press("stop");
      check("discard returns to local",!reports.length && !!(await rows()).share,await rows());
      if(soak){
        await press("share");
        await press("model");
        await press("start");
        const ready=await h.until(async()=>!!(await rows()).send,100000);
        const preview=await rows();
        check("pending until final Send",ready && reports.length===0 && preview["result-1"]?.includes("player") &&
          preview["result-2"]?.includes("XYZ") && preview["result-6"]?.includes("GPU"),preview);
        await press("share");
        await frames(6);
        const target=await ev(()=>window.__nswpTest.console.sheet.whereIs("Send to BitPulse"));
        check("review has a reachable Send button",!!target,await ev(()=>window.__nswpTest.console.describe()));
        await press("send");
        const sent=await h.until(async()=>reports.length===1 && (await rows()).status?.includes("received"),100000);
        const report=reports[0];
        check("one opt-in summary and matching receipt",sent && report.body.v===2 && report.body.test==="bellwater" &&
          report.body.view.mode==="player" && report.body.view.scalePpm===1000000 && report.body.hardware.cpuMs!==null &&
          Number.isInteger(report.body.location.x) && report.body.device==="quest_3s" &&
          !report.headers.referer && !report.headers.cookie && report.body.metrics.calls>0 &&
          report.body.metrics.triangles>0 && (await rows()).status.includes(report.body.nonce.slice(0,10)),
          {count:reports.length,rows:await rows()});
      }
      const sampled=await h.until(async()=>await ev(ms=>window.__forge.stress().activeMs>=ms,soak?30000:1),soak?100000:10000);
      const run=await ev(()=>window.__forge.stress());
      check("XR monitor produces local samples",sampled && run.maxTriangles>0 && run.maxCalls>0,run);
      results["simulated XR only"]=run;
      await comparePulse(run);
    }
    results["edge stereo"]=await ev(()=>window.__nswpTest.drawn());
    check("fast XR travel keeps the last destination",caughtUp && results["edge stereo"].views===2,await reading());
    check("no renderer errors",!h.errors.length,h.errors);
  } finally {await ctx.close();}
}

async function budgetTrial() {
  const roots = new Set();
  for (const [name, query] of [
    ["blank", ""],
    ["oak", "?recipe=/oak-grove.json"],
    ["dive", "?example=woodland-dive"],
  ]) {
    const ctx = await context(true);
    try {
      const h = await open(ctx, query);
      const { page, ev, frames, forge } = h;
      const root = (await forge()).root;
      check(name + " distinct recipe", !!root && !roots.has(root), root);
      roots.add(root);
      // Forge's own button, the one that stays: the kit's Menu button is there only for a new world's first two seconds.
      await page.getByLabel("Forge workspace").getByRole("button", { name: "Enter VR", exact: true }).click({ timeout: 10000 });
      if (!await h.until(() => ev(() => window.__nswpTest.state.xr === "presenting"))) throw Error(name + " XR entry");
      await ev(() => window.__xr.position.set(0, 1.6, 0));
      await frames(10);
      if (!(await forge()).overview) await ev(() => window.__nswpTest.controls.run("forge-view"));
      let tableHigh;
      for (const stage of ["table", "ground"]) {
        const playing = stage === "ground";
        if (playing) await ev(() => window.__nswpTest.controls.run("fg-explore"));
        const id = name + " " + stage;
        const ready = await h.until(async () => {
          const f = await forge();
          return f.ready && f.exploring === playing && f.overview !== playing;
        }, 6000);
        if (!ready) throw Error(id + " did not settle");
        await frames(20);
        const toggle = () => ev(() => window.__nswpTest.controls.run("vr-performance"));
        const meter = () => ev(() => window.__forge.performance());
        const off = await ev(() => window.__nswpTest.drawn());
        check(id + " unmetered stereo", await meter() === null && off.views === 2 && off.calls > 0 && off.triangles > 0, off);
        await toggle();
        const on = await h.until(meter, 5000);
        check(id + " measured stereo", on?.views === 2 && on.calls > 0 && on.triangles > 0 &&
          Number.isFinite(on.saved) && on.saved >= 0 && on.saved <= 100, on);
        const visibility = await ev(() => window.__forge.visibility());
        if (name === "dive" && playing) {
          check("Dive culls offscreen instances in stereo", visibility?.selected > 0 &&
            visibility.selected < visibility.total && visibility.total >= 96, visibility);
        }
        results[id] = { off: [off.calls, off.triangles], on: [on?.calls, on?.triangles], detail: on?.detail, visibility };
        // Compare within the same pose. Allow small changes in visible effects
        // while the sampling window fills. Never set an FPS target for IWER.
        check(id + " monitor draw budget", on && on.calls <= off.calls + 6 &&
          on.triangles <= off.triangles + 2048, { off, on });
        if (!playing) tableHigh = on?.plants?.high;
        else if (name !== "blank") {
          check(id + " nearer plants gain detail", on?.plants?.high > tableHigh && on?.plants?.low > 0, on);
        }
        await toggle();
        await frames(4);
        check(id + " monitor closed without edits", await meter() === null && (await forge()).root === root, await forge());
      }
      check(name + " clean route", !h.errors.length, h.errors.slice(0, 3));
    } finally {
      await ctx.close();
    }
  }
}

// A fixed camera looks at a turning miniature. Compare the sun in the
// miniature's own frame, and check rendered pixels as well as uniforms.
async function orbitTrial() {
  const ctx = await context();
  try {
    const h = await open(ctx);
    const { page, ev, frames, forge } = h;
    const dock = page.getByLabel("Forge workspace");
    const panel = page.getByLabel("Forge inspector", {exact:true});
    const tool = async name => { await reveal(dock,name); await dock.getByRole("button",{name,exact:true}).click({timeout:5000}); };
    const state = () => ev(() => window.__forge.recipe().studio);
    const sky = () => ev(() => window.__forge.sky());
    const edit = async (id, key) => {
      const root = (await forge()).root;
      const row = panel.locator('[data-id="'+id+'"]');
      if (key) await row.press(key,{timeout:5000});
      else await row.click({timeout:5000});
      if (!await h.until(async () => {
        const f = await forge();
        return f.ready && f.root !== root;
      })) throw Error("No committed edit for "+id+" "+JSON.stringify(await forge()));
      await frames(3);
    };
    await tool("Sky");
    await edit("fg-day-preset-night");
    await edit("fg-day-orbit-body-None");
    const night = await sky();
    check("orbit: moonless stars",night.visible && night.stars > 0 && (await state()).atmosphere.body === "None",night);
    await edit("fg-day-weather-Snow");
    await edit("fg-day-orbit-space");
    await edit("fg-day-orbit-body-Planet");
    await edit("fg-day-orbit-rings");
    await edit("fg-day-orbit-cycle","ArrowRight");
    const orbit = await sky();
    check("orbit: no atmosphere despite saved snow",orbit.space && orbit.rings && !orbit.clouds &&
      (await state()).climate.kind === "Snow" && !(await panel.locator('[data-id="fg-day-weather-Snow"]').count()),orbit);
    await frames(8);
    check("orbit: phase clock advances",(await sky()).phase !== orbit.phase,await sky());
    await h.shot("orbit-controls");
    await tool("Settings");
    // Swimming is on in a world that says nothing: the first press turns it off, the second on again.
    await edit("fg-access-swim");
    check("orbit: one press turns swimming off, and the world keeps that",(await state()).motion?.swim === false,(await state()).motion);
    await edit("fg-access-swim");
    await edit("fg-access-buoyancy","ArrowLeft");
    await edit("fg-access-gravity","Home");
    const floor = await forge();
    await edit("fg-access-ground");
    const empty = await forge(), motion = (await state()).motion;
    check("orbit: editable zero gravity with preserved swim settings",!motion.ground && !motion.gravity &&
      motion.swim && motion.buoyancy === 90 && empty.chunks === 0 && floor.chunks > 0,{motion,empty});
    await h.shot("orbit-motion");
    await ev(()=>window.__nswpTest.controls.run("forge-undo"));
    check("orbit: undo restores the exact terrain",await h.until(async () => {
      const f = await forge();
      return f.ready && f.root === floor.root && f.chunks === floor.chunks;
    }),await forge());
    await ev(()=>window.__nswpTest.controls.run("forge-redo"));
    check("orbit: redo removes terrain",await h.until(async () => {
      const f = await forge();
      return f.ready && f.root === empty.root && !f.chunks;
    }),await forge());
    await tool("Explore");
    if (!await h.until(async () => (await forge()).exploring)) throw Error("Explore unavailable");
    await ev(()=>{ document.activeElement?.blur(); window.__nswpTest.face(0,22); });
    await frames(42);
    await h.shot("orbit-planet");
    const height = () => ev(()=>window.__forge.offset());
    const before = await height();
    await page.keyboard.down("Space");
    const rose = await h.until(async () => (await height()) > before + .2,5000);
    await page.keyboard.up("Space");
    const raised = await height();
    await page.keyboard.down("q");
    const sank = await h.until(async () => (await height()) < raised - .2,5000);
    await page.keyboard.up("q");
    check("orbit: Space and Q fly above and below the starting altitude",rose && sank,{before,raised,after:await height()});
    check("orbit: clean shaders and scene",!h.errors.length,h.errors);
  } finally { await ctx.close(); }
}

async function skyTrial() {
  const ctx = await context(true);
  try {
    const h = await open(ctx, "?recipe=/split-falls.json");
    const { page, ev, frames, forge } = h;
    const run = id => ev(id => window.__nswpTest.controls.run(id), id);
    const read = () => ev(() => {
      const sky = window.__forge.sky();
      let scene = window.__nswpTest.console.group;
      while (scene.parent) scene = scene.parent;
      const terrain = scene.getObjectByName("forge-terrain");
      const inverse = terrain.matrixWorld.clone().invert();
      const localSun = terrain.position.clone().fromArray(sky.sun).transformDirection(inverse).toArray();
      return { ...sky, localSun };
    });
    const dot = (a,b) => a.reduce((s,v,i) => s+v*b[i], 0);
    const luminance = rgb => dot(rgb,[.21,.72,.07]);
    const aligned = s => s.visible && dot(s.sun,s.light) > .9999;
    const panel = page.getByLabel("Forge inspector", { exact:true });
    const preset = async (name, minutes) => {
      await panel.locator('[data-id="fg-day-preset-' + name + '"]').click({ timeout:5000 });
      const ok = await h.until(() => ev(m => window.__nswpTest.state.forge.ready &&
        window.__forge.recipe().studio.atmosphere.minutes === m,minutes),5000);
      check("sky " + name + " preset",ok,await forge());
      await frames(4);
      return read();
    };
    // Two patches inside the scene viewport, well clear of the controls.
    const pixels = async name => {
      await h.shot(name);
      return ev(async png => {
        const data = Uint8Array.from(atob(png), c => c.charCodeAt(0));
        const bmp = await createImageBitmap(new Blob([data], {type:"image/png"}));
        const c = new OffscreenCanvas(bmp.width,bmp.height).getContext("2d");
        c.drawImage(bmp,0,0);
        bmp.close();
        function sample(x,y) {
          const rgb = c.getImageData(x,y,60,60).data;
          let total = 0;
          for(let i=0;i<rgb.length;i+=4) total += .21*rgb[i]+.72*rgb[i+1]+.07*rgb[i+2];
          return Math.round(total/3600);
        }
        return { sky:sample(190,105), land:sample(520,325) };
      },readFileSync(shots.at(-1),"base64"));
    };
    await run("forge-view");
    if (!await h.until(async () => (await forge()).overview)) throw Error("Tabletop unavailable");
    await pressTool(page.getByLabel("Forge workspace"),"Sky",{timeout:5000});
    const noon = await preset("noon",720);
    const root = (await forge()).root;
    await h.shot("sky-overhead");
    await page.mouse.move(540,360);
    await page.mouse.down({button:"right"});
    await page.mouse.move(740,162,{steps:10});
    await page.mouse.up({button:"right"});
    await frames(6);
    const turn = await read();
    check("sky turns with table and stays aligned with light",aligned(noon) && aligned(turn) &&
      dot(noon.sun,turn.sun)<.9 && dot(noon.localSun,turn.localSun)>.9999 && (await forge()).root===root,{noon,turn});
    const dayPixels = await pixels("sky-noon");
    const dawn = await preset("dawn",390);
    const dusk = await preset("dusk",1050);
    check("dawn and dusk face opposite directions",aligned(dawn) && dot(dawn.sun,dusk.sun)<-.8,{dawn,dusk});
    check("sun warms and lowers at dusk",aligned(dusk) && dusk.horizon[0]>dusk.horizon[2] &&
      dusk.sunPower<noon.sunPower && dusk.sunPower>0,dusk);
    await h.shot("sky-dusk");
    const night = await preset("night",0);
    const nightPixels = await pixels("sky-night");
    results["day and night pixel luminance"] = { dayPixels, nightPixels };
    check("night reaches sky, lights, water and fog",night.visible && night.sunPower===0 &&
      night.fillPower<noon.fillPower && ["reflection","fog","horizon","zenith"].every(k=>
        luminance(night[k])<luminance(noon[k])*.5),{noon,night});
    check("rendered sky and terrain darken",nightPixels.sky<dayPixels.sky*.75 &&
      nightPixels.land<dayPixels.land*.75,{dayPixels,nightPixels});
    const clock = panel.locator('input[data-id="fg-day-time"]');
    await clock.press("ArrowRight",{timeout:5000});
    check("time slider adjusts the same clock",await h.until(()=>ev(() =>
      window.__forge.recipe().studio.atmosphere.minutes===1),4000),await forge());
    await preset("noon",720);
    const bar = await clock.boundingBox();
    const beforeDrag = (await forge()).root;
    await page.mouse.move(bar.x+bar.width/2,bar.y+bar.height/2);
    await page.mouse.down();
    await page.mouse.move(bar.x+2,bar.y+bar.height/2,{steps:4});
    await frames(4);
    const preview = await read();
    check("drag previews midnight without committing",preview.sunPower===0 &&
      luminance(preview.horizon)<luminance(noon.horizon)*.5 && (await forge()).root===beforeDrag,preview);
    await page.mouse.up();
    await frames(4);
    check("releasing the clock saves the preview",(await forge()).root!==beforeDrag && (await read()).sunPower===0,await forge());
    await run("forge-undo");
    await frames(4);
    check("one undo restores pre-drag lighting",(await forge()).root===beforeDrag && (await read()).sunPower===noon.sunPower,await read());
    const coverage = panel.locator('input[data-id="fg-day-clouds"]');
    await coverage.press("End",{timeout:5000});
    await frames(6);
    const cloudy = await read();
    check("overcast dims direct light",cloudy.sunPower < noon.sunPower && cloudy.clouds > noon.clouds,{cloudy,noon});
    await panel.locator('input[data-id="fg-day-brightness"]').press("End",{timeout:5000});
    await frames(6);
    const bright = await read();
    await panel.locator('input[data-id="fg-day-brightness"]').press("Home",{timeout:5000});
    await frames(6);
    const dim = await read();
    check("one brightness adjusts both sky and scene",dim.exposure===0 && bright.exposure>noon.exposure &&
      dim.sunPower===0 && dim.fillPower===0 && luminance(dim.horizon)<luminance(bright.horizon),{bright,dim});
    await run("forge-undo");
    await frames(6);
    check("undo restores daylight",(await read()).exposure===bright.exposure,await read());
    // Return to the authored exposure and cloud cover for the two-eye view.
    for (let i=0;i<2;i++) {
      await run("forge-undo");
      await frames(4);
    }
    await run("fg-day-weather-Snow");
    await frames(6);
    const snowy = await read();
    check("snow brings cloud and softer sunlight",snowy.sunPower<noon.sunPower && snowy.clouds>noon.clouds,snowy);
    await panel.getByRole("button",{name:"Close",exact:true}).click({timeout:4000});
    await run("fg-explore");
    if (!await h.until(async () => (await forge()).exploring)) throw Error("Explore unavailable");
    await frames(6);
    const ground = await read();
    check("explore keeps the same sun in landscape coordinates",aligned(ground) &&
      dot(noon.localSun,ground.localSun)>.9999 && ground.sunPower===snowy.sunPower,ground);
    await page.locator("nswp-hud").getByRole("button",{name:"Menu",exact:true}).click({timeout:5000});
    await ev(()=>window.__nswpTest.hud.setOpen(true,"look"));
    await page.locator("nswp-hud").getByRole("button",{name:/Enter VR/}).first().click({timeout:10000});
    if (!await h.until(()=>ev(()=>window.__nswpTest.state.xr==="presenting"))) throw Error("XR entry");
    await ev(()=>window.__xr.position.set(0,1.6,0));
    await frames(14);
    const stereo = await ev(()=>window.__nswpTest.drawn());
    check("stereo sky and lighting",stereo.views===2 && stereo.triangles>0 && aligned(await read()),stereo);
    await h.shot("sky-stereo");
    await ev(()=>{window.__nswpTest.teleport(0,-.2);window.__nswpTest.face(0,5);});
    await frames(12);
    const snow=await ev(()=>{
      let root=window.__nswpTest.console.group;
      while(root.parent)root=root.parent;
      const flakes=root.getObjectByName("forge-weather");
      const water=root.getObjectByName("forge-water");
      const u=flakes?.material.uniforms;
      return {visible:flakes?.visible,wet:u?.wet.value,depth:flakes?.material.depthTest,
        ordered:flakes?.renderOrder>water.renderOrder && flakes.renderOrder>root.getObjectByName("forge-spray").renderOrder,
        atlas:!!u?.landscape.value?.isDataTexture && u.landscape.value.image.width===256};
    });
    check("snow uses the water mask and draws after spray with depth testing",Object.values(snow).every(Boolean),snow);
    await h.shot("sky-snow-water");
    // Place a single high-contrast flake over a real wet cell. Compare
    // both eyes just above and below it, then disable only the mask as
    // a positive control for occlusion by the riverbed or camera framing.
    const flakePixels=async(height,mask)=>{
      await ev(([height,mask])=>{
        let scene=window.__nswpTest.console.group;
        while(scene.parent)scene=scene.parent;
        const m=scene.getObjectByName("forge-weather");
        const u=m.material.uniforms;
        const t=u.landscape.value.image;
        const cell=t.width/2;
        const level=t.data[(cell+(cell-10)*t.width)*4+3]*.125-8;
        m.geometry.attributes.origin.setXYZ(0,0,level+height-window.__forge.offset(),-2.4);
        m.geometry.attributes.origin.needsUpdate=true;
        m.onBeforeRender=()=>{
          m.geometry.instanceCount=1;
          u.shift.value.set(0,0,0);
          u.wet.value=mask;
          u.color.value.setRGB(1,0,1);
          u.size.value.set(.22,.22);
          u.opacity.value=1;
          m.material.uniformsNeedUpdate=true;
        };
      },[height,mask]);
      await frames(5);
      const png=await page.screenshot();
      return ev(async data=>{
        const bmp=await createImageBitmap(new Blob([Uint8Array.from(atob(data),c=>c.charCodeAt(0))],{type:"image/png"}));
        const {width,height}=bmp;
        const c=new OffscreenCanvas(width,height).getContext("2d");
        c.drawImage(bmp,0,0);
        bmp.close();
        const pixels=c.getImageData(0,0,width,height).data;
        const counts=[0,0];
        for(let i=0;i<pixels.length;i+=4)
          if(pixels[i]>190 && pixels[i+1]<80 && pixels[i+2]>190)counts[Number((i/4)%width>=width/2)]++;
        return counts;
      },png.toString("base64"));
    };
    const above=await flakePixels(.32,true), below=await flakePixels(-.16,true), control=await flakePixels(-.16,false);
    results["snow pixels per eye"]={above,below,control};
    check("the surface hides only submerged flakes in both eyes",above.every(n=>n>5) &&
      below.every(n=>n===0) && control.every(n=>n>5),{above,below,control});
    check("sky clean shaders and scene",!h.errors.length,h.errors);
  } finally { await ctx.close(); }
}

async function wideTrial() {
  const ctx=await context();
  try {
    const h=await open(ctx,"?size=320");
    const {page,ev,forge,settled}=h;
    const run=(id,value)=>ev(([id,value])=>window.__nswpTest.controls.run(id,value),[id,value]);
    const recipe=()=>ev(()=>window.__forge.recipe());
    check("wide editor starts at 320 m",(await recipe()).boundsMm[3]===160000,(await recipe()).boundsMm);
    await h.press(/Add ground/);
    await page.mouse.move(732,417);
    await h.frames(6);
    await drag(page,[732,417],[769,432],6);
    const first=await settled(1);
    const point=(await recipe()).edits[0]?.pointsMm[0];
    check("wide editor sculpts outside the old map",!!first && Math.abs(point?.[0])>32000,{first,point});
    await run("forge-undo");
    check("wide undo",!!await settled(0),await forge());
    await run("forge-redo");
    check("wide redo",(await settled(1))?.root===first?.root,await forge());
    await pressTool(page.getByLabel("Forge workspace"),"Sky");
    if(!(await recipe()).studio?.atmosphere)await run("fg-day-toggle");
    await h.until(async()=>(await recipe()).studio?.atmosphere,3000);
    await run("fg-day-weather-Rain");
    await h.until(async()=>(await recipe()).studio?.climate?.kind==="Rain",3000);
    await run("fg-day-fog","52");
    await h.until(async()=>(await recipe()).studio?.climate?.fog===52,3000);
    const sky=(await recipe()).studio;
    check("rain and fog together in the editor",!!sky?.atmosphere && sky.climate?.kind==="Rain" && sky.climate.fog===52,sky?.climate);
    await h.frames(6);
    await h.shot("wide");
    const root=(await forge()).root;
    await run("fg-as","Wide valley");
    await h.frames(5);
    const again=await open(ctx,"?root="+root);
    check("reopening preserves wide edits and atmosphere",(await again.settled(1))?.root===root,await again.forge());
    await again.page.close();
    await flatFromSeed(h,123);
    check("classic world still fits",!!await settled(0) && (await recipe()).boundsMm[3]===32000,(await recipe()).boundsMm);
    await h.frames(5);
    await flatFromSeed(h,456,1);
    await h.until(async()=>(await recipe()).seed===456,5000);
    check("map size action creates an editable large world",!!await settled(0) && (await recipe()).boundsMm[3]===160000,(await recipe()).boundsMm);
    await h.frames(5);
    await run("fg-bellwater");
    const pass=await h.until(async()=>{const r=await recipe();return r.seed===1831 && (await forge()).ready && r.studio?.plants?.length>1000;},45000);
    check("editable Bellwater includes the outer groves",!!pass,await forge());
    await h.shot("wide-bellwater");
    check("wide editor runs cleanly",!h.errors.length && !again.errors.length,[...h.errors,...again.errors]);
  } finally {await ctx.close();}
}
// Real inspector transitions on an editable, populated world. Keep this
// independent of the performance route and of the player's own saves.
// Build with FORGE_EDITOR_ERRORS=1. Serve the exact release in a sealed
// context and inspect a real, refused tool action. Never write to BitPulse.
async function editorErrorsTrial() {
  const ctx=await context(true);
  const reports=[];
  await ctx.route("https://collect.relay.bitblocks.network/v1/forge-errors",route=>{
    reports.push(JSON.parse(route.request().postData()));
    return route.fulfill({status:204,headers:{"access-control-allow-origin":WORLD}});
  });
  try {
    const h=await open(ctx);
    const {page,ev,frames,until}=h;
    const run=(id,value)=>ev(([i,v])=>window.__nswpTest.controls.run(i,v),[id,value]);
    const toggle="fg-access-share-issues";
    const read=()=>ev(id=>window.__nswpTest.controls.view().sections
      .find(s=>s.id==="world-settings")?.items.find(i=>i.id===id),toggle);
    check("no error sharing on a private map",!await read());
    await run("fg-bellwater");
    if(!await until(read,60000))throw Error("Missing error sharing for editable Bellwater");
    if(await page.locator("#forge-welcome[open]").isVisible())await dismissWelcome(h);
    const dock=page.getByLabel("Forge workspace");
    const path=()=>pressTool(dock,"Path",{timeout:6000});
    await path();
    await frames(3);
    if(!await run("fg-path-width","99"))throw Error("Path width control unavailable");
    await frames(3);
    check("rejected path stays local before opt-in",reports.length===0 && !(await read()).on);
    await dock.locator('[data-tool="Settings"]').click({timeout:6000});
    await page.getByLabel("Forge inspector",{exact:true}).locator('[data-id="'+toggle+'"]').click({timeout:6000});
    check("explicit sharing enabled",(await read())?.on);
    await path();
    await frames(3);
    const root=async()=>(await h.forge()).root;
    const original=await root();
    await drag(page,[385,426],[480,434],12);
    const edited=await until(async()=>{const r=await root();return r!==original && r;});
    check("a successful path keeps consent",!!edited && (await read())?.on);
    for(const [tool,expected] of [["Undo",original],["Redo",edited]]){
      await dock.locator('[data-tool="'+tool+'"]').click({timeout:6000});
      check(tool+" keeps consent",await until(async()=>await root()===expected) && (await read())?.on);
    }
    if((await h.forge()).tool!=="path")await path();
    await frames(3);
    if(!await run("fg-path-width","99"))throw Error("Path width control unavailable");
    const report=await until(()=>reports[0],5000);
    check("only the fixed rejection categories are sent",reports.length===1 &&
      JSON.stringify(report)===JSON.stringify({v:1,project:"forge",tool:"path",operation:"edit",reason:"invalid_input",disposition:"rejected"}),report);
    await dock.locator('[data-tool="VR"]').click({timeout:7000});
    await page.waitForFunction(()=>window.__nswpTest.state.xr==="presenting");
    await frames(5);
    check("sharing is visible in headset settings",(await read())?.on===true);
    if(await read()){
      if(!await run(toggle))throw Error("Stop sharing unavailable");
      await frames(3);
      check("sharing can stop in headset",(await read())?.on===false);
    }
    await run("fg-explore");
    check("explore hides sharing",await until(async()=>!(await read()),5000));
    check("no extra reports or page errors",reports.length===1 && !h.errors.length,h.errors);
  } finally {await ctx.close();}
}

// Same populated map, same gestures. Timings are observations, never pass thresholds.
async function editorLodTrial() {
  const ctx=await context();
  try {
    const ferry=process.argv.includes("--ferry");
    const populated=ferry||process.argv.includes("--populated");
    const h=await open(ctx,populated?"":"?size=640");
    const {page,ev,frames,forge,until}=h;
    if(populated){
      if(ferry)await ev(()=>window.__nswpTest.controls.run("fg-ferry"));
      else await ev(()=>window.__nswpTest.controls.run("fg-bellwater640"));
      if(!await until(()=>ev(()=>window.__nswpTest.state.forge.ready &&
        window.__forge.recipe().boundsMm[3]===320000),60000))throw Error("640 m load failed");
    }
    if(await page.locator("#forge-welcome[open]").isVisible())await dismissWelcome(h);
    const dock=page.getByLabel("Forge workspace");
    const click=async name=>{await reveal(dock,name);await dock.getByRole("button",{name,exact:true}).click({timeout:8000});};
    if(process.argv.includes("--seam")){
      const action=id=>ev(id=>window.__nswpTest.controls.run(id),id);
      async function waitFor(test,label){
        if(!await until(test,45000))throw Error(label+" "+JSON.stringify(await forge())+" "+h.errors.join(" "));
      }
      const panel=id=>waitFor(()=>ev(id=>window.__nswpTest.controls.view().sections
        .find(s=>s.id==="my-worlds")?.items.some(i=>i.id===id),id),id);
      async function save(id,x){
        await panel("fg-districts");
        await action("fg-districts");
        await panel("fg-district-"+id);
        await action("fg-district-"+id);
        await waitFor(()=>ev(x=>window.__forge.recipe().district?.[0]===x&&window.__nswpTest.state.forge.ready,x),id);
        await panel("fg-districts");
        return (await forge()).root;
      }
      const first=await save("save",0),east=await save("east",1);
      check("seam · unchanged west file",first===await save("west",0));
      await action("fg-explore");
      await frames(12);
      for(const dir of [1,-1]){
        await ev(d=>window.__nswpTest.teleport(319.4*d,3),dir);
        await waitFor(()=>ev(d=>window.__forge.districtEdge()?.[0]===d,dir),"edge readiness "+dir);
        check("seam · cleared for walking",await ev(d=>window.__forge.canStand(320.04*d,3),dir));
        const heading=await ev(()=>window.__nswpTest.heading());
        await ev(d=>window.__nswpTest.teleport(320.04*d,3),dir);
        await waitFor(()=>ev(d=>window.__forge.recipe().district?.[0]===(d>0?1:0),dir),"walk "+dir);
        await frames(4);
        const pos=await ev(()=>window.__nswpTest.where());
        check("seam · continuous position "+dir,Math.abs(pos[0]+319.96*dir)<.03&&Math.abs(pos[1]-3)<.03,pos);
        check("seam · heading "+dir,heading===await ev(()=>window.__nswpTest.heading()));
        check("seam · original content "+dir,(await forge()).root===(dir>0?east:first));
      }
      // Repeat with the real keyboard collision path (no test move across the seam).
      await ev(()=>{window.__nswpTest.teleport(319.4,3);window.__nswpTest.face(-90);});
      await waitFor(()=>ev(()=>window.__forge.districtEdge()?.[0]===1),"walking edge");
      await page.keyboard.down("KeyW");
      let walked;
      try{
        walked=await until(()=>ev(()=>window.__forge.recipe().district?.[0]===1),6000);
      }finally{await page.keyboard.up("KeyW");}
      const landing=await ev(()=>window.__nswpTest.where());
      check("seam · walk with keyboard",walked&&landing[0]<-315&&Math.abs(landing[1]-3)<.05,landing);
      check("seam · clean worker and shader",!h.errors.length,h.errors);
      return;
    }
    if(process.argv.includes("--heightmap")){
      const run=(id,value)=>ev(([id,v])=>window.__nswpTest.controls.run(id,v),[id,value]);
      await click("Worlds");
      const panel=page.getByLabel("Forge worlds",{exact:true});
      const choose=id=>panel.locator('[data-id="'+id+'"]').click({timeout:6000});
      await choose("fg-flat");
      const curve=process.argv.includes("--curve");
      const regional=curve || process.argv.includes("--regional");
      const kind=regional?"moor":"volcano";
      await choose("fg-terrain-"+kind);
      await run("fg-world-size-640");
      if(regional){
        await run("fg-rainfall","100");
        for(const id of ["fg-auto-rivers","fg-auto-vegetation"]){
          await choose(id);
          await choose(id);
        }
      }else{
        await run("fg-roughness","100");
        await run("fg-relief","125");
      }
      const dragPoint=async graph=>{
        await graph.scrollIntoViewIfNeeded({timeout:5000});
        const rect=await graph.boundingBox();
        const x=rect.x+.619*rect.width;
        await page.mouse.move(x,rect.y+.42*rect.height);
        await page.mouse.down();
        await page.mouse.move(x,rect.y+.34*rect.height,{steps:6});
        await page.mouse.up();
        await frames(3);
      };
      if(curve){
        await dragPoint(panel.locator('canvas[data-id="fg-new-elevation-graph"]'));
      }
      const thumb=panel.locator('[data-id="fg-terrain-preview"] canvas');
      const visibleMap=()=>thumb.evaluate(c=>c.getContext("2d").getImageData(c.width/2,c.height/2,1,1).data[3] && c.toDataURL());
      const before=await until(visibleMap,8000);
      await choose("fg-another");
      check("heightmap · shuffle updates the preview",!!before && !!await until(async()=>{
        const next=await visibleMap();
        return !!next && before!==next;
      },8000));
      await h.shot("heightmap-picker");
      const seed=Number(await panel.locator("#fg-seed").inputValue());
      await panel.locator('[data-id="fg-new"]').click({timeout:30000});
      if(!await until(()=>ev(k=>window.__forge.recipe().terrain.map?.kind===k,kind),30000))
        throw Error("Heightmap did not open. "+h.errors.join(" "));
      const initial=await h.settled(0);
      const r=await ev(()=>window.__forge.recipe());
      if(regional)check("heightmap · regional map, baked erosion, streams and plants",initial && r.seed===seed && (curve ? r.format===9 && r.terrain.map.curve?.points[4][1]>500 : r.format===8) &&
        r.terrain.map.erosion?.strength===100 && r.studio.marks?.some(m=>m.kind==="river") && r.studio.plants?.length>0,
        [seed,r.studio.marks?.length,r.studio.plants?.length]);
      else check("heightmap · generated in the editor",initial && r.seed===seed && r.terrain.heightMm===180000 &&
        r.terrain.map.roughness===100 && r.studio.ocean && r.format===14,r.terrain);
      await frames(10);
      await page.mouse.move(550,350);
      await page.mouse.down({button:"right"});
      await page.mouse.move(665,160,{steps:8});
      await page.mouse.up({button:"right"});
      await frames(6);
      await h.shot("heightmap");
      await pressTool(dock,"Raise");
      await run("fg-range-sculpt-entry","32");
      await frames(4);
      await page.mouse.move(506,368);
      await page.mouse.down();
      await page.mouse.move(546,354,{steps:4});
      await page.mouse.up();
      const raised=await h.settled(1);
      check("heightmap · raised and saved",raised?.saved && raised.root!==initial.root,raised);
      await run("forge-undo");
      check("heightmap · undo to generator",(await h.settled(0))?.root===initial.root);
      await run("forge-redo");
      check("heightmap · redo preserves generator",!!raised && (await h.settled(1))?.root===raised.root);
      if(curve){
        const inspector=page.getByLabel("Forge inspector",{exact:true});
        const action=id=>inspector.locator('[data-id="fg-elevation-'+id+'"]').click({timeout:5000});
        const graph=inspector.locator('canvas[data-id="fg-elevation-graph"]');
        const read=()=>ev(()=>window.__forge.recipe());
        const status=()=>ev(()=>window.__nswpTest.state.forge);
        const saved=await read();
        await pressTool(dock,"Heightmap",{timeout:5000});
        await action("reset");await frames(10);await h.shot("curve-preview");
        check("curve · preview leaves draft and save intact",(await status()).root===raised.root);
        await action("discard");
        await action("new");await frames(6);
        await page.mouse.move(509,366);await page.mouse.down();await page.mouse.move(580,375,{steps:7});await page.mouse.up();await frames(5);
        await action("paint");await action("reset");await dragPoint(graph);
        await graph.evaluate(g=>g.scrollIntoView({block:"start"}));await frames(8);await h.shot("curve-mask");
        await action("apply");
        const committed=await until(async()=>{const f=await status();return f.ready && f.saved && f.root!==raised.root && f;},30000);
        const next=await read(),region=next.terrain.map.regions?.[0];
        check("curve · painted mask and control point",!!committed && region?.strokes.length>1 && region.curve.points[4][1]>500,[committed?.root,region?.strokes.length,region?.curve.points]);
        for(const [name,a,b] of [["strokes",saved.edits,next.edits],["plants",saved.studio.plants,next.studio.plants]]){
          const i=a.findIndex((v,j)=>!isDeepStrictEqual(v,b[j]));
          check("curve · preserves "+name,isDeepStrictEqual(a,b),[a.length,b.length,i,a[i],b[i]]);
        }
        await run("forge-undo");check("curve · undo exact world",!!await until(async()=>{const f=await status();return f.ready && f.root===raised.root;},30000));
        await run("forge-undo");check("curve · still undoes the earlier lift",(await h.settled(0))?.root===initial.root);
        await run("forge-redo");check("curve · still redoes the earlier lift",(await h.settled(1))?.root===raised.root);
        await run("forge-redo");check("curve · redo exact world",!!committed && !!await until(async()=>{const f=await status();return f.ready && f.root===committed.root;},30000));
      }
      check("heightmap · clean worker and shader",!h.errors.length,h.errors);
      return;
    }
    if(process.argv.includes("--island")){
      const root=(await forge()).root;
      await pressTool(dock,"Raise");
      await ev(()=>window.__nswpTest.controls.run("fg-range-sculpt-entry","320"));
      await frames(3);
      const inspector=page.getByLabel("Forge inspector",{exact:true});
      check("island · resolution shown on the brush",await inspector.getByText(/8 m landscape/).isVisible());
      await inspector.locator("#brush-height").fill("120000");
      await frames(2);
      await page.mouse.move(450,372);
      await page.mouse.down();
      await page.mouse.move(554,354,{steps:4});
      await page.mouse.up();
      const up=await h.settled(1);
      const r=await ev(()=>window.__forge.recipe());
      check("island · saved height and pitch",up?.saved && r.edits[0]?.profile?.pitchMm===8000 &&
        r.edits[0].profile.height===120000 && r.boundsMm[4]===384000, r.edits[0]);
      await click("Pan");
      await page.mouse.move(550,350);
      await page.mouse.down({button:"right"});
      await page.mouse.move(610,155,{steps:8});
      await page.mouse.up({button:"right"});
      await frames(6);
      await h.shot("island-lift");
      await ev(()=>window.__nswpTest.controls.run("forge-undo"));
      check("island · undo restores original world",(await h.settled(0))?.root===root);
      await ev(()=>window.__nswpTest.controls.run("forge-redo"));
      check("island · redo restores lifted world",!!up && (await h.settled(1))?.root===up.root);
      check("island · clean worker and shader",!h.errors.length,h.errors);
      return;
    }
    if(ferry){
      const count=await ev(()=>window.__forge.recipe().studio?.plants?.length);
      check("Ferry Inn · mountain, stair and forest",count>600&&await ev(()=>{
        const r=window.__forge.recipe();
        return r.format===6 && !!r.studio.blocks[0].loft && r.edits[0].profile.height===148000 &&
          r.studio.blocks[1].y>100000 && r.studio.blocks[1].sketch.points.length===5;
      }),count);
      await click("Preview"); await click("Light probes");
      const signal=dock.locator(".lod-key:visible");
      // The cold 640 m load can still be swapping terrain. Wait for the
      // worker to light both grids and record the same observation we test.
      let reading="";
      const ready=await until(async()=>{
        reading=await signal.textContent({timeout:1000})??"";
        return /^Light probes · \d+ \/ \d+ m · [1-9]\d* lit/.test(reading);
      },60000);
      check("Ferry Inn · probes settle",ready,reading);
      await h.shot("ferry-probes");
      await click("Preview"); await click("Diffuse bounce");await frames(8);
      await h.shot("ferry-bounce");
    }
    await click("Preview"); await click("LOD wireframe");
    const before=await forge();
    const sample=async label=>{
      await frames(5);
      // Allow the focus debounce to expire before testing the worker queue.
      await page.waitForTimeout(150);
      await until(()=>ev(()=>!window.__forge.adaptive().busy),30000);
      await frames(3);
      const {focus,levels,failed,swaps}=await ev(()=>window.__forge.adaptive());
      const scale=(await forge()).scale;
      console.log(label,{scale,focus,levels,failed,swaps});
      await h.shot((ferry?"ferry-":populated?"bellwater-":"")+"lod-"+label);
      return {scale,focus,levels,failed,swaps};
    };
    await sample("fit");
    await page.mouse.move(625,318);
    await page.mouse.wheel(0,-960);
    const near=await sample("near");
    await drag(page,[625,318],[360,450],6);
    const pan=await sample("pan");
    await page.mouse.move(550,350);
    for(let i=0;i<4;i++){await page.mouse.wheel(0,-800);await frames(3);}
    const close=await sample("close");
    await page.mouse.down({button:"right"});
    await page.mouse.move(645,210,{steps:6});
    await page.mouse.up({button:"right"});
    await sample("orbit");
    await click("Fit");
    check("Fit recentres residency",await until(()=>ev(()=>{
      const {focus,busy}=window.__forge.adaptive();
      return !busy && focus?.x===0 && focus.z===0 && focus.minSpan>=32;
    }),30000));
    const far=await sample("return");
    check("pan moves high detail away from spawn",Math.hypot(pan.focus.x-near.focus.x,pan.focus.z-near.focus.z)>8 && !!pan.levels[8],pan);
    check("desktop close zoom reaches life size",close.scale>=1 && !!close.levels[8],close);
    check("Fit recovers the overview",Math.abs(far.scale-before.scale)<.00001 && !far.failed,far);
    check("mouse inspection keeps world unchanged",before.root===(await forge()).root && !h.errors.length,h.errors);
  }finally{await ctx.close();}
}

async function waterOutlineTrial() {
  const ctx=await context();
  try {
    const h=await open(ctx);
    const {page,ev,until,frames}=h;
    if(await page.locator("#forge-welcome[open]").isVisible())await dismissWelcome(h);
    const dock=page.getByLabel("Forge workspace"),prop=page.getByLabel("Forge inspector",{exact:true});
    const click=id=>prop.locator('[data-id="'+id+'"]').first().click({timeout:8000});
    await pressTool(dock,"Water");
    await click("fg-water-ocean");
    check("ocean enabled",await until(()=>ev(()=>window.__forge.recipe().studio?.ocean)));
    await frames(4);
    check("an ocean rolls from the start",await ev(()=>window.__forge.recipe().studio?.paint?.waterFX?.surf===60)&&await prop.getByRole("button",{name:"Rolling sea",exact:true}).isVisible());
    await click("fg-wave-calm");
    check("lake water is one press away",await until(()=>ev(()=>window.__forge.recipe().studio?.paint?.waterFX?.surf===undefined)));
    await click("fg-wave-sea");
    check("and so is the rolling sea",await until(()=>ev(()=>window.__forge.recipe().studio?.paint?.waterFX?.surf===60)));
    check("colours and depth fade stand with the waves",await prop.locator('[data-id="fg-wave-shallow"]').isVisible()&&await prop.getByText("Depth fade",{exact:false}).first().isVisible());
    check("wave height visible in Water",await prop.getByText("Wave height",{exact:false}).first().isVisible());
    await ev(()=>window.__nswpTest.controls.run("fg-wave-height","250"));
    check("edit ocean wave height",await until(()=>ev(()=>window.__forge.recipe().studio?.paint?.waterFX?.still?.height===250)));
    await h.shot("ocean-waves");
    await click("fg-wave-open");
    check("advanced settings open",await prop.getByText("Shore foam",{exact:false}).first().isVisible());
    await click("fg-sea");
    check("remove level clears ocean",await until(()=>ev(()=>window.__forge.recipe().studio?.sea===undefined && !window.__forge.recipe().studio?.ocean)));
    await click("fg-land-pond");
    await click("fg-water-outline");
    await page.mouse.move(409,307);
    await page.mouse.down();
    for(const [x,y] of [[452,265],[514,272],[551,301],[615,302],[665,343],[658,381],[592,430],[524,443],[476,421],[494,379],[424,362],[409,307]])await page.mouse.move(x,y,{steps:2});
    await page.mouse.up();
    check("one enclosed stroke in the world",await until(()=>ev(()=>window.__forge.recipe().studio?.marks?.at(-1)?.enclosed),30000));
    await frames(4);
    await h.shot("outline-pond");
    const level=()=>ev(()=>window.__forge.recipe().studio?.marks?.at(-1)?.points[0][2]);
    const before=await level();
    await ev(()=>window.__nswpTest.controls.run("fg-water-pond-level","1220"));
    check("local level updates the whole pond",await until(()=>ev(()=>window.__forge.recipe().studio.marks.at(-1).points.every(p=>p[2]===4200))));
    await ev(()=>window.__nswpTest.controls.run("forge-undo"));
    check("undo restores original local level",await until(async()=>await level()===before));
    await ev(()=>window.__nswpTest.controls.run("forge-redo"));
    check("redo adjusts the pond without an ocean",await until(async()=>await level()===4200 && await ev(()=>window.__forge.recipe().studio.sea===undefined)));
    check("no water or shader errors",!h.errors.length,h.errors);
  } finally {await ctx.close();}
}

async function strokeTrial() {
  const ctx = await context();
  try {
    await ctx.addInitScript(() => {
      addEventListener("pointerup", () => {
        if (window.strokeProbe) window.strokeProbe.down = performance.now();
      }, true);
      // Observe before the app's handler. Its final reply can synchronously
      // attach the new mesh and trigger a long frame before the next listener.
      window.Worker = class extends Worker {
        constructor(...args) {
          super(...args);
          this.addEventListener("message", e => window.strokeProbe?.answer(this, e.data));
        }
      };
    });
    const h = await open(ctx);
    const { page, ev, frames, forge, until, settled } = h;
    const run = id => ev(id => window.__nswpTest.controls.run(id), id);
    await run("fg-bellwater640");
    if (!await until(() => ev(() => window.__nswpTest.state.forge.ready &&
      window.__forge.recipe().boundsMm[3] === 320000), 60000)) throw Error("640 m load failed");
    if (await page.locator("#forge-welcome[open]").isVisible()) await dismissWelcome(h);
    await h.press(/Add ground/);
    const wide = process.argv.includes("--wide-brush");
    if (wide) await ev(() => window.__nswpTest.controls.run("fg-range-sculpt-entry", "24"));
    await frames(4);
    const start = await forge();
    if (wide) check("24 m surface brush selected", start.radiusM === 24);
    await ev(() => {
      const probe = window.strokeProbe = { release: [], frames: [], workers: [], strokes: [] };
      const now = () => performance.timeOrigin + performance.now();
      const pool = new Map();
      let current;
      // Registered after Forge on the same target. End of synchronous pointer handler.
      addEventListener("pointerup", () => {
        if (probe.down !== undefined) { probe.released = probe.down; probe.release.push(performance.now() - probe.down); }
        probe.down = undefined;
      }, true);
      probe.answer = (worker, data) => {
        if (!current || !pool.has(worker)) return;
        if (data.prepared) {
          current.received = now();
          current.stamps = data.prepared.stamps;
          current.dirty = data.prepared.keys.length;
        } else if (current.job === data.job) {
          const row = current.pool[pool.get(worker)];
          row.first ??= now();
          row.last = now();
          row.n++;
          row.field += data.fieldMs;
          row.mesh += data.meshMs;
          row.full += Number(!!data.mesh);
          row.tri += (data.mesh?.fullCount ?? 0) / 3;
          row.max = Math.max(row.max, data.fieldMs + data.meshMs);
        }
      };
      const post = Worker.prototype.postMessage;
      Worker.prototype.postMessage = function (message, ...args) {
        if (message?.prepare) {
          message.prepare.profile = true;
          current = { down: performance.timeOrigin + (probe.down ?? probe.released), sent: now(), pool: [] };
          probe.strokes.push(current);
        }
        if (message?.keys && !pool.has(this)) pool.set(this, pool.size);
        if (message?.keys && current && !message.prepare && !message.preview) {
          current.job ??= message.job;
          if (current.job === message.job) {
            current.mesh ??= now();
            current.pool[pool.get(this)] ??= {n:0,field:0,mesh:0,full:0,tri:0,max:0};
          }
        }
        const t = performance.now();
        const result = post.call(this, message, ...args);
        if (message?.keys) probe.workers.push({ ms: performance.now() - t, count: message.keys.length,
          preview: message.preview, prepare: !!message.prepare, full: !!message.recipe });
        return result;
      };
      const frame = t => {
        if (probe.last !== undefined) probe.frames.push(t - probe.last);
        probe.last = t;
        requestAnimationFrame(frame);
      };
      requestAnimationFrame(frame);
    });
    const roots = [start.root];
    for (let i = 1; i <= 5; i++) {
      const x = 488 + 14 * i;
      await page.mouse.move(x, 352);
      await page.mouse.down();
      await page.mouse.move(x + 10, 348, {steps: 3});
      await page.mouse.up();
      const f = await settled(start.strokes + i);
      if (!f || !f.saved || f.root === roots.at(-1)) throw Error("Stroke failed "+JSON.stringify(await forge()));
      roots.push(f.root);
    }
    const sample = await ev(() => {
      const s = window.strokeProbe;
      return { ...s, answer: undefined };
    });
    const end = await forge();
    await run("forge-undo");
    check("stroke undo restores the exact previous world", (await settled(start.strokes + 4))?.root === roots[4]);
    await run("forge-redo");
    check("stroke redo restores the saved world", (await settled(start.strokes + 5))?.root === roots[5]);
    if (!process.env.FORGE_BENCH_DIST) {
      await page.mouse.move(665, 352);
      check("detail catches up with the idle brush after redo", !!await until(() => ev(() => {
        const a=window.__forge.adaptive();
        return !a.busy && !a.failed && a.focus?.radius>0 && Math.abs(a.focus.x)>60;
      }),45000));
    }
    check("stroke trial has no browser errors", !h.errors.length, h.errors);
    check("five measured pointer releases", sample.release.length === 5 && sample.frames.length > 0);
    if (!process.env.FORGE_BENCH_DIST) {
      check("one worker preparation per committed gesture", sample.workers.filter(w=>w.prepare).length === 5);
      check("drag reuses resident terrain", sample.workers.some(w=>w.preview && !w.full));
    }
    const sorted = sample.frames.sort((a,b) => a-b);
    const ms = n => Math.round(n * 10) / 10;
    const phases = sample.strokes.map(s => {
      if (!s.stamps || s.stamps.length < 7 || !s.pool.length) return null; // Earlier comparison builds.
      const [start, validated, encoded, dirty, planned, hashed, end, saved, placed, planted, effects, ready] = s.stamps;
      const workers = s.pool.filter(Boolean);
      const last = Math.max(...workers.map(w => w.last));
      return {
        dirtyChunks: s.dirty,
        ...(ready === undefined ? {} : {
          readyMs: ms(ready - s.down), saveMs: ms(saved - end), placementMs: ms(placed - saved),
          landscapeMs: ms(planted - placed), effectsMs: ms(effects - planted), settleMs: ms(ready - effects),
        }),
        totalMs: ms(end - s.down), prepareReplyMs: ms(s.received - s.sent),
        queueMs: ms(start - s.sent), validateMs: ms(validated - start), encodeMs: ms(encoded - validated),
        footprintMs: ms(dirty - encoded), planMs: ms(planned - dirty), hashMs: ms(hashed - planned),
        returnMs: ms(s.received - hashed), batchMs: ms(last - s.mesh),
        spreadMs: ms(last - Math.min(...workers.map(w => w.last))), swapMs: ms(end - last),
        workers: workers.map(w => ({
          chunks: w.n, surfaces: w.full, triangles: w.tri,
          firstMs: ms(w.first - s.mesh), lastMs: ms(w.last - s.mesh),
          fieldMs: ms(w.field), meshMs: ms(w.mesh), maxChunkMs: ms(w.max),
        })),
      };
    });
    if (!process.env.FORGE_BENCH_DIST) {
      check("all five scene swaps include worker timings", phases.length === 5 && phases.every(p =>
        p && Number.isFinite(p.totalMs) && Number.isFinite(p.batchMs) && p.workers.every(w => w.chunks > 0)));
      check("all five strokes finish landscape, effects and save work", phases.every(p =>
        p && p.readyMs >= p.totalMs && p.landscapeMs >= 0 && p.saveMs >= 0 && p.effectsMs >= 0));
    }
    console.log("Stroke study", JSON.stringify({ releaseMs:sample.release.map(ms),
      frames: sorted.length, medianFrameMs: ms(sorted[Math.floor(sorted.length/2)]),
      postMs: ms(sample.workers.reduce((sum,w) => sum + w.ms, 0)),
      fullCopies: sample.workers.filter(w=>w.full).length,
      preparations: sample.workers.filter(w => w.prepare).length,
      chunkRequests: sample.workers.filter(w=>!w.prepare).reduce((n,w)=>n+w.count,0),
      phases, timings: end.ms, roots }));
  } finally { await ctx.close(); }
}

async function usabilityTrial() {
  const ctx=await context();
  try {
    const h=await open(ctx);
    const {page,ev,frames,forge,until}=h;
    const dock=page.getByLabel("Forge workspace");
    const inspector=page.getByLabel("Forge inspector",{exact:true});
    const click=async name=>{
      await pressTool(dock,name,{timeout:6000});
      await frames(3);
    };
    await ev(()=>window.__nswpTest.controls.run("fg-bellwater"));
    const loaded=await until(()=>ev(()=>{
      const r=window.__forge.recipe();
      return window.__nswpTest.state.forge.ready && r.seed===1831 &&
        r.studio.plants?.length>1000 && r.studio.blocks.length && r.studio.lights.length;
    }),60000);
    if(!loaded)throw Error("Editable Bellwater Pass did not load");
    if(await page.locator("#forge-welcome[open]").isVisible())await dismissWelcome(h);
    await frames(3);
    const before=await forge();
    const lights=()=>ev(()=>{
      let scene=window.__nswpTest.console.group;
      while(scene.parent)scene=scene.parent;
      const markers=scene.getObjectByName("forge-light-guides");
      return {shown:markers?.visible,icons:markers?.children.find(o=>o.isPoints)?.geometry.drawRange.count,
        mesh:markers?.children.some(o=>o.isMesh)};
    });
    const rail=await dock.locator(".rail [data-tool]").evaluateAll(items=>items.map(o=>o.dataset.tool));
    check("populated: full tool rail",rail.length>=24,rail);
    for(const name of rail){
      await click(name);
      const open=await inspector.isVisible();
      const rows=open ? await inspector.locator("main button:visible, main input:visible").count() : 0;
      const heading=open ? await inspector.locator("header strong").first().textContent() : null;
      const f=await forge();
      check("populated: "+name+" opens without a stray edit",f.root===before.root && !f.stroking &&
        (name==="Clear"||name==="Select" ? !open : !!heading && rows>0),{heading,rows,tool:f.tool,root:f.root});
      if(name==="Light"){
        const guides=await lights();
        check("populated: light icons in the editor",guides.shown && guides.icons===loaded && !guides.mesh,guides);
        await h.shot("tools-lights");
      }
      if(open) {
        await inspector.getByRole("button",{name:"Close",exact:true}).click({timeout:5000});
        await frames(2);
      }
    }
    await click("Path");
    const steady=inspector.locator('[data-id="fg-path-steady"]');
    check("populated: automatic path stabilization",await steady.getAttribute("aria-checked",{timeout:5000})==="true");
    for(const expected of ["false","true"]){
      await steady.click({timeout:5000});
      await frames(3);
      check("populated: Steady hand "+expected,await steady.getAttribute("aria-checked",{timeout:5000})===expected);
    }
    await drag(page,[385,426],[480,434],12);
    await frames(5);
    const path=await until(()=>ev(()=>{
      const b=window.__forge.recipe().studio.blocks.at(-1);
      return b?.sketch?.width && b.sketch;
    }),12000);
    if(!path) await h.shot("path-failure");
    check("populated: draw on existing terrain",path?.width===1600 && path.points.length>=2,path??(await forge()).refused);
    if(path){
      await click("Undo");
      check("populated: one undo restores the entire map",await until(async()=>(await forge()).root===before.root),await forge());
    }
    await click("Explore");
    check("populated: Explore has no light guides",await until(async()=>(await forge()).exploring && (await lights()).shown===false),await lights());
    check("populated: clean shader and controls",!h.errors.length,h.errors);
  }finally{await ctx.close();}
}

// Exercise the author's real export without publishing a level or baking test
// geometry into the application. Traffic is sealed by context() above.
async function loadedMapTrial(file) {
  const saved=JSON.parse(readFileSync(file,"utf8"));
  if(saved.format!=="forge-terrain/1" || !saved.info?.root) throw Error("Expected a Forge file");
  if (process.argv.includes("--vulkan")) {
    const {verifyGpu}=await import("../sites/forge/benchmark-gpu.mjs");
    await verifyGpu(browser);
  }
  files.set("/recipes/current.json",JSON.stringify(saved.recipe));
  const ctx=await context();
  const checkRetry=process.argv.includes("--check-signer-retry");
  let signerLoads=0, allowReply=false;
  if(checkRetry){
    if(!process.argv.includes("--spawn-timing"))throw Error("Use --check-signer-retry with --spawn-timing");
    // Keep the same network failure throughout the timed run. Only the
    // visitor's subsequent Retry may reach a local, locked signer.
    await ctx.route("https://bitlogin.network/signer/**",route=>{
      signerLoads++;
      if(!allowReply)return route.abort();
      return fulfill(route,{status:200,contentType:"text/html",body:`<!doctype html><script>
        addEventListener("message",e=>{
          const m=e.data;
          if(e.source===parent && e.origin==="https://forge.test" && m?.nswp==="nswp-signer" && m.v===1 && m.t==="state")
            parent.postMessage({nswp:m.nswp,v:1,t:"state",id:m.id,unlocked:false},e.origin);
        });
      </script>`});
    });
  }
  try {
    const h=await open(ctx,"?recipe=/recipes/current.json");
    const {ev,page,frames,forge,until}=h;
    const run=async id=>{
      if(!await ev(id=>window.__nswpTest.controls.run(id),id))throw Error("Missing "+id);
      await frames(2);
    };
    const label=id=>ev(id=>window.__nswpTest.controls.view().sections.flatMap(s=>s.items).find(i=>i.id===id)?.label,id);
    if(await page.locator("#forge-welcome[open]").isVisible()) await page.getByRole("button",{name:"Start creating"}).click();
    if(!(await forge()).overview)await run("forge-view");
    check("exact saved map opened",(await forge()).root===saved.info.root,(await forge()).root);
    // Compare the same export on archived builds without depending on a new
    // measuring tool in either build. Use real main-view renders at spawn.
    if(process.argv.includes("--spawn-timing")){
      const explore=process.argv.includes("--explore-start");
      if(explore)await page.getByLabel("Forge workspace").locator('[data-tool="Explore"]').click({timeout:10000});
      else {
        await pressTool(page.getByLabel("Forge workspace"),"Entities",{timeout:10000});
        await takeEntrance(page);
        await page.getByLabel("Forge inspector").getByRole("button",{name:"Test arrival",exact:true}).click({timeout:10000});
      }
      if(!await until(async()=>{const f=await forge();return f.ready && f.exploring && !f.overview;},45000))
        throw Error("No player view");
      const position=await ev(()=>window.__nswpTest.where());
      const entry=saved.recipe.studio?.entities?.find(e=>e.id==="main-entrance");
      if(!explore && entry && Math.hypot(position[0]-entry.x/1000,position[1]-entry.z/1000)>.05)
        throw Error("Test arrival used a fallback position "+position);
      await frames(90);
      const sample=await ev(()=>new Promise(resolve=>{
        let scene=window.__nswpTest.console.group;
        while(scene.parent)scene=scene.parent;
        const prev=scene.onAfterRender;
        let start, last;
        const gaps=[], calls=[], tri=[];
        scene.onAfterRender=function(...args){
          prev.apply(this,args);
          const renderer=args[0];
          if(renderer.getRenderTarget())return;
          const t=performance.now();
          if(start===undefined){start=last=t;return;}
          gaps.push(t-last);
          last=t;
          const d=renderer.info.render;
          calls.push(d.calls);
          tri.push(d.triangles);
          if(t-start<10000)return;
          scene.onAfterRender=prev;
          const q=(xs,p)=>+xs.sort((a,b)=>a-b)[Math.ceil(p*xs.length)-1].toFixed(2);
          resolve({fps:+(1000*gaps.length/(t-start)).toFixed(2),frames:gaps.length,
            p95Ms:q(gaps,.95),peakMs:q(gaps,1),draws:q(calls,.5),triangles:q(tri,.5)});
        };
      }));
      console.log(explore?"Explore start":"Authored spawn",JSON.stringify({position,...sample}));
      if(checkRetry){
        const silent=await ev(()=>window.__nswpTest.signer()?.unanswered);
        check("silent signer stays in one frame through timeout",silent && signerLoads===1,{silent,signerLoads});
        allowReply=true;
        await run("signer");
        const locked=await until(()=>ev(()=>window.__nswpTest.signer()?.state==="locked"),5000);
        check("explicit Retry recovers a signed-out session",locked && signerLoads===2,{locked,signerLoads});
      }
      check("spawn sustained rendering",sample.frames>=3 && sample.draws>0 && sample.triangles>0,sample);
      check("same save after Explore",(await forge()).root===saved.info.root);
      check("clean WebGL at spawn",!h.errors.length,h.errors.slice(0,3));
      return;
    }
    await run("fg-access-baked");
    const dock=page.getByLabel("Forge workspace");
    for(const name of ["Preview","Diffuse bounce"]){
      await dock.getByRole("button",{name,exact:true}).click({timeout:15000});
      await frames(3);
    }
    const baked=await until(async()=>/[1-9]\d* of/.test(await label("fg-access-baked")),30000);
    check("baking advances under bounce lighting",baked,await label("fg-access-baked"));
    await run("fg-access-test-map");
    const result=()=>label("fg-access-test-map-result");
    await until(result,80000);
    // The readout is two wrist lines: timings, then draws, triangles and where it ran.
    const report=[await result(),await label("fg-access-test-map-identity")].join(" · ");
    console.log("Loaded scene",report);
    check("loaded scene measured",/FPS.*p95.*draws.*triangles/.test(report),report);
    check("lighting and local run preserve save",(await forge()).root===saved.info.root);
    check("clean WebGL under baking and lighting",!h.errors.length,h.errors.slice(0,3));
    await h.shot("loaded-map");
  } finally { await ctx.close(); }
}

let timing = null;
try {
  if (process.argv.includes("--loaded-map")) await loadedMapTrial(process.argv[process.argv.indexOf("--loaded-map")+1]);
  else if (process.argv.includes("--test-links")) await testLinksTrial();
  else if (process.argv.includes("--editor-errors")) await editorErrorsTrial();
  else if (process.argv.includes("--editor-lod")) await editorLodTrial();
  else if (process.argv.includes("--water-outline")) await waterOutlineTrial();
  else if (process.argv.includes("--stroke-study")) await strokeTrial();
  else if (process.argv.includes("--usability")) await usabilityTrial();
  else if (process.argv.includes("--sky")) await skyTrial();
  else if (process.argv.includes("--orbit")) await orbitTrial();
  else if (process.argv.includes("--wide")) await wideTrial();
  else if (process.argv.includes("--welcome")) await welcomeTrial();
  else if (process.argv.includes("--split")) await splitTrial();
  else if (process.argv.includes("--falls")) await fallsTrial();
  else if (STRESS || process.argv.includes("--highlands")) await highlandTrial();
  else if (process.argv.includes("--budget")) await budgetTrial();
  else if (process.argv.includes("--studio")) await studioTrial();
  else await worldTrials();
} catch (e) {
  fail.push(`threw: ${String(e?.stack ?? e).slice(0, 600)}`);
} finally {
  await browser.close();
}

async function worldTrials() {
  async function dockTrial(query = "") {
    const ctx = await context();
    const m = await open(ctx, query);
    const run = (a) => m.ev((a) => window.__nswpTest.controls.run(a), a);
    const until = (ask) => m.until(async () => ask(await m.forge()), 4000);
    const dock = m.page.getByLabel("Forge workspace");
    const click = async name => {
      await reveal(dock,name);
      await dock.getByRole("button", { name, exact: true }).click({ timeout: 4000 });
      await m.frames(3);
    };
    const root = (await m.forge()).root;
    if(process.argv.includes("--lighting-study")){
      const read=()=>dock.locator(".lod-key:visible").textContent({timeout:1000});
      for(const key of ["Light probes","Light resolution","Bounce only","Direct only","Probe validity","Diffuse bounce"]){
        await click("Preview");
        await click(key);
        const ready=await m.until(async()=> (await read()).includes(key) && /[1-9]\d* lit/.test(await read()));
        check("lighting · "+key, ready && (await m.forge()).root===root, await read());
      }
      await click("Preview");
      await click("Spacing · Auto");
      await click("Freeze lighting");
      await click("Step lighting");
      check("lighting · frozen 1 m solution",await m.until(async()=> (await read()).includes("1 / 4 m") && (await read()).includes("frozen")),await read());
      await click("Game lighting");
      check("lighting · returns to baseline", (await dock.locator(".lod-key:visible").count())===0 && (await m.forge()).root===root);
      check("lighting · clean shaders and worker",!m.errors.length,m.errors);
      await ctx.close();
      return;
    }
    if (query) await m.ev(() => {
      const api = window.__nswpTest;
      let scene = api.console.group;
      while (scene.parent) scene=scene.parent;
      const land = scene.getObjectByName("forge-terrain");
      api.previewFrame = {};
      for (const mesh of land.children) if (mesh.name.startsWith("chunk ")) {
        const before = mesh.onBeforeRender;
        mesh.onBeforeRender = function(...args) {
          before.apply(this,args);
          const frame = api.previewFrame;
          const material = args[4];
          frame.wire = !!material.wireframe;
          if (frame.wire) (frame.bands ??= {})[material.color.getHexString()] = true;
          frame.sky = !!scene.getObjectByName("forge-daylight")?.visible;
          frame.fill = scene.children.some(o=>o.visible && o.isAmbientLight);
        };
      }
    });
    for (const mode of ["Neutral lighting", "LOD wireframe", "Game lighting"]) {
      await click("Preview");
      await click(mode);
      await m.shot("view-" + (query ? query.includes("640") ? "wide-" : "falls-" : "") + mode.split(" ")[0].toLowerCase());
      if (query) {
        const frame = await m.ev(()=>window.__nswpTest.previewFrame);
        check(query+" "+mode+" reaches terrain", frame.wire === (mode==="LOD wireframe") &&
          frame.fill === (mode!=="Game lighting") && (!frame.sky || mode==="Game lighting"), frame);
        if (mode==="LOD wireframe" && query.includes("640")) {
          check("adaptive preview shows multiple active tiers", Object.keys(frame.bands ?? {}).length >= 2, frame);
        }
      }
      check("dock: " + mode + " is local and keeps the same scene", (await m.forge()).root === root &&
        await dock.getByRole("button", {name:"Preview", exact:true}).getAttribute("title") === "Preview · " + mode);
    }
    if (query) {
      check(query+" no WebGL or script errors", !m.errors.length, m.errors);
      await ctx.close();
      return;
    }
    await m.ev(() => window.__nswpTest.fps.setEnabled(true));
    await click("Explore");
    check("dock: Explore returns to ground", await until(f => f.exploring && !f.overview && f.ready), await m.forge());
    await m.page.keyboard.press("F2");
    check("dock: F2 restores overview without capturing the pointer", await until(f=>f.overview&&!f.exploring&&f.ready),await m.forge());
    await click("Explore");
    await until(f=>f.exploring&&f.ready&&!f.overview);
    await m.page.keyboard.press("Escape");
    check("dock: Escape exits play without opening BitPortal",await until(f=>f.overview&&!f.exploring&&f.ready)&&await dock.isVisible(),await m.forge());
    await click("Settings");
    const panel=m.page.getByLabel("Forge inspector",{exact:true});
    for (const allow of [false,true]) {
      await panel.getByRole("button",{name:/Portable items/}).click({timeout:3000});
      check("dock: change visitor items to "+allow,await m.until(async()=>await panel.getByText("Portable items · "+(allow?"On":"Off")).isVisible()),await m.forge());
      await click("Explore");
      check("dock: bag available "+allow,await until(f=>f.exploring && f.ready) && await dock.getByRole("button",{name:"Bag",exact:true}).isVisible()===allow,await m.forge());
      await m.page.keyboard.press("Escape");
      await until(f=>f.overview && f.ready);
      await click("Settings");
    }
    await click("Room");
    check("dock: edit even with intense movement, keep room through view change", await until(f => f.overview && f.tool === "room" && !f.exploring) && await m.ev(() => !document.pointerLockElement), await m.forge());
    await drag(m.page, [453, 243], [597, 360], 4);
    check("build: drag a room", await until((f) => f.ready && f.blocks === 1), await m.forge());
    const room = (await m.forge()).root;
    await click("Turn door");
    check("dock: rotate opening", await until(f => f.ready && f.root !== room) &&
      await m.ev(() => window.__forge.recipe().studio.blocks[0].door === "-X"), await m.forge());
    await click("Undo");
    check("dock: original entrance restored", await until(f => f.ready && f.root === room), await m.forge());
    await click("Select");
    await m.page.mouse.click(520, 280);
    await click("Preview");
    await click("Properties");
    const sheet = m.page.getByLabel("Forge inspector");
    const row = async name => sheet.getByRole("button", { name }).first().click({ timeout: 4000 });
    check("dock: select opens properties beside the accessible tool rail", await sheet.locator('details[data-section="Material"]').isVisible() && await dock.isVisible() && await dock.getByRole("button", {name:"Room",exact:true}).isVisible(), await m.forge());
    await openPart(sheet, "Drawing aids");
    const grid = sheet.locator('select[data-id="fg-snap"]');
    await grid.selectOption("250", {timeout:4000});
    await m.frames(3);
    check("build: a finer grid is for the next piece and doesn't edit the chosen one", await grid.inputValue() === "250" &&
      (await m.forge()).root === room, await m.forge());
    await grid.selectOption("500", {timeout:4000});
    await openPart(sheet, "Material");
    await sheet.locator('[data-id="fg-coat-gray"]').click({timeout:4000});
    check("build: repaint selected room", await until(f => f.ready && f.root !== room), await m.forge());
    await row(/^Close$/);
    await click("Undo");
    await click("Redo");
    await click("Undo");
    check("dock: undo redo preserves selection history", await until(f => f.ready && f.root === room), await m.forge());
    for (const name of ["Wall", "Floor"]) {
      await click(name);
      await drag(m.page, [630, 375], [740, 420], 4);
      check("dock: draw " + name, await until(f => f.ready && f.blocks === 2), await m.forge());
      await click("Undo");
      check("dock: undo " + name, await until(f => f.ready && f.root === room), await m.forge());
    }
    await click("Select");
    await m.page.mouse.click(520, 280);
    await click("Preview");
    await click("Properties");
    await openPart(sheet, "Size and angle");
    const width = sheet.locator('input[data-id="fg-size-w"]');
    await width.fill("12.5", {timeout: 4000});
    await width.press("Enter");
    const scene = () => m.ev(() => window.__forge.recipe().studio);
    check("build: numeric width commits in metres", await m.until(async () => (await scene()).blocks[0].w === 12500, 2500), await scene());
    const stood = (await scene()).blocks[0];
    // The arrow key goes the way it points on the screen, so along x or along z.
    await transform(m.page, dock, "move", "ArrowRight");
    check("build: an arrow key moves the chosen room by one snap", await m.until(async () => { const b = (await scene()).blocks[0]; return Math.abs(b.x-stood.x)+Math.abs(b.z-stood.z) === 500; }, 2500), await scene());
    await until(f => f.ready);
    await run("fg-build-delete");
    check("build: remove and undo from history", await until(f => f.ready && f.blocks === 0), await m.forge());
    for (let i = 0; i < 3; i++) await click("Undo");
    check("build: recover exact original room", await until(f => f.ready && f.root === room), await m.forge());
    await click("Pan");
    await click("Fit");
    check("dock: fit finishes before drawing", await until(f => f.overview && f.ready), await m.forge());
    await click("Light");
    await m.page.mouse.click(520, 280);
    check("build: add light", await until((f) => f.ready && f.lights === 1), await m.forge());
    await m.page.waitForTimeout(3000);
    await m.shot("blockout");
    const a = await m.forge();
    await click("Preview");
    await click("Properties");
    for (const label of ["Selected · Tint", "Power", "Range", "Ambient", "Sun", "Sun direction", "Sun altitude"]) {
      if (label.startsWith("Selected")) await row(new RegExp("^" + label));
      else await sheet.getByRole("slider",{name:label,exact:true}).press("ArrowRight");
      check("lighting: " + label, await until(f => f.ready && f.root !== a.root && f.meshing.bytes === a.meshing.bytes), await m.forge());
      await click("Undo");
      check("lighting: undo " + label, await until(f => f.ready && f.root === a.root), await m.forge());
    }
    await sheet.locator('input[data-id="fg-sky"]').evaluate(e=>{e.value="#234567";e.dispatchEvent(new Event("change"));});
    await row(/^Close$/);
    check(
      "build: change sky without remeshing",
      await until((f) => f.ready && f.root !== a.root && f.meshing.bytes === a.meshing.bytes),
      await m.forge(),
    );
    await run("forge-undo");
    check("build: undo sky", await until((f) => f.root === a.root), await m.forge());
    const next = await open(ctx,"?resume=1");
    check(
      "build: reload brushes and lights",
      (await next.forge()).root === a.root && (await next.forge()).blocks === 1 && (await next.forge()).lights === 1,
      await next.forge(),
    );
    await next.ev(() => {
      window.__nswpTest.teleport(-3, 0);
      window.__nswpTest.face(30, -15);
    });
    await next.frames(8);
    await next.shot("interior");
    await next.page.close();
    await m.page.bringToFront();
    await click("Kits");
    await row(/Orchard/);
    await m.shot("kits");
    check("kits: inspect before applying", (await m.forge()).root === a.root, await m.forge());
    await row(/^Mix and share/);
    const capture = sheet.getByRole("textbox", { name: /Capture current kit/ });
    await capture.fill("My cottage", {timeout: 4000});
    await capture.press("Enter");
    const custom = sheet.getByText("My cottage", {exact:true}).first();
    await custom.waitFor({state:"visible", timeout:4000});
    check("kits: capture shows a new tile without editing", (await m.forge()).root === a.root, await m.forge());
    const code = await m.ev(() => window.__nswpTest.controls.view().sections.find(s => s.id === "forge")
      .items.find(a => a.id === "fg-kit-share")?.copy);
    const paste = sheet.getByRole("textbox", { name: /Preview kit code/ });
    await row(/^Orchard$/);
    await paste.fill(code, {timeout:4000});
    await paste.press("Enter");
    check("kits: paste a complete code to preview without applying", await m.until(async () =>
      await sheet.getByText(/Paint world · My cottage/).first().isVisible() && (await m.forge()).root === a.root, 3000), await m.forge());
    await row(/^Orchard$/);
    await row(/^Paint world · Orchard/);
    check("kits: palette without worker jobs", await until(f => f.ready && f.root !== a.root &&
      f.meshing.bytes === a.meshing.bytes) && (await scene()).paint?.gray === 0xebe0bb, await scene());
    await row(/^Close$/);
    await click("Undo");
    check("kits: undo restores original world", await until(f => f.ready && f.root === a.root), await m.forge());
    await click("Preview");
    await click("Properties");
    await row(/^Build/);
    await row(/^Terrain material/);
    await until(f => f.ready && f.root !== a.root);
    await row(/^Terrain material/);
    await row(/^Close$/);
    check("kits: natural material renders", await m.until(async () => (await scene()).surface === "natural", 2500), await scene());
    await m.frames(6);
    await m.shot("natural");
    await click("Kits");
    await row(/^Raise · 3 m/);
    check("kits: explicit radius from selected sample", await until(f => f.radiusM === 3 && f.mode === "add"), await m.forge());
    await row(/^Close$/);
    await click("Floor");
    await drag(m.page, [342,279], [427,319], 4);
    await until(f => f.ready && f.blocks === 2);
    await click("Room");
    await m.page.mouse.move(342,319);
    await m.frames(3);
    await m.page.mouse.down();
    await m.page.mouse.move(427,410,{steps:6});
    await m.frames(3);
    await m.shot("approach");
    await m.page.mouse.up();
    check("build: floor suggests an entrance on the north wall", await until(f => f.ready && f.blocks === 3) &&
      (await scene()).blocks[2].door === "-Z", await scene());
    check("build: no errors", !m.errors.length && !next.errors.length, [m.errors, next.errors]);
    await m.ev(()=>{
      for(let n=0;n<64;n++)try{localStorage.setItem("quota"+n,"x".repeat(100000));}catch{break;}
      try{localStorage.setItem("fill","x".repeat(5*1024*1024));}catch{}
      for(let n=0;n<100;n++)try{localStorage.setItem("remainder"+n,"y".repeat(1000));}catch{break;}
    });
    await click("Raise");
    await drag(m.page,[445,314],[510,320],5);
    const sculpted=await m.settled(1);
    check("full Web Storage still saves to IndexedDB",sculpted?.saved && await m.ev(()=>!localStorage.getItem("forge:"+window.__nswpTest.state.forge.root)),sculpted);
    const resume=await open(ctx,"?resume=1");
    check("restore exact sculpt after storage spill",(await resume.forge()).root===sculpted?.root && !resume.errors.length,await resume.forge());
    await ctx.close();
  }
  if(process.argv.includes("--studio-fire")){
    const sample=JSON.parse(readFileSync(join(DIST,"pump-dusk.json"),"utf8"));
    sample.studio.effects.pop(); // test copy only, free one slot from the hoist
    for(const id of [19,20])sample.studio.effects[id].burn=10;
    files.set("/recipes/studio-fire.json",JSON.stringify(sample));
    const ctx=await context(),h=await open(ctx,"?recipe=/recipes/studio-fire.json"),{page,ev,frames,shot}=h;
    const run=(id,v)=>ev(([i,val])=>window.__nswpTest.controls.run(i,val),[id,v]);
    const dock=page.getByLabel("Forge workspace");
    await pressTool(dock,"Entities",{timeout:4000});
    await run("fg-fx");await run("fg-fx-new-Paint");await frames(8);
    if(!(await h.forge()).overview)await run("forge-view");
    await h.until(async()=>{const f=await h.forge();return f.overview&&f.ready},3500);
    await frames(8);
    await page.mouse.move(584,363);await page.mouse.wheel(0,-560);await frames(10);
    await shot("deck-aim");
    const pixels=await ev(()=>{
      let top=window.__nswpTest.console.group, cam;
      while(top.parent)top=top.parent;
      top.traverse(o=>{if(!cam&&o.isPerspectiveCamera&&o.parent&&o.parent!==top&&!o.parent.isCubeCamera)cam=o});
      const world=top.getObjectByName("forge-terrain");
      return [-.32,.32].map(x=>{
        const p=world.localToWorld(new cam.position.constructor(3.8+x,4.0225,1.405)).project(cam);
        return [(1+p.x)*innerWidth/2,(1-p.y)*innerHeight/2];
      });
    });
    await drag(page,pixels[0],pixels[1],6);
    const tail=()=>ev(()=>window.__forge.recipe().studio.effects.at(-1));
    check("paint the rotating Studio deck",await h.until(async()=>(await tail())?.studioFace?.part===5,3500),[pixels,await tail()]);
    const pulse=()=>ev(()=>{
      let top=window.__nswpTest.console.group;
      while(top.parent)top=top.parent;
      const lamp=top.getObjectByName("forge-effects").children.find(o=>o.isPointLight);
      const s=window.__forge.effects();
      // The nearest flame can change with the point of view. Check ignition
      // on the two actual fixtures independently of the light's owner.
      const burning=top.getObjectByName("forge-effects").children
        .filter(o=>o.visible&&o.userData.burning).map(o=>o.userData.crate);
      return {burning,stack:s.boxes.slice(0,2),y:lamp?.position.y,fire:s.firelight,time:s.studioTimes[0],particles:s.particles};
    });
    await page.keyboard.press("F2");await frames(10);
    await ev(()=>{window.__nswpTest.teleport(3.8,4.65);window.__nswpTest.face(0,-13)});
    check("deck heats at rest",await h.until(async()=>{const p=await pulse();return p.fire===23&&p.y>4.6&&p.y<4.9},4000),await pulse());
    await ev(()=>{window.__nswpTest.teleport(6.22,-1.65);window.__nswpTest.face(0,-7)});
    await frames(10);await page.keyboard.press("e");
    await ev(()=>{window.__nswpTest.teleport(3.8,4.65);window.__nswpTest.face(0,-6)});
    check("moving fire ignites stack",await h.until(async()=>{const p=await pulse();return p.time===2800&&p.burning.includes(19)&&p.burning.includes(20)&&p.stack[0]?.[1]>5.5&&
        [19,20,23].includes(p.fire)&&p.y>5.85&&p.particles>0&&p.particles<=3072},12000),await pulse());
    await shot("moving-fire");
    check("deck carries shared light after burnout",await h.until(async()=>{const p=await pulse();return p.time===2800&&p.stack.every(x=>x===null)&&p.fire===23&&p.y>5.85&&p.y<6.12&&p.particles>0&&p.particles<=3072},32000),await pulse());
    await shot("deck-fire");
    check("moving fire clean",!h.errors.length,h.errors.slice(0,3));
    await ctx.close();
    return;
  }
  if(process.argv.includes("--actions")){
    for(const device of ["desktop","touch","VR"]){
      const vr=device==="VR",touch=device==="touch";
      const ctx=await context(vr,touch),h=await open(ctx,"?recipe=/pump-dusk.json"),{page,ev,frames}=h;
      if (touch && !vr) await dismissWelcome(h,true);
      if(vr){
        await page.locator("nswp-hud").getByRole("button",{name:"Menu",exact:true}).click();
        await ev(()=>window.__nswpTest.hud.setOpen(true,"look"));
        await page.locator("nswp-hud").getByRole("button",{name:/Enter VR/}).first().click({timeout:10000});
        if(!await h.until(()=>ev(()=>window.__nswpTest.state.xr==="presenting")))throw Error("No XR");
        await ev(()=>window.__xr.position.set(0,1.6,0));
      }
      if(!vr&&!touch){
        const dock=page.getByLabel("Forge workspace"), prop=page.getByLabel("Forge inspector",{exact:true});
        await dock.locator('[data-tool="Settings"]').click({timeout:4000});
        const press=id=>prop.locator('[data-id="fg-access-input-aux-'+id+'"]').click({timeout:4000});
        await press("edit");
        await press("desktop-k");
        check("designer remaps Prime",await h.until(()=>ev(()=>window.__forge.recipe().studio.inputs?.aux?.desktop==="K")));
        await press("desktop-h");
        await dock.locator('[data-tool="HUD"]').click({timeout:4000});
        const hint=prop.getByText("Touch · Prime · H / B",{exact:true});
        check("HUD reflects Prime binding",await h.until(()=>hint.isVisible(),3500),await prop.locator("main").innerText());
      }
      await ev(()=>window.__nswpTest.controls.run("fg-explore"));await frames(14);
      await ev(vr=>{
        window.__nswpTest.teleport(3.02,-1.24);
        if(vr){
          const r=window.__xr.controllers.right;
          r.position.set(0,1.45,-.23);r.quaternion.set(0,0,0,1);
        }else window.__nswpTest.face(0,-7);
      },vr);
      const hint=()=>ev(vr=>vr?window.__forge.effects().vrPrompt:document.querySelector("#forge-use:not([hidden])")?.textContent,vr);
      const label=vr?"B":touch?"Prime":"H";
      const verify=async(on,reason)=>{
        const name=(on?"Release ":"Hold ")+label,verb=on?"PRIMING":"PRIME PUMP";
        check(device+" "+reason,await h.until(async()=>{const s=await hint();return s?.startsWith(name)&&s.includes(verb)},4000),await hint());
      };
      await verify(false,"shows the named control");
      const face=(v)=>ev(v=>window.__xr.controllers.right.updateButtonValue("b-button",v),v);
      if(vr)await face(1);
      else if(touch){
        const box=await page.locator("#forge-use").boundingBox();
        const cdp=await ctx.newCDPSession(page);
        await cdp.send("Input.dispatchTouchEvent",{type:"touchStart",touchPoints:[{x:box.x+box.width/2,y:box.y+box.height/2}]});
        await verify(true,"holds with a finger");
        await cdp.send("Input.dispatchTouchEvent",{type:"touchEnd",touchPoints:[]});
        await cdp.detach();
      }else{
        await page.keyboard.press("e");await frames(5);
        check("default Use cannot press Prime",!(await ev(()=>window.__forge.effects().trace)).length,await hint());
        await page.keyboard.down("h");
      }
      if(!touch){
        await verify(true,"primes while held");
        if(vr)await face(0);else await page.keyboard.up("h");
      }
      await verify(false,"returns on release");
      if(!touch&&!vr){
        await page.keyboard.down("h");await verify(true,"primes again");
        await ev(()=>window.__nswpTest.face(180,0));await frames(7);
        await ev(()=>window.__nswpTest.face(0,-7));await verify(false,"looking away releases a held button");
        await page.keyboard.up("h");
        const {width,height}=page.viewportSize();
        await page.mouse.move(width/2,height/2);
        await page.mouse.down();await verify(true,"holds the physical button");
        await page.mouse.up();await verify(false,"releasing the physical button does not toggle");
      }
      if (vr) {
        await ev(()=>{window.__nswpTest.console.setOpen(true,"here");window.__nswpTest.controls.signal("show:game");});
        check("VR opens objective console",await h.until(()=>ev(()=>window.__nswpTest.console.section==="game")));
        await ev(()=>window.__nswpTest.controls.run("game-menu"));
        const visible = id=>ev(key=>window.__nswpTest.controls.view().sections
          .find(s=>s.id==="game")?.items.some(i=>i.id===key),id);
        check("VR can review but cannot save an empty checklist",
          await h.until(()=>visible("game-goals-review")) && !await visible("game-goals-save"));
        await ev(()=>window.__nswpTest.controls.run("game-goals-review"));
        check("VR shows missing local save",await h.until(()=>ev(()=>window.__nswpTest.controls.view().sections
          .find(s=>s.id==="game")?.items.some(i=>i.id==="game-goals-info"&&i.label.includes("No saved goals")))));
      }
      check(device+" actions clean",!h.errors.length,h.errors.slice(0,3));
      await ctx.close();
    }
    return;
  }
  if(process.argv.includes("--pump")){
    const ctx=await context(),h=await open(ctx,"?recipe=/pump-house.json"),{page,ev,frames,shot}=h;
    const fx=()=>ev(()=>window.__forge.effects());
    const run=(id,v)=>ev(([i,val])=>window.__nswpTest.controls.run(i,val),[id,v]);
    check("pump loads and completes one bake",await h.until(async()=>(await fx()).bakes===1),await fx());
    await frames(8);
    const baked=await fx();
    check("no continuous capture",baked.faces===6&&baked.particles>0&&baked.particles<=256,baked);
    await shot("pump-overview");
    const dock=page.getByLabel("Forge workspace"),prop=page.getByLabel("Forge inspector",{exact:true});
    await pressTool(dock,"Entities",{timeout:4000});await frames(4);
    check("editor offers effects",await prop.locator('[data-id="fg-fx"]').isVisible(),await h.forge());
    await run("fg-fx");await frames(4);
    await run("fg-fx-new-Paint");await frames(4);
    await shot("pump-controls");
    await run("fg-fx-tab-Particles");await frames(5);
    await shot("pump-brush");
    await run("fg-fx-follow");await run("fg-fx-follow");
    await run("fg-fx-damage","18");await frames(3);
    await run("fg-fx-tab-Place");await frames(4);
    await run("forge-view");await frames(8);
    const strokeCount=await ev(()=>window.__forge.recipe().studio.effects.length);
    await drag(page,[580,415],[656,450],6);
    const ready=await h.until(async()=>await ev(n=>window.__forge.recipe().studio.effects.length>n,strokeCount),3500);
    const stroke=await ev(()=>window.__forge.recipe().studio.effects.at(-1));
    check("painted stroke records a single path",ready&&stroke.kind==="Paint"&&stroke.path?.length>0,stroke);
    check("fire brush saves contact and damage",stroke.follow===1&&stroke.damage===18,stroke);
    if(ready){await page.keyboard.press("Control+z");await frames(8);}
    check("undo restores layout",await ev(n=>window.__forge.recipe().studio.effects.length===n,strokeCount),await h.forge());
    const gateIndex=await ev(()=>window.__forge.recipe().studio.effects.findIndex(s=>s.kind==="Gate"));
    const pick=()=>ev(()=>window.__forge.effects().selected);
    await run("fg-fx-tab-Timeline");
    for(let i=0;i<=strokeCount && await pick()!==gateIndex;i++)await run("fg-fx-item");
    await run("fg-fx-scrub","50");await run("fg-fx-key-add");await frames(4);
    await run("fg-fx-turn","1170");await frames(4);
    await run("fg-fx-mark-signal","6");await frames(4);
    const gateKeys=()=>ev(i=>window.__forge.recipe().studio.effects[i].track.keys,gateIndex);
    check("inspector inserts a turning key and signal",await h.until(async()=>{const k=(await gateKeys())?.[0];return k?.at===50&&k.turn===90&&k.signal===6},3000),await gateKeys());
    await run("fg-fx-key-delete");await frames(5);
    check("removing the turning key restores the lift",!(await gateKeys())?.length,await gateKeys());
    await run("fg-fx-tab-Rigging");
    const lineIndex=await ev(()=>window.__forge.recipe().studio.effects.findIndex(s=>s.kind==="Cable"));
    for(let i=0;i<=strokeCount && await pick()!==lineIndex;i++)await run("fg-fx-item");
    await run("fg-fx-pinB");await frames(3);
    await run("fg-fx-tension","85");await frames(5);
    const control=prop.locator('[data-id="fg-fx-cable-contact"]');
    check("rigging inspector offers routing and a crate hitch",await control.isVisible()&&await prop.locator('[data-id="fg-fx-hitchB"]').isVisible(),await fx());
    await run("fg-fx-hitchB","175");await run("fg-fx-cable-contact");await frames(4);
    const cable=()=>ev(i=>window.__forge.recipe().studio.effects[i],lineIndex);
    check("editing the hitch preserves the pin and signed offset",(await cable()).hitchB===75&&(await cable()).contact===0&&(await cable()).pinB===20,await cable());
    for(let i=0;i<4;i++){await page.keyboard.press("Control+z");await frames(5);}
    check("undo restores original decorative lift line",(await cable()).pinB===18&&!(await cable()).tension,await cable());
    await run("fg-fx-tab-Impact");await frames(3);
    await page.mouse.click(540,430);await frames(3);
    check("impact preview consumes no saved slots",await ev(()=>window.__forge.recipe().studio.decals.length===4),await fx());
    await run("fg-explore");await frames(12);
    for(const [name,x,z,yaw,pitch] of [["street",0,3,0,0],["room",0,-4.2,0,-8],["fire",-.5,-5,10,-20]]){
      await ev(([x,z,y,p])=>{window.__nswpTest.teleport(x,z);window.__nswpTest.face(y,p)},[x,z,yaw,pitch]);
      await frames(10);
      await shot("pump-"+name);
      results[name]=await ev(()=>[window.__forge.effects(),window.__nswpTest.drawn()]);
    }
    check("local light active on foot",(await fx()).shadow,await fx());
    const approach=async(x,z,y=0,p=-7)=>{
      await ev(([x,z,y,p])=>{window.__nswpTest.teleport(x,z);window.__nswpTest.face(y,p)},[x,z,y,p]);await frames(8)
    };
    const promptText=()=>ev(()=>document.querySelector("#forge-use:not([hidden])")?.textContent??"");
    const opened=()=>ev(()=>window.__forge.canStand(0,-3.09));
    check("stacked crates settle on terrain",await h.until(async()=>{
      const {physics,boxes}=await fx();return physics&&Math.abs(boxes[1]?.[1]-5.05)<.04;
    },4500),await fx());
    check("crate floats at the pond waterline",await h.until(async()=>{
      const p=(await fx()).boxes[3];return p && p[1]>3.74 && p[1]<3.93;
    },3500),await fx());
    await approach(3.8,4.75,0,-18);
    await shot("pump-stack");
    results.stack=await ev(()=>window.__nswpTest.drawn());
    await approach(8,-.15,0,-24);
    await shot("pump-float");
    await approach(4.55,2.38,0,-39);
    check("desktop crate prompt",/pick up crate/i.test(await promptText()),await promptText());
    await page.keyboard.press("e");
    await approach(4.55,2.38,0,0);
    check("look up carries crate",await h.until(async()=> (await fx()).boxes[2]?.[1]>5,3200),await fx());
    await shot("pump-carry");
    await page.keyboard.press("e");
    check("release settles crate",await h.until(async()=> (await fx()).held===undefined && (await fx()).boxes[2]?.[1]<4.42,3200),await fx());
    await approach(0,-1.4);
    check("door itself offers an action",/open gate/i.test(await promptText()),await promptText());
    await approach(1.77,-1.24);
    check("panel gives a use prompt",(await promptText()).includes("OPEN GATE"),await promptText());
    await shot("pump-button");
    await ev(()=>{const t=document.createElement("textarea");document.body.append(t);t.focus()});
    await page.keyboard.press("e");await frames(3);
    check("typing E leaves panel alone",(await promptText()).includes("OPEN GATE"),await promptText());
    await ev(()=>document.querySelector("textarea:focus")?.remove());
    await page.keyboard.press("e");
    check("panel reports travel before completion",await h.until(async()=> (await fx()).travel[1]==="OPENING" && (await promptText()).includes("OPENING"),2200),await fx());
    check("E raises the gate and changes state",await h.until(opened,6500)&&(await promptText()).includes("CLOSE GATE"),await promptText());
    await shot("pump-pressed");
    check("gate completes and the panel records a signal",await h.until(async()=>!(await fx()).travel[1] && (await fx()).trace[0]?.channel===1,5000),await fx());
    await page.keyboard.press("f");
    check("F lowers it again",await h.until(async()=>!await opened(),6500),await promptText());
    await approach(-2.425,-.5);
    check("valve gives its purpose",(await promptText()).includes("Turn valve"),await promptText());
    await shot("pump-wheel");
    await page.keyboard.press("f");
    check("valve raises the same gate",await h.until(opened,6500),await promptText());
    await approach(1.61,-5,180);
    await page.mouse.click(550,350);
    check("vent click quenches flame",await h.until(async()=>(await fx()).quenched===1,9000),await fx());
    check("fire leaves ash after ventilation",(await fx()).stains>0,await fx());
    await approach(0,-4.2,0,-8);
    check("vent also removes the shared firelight",await h.until(async()=>(await fx()).firelight===-1,3000),await fx());
    await shot("pump-vented");
    await approach(2.225,-7.1);
    await page.keyboard.press("e");await frames(6);
    check("turning the pump starts audio and changes its label",(await fx()).voices>0&&(await promptText()).includes("STOP PUMP"),[await fx(),await promptText()]);
    await shot("pump-flow");
    await run("fg-explore");await frames(10);
    await dock.locator('[data-tool="Settings"]').click({timeout:4000});
    const useF=prop.locator('[data-id="fg-access-input-desktop-f"]');
    await useF.click({timeout:4000});
    check("world settings bind use to F",await h.until(()=>ev(()=>window.__forge.recipe().studio.inputs?.desktop==="F")),await h.forge());
    await dock.locator('[data-tool="HUD"]').click({timeout:4000});
    await prop.locator('[data-id="fg-hud-input-placement-right"]').click({timeout:4000});
    check("HUD edits the same world input map",await h.until(()=>ev(()=>window.__forge.recipe().studio.inputs?.placement==="Right")),await h.forge());
    const rule = id => prop.locator('[data-id="fg-hud-rule'+id+'"]');
    for (const id of ["s","-new","-event-depleted","-once"]) await rule(id).click({timeout:4000});
    await rule("-channel").press("End",{timeout:4000});
    check("author a one-shot health rule with the inspector slider",await h.until(()=>ev(()=>{
      const r=window.__forge.recipe().studio.rules?.[0];
      return r?.when==="depleted"&&r.once&&r.channel===16;
    })),await ev(()=>window.__forge.recipe().studio.rules));
    await shot("director");
    await run("fg-explore");await frames(12);
    await approach(1.77,-1.24);
    const label=await promptText();
    await page.keyboard.press("e");await frames(4);
    check("F-only prompt ignores E",label.startsWith("F ")&&label===await promptText()&&
      await ev(()=>document.querySelector("#forge-use")?.dataset.placement==="Right"),label);
    await page.keyboard.press("f");await frames(5);
    check("F still activates the panel",(await promptText())!==label,await promptText());
    await run("fg-access-device-open");await run("fg-access-device-desktop-e");await frames(6);
    check("player override updates hint only",/^E\s+·/.test(await promptText())&&await ev(()=>window.__forge.recipe().studio.inputs?.desktop==="F"),await promptText());
    const beforeOverride=(await fx()).trace[0]?.on;
    await page.keyboard.press("f");await frames(4);
    check("overridden F ignored",(await fx()).trace[0]?.on===beforeOverride,await fx());
    await page.keyboard.press("e");await frames(4);
    check("device E works",(await fx()).trace[0]?.on!==beforeOverride,await fx());
    await run("fg-access-device-reset");await frames(3);
    check("world default restored",/^F\s+·/.test(await promptText()),await promptText());
    check("pump render clean",!h.errors.length,h.errors.slice(0,4));
    const sample=JSON.parse(readFileSync(join(DIST,"pump-house.json"),"utf8"));
    sample.studio.atmosphere.minutes=1090;
    sample.studio.effects.find(s=>s.kind==="Paint").damage=18;
    sample.studio.rules=[{when:"depleted",channel:15,set:"on"},{when:"recovered",channel:15,set:"off"}];
    Object.assign(sample.studio.effects.filter(s=>s.kind==="Crate")[2],{x:-2700,y:4460,z:-6900,burn:3});
    const crane=sample.studio.effects.find(s=>s.kind==="Cable");
    const load=sample.studio.effects.findIndex(s=>s.kind==="Crate")+3;
    Object.assign(crane,{x:6600,y:5000,z:-3500,pinB:load+1,pulley:2700,second:[1400,2700,0],slack:0,tension:100,winch:1450,speed:1500,channel:7});
    sample.studio.effects.find(s=>s.kind==="Gate").unlock=2;
    Object.assign(sample.studio.effects.find(s=>s.kind==="Gate").track,{keys:[{at:50,dx:0,dy:1500,dz:0,signal:7}]});
    sample.studio.zones=[1,2].map(channel=>({id:"bbbbbbbbbbb"+channel,kind:"trigger",x:1500,y:3900,z:1000,w:1500,h:2500,d:1500,yaw:0,channel}));
    // A Studio platform with canonical key order for the model hash.
    const platform={next:2,parts:[{depth:600,finish:"Iron",height:200,id:1,name:"Deck",shape:"Box",width:600,x:0,y:100,yaw:0,z:0}],version:1};
    sample.studio.models=[{hash:createHash("sha256").update(JSON.stringify(platform)).digest("hex"),model:platform,
      poses:[{x:3800,y:4000,z:960,scale:300,yaw:0,solid:1,channel:7,track:{dx:0,dy:1200,dz:0,turn:20,duration:2000,delay:0,ease:"Smooth",reverse:true}}]}];
    for(const box of sample.studio.effects.filter(s=>s.kind==="Crate"&&s.x===3800))box.y+=600;
    files.set("/recipes/pump.json",JSON.stringify(sample));
    const trigger=await open(ctx,"?recipe=/recipes/pump.json");
    await trigger.page.keyboard.press("F2");await trigger.frames(6);
    const hot=()=>trigger.ev(()=>window.__forge.effects());
    await trigger.ev(()=>{window.__nswpTest.teleport(1.77,-1.24);window.__nswpTest.face(0,0)});
    await trigger.frames(6);
    check("locked panel explains refusal",await trigger.ev(()=>/Locked/i.test(document.querySelector("#forge-use:not([hidden])")?.textContent)),await hot());
    await trigger.page.keyboard.press("e");await trigger.frames(4);
    check("locked input traced without activating", (await hot()).trace.some(e=>e.reason==="LOCKED"&&e.channel===1&&!e.on) && (await hot()).travel[1]==="LOCKED",await hot());
    await trigger.ev(()=>{window.__nswpTest.teleport(-2.7,-4.8);window.__nswpTest.face(0,-22)});
    check("painted fire ignites crate",await trigger.until(async()=> (await hot()).burning===1,5000),await hot());
    await trigger.frames(7);
    await trigger.shot("pump-burning");
    check("burned crate breaks",await trigger.until(async()=> (await hot()).boxes[2]===null,12000),await hot());
    check("Studio deck supports the stack before the gate signal",Math.abs((await hot()).boxes[0]?.[1]-4.95)<.08,await hot());
    check("burning crate leaves four boards",(await hot()).boards===4,await hot());
    await trigger.ev(()=>window.__nswpTest.teleport(-2.7,-6.9));
    check("flame heats player",await trigger.until(async()=> (await hot()).heatRate===18,3000),await hot());
    const alarms=async()=> (await hot()).trace.filter(e=>e.source==="Rule 1 · depleted"&&e.channel===15&&e.on);
    check("health depletion fires a Director alarm",await trigger.until(async()=> (await alarms()).length===1,18000),await hot());
    await trigger.frames(6);
    check("staying at zero does not repeat the alarm",(await alarms()).length===1,await hot());
    const pass=()=>trigger.ev(()=>window.__forge.canStand(0,-3.09));
    check("closed gate blocks entry",!await pass(),await trigger.forge());
    await trigger.ev(()=>window.__nswpTest.teleport(1.5,1));
    check("director lifts gate and extinguishes fire",await trigger.until(async()=>await pass()&&await trigger.ev(()=>window.__forge.effects().quenched===1),12000),await trigger.ev(()=>window.__forge.effects()));
    check("quenched flame stops heat and light",await trigger.until(async()=>{const f=await hot();return f.heatRate===0&&f.firelight===-1},3000),await hot());
    check("trace records key crossing",await trigger.until(async()=> (await hot()).trace.some(e=>e.source==="timeline" && e.channel===7),5000),await hot());
    check("gate key drives a two-wheel hoist",await trigger.until(async()=> (await hot()).boxes[3]?.[1]>5.6,6000),await hot());
    check("a shared gate key lifts the stack on a turning Studio deck",await trigger.until(async()=> (await hot()).boxes[0]?.[1]>6.05,6000),await hot());
    check("recovery clears the Director alarm",await trigger.until(async()=> (await hot()).trace.some(e=>e.source==="Rule 2 · recovered"&&e.channel===15&&!e.on),14000),await hot());
    await trigger.shot("pump-dusk");
    await trigger.ev(()=>{window.__nswpTest.teleport(3.8,4.75);window.__nswpTest.face(0,5)});
    await trigger.frames(6);
    await trigger.shot("pump-platform");
    const yard=await open(ctx,"?recipe=/pump-dusk.json");
    await yard.page.keyboard.press("F2");await yard.frames(15);
    const gear=()=>yard.ev(()=>window.__forge.effects());
    await yard.ev(()=>{window.__nswpTest.teleport(6.22,-1.65);window.__nswpTest.face(0,-7)});
    check("dusk yard offers HOIST",await yard.until(()=>yard.ev(()=>/HOIST/.test(document.querySelector("#forge-use:not([hidden])")?.textContent)),3500),await gear());
    await yard.page.keyboard.press("e");
    await yard.ev(()=>{window.__nswpTest.teleport(5.85,5.25);window.__nswpTest.face(0,3)});
    check("yard hoist and Studio deck lift in tandem",await yard.until(async()=>{const g=await gear();return g.boxes[3]?.[1]>5.5&&g.boxes[0]?.[1]>5.5&&g.studioTimes[0]===2800;},8000),await gear());
    await yard.shot("pump-yard");
    await yard.ev(()=>{window.__nswpTest.teleport(6.22,-1.65);window.__nswpTest.face(0,-7)});
    await yard.frames(7);await yard.page.keyboard.press("e");
    check("lower brings the deck home and floats the crate",await yard.until(async()=>{const g=await gear();return g.boxes[3]?.[1]<4.04&&g.boxes[0]?.[1]<4.45&&g.studioTimes[0]===0;},9000),await gear());
    check("yard clean",!yard.errors.length,yard.errors.slice(0,4));
    check("trigger scene clean",!trigger.errors.length,trigger.errors.slice(0,4));
    await ctx.close();
    const mobile=await context(false,true),touch=await open(mobile,"?recipe=/pump-house.json");
    await dismissWelcome(touch,true);
    await touch.ev(()=>window.__nswpTest.controls.run("fg-explore"));await touch.frames(12);
    await touch.ev(()=>{window.__nswpTest.teleport(1.77,-1.24);window.__nswpTest.face(0,-7)});await touch.frames(6);
    const use=touch.page.locator("#forge-use");
    check("mobile offers Use on the focused gate",/^Use .*OPEN GATE/.test(await use.innerText({timeout:5000})),await touch.forge());
    await use.tap({timeout:4000});
    check("tap raises the gate once",await touch.until(()=>touch.ev(()=>window.__forge.canStand(0,-3.09)),6500)&&!touch.errors.length,touch.errors.slice(0,3));
    await mobile.close();
    const baseline=JSON.parse(readFileSync(join(DIST,"pump-house.json"),"utf8"));
    delete baseline.studio.effects;
    delete baseline.studio.paint.effects;
    delete baseline.studio.decals;
    files.set("/recipes/basic.json",JSON.stringify(baseline));
    for(const enabled of [false,true]){
    const vr=await context(true),stereo=await open(vr,enabled?"?recipe=/pump-house.json":"?recipe=/recipes/basic.json");
    await stereo.page.locator("nswp-hud").getByRole("button",{name:"Menu",exact:true}).click();
    await stereo.ev(()=>window.__nswpTest.hud.setOpen(true,"look"));
    await stereo.page.locator("nswp-hud").getByRole("button",{name:/Enter VR/}).first().click({timeout:10000});
    if(!await stereo.until(()=>stereo.ev(()=>window.__nswpTest.state.xr==="presenting")))throw Error("No XR");
    await stereo.ev(()=>window.__nswpTest.controls.run("vr-performance"));
    await stereo.frames(15);
    const reading=await stereo.until(()=>stereo.ev(()=>window.__forge.performance()),5000);
    const variant=enabled?"full":"baseline";
    results[variant]=reading;
    check(variant+" stereo pump measured",reading?.calls>0&&reading.triangles>0&&reading.views===(STEREO||process.argv.includes("--stereo")?2:1),reading);
    if(enabled){
      await stereo.ev(()=>{window.__xr.position.set(0,1.6,0);window.__nswpTest.controls.run("fg-explore")});
      await stereo.frames(13);
      const press=async(x,z,y,key)=>{
        await stereo.ev(([x,z,y])=>{
          window.__nswpTest.teleport(x,z);
          const r=window.__xr.controllers.right;
          r.position.set(0,y,-.23);r.quaternion.set(0,0,0,1);
        },[x,z,y]);await stereo.frames(8);
        const hint=await stereo.ev(()=>window.__forge.effects().vrPrompt);
        check("controller prompt for "+key,hint?.startsWith("A\n")&&(key==="trigger"?/turn valve/i:/open gate/i).test(hint),hint);
        await stereo.ev(k=>window.__xr.controllers.right.updateButtonValue(k,1),key);await stereo.frames(4);
        const jumped=await stereo.ev(()=>window.__nswpTest.jump.airborne);
        await stereo.ev(k=>window.__xr.controllers.right.updateButtonValue(k,0),key);await stereo.frames(4);
        return jumped;
      };
      const gate=()=>stereo.ev(()=>window.__forge.canStand(0,-3.09));
      await stereo.ev(()=>{window.__nswpTest.teleport(4.55,2.38);const r=window.__xr.controllers.right;r.position.set(0,.37,-.33);r.quaternion.set(0,0,0,1);});
      const boxes=()=>stereo.ev(()=>window.__forge.effects());
      await stereo.until(async()=>!!(await boxes()).physics,4500);
      await stereo.frames(8);
      check("crate shows grip",/Grip\nPick up/.test((await boxes()).vrPrompt),await boxes());
      await stereo.ev(()=>window.__xr.controllers.right.updateButtonValue("squeeze",1));
      await stereo.frames(8);
      await stereo.ev(()=>window.__xr.controllers.right.position.set(0,1.35,-.33));
      check("grip moves a crate",await stereo.until(async()=> (await boxes()).boxes[2]?.[1]>5,3200),await boxes());
      check("carrying shows release",/Release grip\nDrop/.test((await boxes()).vrPrompt),await boxes());
      await stereo.ev(()=>window.__xr.controllers.right.updateButtonValue("squeeze",0));
      check("grip release settles crate",await stereo.until(async()=> (await boxes()).held===undefined && (await boxes()).boxes[2]?.[1]<4.42,3200),await boxes());
      const jumped=await press(1.77,-1.24,1.45,"a-button");
      check("A raises gate without jumping",!jumped&&await stereo.until(gate,5500),await stereo.forge());
      await press(-2.425,-.5,1.35,"trigger");
      check("direct trigger on valve closes gate",await stereo.until(async()=>!await gate(),5500),await stereo.forge());
      await stereo.ev(()=>window.__xr.controllers.left.updateButtonValue("x-button",1));await stereo.frames(3);
      check("X remains jump",await stereo.ev(()=>window.__nswpTest.jump.airborne),await stereo.forge());
      await stereo.ev(()=>window.__xr.controllers.left.updateButtonValue("x-button",0));
      await stereo.ev(()=>window.__xr.controllers.right.quaternion.set(0,1,0,0));
      await stereo.frames(6);
      check("prompt clears off target",!(await boxes()).vrPrompt,await boxes());
    }
    check(variant+" stereo render clean",!stereo.errors.length,stereo.errors.slice(0,3));
    await vr.close();
    }
    return;
  }
  if(process.argv.includes("--fern-falls")){
    if(fernBench){
      const {verifyGpu}=await import("../sites/forge/benchmark-gpu.mjs");
      await verifyGpu(browser);
      console.log("Fern Falls hardware Vulkan verified, uncapped desktop");
    }
    const ctx=await context();
    // Hold the real worker back to inspect the exact first-load state.
    let startWorker,held=false;
    const gate=new Promise(resolve=>{startWorker=resolve;});
    if(!fernBench)await ctx.route("**/tree-worker.js*",async route=>{
      held=true;
      await gate;
      await route.fallback();
    });
    const h=await open(ctx,fernBench?"?recipe=/examples/fern-falls.json":"?tests=all");
    const press=id=>h.ev(id=>window.__nswpTest.controls.run(id),id);
    if(!fernBench){
      check("My Worlds opens Fern Falls",await press("fg-test-fern"));
      await h.until(async()=>{const f=await h.forge();return f?.ready && f.root?.startsWith("72962be2") && !f.overview;},45000);
    }
    const {page,ev,shot,frames}=h;
    const map=await ev(()=>window.__forge.recipe());
    check("Fern Falls opens with all eight editable designs",Object.keys(map.studio?.paint?.garden??{}).length===8,map.format);
    const plants=(loading=false)=>ev(loading=>{
      let scene=window.__nswpTest.console.group;
      while(scene.parent)scene=scene.parent;
      const counts={};
      scene.traverseVisible(o=>{
        if(!/^forge-(tree|plant)[A-Z]$/.test(o.name)||!o.count)return;
        if(!o.material.map || (loading && (o.userData.detail!==0||o.geometry.drawRange.count!==6)))
          throw Error("Unexpected substitute for "+o.name);
        if(!!o.userData.treeLoading===loading)counts[o.name]=(counts[o.name]??0)+o.count;
      });
      return counts;
    },loading);
    await h.until(async()=>Object.keys(await plants(!fernBench)).length>=4,15000);
    await shot("tree-forest");
    if(fernBench)await page.getByLabel("Forge workspace").locator('[data-tool="Explore"]').click({timeout:9000});
    await h.until(async()=>!(await h.forge()).overview,15000);
    if(!fernBench){
      try{
        const cards=await h.until(async()=>Object.keys(await plants(true)).length===8,10000);
        check("All eight designs use their own pictures during a worker delay",held && cards,await plants(true));
        await shot("tree-loading");
      }finally{startWorker();}
    }
    const visible=await h.until(async()=>{const p=await plants();return Object.keys(p).length>=8&&p;},50000);
    check("All canopy and cover models reach the player",!!visible,await plants());
    await frames(6);
    await shot("tree-fern");
    if(fernBench){
      if(!visible)throw Error("Wait for every design before timing");
      const {compareFern}=await import("./forge-fern-benchmark.mjs");
      await compareFern(h,check);
    }
    if(!fernBench){
      const running=()=>ev(()=>window.__nswpTest.controls.view().sections.find(s=>s.id==="my-worlds").items.some(i=>i.id==="fg-fern-test" && i.label==="Stop speed test"));
      for(const suffix of ["","-off"]){
        const started=await press("fg-fern-test"+suffix);
        await frames(5);
        check("Started LOD "+(suffix?"off":"on")+" in My Worlds",started && await running());
        await press("fg-fern-test");
        await frames(3);
        check("Stop returns to both choices",!(await running()));
      }
    }
    check("Fern Falls WebGL clean",!h.errors.length,h.errors.slice(0,3));
    await ctx.close();
    return;
  }
  if(process.argv.includes("--handles")){
    for(const xr of [false,true]){
      const ctx=await context(xr,false,xr),h=await open(ctx),{ev,frames,page}=h;
      const run=async id=>{
        if(!await ev(id=>window.__nswpTest.controls.run(id),id))throw Error(id);
        await frames(6);
      };
      if(xr){
        await page.locator("nswp-hud").getByRole("button",{name:"Menu",exact:true}).click();
        await ev(()=>window.__nswpTest.hud.setOpen(true,"look"));
        await page.locator("nswp-hud").getByRole("button",{name:/Enter VR/}).first().click({timeout:10000});
        if(!await h.until(()=>ev(()=>window.__nswpTest.state.xr==="presenting")))throw Error("XR unavailable");
        await ev(()=>window.__xr.position.set(0,1.6,0));
        await frames(12);
        await run("fg-tab-studio");
      }else await goTo(page,"Studio");
      // The workbench is loaded at the first opening. Until then the panel says "Opening Studio…".
      if(!await h.until(()=>ev(()=>window.__nswpTest.controls.view().sections.some(s=>s.items.some(i=>i.id==="fg-studio-save")))))throw Error("Studio didn't open");
      await frames(6);
      const save=async()=>{
        await run("fg-studio-save");
        return ev(()=>JSON.parse(localStorage.getItem("forge/studio/lantern/1")).parts);
      };
      const name=xr?"XR":"Desktop",initial=await save();
      await frames(10);
      await h.shot("handles-"+name);
      for(const op of ["move","turn","scale","spawn"]){
        if(op==="spawn"){
          if(xr)await run("fg-wrist-back");
          else await page.getByLabel("Forge inspector",{exact:true}).getByRole("button",{name:"Close",exact:true}).click();
          await run("fg-tab-entities");await run("fg-spawn");
          await frames(12);
          await h.shot("handles-world-"+name);
        }
        // A desk shows one kind of grip at a time: the small toolbar beside the axes chooses it.
        if(!xr){await transform(page,page.getByLabel("Forge workspace"),{move:"move",turn:"rotate",scale:"scale",spawn:"move"}[op]);await frames(6);}
        // Locate the actual rendered grips. Feed only mouse / controller input.
        const points=await ev(([xr,op])=>{
          let top=window.__nswpTest.console.group,cam;
          while(top.parent)top=top.parent;
          top.traverse(o=>{if(!cam&&o.isPerspectiveCamera&&o.parent&&o.parent!==top&&!o.parent.isCubeCamera)cam=o;});
          const m=top.getObjectByName("forge-transform");
          if(!m?.parent.visible)throw Error("Missing handles");
          const attr=m.geometry.attributes, v=new cam.position.constructor(),dir=v.clone();
          for(let i=0;i<attr.position.count;i++){
            const r=attr.color.getX(i),g=attr.color.getY(i),b=attr.color.getZ(i);
            if(op==="turn"?b>.9&&r>.4&&g<.5:r>.9&&b<.3&&(op==="scale"?g>.4:g<.3)){
              v.fromBufferAttribute(attr.position,i);
              if(op==="turn"){dir.copy(v);break;}
              dir.add(v);
            }
          }
          const normal=m.worldToLocal(cam.getWorldPosition(v)).normalize();
          dir.addScaledVector(normal,-normal.dot(dir)).normalize();
          const project=(amount,angle)=>{
            const p=m.localToWorld(dir.clone().applyAxisAngle(normal,angle).multiplyScalar(amount));
            if(xr)return cam.parent.worldToLocal(p).toArray();
            p.project(cam);
            return [(1+p.x)*innerWidth/2,(1-p.y)*innerHeight/2];
          };
          return op==="turn"?[project(1.22,0),project(1.22,.55)]:[project(.84,0),project(1.14,0)];
        },[xr,op]);
        if(xr){
          const aim=async point=>{
            await ev(([x,y,z])=>{
              const r=window.__xr.controllers.right;
              r.position.set(x,y,z+.22);r.quaternion.set(0,0,0,1);
            },point);await frames(6);
          };
          const trigger=async value=>{
            await ev(v=>window.__xr.controllers.right.updateButtonValue("trigger",v),value);await frames(5);
          };
          await aim(points[0]);await trigger(1);await aim(points[1]);await trigger(0);
          await aim([.5,1.1,-.5]);
        }else{
          await drag(page,points[0],points[1],5);
          await page.mouse.move(150,50);
        }
        await frames(5);
        if(op==="spawn"){
          const spawn=()=>ev(()=>window.__forge.recipe().studio?.entities?.[0]);
          check(name+" moves the world entrance",await h.until(async()=>!!(await spawn())?.x,5000),{points,spawn:await spawn()});
          await run("forge-undo");
          check(name+" restores entrance",await h.until(async()=>!await spawn()),await spawn());
          continue;
        }
        const changed=await save();
        const field=op==="move"?"x":op==="turn"?"yaw":"width";
        check(name+" "+op+" via rendered handle",changed.some((p,i)=>p[field]!==initial[i][field]),{points,first:changed[0],start:initial[0]});
        await run("forge-undo");
        check(name+" single undo after "+op,JSON.stringify(await save())===JSON.stringify(initial),null);
      }
      check(name+" handles WebGL clean",!h.errors.length,h.errors.slice(0,3));
      await ctx.close();
    }
    return;
  }
  if(process.argv.includes("--panel-layout")){
    const ctx=await context(),h=await open(ctx),{page,frames,ev}=h;
    const workspace=page.getByLabel("Forge workspace");
    const inspector=page.getByLabel("Forge inspector",{exact:true});
    const worlds=page.getByLabel("Forge worlds",{exact:true});
    const tool=key=>pressTool(workspace,key);
    const pick=async key=>inspector.locator('[data-id="fg-plant-'+key+'"]').click({timeout:5000});
    async function aligned(name,full=true){
      await frames(4);
      const r=await ev(()=>{
        const dock=document.querySelector('[aria-label="Forge workspace"]').shadowRoot;
        const bar=dock.querySelector(".top").getBoundingClientRect();
        const rail=dock.querySelector(".rail").getBoundingClientRect();
        const sheets=[...document.querySelectorAll('aside[aria-label="Forge worlds"]:not([hidden]),aside[aria-label="Forge inspector"]:not([hidden])')];
        const pane=sheets[0].getBoundingClientRect(),main=sheets[0].shadowRoot.querySelector("main");
        return {count:sheets.length,bar:bar.height,rail:rail.width,dy:rail.top-bar.bottom,dx:pane.left-rail.right,
          top:pane.top-rail.top,right:innerWidth-pane.right,room:innerHeight-pane.bottom,
          overflow:main.scrollWidth-main.clientWidth,width:pane.width};
      });
      check(name,r.count===1&&r.bar>0&&r.rail>0&&r.top===0&&r.dy===12&&r.right===12&&r.room>=11.9&&r.overflow<=1&&
        (full?r.dx===r.dy:r.dx>r.dy&&r.width<=310),r);
    }
    await page.setViewportSize({width:1280,height:800});
    await tool("Plant");await aligned("Plant clears both rails");
    await pick("result-0");await aligned("The brush uses the slim panel",false);
    const preview=inspector.locator('[data-id="fg-plant-preview"]');
    check("Brush picture and plant name span the panel",await preview.evaluate(e=>e.offsetWidth>=e.parentElement.clientWidth-1));
    await tool("Plant");await pick("nav-forests");await aligned("Forest shelf");
    await tool("Worlds");await aligned("My Worlds keeps both rails");
    await worlds.locator('[data-id="fg-flat"]').first().click({timeout:5000});
    await aligned("New World gallery");
    await worlds.locator('button.world').first().click({timeout:5000});
    for(const width of [941,1128,1920]){
      await page.setViewportSize({width,height:width===941?600:900});
      await aligned("New World "+width);
    }
    await tool("Materials");await aligned("Materials from Worlds");
    await tool("Raise");await aligned("Raise returns to the slim panel",false);
    await tool("Plant");await aligned("Plant from Raise");
    await page.setViewportSize({width:390,height:844});await frames(4);
    check("Phone uses a single panel",!await workspace.isVisible()&&await inspector.isVisible());
    await page.setViewportSize({width:1280,height:800});
    await aligned("Restores rails on resize");
    await tool("Worlds");await page.keyboard.press("Escape");await frames(4);
    check("Escape restores the canvas",!await worlds.isVisible()&&await workspace.isVisible()&&!await inspector.isVisible());
    check("No layout or rendering errors",!h.errors.length,h.errors);
    await ctx.close();
    return;
  }
  // Exercise the installed release switch. A reader build must actually hide
  // the new actions. The authoring build must exercise them all.
  const landscapeOpen=readFileSync(join(NSWP,"sites/forge/src/landscape-writer.ts"),"utf8").includes("open: true");
  if(process.argv.includes("--plant-wrist")){
    const ctx=await context(true),h=await open(ctx),{page,ev,frames,shot}=h;
    const wrist=()=>ev(()=>window.__nswpTest.console.describe());
    const recipe=()=>ev(()=>window.__forge.recipe().studio);
    const press=async name=>{
      if(!await ev(label=>window.__nswpTest.console.pressLabelled(label),name))throw Error("Missing "+name+" "+JSON.stringify((await wrist()).buttons));
      await frames(5);
    };
    await page.getByLabel("Forge workspace").locator('[data-tool="VR"]').click({timeout:7000});
    await page.waitForFunction(()=>window.__nswpTest.state.xr==="presenting");
    await ev(()=>{
      window.__xr.position.set(0,1.6,0);
      window.__xr.quaternion.set(-Math.sin(Math.PI/12),0,0,Math.cos(Math.PI/12));
      const l=window.__xr.controllers.left;
      l.position.set(.17,1.24,-.43);
      l.quaternion.set(-.270598,-.653281,.270598,.653281);
      window.__nswpTest.controls.signal("show:forge");
    });
    await frames(14);await press("Plant");
    const snapshot=async name=>{
      await frames(24);
      await shot(name);
      const data=await ev(()=>window.__nswpTest.console.workspaceSurface?.material.map?.image?.toDataURL?.());
      if(data)writeFileSync(join(SHOTS,"forge-"+name+"-sheet.png"),Buffer.from(data.split(",")[1],"base64"));
    };
    await snapshot("plant-wrist");
    check("Birch is on the opening wrist sheet",!!await ev(()=>window.__nswpTest.console.sheet.whereIs("Silver Birch")),await wrist());
    await press("Silver Birch");
    await press("Place one");
    const tap=async x=>{
      for(const t of [0,1,0]){
        await ev(([x,t])=>{
          const c=window.__xr.controllers.right;
          c.position.set(x,1.36,-.91);c.quaternion.set(-Math.SQRT1_2,0,0,Math.SQRT1_2);
          c.updateButtonValue("trigger",t);
        },[x,t]);
        await frames(5);
      }
    };
    await tap(-.08);
    check("Trigger places an individual birch",(await recipe())?.plants?.[0].form?.model===1,await recipe());
    await press("Shape this one");await press("sapling");
    check("Individual shape on wrist",(await recipe()).plants[0].form.variant===1&&!(await recipe()).paint.garden.treeA.variant);
    await press("Back to brush");await press("Shape all of these");await press("old");
    check("Group shape on wrist",(await recipe()).paint.garden.treeA.variant===2);
    await press("Undo");
    check("Wrist Undo restores the group",!(await recipe()).paint.garden.treeA.variant);
    await press("Back to brush");await press("Change plant");await press(landscapeOpen?"Season & wind":"Wind");
    if(landscapeOpen){
      await press("Autumn");
      check("Wrist season",(await recipe()).paint.season===287);
    }else check("Wrist seasons wait for the writer",!await ev(()=>window.__nswpTest.console.sheet.whereIs("Autumn")));
    await press("Forests");await snapshot("forest-wrist");
    await press("Make your own");await press("Silver Birch");await press("Add plants");await press("Blue Spruce");
    await press("Save on this device");await press("Paint forest");await tap(.15);
    check("Wrist custom forest",(await recipe()).marks?.at(-1)?.sow?.plants.length===2,await recipe());
    await press("Change plant");await press("Stream bank");await tap(-.2);
    check("Wrist ready forest",(await recipe()).marks?.at(-1)?.sow?.plants.length===5,await recipe());
    check("Wrist WebGL clean",!h.errors.length,h.errors.slice(0,3));
    await ctx.close();return;
  }
  if(process.argv.includes("--tree-gen")){
    const ctx=await context(),h=await open(ctx),{page,ev,frames,shot}=h;
    const dock=page.getByLabel("Forge workspace"), prop=page.getByLabel("Forge inspector",{exact:true});
    const pick=async id=>{await prop.locator('[data-id="fg-plant-'+id+'"]').click({timeout:8000});await frames(3);};
    const recipe=()=>ev(()=>window.__forge.recipe());
    const drawn=()=>ev(()=>{
      let scene=window.__nswpTest.console.group;
      while(scene.parent)scene=scene.parent;
      return scene.getObjectsByProperty("name","forge-treeA").filter(o=>o.visible&&o.count&&o.material.map)
        .map(o=>[o.userData.detail,o.count,o.geometry.drawRange.count===6?2:o.geometry.index.count/3]);
    });
    await pressTool(dock,"Plant",{timeout:5000});

    check("Opening shelf has a birch and 24 portraits",await h.until(()=>prop.locator('[data-id^="fg-plant-result-"] canvas').count().then(n=>n===24),20000));
    check("First row of real plant pictures finishes",await h.until(()=>prop.locator('[data-id^="fg-plant-result-"] canvas[data-loaded=true]').count().then(n=>n>=6),25000));
    await shot("tree-library");
    const firstCard=prop.locator('[data-id="fg-plant-result-0"]');
    const firstName=await firstCard.textContent();
    check("Birch is one press away",firstName.includes("Silver Birch"));
    await pick("page-next");
    check("Library paging changes the species",firstName!==await firstCard.textContent());
    await pick("page-back");
    check("Library paging returns to the first species",firstName===await firstCard.textContent());
    await pick("result-0");
    await pick("single");
    await page.mouse.click(542,360);
    const loaded=await h.until(async()=>(await drawn()).length,25000);
    check("Silver Birch grows from the Plant inspector",loaded && (await recipe()).format>=25,await drawn());
    await shot("tree-first");
    const first=(await recipe()).studio?.plants;
    check("Place one opens an independent design",first?.length===1 && first[0].form?.fixed===1,first);
    await pick("shape-one");
    await pick("stage-1");
    const preview=prop.locator('[data-id="fg-plant-preview"] canvas[data-loaded=true]');
    check("The shaped plant has a live preview",await h.until(()=>preview.count().then(n=>n===1),20000));
    await prop.locator("main").evaluate(el=>el.scrollTop=0);
    await shot("plant-shape");
    const one=(await recipe()).studio;
    check("Art direction leaves the shared design untouched",one.plants[0].form.variant===1 && !one.paint.garden.treeA.variant,one.plants[0]);
    await pick("section-describe");
    const prompt=prop.locator('[data-id="fg-plant-prompt"]');
    await prompt.fill("A 12 m English Oak with Silver Birch bark and Japanese Maple leaves, seed 42");
    await prompt.press("Enter");
    await pick("suggest");
    await prop.locator('[data-id="fg-plant-apply"]').waitFor({state:"visible",timeout:18000});
    await pick("apply");
    const suggested=(await recipe()).studio.plants[0].form;
    check("An offline prompt creates a local hybrid without retaining the text",
      suggested.barkFrom===1&&suggested.leafFrom>1&&suggested.seed===42&&suggested.height===120&&!JSON.stringify(suggested).includes("English"),suggested);
    await pick("section-surface");
    await pick("surface-add");
    await pick("surface-mode");
    await pick("surface-add");
    const paint=(await recipe()).studio.plants[0].form.surface?.leaf;
    check("Leaf paint and layers persist together",paint?.layers.length===1&&paint.strokes.length===1,paint);
    await pick("section-draw");
    await pick("sketch-branch");
    await page.mouse.move(542,360);
    await page.mouse.down();
    await page.mouse.move(581,339,{steps:5});
    await page.mouse.up();
    await frames(6);
    const branch=(await recipe()).studio.plants[0].form.sketch?.branches;
    check("Dragging draws an editable branch",branch?.length===1,branch);
    await pick("section-files");
    for(const [button,header] of [["save","{"],["export-glb","glTF"],["export-png","89504e47"]]){
      const d=page.waitForEvent("download",{timeout:30000});
      await pick(button);
      const bytes=readFileSync(await (await d).path());
      check("Local plant "+button,button==="export-png"?bytes.subarray(0,4).toString("hex")===header:
        bytes.subarray(0,header.length).toString()===header,bytes.length);
    }
    const start=(await recipe()).studio.plants[0];
    await pick("done");
    if(landscapeOpen){
      for(const [grip,key] of [["move","ArrowRight"],["move","PageUp"],["move","ArrowUp"],["rotate","ArrowLeft"],["scale","ArrowUp"]]){
        const root=(await h.forge()).root;
        await transform(page,dock,grip,key);
        await h.until(async()=>{const f=await h.forge();return f.ready&&f.root!==root;},8000);
      }
    }else{
      check("Only legacy plant scale is available",await dock.locator('[data-grip=move]').isDisabled());
      await transform(page,dock,"scale","ArrowUp");
      await frames(8);
    }
    const moved=(await recipe()).studio.plants[0];
    if(landscapeOpen)check("Transform one tree without moving its design",Math.abs(moved.x-start.x)===500 && Math.abs(moved.z-start.z)===500 &&
      moved.lift===500 && moved.turn===15 && moved.scale>(start.scale??100) && moved.origin[0]===start.x,moved);
    else check("Scale does not promote the save format",moved.scale>(start.scale??100) && !moved.origin && (await recipe()).format===25,moved);
    await pick("remove");
    check("Remove follows the moved tree",!(await recipe()).studio?.plants?.length);
    await dock.locator('[data-tool="Undo"]').click();await frames(6);
    check("Undo restores the moved tree",isDeepStrictEqual((await recipe()).studio.plants[0],moved));
    if(landscapeOpen)await pick("ground");
    await pick("rejoin");
    await pick("shape-all");
    await pick("stage-2");
    check("Shape all updates the group", (await recipe()).studio.paint.garden.treeA.variant===2);
    await pick("done");await pick("back");
    await pick("nav-forests");await pick("custom");await pick("result-0");
    await pick("mix-add");await pick("result-3");
    await pick("mix-save");await pick("mix-use");
    await page.mouse.click(580,390);
    await frames(8);
    const wood=(await recipe()).studio?.marks?.at(-1);
    check("Forest saves both designs as one stroke",wood?.sow?.plants.map(p=>p[0]).join()==="treeA,treeB",wood);
    await shot("tree-mix");
    await pick("back");
    check("Own forest on the shelf",await prop.locator('[data-id="fg-plant-stored-0"]').isVisible());
    await pick("wood-0");
    await prop.locator('[data-id="fg-plant-edit-mix"]').waitFor({state:"visible",timeout:15000});
    await page.mouse.click(474,396);
    await frames(6);
    const oakwood=(await recipe()).studio;
    check("Woodland preset adds canopy and cover without changing the first stroke",
      oakwood.marks.length===2 && oakwood.marks[1].sow?.plants.length===4 &&
      oakwood.marks[0].sow.plants.length===2 && oakwood.paint.garden.treeB.model===3,oakwood.marks);
    await page.mouse.move(542,360);
    await page.mouse.down({button:"right"});
    await page.mouse.move(567,166,{steps:5});
    await page.mouse.up({button:"right"});
    await page.mouse.move(542,360);
    await page.mouse.wheel(0,-500);
    await frames(6);
    await shot("tree-grove");
    for(const delta of [-600,-600]){await page.mouse.wheel(0,delta);await frames(4);}
    await shot("tree-close");
    check("Near view uses the generated mesh",await h.until(async()=>(await drawn()).some(([level])=>level===2),9000),await drawn());
    let middle=false;
    for(const delta of [800,650,330,330,410,680]){
      await page.mouse.wheel(0,delta);await frames(4);
      if(!middle && (await drawn()).some(([level,,n])=>level===1&&n>2&&n<=1750)){
        middle=true;
        await shot("tree-middle");
        await ev(()=>window.__nswpTest.controls.run("fg-access-middle-plants"));await frames(4);
        check("Mid-range detail can be disabled",!(await drawn()).some(([level])=>level===1),await drawn());
        await shot("tree-middle-off");
        await ev(()=>window.__nswpTest.controls.run("fg-access-middle-plants"));await frames(4);
        check("Mid-range detail reuses the design",(await drawn()).some(([level])=>level===1),await drawn());
      }
    }
    check("Intermediate view uses a reduced solid",middle,await drawn());
    check("Distant view uses generated cards",await h.until(async()=>(await drawn()).some(([level,,n])=>!level&&n===2),9000),await drawn());
    await pick("back");await pick("nav-season");
    if(landscapeOpen){
      await pick("season-287");
      check("World season persists", (await recipe()).studio.paint.season===287);
    }else check("Season controls are held back",!await prop.locator('[data-id="fg-plant-season-287"]').isVisible());
    await pick("nav-library");await pick("family-grasses");
    check("Grass shelf shows 24 portraits",await h.until(()=>prop.locator('[data-id^="fg-plant-result-"] canvas').count().then(n=>n===24),20000));
    await shot("tree-grasses");
    await pick("family-all");
    check("Browsing the library leaves the garden untouched",JSON.stringify((await recipe()).studio.paint.garden)===JSON.stringify(oakwood.paint.garden));
    await pick("family-in-this-world");await pick("result-1");
    check("Reusing a design spends no slots",JSON.stringify((await recipe()).studio.paint.garden)===JSON.stringify(oakwood.paint.garden));
    await pressTool(dock,"Paint",{timeout:5000});
    const choose=async id=>{await prop.locator('[data-id="fg-'+id+'"]').click({timeout:5000});await frames(4);};
    if(landscapeOpen){
      await choose("land-outcrop");
      await choose("outcrop-style");
      await page.mouse.click(542,360);
      await frames(10);
      check("Paint adds a shaped outcrop",!!(await recipe()).studio.marks.at(-1)?.formation);
      await shot("outcrop");
    }else check("Outcrops wait for the writer",!await prop.locator('[data-id="fg-land-outcrop"]').isVisible());
    await pressTool(dock,"Water",{timeout:5000});
    await choose("land-river");
    if(landscapeOpen){
      await choose("water-rock-style");
      check("River material is editable",!(await prop.locator('[data-id="fg-water-rock-style"]').innerText()).includes("mixed"));
    }else check("River stones wait for the writer",!await prop.locator('[data-id="fg-water-rock-style"]').isVisible());
    check("Plant library WebGL clean",!h.errors.length,h.errors.slice(0,3));
    await ctx.close();
    return;
  }
  if (process.argv.includes("--finishes")) {
    const ctx=await context(), h=await open(ctx), {page,ev,frames,shot}=h;
    const dock=page.getByLabel("Forge workspace"), prop=page.getByLabel("Forge inspector",{exact:true});
    const tool=async key=>{await pressTool(dock,key,{timeout:4000});await frames(5)};
    const row=id=>prop.locator('[data-id="fg-'+id+'"]');
    const pick=async id=>{await row(id).click({timeout:4000});await frames(6)};
    const recipe=()=>ev(()=>window.__forge.recipe().studio);
    const brush = () => sphereRadius(h);
    await tool("Plant");
    await pick("plant-group-cover");
    await page.mouse.move(525,335);
    await frames(3);
    const before=await brush();
    await page.keyboard.press("]");
    await frames(3);
    const bigger=await brush();
    await page.keyboard.press("[");
    await frames(3);
    check("Both brackets immediately resize the plant sphere",before>0&&bigger>before&&await brush()===before,[before,bigger,await brush()]);
    await row("range-plant").evaluate(el=>{
      el.focus();el.value="15";el.dispatchEvent(new Event("input"));
    });
    await frames(4);
    check("Live 4 m brush before slider release",await brush()===4,await brush());
    await row("range-plant").dispatchEvent("change");
    await frames(4);
    await page.mouse.click(525,335);
    await frames(8);
    const {plants=[]}=await recipe();
    check("Wide grass dab preserves individual scale",plants.length>4&&plants.every(p=>p.kind==="grass"&&(p.scale??100)===100),plants);
    await pick("plant-group-forest");
    await pick("plant-mix");
    await row("plant-weight-1").press("Home");
    await frames(5);
    await page.mouse.click(570,390);
    await frames(10);
    const forest=(await recipe()).marks?.at(-1);
    check("Forest excludes disabled pine",forest?.kind==="forest"&&forest.mix?.[1]===0,forest);
    await shot("material-forest");
    await tool("Materials");
    await shot("material-color");
    await pick("mat-slot");
    await pick("mat-pick-gray");
    await prop.getByRole("slider",{name:"Hue",exact:true}).press("End");
    await frames(4);
    await prop.getByRole("slider",{name:"Saturation",exact:true}).press("End");
    await frames(5);
    const tinted=(await recipe()).paint?.finishes?.gray?.color;
    check("HSB adjusts the selected construction finish",tinted>0&&(tinted&65535)===0,tinted);
    await pick("mat-channel-preset");
    await pick("mat-starter-0");
    await frames(20);
    await shot("material-brick");
    await pick("mat-l-channel-mask");
    await shot("material-mask");
    await pick("mat-channel-preset");
    await pick("mat-starter-1");
    await frames(20);
    await shot("material-oak");
    await pick("mat-channel-color");
    await pick("mat-channel-pattern");
    await shot("material-pattern");
    check("Material channel rail stays visible",await row("mat-channel-color").isVisible(),null);
    check("No editor errors",!h.errors.length,h.errors);
    await ctx.close();
    return;
  }
  if (process.argv.includes("--display")) {
    for (const headset of [false, true]) {
      const ctx = await context(headset);
      if (!headset) await ctx.addInitScript(() => {
        Object.defineProperty(navigator, "xr", {value: {isSessionSupported: async () => false}});
      });
      const h = await open(ctx);
      const dock = h.page.getByLabel("Forge workspace");
      const full = dock.locator('[data-tool="Fullscreen"]');
      const vr = dock.locator('[data-tool="VR"]');
      await full.waitFor({ timeout: 8000 });
      check("editor VR availability " + headset, await vr.isVisible() === headset, await vr.isVisible());
      if (!headset) {
        const portal = () => h.ev(() => window.__nswpTest.hud.open && window.__nswpTest.controls.menuOf === "kit");
        for (const mode of ["Edit", "Explore"]) {
          if (mode === "Explore") {
            await dock.locator('[data-tool="Explore"]').click();
            await h.page.waitForFunction(() => { const f = window.__nswpTest.state.forge; return f.exploring && !f.overview && f.ready; });
          }
          await h.page.keyboard.press("Shift+Backquote");
          check("shift stays in " + mode, !await portal() && await dock.isVisible(), null);
          await h.page.keyboard.press("Backquote");
          check("Arch shortcut in " + mode, !!await h.until(async () => await portal() && await dock.isHidden(),4000),null);
          await h.page.locator('nswp-hud .sheet button[data-tab="view"]').waitFor({timeout:4000});
          await h.frames(4);
          check("BitPortal tabs in " + mode, await h.page.locator('nswp-hud .sheet button[data-tab="forge"]').count() === 0, null);
          if (mode === "Explore") await h.shot("display-portal");
          await h.page.keyboard.press("Backquote");
          await dock.waitFor({timeout:4000});
          check("return to " + mode, (await h.forge()).exploring === (mode==="Explore") && !await portal(), await h.forge());
        }
        await h.page.keyboard.press("F2");
        await h.page.waitForFunction(() => window.__nswpTest.state.forge.ready && window.__nswpTest.state.forge.overview);
        await full.waitFor({timeout:4000});
        await full.click();
        check("fullscreen enters", !!await h.until(() => h.ev(() => !!document.fullscreenElement),4000), null);
        await full.click();
        check("no automatic music after editing, Explore and fullscreen", await h.ev(() => {
          const sounds = window.__nswpTest.sounds;
          return sounds.context.state === "running" && !sounds.piece &&
            !performance.getEntriesByType("resource").some(r => r.name.includes("/sounds/kit/music/"));
        }),null);
        check("explicit playlist starts and stops", await h.ev(() => {
          const sounds = window.__nswpTest.sounds;
          const started = sounds.nextPiece() && sounds.piece?.of === 2;
          sounds.stopPlaylist();
          return started && !sounds.piece;
        }),null);
        check("fullscreen exits", !!await h.until(() => h.ev(() => !document.fullscreenElement),4000), null);
      } else {
        for (const width of [941,1081,1128,1161,1180,1281,1381,1500]) {
          await h.page.setViewportSize({width, height:700});
          await h.frames(2);
          const size = await dock.locator(".top").evaluate(el=>[el.scrollWidth,el.clientWidth]);
          check("both display tools fit " + width, size[0]<=size[1], size);
          if (width === 1128 || width === 1500) await h.shot("display-"+width);
        }
        await vr.click({timeout:5000});
        check("editor VR button enters", !!await h.until(() => h.ev(() => window.__nswpTest.state.xr === "presenting"),30000), null);
      }
      check("no display errors " + headset,!h.errors.length,h.errors);
      await ctx.close();
    }
    return;
  }
  if (process.argv.includes("--wrist")) return wristTrial();
  if (process.argv.includes("--lighting-study")) return dockTrial("?recipe=/pump-house.json");
  if (process.argv.includes("--views")) {
    await dockTrial("?size=640");
    return dockTrial("?recipe=/split-falls.json");
  }
  if (process.argv.includes("--dock")) return dockTrial();
  const only = process.argv.find(arg => arg.startsWith("--group="))?.slice(8);
  if (only && !["arrival","desk","touch","scenes"].includes(only)) throw Error("Unknown trial group");
  if (!only || only==="arrival") {
  const manifest = JSON.parse(readFileSync(join(DIST, ".well-known/nswp.json"), "utf8"));
  {
    const folder = "forge/door";
    const door = JSON.parse(readFileSync(join(NSWP, "sites", folder, "forge.event.json"), "utf8"));
    const pictures = door.tags.filter(([key]) => key === "preview");
    const entry = manifest.worlds.forge.entry.url;
    check("doors: " + folder + " signed, authorized and served intact", verifyEvent(door) &&
      Object.keys(manifest.publishers).length === 1 && manifest.publishers[door.pubkey]?.worlds.includes("forge") && getTagValue(door, "r") === entry &&
      pictures.some(p => p[2] === "pano") && pictures.every(([, url, , hash]) => url === entry + "previews/" + hash + ".webp" &&
        createHash("sha256").update(readFileSync(join(DIST, "previews", hash + ".webp"))).digest("hex") === hash), folder);
  }
  {
    const ctx=await context(), m=await open(ctx);
    const dock=m.page.getByLabel("Forge workspace");
    const click=async name=>{
      await reveal(dock,name);
      await dock.getByRole("button",{name,exact:true}).click({timeout:4000});
      await m.frames(4);
    };
    const opening = await m.opened();
    check("plants: starts in overview", opening.ok, opening);
    const rootY = () => m.ev(() => {
      let scene = window.__nswpTest.console.group;
      while (scene.parent) scene = scene.parent;
      // Detail levels have distinct batches with the same name.
      // The library's oak stands in the first of the designed trees.
      const oak = ["forge-oak","forge-treeA"].flatMap(n=>scene.getObjectsByProperty("name",n)).find(o=>o.visible && o.count);
      return oak?.instanceMatrix.array[13] ?? null;
    });
    await click("Plant");
    // The plant library covers the map until a plant is chosen.
    const cards = m.page.getByLabel("Forge inspector", {exact: true}).locator('[data-id^="fg-plant-result-"]');
    if (await cards.count()) {
      await cards.filter({hasText: "English Oak"}).click({timeout: 4000});
      await m.frames(4);
    }
    await m.page.mouse.click(542, 360);
    await m.settled(0);
    await m.until(async () => (await rootY()) !== null, 20000);
    const start = await rootY();
    await click("Pan");
    await click("Raise");
    await m.page.mouse.move(542, 360);
    await m.page.mouse.down();
    const rose = await m.until(async () => (await rootY()) > start + 0.2, 4000);
    await m.page.mouse.up();
    await m.settled(1);
    const raised = await rootY();
    check("plant: the oak follows the preview and the committed mound", start === 4 && rose && raised > start + 0.2, {start, rose, raised});
    await click("Undo");
    await m.settled(0);
    check("plant: undo lowers the same tree", (await rootY()) === start, await rootY());
    await click("Undo");
    await m.settled(0);
    await click("Pan");
    const base=await m.forge();
    await click("Entities");
    const at=()=>m.ev(()=>window.__forge.recipe().studio?.entities?.[0]);
    check("spawn: inspect without an edit",(await m.forge()).root===base.root && (await m.forge()).entrance==="8/8 clear",await m.forge());
    await takeEntrance(m.page);
    await m.frames(4);
    check("spawn: in hand without an edit",(await m.forge()).tool==="spawn" && (await m.forge()).root===base.root,await m.forge());
    await drag(m.page,[690,250],[602,330],4);
    await m.settled(0);
    const placed=await at(), original=(await m.forge()).root;
    check("spawn: drag creates one entrance without meshing",placed?.x>0 && (await m.forge()).meshing.bytes===base.meshing.bytes,placed);
    const inspector=m.page.getByLabel("Forge inspector");
    const property=async name=>{
      await inspector.getByRole("button",{name,exact:true}).click({timeout:4000});
      await m.frames(4);
    };
    await transform(m.page,dock,"rotate","ArrowLeft");
    // No stroke is waited for here, and the world takes the turn a picture later.
    check("spawn: rotate one group",await m.until(async()=>(await at())?.yaw===15,3000),await at());
    await click("Undo");
    check("spawn: undo turn",(await m.forge()).root===original,await m.forge());
    await click("Redo");
    await m.page.mouse.move(600,330);
    await m.page.mouse.wheel(0,-670);
    await m.frames(4);
    await m.shot("entrance");
    await property("Test arrival");
    const landed=await m.until(async()=>(await m.forge()).exploring,4000);
    const [x,z]=await m.ev(()=>window.__nswpTest.where());
    const yaw = await m.ev(() => window.__nswpTest.headLook().yaw);
    check("spawn: test arrival faces the arrow", yaw === 15, yaw);
    check("spawn: test at authored position and hide markers",landed && !(await m.forge()).entrance &&
      Math.hypot(x-placed.x/1000,z-placed.z/1000)<.05 && !m.errors.length,{placed,x,z,errors:m.errors});
    await ctx.close();
  }
  {
    const ctx=await context(),m=await open(ctx);
    const run=(id,v)=>m.ev(([id,v])=>window.__nswpTest.controls.run(id,v),[id,v]);
    const rows=()=>m.ev(()=>Object.fromEntries(window.__nswpTest.controls.view().sections.flatMap(s=>s.items).map(i=>[i.id,i.label])));
    await pressTool(m.page.getByLabel("Forge workspace"),"Signs",{timeout:4000});
    await m.frames(4);
    check("panels: toolbar opens sign properties",!!(await rows())["fg-sign-text"],Object.keys(await rows()));
    await run("fg-sign-text","Start");await run("fg-sign-next","Playing");await run("fg-sign-action");
    await m.page.getByLabel("Forge inspector").getByRole("button",{name:"Close",exact:true}).click();
    check("panels: author in overview", (await m.forge()).overview, await m.forge());
    await m.frames(5);
    await m.page.mouse.click(549,362);
    await m.settled(0);
    const sig=await m.ev(()=>window.__forge.recipe().studio?.signs?.[0]);
    check("panels: place a switch on flat ground",sig?.text==="Start"&&sig?.next==="Playing"&&sig?.action==="toggle"&&sig?.tilt===90,sig);
    const root=(await m.forge()).root;
    await run("fg-explore");
    // Exploring becomes true before the asynchronous overview transition
    // finishes. Position the test player only after the ground view owns input.
    const onFoot=await m.until(async()=>{
      const state=await m.forge();
      return state.exploring && state.ready && !state.overview && state.scale===1;
    },5000);
    check("panels: switch to play at human scale",onFoot,await m.forge());
    await m.frames(5);
    // Buttons now enforce reach from the player's eyes. Walk up to the
    // authored switch, independently of table framing or the spawn.
    await m.ev(([x,z])=>window.__nswpTest.teleport(x/1000,z/1000),[sig.x,sig.z]);
    await m.frames(6);
    const target=await m.ev(()=>{
      const t=window.__nswpTest;
      const button=t.controls.meantThings().find(r=>r.says==="Press button");
      if(button)t.controls.meanOn("use",button.thing);
      return [t.where(),button?.thing.position?.toArray(),t.controls.meantThings().map(r=>r.says)];
    });
    const signal=await m.until(()=>m.ev(()=>window.__nswpTest.state["forge-signal"]),1500);
    check("panels: kit use triggers the Director without editing",signal?.on&&signal?.channel===1&&root===(await m.forge()).root,[signal,sig,target,await m.ev(()=>window.__forge.effects().trace),m.errors]);
    await m.ev(()=>localStorage.setItem("nswp:full","1"));
    const a=await open(ctx);
    const draft=await a.ev(()=>({last:localStorage.getItem("forge:last"),height:window.__forge.recipe().terrain.heightMm}));
    check("draft: return to an empty editor with no floating full screen shortcut",draft.last===root&&draft.height===0&&!(await a.forge()).exploring&&(await a.forge()).root!==root&&!(await a.page.locator("nswp-hud .full").isVisible()),draft);
    await a.ev(()=>window.__nswpTest.controls.run("fg-draft"));
    check("draft: resume the authored signs",!!await a.until(async()=>(await a.forge()).root===root,5000),a.errors);
    await a.page.close();await m.page.bringToFront();
    await run("fg-browse-official");await m.frames(3);
    check("worlds: official worlds available without relay",!!(await rows())["fg-result-0"],await rows());
    await run("fg-query","Woodland");await run("fg-result-0");await m.frames(3);
    check("worlds: travel separate from edit",(await rows())["fg-travel"]==="Travel here",await rows());
    await run("fg-edit-post");
    const opened=await m.until(async()=>{const f=await m.forge();return f.ready&&f.root!==root&&!f.exploring;},9000);
    check("worlds: edit signed Woodland copy",opened&&!m.errors.length&&!a.errors.length,[m.errors,a.errors,await m.forge()]);
    await ctx.close();
  }
  // ---- Arriving, as a visitor does: the address alone, a fresh device. What the kit owes every world is here: its menu
  // (the mark) and the way to Cyberspace on its toolbar; and the picture is the look a visitor arrives to.
  {
    const arriveCtx = await context();
    const a = await open(arriveCtx, "");
    const { page, errors, ev, shot } = a;
    await page.waitForTimeout(600);
    await shot("arrive");
    const rows = await ev(() => Object.fromEntries(window.__nswpTest.controls.view().sections.flatMap((x) => x.items).map((i) => [i.id, typeof i.label === "string" ? i.label : null])));
    check("arrive: the kit's way to Cyberspace is a row of its menu", rows.main === "Go to Cyberspace", rows.main ?? Object.keys(rows));
    const hud = page.locator("nswp-hud");
    const bar = await hud.getByRole("button", { name: /^(Go to )?Cyberspace\b/ }).first().isVisible({ timeout: 5000 }).catch(() => false);
    check("arrive: the Portal bar stays tucked away", !bar && !(await hud.locator(".bar").isVisible()), bar);
    const doors = await ev(() => window.__nswpTest.doors());
    const mainDoor = await ev(() => window.__nswpTest.state.mainDoor);
    check("arrive: no kit door in the workspace", mainDoor === null, mainDoor);
    const blank = await a.opened();
    check("arrive: blank overview with no preset doors", doors.length === 0 && blank.ok, { doors, ...blank });
    // Enter VR is offered only where a headset is (a desk without one is shown none): the headset part below goes in
    // by a real press of it.
    const menu = await hud.getByRole("button", { name: /menu/i }).first().isVisible({ timeout: 5000 }).catch(() => false);
    check("arrive: the kit's menu button is shown", menu, menu);
    const f = await a.forge();
    const opened = await ev(() => window.__nswpTest.state["forge-open"]);
    check("arrive: a fresh device opens a new world, its terrain made and its root shown", opened?.from === "new" && !opened.refused && f?.strokes === 0 && f.chunks > 0 && /^[0-9a-f]{64}$/.test(f.root), { opened, f });
    check("arrive: no page errors", errors.length === 0, errors);
    const chosen = hud.locator(".hotbar .key[aria-current=true]");
    const scroll = async (delta) => { await page.mouse.wheel(0, delta); await a.frames(3); };
    await page.mouse.move(500, 400);
    await scroll(-100);
    check("editor: scrolling does not select a hidden shortcut", !(await chosen.count()), await chosen.allTextContents());
    const workspace = page.getByLabel("Forge workspace");
    await workspace.getByRole("button", {name:"Ground", exact:true}).click();
    check("arrive: ground mode is one click away", await a.until(async () => !(await a.forge()).overview, 4000), await a.forge());
    await a.press(/^Dig/);
    const arch = hud.getByRole("button", {name:"Menu",exact:true});
    await arch.hover();
    await page.waitForTimeout(400);
    check("editor: hovering leaves tools alone", await workspace.isVisible(), await a.forge());
    await arch.click();
    const back = hud.getByRole("button", {name:"Back to Forge",exact:true});
    await back.waitFor();
    await workspace.waitFor({state:"hidden"});
    check("editor: arch swaps tools for Portal", await hud.locator(".bar").isVisible() && await ev(()=>window.__nswpTest.controls.menuOf==="kit"), null);
    await back.click();
    await workspace.waitFor();
    check("editor: return restores Dig alone", (await a.forge()).mode === "dig" && !(await hud.locator(".bar").isVisible()), await a.forge());
    await page.mouse.move(500,400);
    const radius = (await a.forge()).radiusM;
    await scroll(-100);
    check("bar: ground brush gets radius first", (await a.forge()).radiusM > radius && !(await chosen.count()), await a.forge());
    await arriveCtx.close();

    // A known flat course in the same saved format the editor uses. Exercise the kit's
    // movement checks too. A direct teleport is used only to set up each starting point.
    const walkCtx = await context();
    const plain = await open(walkCtx);
    const course = await plain.ev(() => window.__forge.recipe());
    const brush = { x: -2000, y: 4050, z: -2000, w: 4000, h: 3000, d: 4000, thickness: 200, finish: "orange" };
    course.studio = { sky: 0x637184, fill: 115, sun: 195, azimuth: 45, elevation: 50, surface: "gray", lights: [],
      blocks: [{ ...brush, type: "room" }, { ...brush, x: 4000, y: 4000, h: 200, type: "floor" }] };
    files.set("/recipes/course.json", JSON.stringify(course));
    const coursePage = await open(walkCtx, "?recipe=/recipes/course.json");
    const walk = async (x, z, key, goal) => {
      await coursePage.ev(([x,z]) => { window.__nswpTest.teleport(x,z); window.__nswpTest.face(0,0); }, [x,z]);
      await coursePage.frames(4);
      const where = () => coursePage.ev(() => window.__nswpTest.where()[1]);
      await coursePage.page.keyboard.down(key);
      const reached = await coursePage.until(async () => goal(await where()), 2500);
      await coursePage.page.keyboard.up(key);
      return { reached, z: await where() };
    };
    const inside = await walk(0, 3, "KeyW", z => z < 1);
    const outside = await walk(0, 1, "KeyS", z => z > 2.6);
    check("walk: enter and leave through the split wall", (await coursePage.forge()).blocks === 2 && inside.reached && outside.reached, { inside, outside, state: await coursePage.forge() });
    const top = await walk(6, 3, "KeyW", z => z < 1);
    const height = () => coursePage.ev(() => window.__forge.offset());
    const onSlab = await coursePage.until(async () => Math.abs(await height() - 4.2) < 0.005, 2000);
    const beyond = await walk(6, 1, "KeyW", z => z < -2.4);
    check("walk: step onto a floor, off the far edge and settle after stopping", top.reached && onSlab && beyond.reached &&
      await coursePage.until(async () => Math.abs(await height() - 4) < 0.005, 2000) && !coursePage.errors.length, { top, onSlab, beyond, height: await height(), errors: coursePage.errors });
    await walkCtx.close();
  }
  }
  if (!only || only==="desk") {
  // ---- A desk.
  const deskCtx = await context();
  const d = await open(deskCtx, "?seed=7");
  {
    const { page, errors, ev, forge, frames, settled, press, shot } = d;
    const f0 = await forge();
    check("desk: a complete saved revision is ready before drawing", f0?.revision === 1 && f0.ready && f0.saved, f0);
    check(
      "desk: the Forge is made from seed 7, its root shown",
      !!f0 && /^[0-9a-f]{64}$/.test(f0.root) && f0.strokes === 0 && f0.chunks > 0,
      f0,
    );
    const signs0 = await ev(() => window.__forge.signs());
    check(
      "desk: its two signs (what it is for, its hash) hang 1.7 m above the ground under them, in air",
      signs0?.length === 2 && signs0.every((s) => s.air && Math.abs(s.lift - 1.7) < 0.01),
      signs0,
    );
    /** After each stroke: the eye, and 0.3 m from it each way, in air. */
    const eyes = [];
    const eye = async (when) => eyes.push([when, await ev(() => window.__forge.eyeClear())]);
    await ev(() => window.__nswpTest.face(0, -15));
    await frames(8);
    await shot("desk-0");
    const where0 = await ev(() => window.__nswpTest.where());
    // Ground added under the welcome sign, by a real drag where its foot is on the screen: the sign rises with it.
    const rowIcons = await ev(() =>
      Object.fromEntries(
        window.__nswpTest.controls
          .view()
          .sections.flatMap((x) => x.items)
          .filter((i) => i.id === "forge-add" || i.id === "forge-dig")
          .map((i) => [i.id, i.icon]),
      ),
    );
    check(
      "desk: Add ground and Dig wear the kit's raise and dig icons",
      rowIcons["forge-add"] === "raise" && rowIcons["forge-dig"] === "dig",
      rowIcons,
    );
    check("desk: Add ground pressed on its toolbar", await press(/Add ground/), null);
    const addMode = await d.until(async () => (await forge())?.mode === "add", 5000);
    check("desk: in add mode", !!addMode, await forge());
    const foot = await ev(() => {
      const s = window.__forge.signs().find((s) => s.x < 0);
      let top = window.__nswpTest.console.group;
      while (top.parent) top = top.parent;
      let cam = null;
      top.traverse((o) => {
        if (!cam && o.isPerspectiveCamera && o.parent && o.parent !== top) cam = o;
      });
      cam.updateMatrixWorld(true);
      const p = new cam.position.constructor(...s.ground).project(cam);
      return { x: ((p.x + 1) / 2) * innerWidth, y: ((1 - p.y) / 2) * innerHeight, ahead: p.z < 1, before: s };
    });
    await drag(page, [foot.x, foot.y], [foot.x + 2, foot.y - 1], 2);
    const fs = await settled(1);
    await eye("the add under the sign");
    const lifted = (await ev(() => window.__forge.signs())).find((s) => s.x < 0);
    check(
      "desk: ground added under the welcome sign lifts it: still in air, 1.7 m above the new ground",
      !!fs && foot.ahead && lifted.air && Math.abs(lifted.lift - 1.7) < 0.01 && lifted.top > foot.before.top + 0.2,
      { foot, lifted },
    );
    await page.keyboard.press("Control+KeyZ");
    await settled(0);
    const down = (await ev(() => window.__forge.signs())).find((s) => s.x < 0);
    check(
      "desk: undone, the sign comes down with the ground",
      down.air && Math.abs(down.lift - 1.7) < 0.01 && Math.abs(down.top - foot.before.top) < 0.01,
      { down, before: foot.before },
    );
    // A press at the sky with a brush chosen: no stroke, no walk, and never nothing: told why, in a few words.
    await ev(() => window.__nswpTest.face(0, 35));
    await frames(6);
    const r0 = (await forge()).refused.n;
    const w0 = await ev(() => window.__nswpTest.where());
    await page.mouse.click(550, 300);
    const told = await d.until(async () => {
      const f = await forge();
      return f.refused.n > r0 ? f : null;
    }, 5000);
    const w1 = await ev(() => window.__nswpTest.where());
    check(
      "desk: a press at the sky makes no stroke and no walk, and says why",
      !!told && told.strokes === 0 && /Point at the ground/.test(told.refused.why) && Math.hypot(w1[0] - w0[0], w1[1] - w0[1]) < 0.05,
      { told: told?.refused, strokes: told?.strokes, w0, w1 },
    );
    await ev(() => window.__nswpTest.face(0, -15));
    await frames(6);
    // A hill: a sweep across the hills ahead.
    await drag(page, [430, 410], [670, 400]);
    const f1 = await settled(1);
    check("desk: default surface pass records its falloff", await ev(()=>window.__forge.recipe().edits.at(-1)?.profile?.curve==="round"), f1);
    const where1 = await ev(() => window.__nswpTest.where());
    check("desk: a drag adds one stroke, a new root", !!f1 && f1.root !== f0.root, f1);
    check("desk: sculpting is not a walk: they stand where they stood", Math.hypot(where1[0] - where0[0], where1[1] - where0[1]) < 0.05, {
      where0,
      where1,
    });
    await eye("the hill");
    await frames(8);
    await shot("desk-hill");
    // A cave: dig into the same ground.
    check("desk: Dig pressed on its toolbar", await press(/^Dig/), null);
    await d.until(async () => (await forge())?.mode === "dig", 5000);
    check("desk: Dig selects Volume for caves", (await forge()).brushCurve === "Volume", await forge());
    // The wheel over the view.
    await page.mouse.move(550, 380);
    for (let i = 0; i < 6; i++) await page.mouse.wheel(0, -100);
    await drag(page, [520, 405], [580, 402], 8);
    const f2 = await settled(2);
    check("desk: a dig is a second stroke, another root", !!f2 && f2.root !== f1.root && f2.radiusM > f1.radiusM, { f1: f1?.radiusM, f2 });
    check("desk: a hill and a cave made a few metres ahead bury nobody", f0?.respawns === 0 && f1?.respawns === 0 && f2?.respawns === 0, {
      f0: f0?.respawns,
      f1: f1?.respawns,
      f2: f2?.respawns,
      lastRespawn: f2?.lastRespawn,
      recipe: await ev(() => window.__forge.recipe()),
    });
    await eye("the cave");
    await frames(8);
    await shot("desk-cave");
    check(
      "desk: edits reuse cached hill samples and report applied geometry",
      f2?.meshing?.hillHits > 0 && f2.meshing.bytes > 0 && f2.meshing.triangles > 0,
      f2?.meshing,
    );
    // Undo and redo, by the keys.
    await page.keyboard.press("Control+KeyZ");
    const u = await settled(1);
    check("desk: Ctrl+Z undoes the cave: the hill's root again", !!u && u.root === f1.root && u.redoable === 1, u);
    await page.keyboard.press("Control+KeyY");
    const r = await settled(2);
    check("desk: Ctrl+Y redoes it: the cave's root again", !!r && r.root === f2.root && r.redoable === 0, r);
    check("desk: edits leave the studio door-free", await ev(() => !window.__nswpTest.doors().length && window.__nswpTest.state.mainDoor === null), null);
    // Kept on this device under its hash.
    const kept = await ev((root) => ({ text: localStorage.getItem(`forge:${root}`), last: localStorage.getItem("forge:last") }), f2.root);
    check("desk: the recipe kept on this device under its hash", !!kept.text && kept.last === f2.root, { last: kept.last, has: !!kept.text });
    files.set(`/recipes/${f2.root}.json`, kept.text ?? "");
    // Walking: the terrain followed, eased, while they move (the brush put away: Dig again, as the cave left it on).
    await press(/^Dig/);
    await d.until(async () => (await forge())?.mode === "off", 5000);
    const off0 = await ev(() => window.__forge.offset());
    await ev(() => window.__nswpTest.teleport(-6, -6));
    await page.keyboard.down("KeyW");
    await page.waitForTimeout(1500);
    await page.keyboard.up("KeyW");
    await frames(30);
    const walked = await ev(() => ({ off: window.__forge.offset(), where: window.__nswpTest.where() }));
    check("desk: walking elsewhere, the ground under them is followed", walked.off !== off0, { off0, walked });
    // Buried: the biggest volume add over their own head brings them up out of it.
    await press(/Add ground/);
    await d.until(async () => (await forge())?.mode === "add", 5000);
    await page.mouse.move(550, 380);
    for (let i = 0; i < 12; i++) await page.mouse.wheel(0, -100);
    await ev(() => window.__nswpTest.face(0, -70));
    await frames(8);
    const before = (await forge()).respawns;
    const offBefore = await ev(() => window.__forge.offset());
    const panel = page.getByLabel("Forge inspector");
    for (const shape of ["Round","Ridge","Linear","Level"])
      await panel.getByRole("button", {name:"Curve · "+shape,exact:true}).click({timeout:4000});
    await panel.getByRole("button",{name:"Curve · Volume",exact:true}).waitFor();
    check("desk: Raise selects Volume for the burial test", (await forge()).brushCurve === "Volume", await forge());
    await drag(page, [550, 420], [552, 418], 2);
    const b = await settled(3);
    await d.until(async () => !(await forge())?.settling, 5000);
    await eye("the add over their head");
    check("desk: an add over their own head brings them up out of the rock", !!b && b.respawns > before && b.groundOffset > offBefore, {
      before,
      offBefore,
      b,
      now: b ? null : await forge(),
      under: await ev(() => {
        const e = document.elementFromPoint(550, 420);
        return e ? `${e.tagName}${e.id ? `#${e.id}` : ""}` : null;
      }),
    });
    // Undone, the mound goes from under them: standing still, they are settled onto the ground beneath, once, eased.
    await d.until(async () => !(await forge())?.settling, 5000);
    const s0 = (await forge()).settles;
    const top = await ev(() => window.__forge.offset());
    await page.keyboard.press("Control+KeyZ");
    await settled(2);
    await d.until(async () => !(await forge())?.settling, 5000);
    const s1 = await forge();
    await eye("the undo of it");
    const here = await ev(() => ({ off: window.__forge.offset(), ground: window.__forge.groundHere() }));
    check(
      "desk: an undo under a visitor standing still settles them onto the ground beneath, once",
      s1.settles === s0 + 1 && here.ground !== null && Math.abs(here.off - here.ground) < 0.03 && here.off < top - 0.5,
      { s0, s1: s1.settles, top, here },
    );
    // Eased over 0.3 s of the page's own frame time, and 0.3 s more for each metre down, 1.8 s at most (forge.ts SETTLE_S, DOWN_S).
    const ls = s1.lastSettle;
    const meant = ls && Math.min(1800, 300 - 300 * ls.m);
    check("desk: the settle is eased, longer the farther down, not a jump", !!ls && ls.m < 0 && ls.ms >= meant - 10 && ls.ms < meant + 1200, { ...ls, meant });
    check(
      "desk: after every stroke and undo, air round the eye (0.3 m each way)",
      eyes.length === 5 && eyes.every(([, ok]) => ok === true),
      eyes,
    );
    check("desk: no page errors", errors.length === 0, errors);
    timing = { ...(await forge()).ms, meshing: (await forge()).meshing };
  }

  // ---- The same page again, from its hash (this device).
  const root2 = (await d.forge()).root;
  files.set(`/recipes/${root2}.json`, (await d.ev((root) => localStorage.getItem(`forge:${root}`), root2)) ?? "");
  {
    const again = await open(deskCtx, `?root=${root2}`);
    const f = await again.forge();
    const from = await again.ev(() => window.__nswpTest.state["forge-open"]);
    check("again: ?root= opens what is kept under it: the same root", !!f && f.root === root2 && from?.from === "root", {
      f: f?.root,
      from,
      root2,
    });
    check("again: no page errors", again.errors.length === 0, again.errors);
    await again.page.close();
  }
  const digest1 = await d.ev(() => window.__forge.terrainDigest());
  {
    const action = (name, typed) => d.ev(([name, typed]) => window.__nswpTest.controls.run(name, typed), [name, typed]);
    const menu = () =>
      d.ev(() =>
        window.__nswpTest.controls
          .view()
          .sections.find((s) => s.id === "my-worlds")
          ?.items.map((a) => a.id),
      );
    check(
      "desktop: Forge menu offers My Worlds",
      await d.ev(() => window.__nswpTest.controls.view().world?.tabs.includes("my-worlds")),
      await menu(),
    );
    await action("fg-as", "Test landscape");
    check("desktop: Save As lists a tile", await d.until(async () => (await menu())?.includes("fg-tile-0"), 2000), await menu());
    await d.ev(() => {
      window.__nswpTest.controls.menuOf = "world";
      window.__nswpTest.hud.setOpen(true, "my-worlds");
    });
    await d.frames(3);
    await d.shot("library");
    await d.ev(() => window.__nswpTest.hud.setOpen(false));
    await flatFromSeed(d,123);
    const fresh = await d.settled(0);
    check("desktop: New landscape made in place", fresh && fresh.root !== root2, fresh);
    await action("fg-tile-0");
    await action("fg-skybox");
    const backdrop = await d.until(async () => { const s = await d.forge(); return s.skyTriangles > 0 && s; }, 10000);
    check("skybox: snapshot adds scenery without replacing the level", backdrop && backdrop.skyTriangles <= 32000 && backdrop.strokes === 0 && backdrop.skyScale === 8, backdrop);
    await action("fg-sky-scale","3");
    check("skybox: scale without remeshing", await d.until(async () => { const s=await d.forge(); return s.skyScale===10 && s.skyTriangles===backdrop.skyTriangles; }), await d.forge());
    await action("forge-undo");
    await d.until(async ()=>(await d.forge()).skyScale===8);
    await action("forge-undo");
    check("skybox: undo exactly restores the foreground", await d.until(async () => (await d.forge()).root === fresh.root), await d.forge());
    await action("fg-tile-0");
    await action("fg-open");
    const restored = await d.settled(2);
    check("desktop: restored saved root and discarded newer redo state", restored?.root === root2 && restored.redoable === 0, restored);
    await action("forge-view");
    await d.until(async () => (await d.forge()).overview, 3000);
    await d.shot("overview");
    await d.page.mouse.move(550, 350);
    await d.page.mouse.wheel(0, -220);
    await d.frames(3);
    await action("forge-walk");
    await d.page.mouse.click(550, 350);
    check(
      "desktop: selected ground returns to 1:1",
      await d.until(async () => {
        const f = await d.forge();
        return !f.overview && f.scale === 1 && f.root === root2;
      }, 3000),
      await d.forge(),
    );
    check("desktop: no library errors", !d.errors.length, d.errors);
  }
  if (!only) await dockTrial();
  // Corruption must not silently replace an existing save with the default hills.
  await d.ev((root) => localStorage.setItem(`forge:${root}`, JSON.stringify({ seed: 42 })), root2);
  const recovery = await open(deskCtx,"?resume=1");
  const recovered = await recovery.ev(() => ({
    from: window.__nswpTest.state["forge-open"].from,
    saved: window.__nswpTest.state.forge.saved,
    last: localStorage.getItem("forge:last"),
  }));
  check(
    "damaged last entry opens an unsaved recovery view without overwriting history",
    recovered.from === "recovery" && !recovered.saved && recovered.last === root2 && !recovery.errors.length,
    recovered,
  );
  await deskCtx.close();

  // ---- A clean context, given the recipe as a file: the same root, the same terrain.
  {
    const ctx = await context();
    const c = await open(ctx, `?recipe=/recipes/${root2}.json`);
    const f = await c.forge();
    const from = await c.ev(() => window.__nswpTest.state["forge-open"]);
    const digest2 = await c.ev(() => window.__forge.terrainDigest());
    const nothingKept = await c.ev(() => localStorage.length);
    check("clean: a clean context given the recipe file: the same root", !!f && f.root === root2 && from?.from === "recipe", {
      f: f?.root,
      from,
      root2,
      nothingKept,
    });
    check("clean: the same terrain, sample for sample (every chunk's field digest)", !!digest1 && digest1 === digest2, { digest1, digest2 });
    await c.shot("clean-reopened");
    check("clean: no page errors", c.errors.length === 0, c.errors);
    await ctx.close();
  }

  }
  if (!only || only==="touch") {
    const ctx = await context(false, true);
    const m = await open(ctx, "?seed=11");
    const dock = m.page.getByLabel("Forge workspace");
    const tap = async name => dock.getByRole("button", {name, exact:true}).tap({ timeout: 3500 });
    await dismissWelcome(m,true);
    check("mobile: editor after notice", await dock.getByText("Explore", {exact:true}).isVisible() && !(await m.forge()).exploring, await m.forge());
    await tap("Explore");
    await m.frames(4);
    check("mobile: explore hides drawing tools", await dock.getByText("Edit", {exact:true}).isVisible() && !await dock.getByText("Room").isVisible(), await m.forge());
    await tap("Edit");
    check("mobile: editor ready without an active brush", await dock.getByText("Explore", {exact:true}).isVisible() && (await m.forge()).mode === "off", await m.forge());
    await tap("Worlds");
    await m.frames(4);
    await m.page.waitForTimeout(500);
    await m.shot("mobile-library");
    const worlds = m.page.getByLabel("Forge worlds");
    await worlds.getByRole("button", { name: /Save locally/ }).tap();
    const saved = await worlds.isVisible();
    await worlds.getByRole("button", { name: "Close" }).tap();
    check("mobile: save from menu", saved && (await m.until(() => m.ev(() => !!localStorage.getItem("forge:library")), 2500)), m.errors);
    await m.ev(() => {
      const t = window.__nswpTest;
      t.hud.setOpen(false);
      t.controls.run("forge-view");
    });
    await m.until(async () => (await m.forge()).overview, 3000);
    const before = await m.forge();
    const touch = await ctx.newCDPSession(m.page);
    const move = (type, x) =>
      touch.send("Input.dispatchTouchEvent", {
        type,
        touchPoints: x
          ? [
              { id: 0, x: 195 - x, y: 380 },
              { id: 1, x: 195 + x, y: 380 },
            ]
          : [],
      });
    await move("touchStart", 40);
    await move("touchMove", 80);
    await move("touchEnd", 0);
    await m.frames(4);
    const after = await m.forge();
    check(
      "mobile: pinch scales without edits",
      before.overview && after.scale > before.scale * 1.7 && after.root === before.root && !m.errors.length,
      { before, after, errors: m.errors },
    );
    await tap("Entities");
    await m.frames(3);
    await takeEntrance(m.page,true);
    await m.frames(3);
    // On phones the properties sheet covers the canvas until Done. "Place start" puts it away by itself.
    const done=m.page.getByLabel("Forge inspector").getByRole("button",{name:"Close",exact:true});
    if(await done.isVisible())await done.tap({timeout:3500});
    await m.frames(3);
    await m.page.touchscreen.tap(197,402);
    await m.frames(5);
    await m.shot("mobile-entrance");
    // A finger turns it by its ring, which stops at every 15 degrees.
    await tap("Rotate");
    await m.frames(6);
    const [from,to]=await m.ev(()=>{
      let top=window.__nswpTest.console.group,cam;
      while(top.parent)top=top.parent;
      top.traverse(o=>{if(!cam&&o.isPerspectiveCamera&&o.parent&&o.parent!==top&&!o.parent.isCubeCamera)cam=o;});
      const grips=top.getObjectByName("forge-transform"),a=grips.geometry.attributes,v=new cam.position.constructor(),dir=v.clone();
      for(let i=0;i<a.position.count;i++)if(a.color.getZ(i)>.9&&a.color.getX(i)>.4&&a.color.getY(i)<.5){dir.fromBufferAttribute(a.position,i);break;}
      const normal=grips.worldToLocal(cam.getWorldPosition(v)).normalize();
      dir.addScaledVector(normal,-normal.dot(dir)).normalize();
      return [0,.55].map(angle=>{
        const p=grips.localToWorld(dir.clone().applyAxisAngle(normal,angle).multiplyScalar(1.22)).project(cam);
        return [(1+p.x)*innerWidth/2,(1-p.y)*innerHeight/2];
      });
    });
    const finger=(type,at)=>touch.send("Input.dispatchTouchEvent",{type,touchPoints:at?[{id:0,x:at[0],y:at[1]}]:[]});
    await finger("touchStart",from);await m.frames(3);
    for(const k of [.3,.6,1]){await finger("touchMove",from.map((c,i)=>c+(to[i]-c)*k));await m.frames(3);}
    await finger("touchEnd");
    await m.frames(6);
    await m.shot("mobile-entrance-turned");
    const yaw=()=>m.ev(()=>window.__forge.recipe().studio?.entities?.[0]?.yaw);
    check("mobile: place and turn the entrance",(await yaw())%15===0&&(await yaw())>0,[await yaw(),from,to]);
    await tap("Restore");
    await m.frames(4);
    await tap("Close inspector");
    await m.frames(3);
    check("mobile: dismiss entity inspector",(await m.forge()).tool===null,await m.forge());
    await tap("Undo");
    await m.frames(4);
    await tap("Undo");
    await m.frames(4);
    await tap("Undo");
    await m.frames(4);
    check("mobile: undo returns to the unmodified world",(await m.forge()).root===before.root,await m.forge());
    await tap("Erode");
    await m.frames(4);
    for (const [i,x,y] of [[0,126,415],[1,164,392],[2,211,380],[3,262,400]]) {
      await touch.send("Input.dispatchTouchEvent",{type:i?"touchMove":"touchStart",touchPoints:[{id:0,x,y}]});
      await m.frames(2);
    }
    await move("touchEnd",0);
    check("mobile: touch erodes a strip of terrain",!!(await m.settled(1)) &&
      await m.ev(()=>window.__forge.recipe().edits[0].op==="erode") && !m.errors.length, m.errors);
    await tap("Undo");
    check("mobile: one undo removes the entire strip",(await m.settled(0))?.root===before.root,await m.forge());
    await tap("Path");
    await m.frames(4);
    for (const [i,x,y] of [[0,112,430],[1,154,385],[2,217,388],[3,274,448]]) {
      await touch.send("Input.dispatchTouchEvent",{type:i?"touchMove":"touchStart",touchPoints:[{id:0,x,y}]});
      await m.frames(3);
    }
    await move("touchEnd",0);
    await m.frames(6);
    const trail=await m.ev(()=>window.__forge.recipe().studio?.blocks[0]);
    check("mobile: touch draws a graded path",trail?.sketch?.width===1600 && trail.sketch.grades?.length>2 && !m.errors.length,[trail,m.errors]);
    await ctx.close();
  }
  if (!only || only==="scenes") {
  // Fresh flat scene to exercise the actual controls, not a generated model.
  {
    const ctx = await context();
    const h = await open(ctx);
    const {page,frames,forge,ev} = h;
    const dock = page.getByLabel("Forge workspace");
    const click = async name => {
      if(!await reveal(dock,name))await dock.getByRole("button",{name,exact:true}).click({timeout:4000});
      await frames(5);
    };
    const row = async name => {
      await page.getByLabel("Forge inspector").getByRole("button",{name}).first().click({timeout:4000});
      await frames(5);
    };
    const scene = () => ev(() => window.__forge.recipe().studio);
    const blank = await h.opened();
    check("build: blank studio in overview", blank.ok, blank);
    const before = await forge();
    await click("Room");
    await drag(page,[453,243],[597,360],5);
    await frames(5);
    const original = await forge();
    await click("Select");
    await page.mouse.click(520,280);
    await frames(4);
    await transform(page,dock,"scale");
    await frames(3);
    await h.shot("handles");
    await drag(page,[598,298],[639,298],5);
    await frames(5);
    check("handles: pull east wall without adding a brush", (await scene()).blocks.length === 1 &&
      (await scene()).blocks[0].w > 18000, await scene());
    await click("Undo");
    check("handles: one undo restores the exact room", (await forge()).root === original.root, await forge());
    await transform(page,dock,"move","PageUp");
    await frames(5);
    await click("Preview");
    await click("Properties");
    const sheet=page.getByLabel("Forge inspector",{exact:true});
    await roomPage(sheet,"Room");
    await row(/^(Support room|Base$)/);
    await row(/^(Reach entrance|Steps$)/);
    const raised = (await scene()).blocks[0];
    check("architecture: foundation and stair reach the ground",raised.base === 550 && raised.steps === 550,raised);
    await row(/^Close$/);
    for (let i=0;i<3;i++) await click("Undo");
    check("architecture: remove elevation, steps and support", (await forge()).root === original.root,await forge());
    await transform(page,dock,"rotate","ArrowUp");
    await frames(5);
    check("rotate: an arrow key turns the chosen room by one step", [1500,34500].includes((await scene()).blocks[0].frame?.angle),await scene());
    await click("Undo");
    await click("Preview");
    await click("Properties");
    await openPart(sheet,"Size and angle");
    await sheet.locator('input[data-id="fg-angle"]').fill("35.5",{timeout:4000});
    await sheet.locator('input[data-id="fg-angle"]').press("Enter");
    await frames(5);
    check("rotate: a typed angle is exact", (await scene()).blocks[0].frame?.angle === 3550,await scene());
    await click("Wall");
    await click("Snap");
    await drag(page,[364,398],[481,456],5);
    await frames(6);
    const line = (await scene()).blocks[1];
    check("free: stroke angle and arbitrary length saved", line?.frame?.angle > 2500 && line.frame.angle < 2800 && line.w % 250 !== 0, line);
    await h.shot("free");
    const fixed = (await forge()).root;
    await click("Select");
    await transform(page,dock,"move");
    await drag(page,[390,411],[408,428],4);
    await frames(5);
    const movedWall = (await scene()).blocks[1];
    check("free: slide a selected diagonal wall without changing length or angle", movedWall.w === line.w &&
      movedWall.frame.angle === line.frame.angle && movedWall.x !== line.x && movedWall.z !== line.z &&
      movedWall.frame.x-line.frame.x === movedWall.x-line.x, movedWall);
    await click("Undo");
    check("free: one undo restores the wall", (await forge()).root === fixed, await forge());
    const freeRoot = (await forge()).root;
    const again = await open(ctx, "?root=" + freeRoot);
    check("free: reopening keeps both angles and dimensions", (await again.forge()).root === freeRoot &&
      again.errors.length === 0, [await again.forge(),again.errors]);
    await again.page.close();
    await page.bringToFront();
    await page.keyboard.press("g");
    await frames(3);
    check("free: G restores grid snapping", await onGrid(dock));
    for (let i=0; i<3; i++) await click("Undo");
    check("free: mode changes cost no undo steps", (await forge()).root === before.root,await forge());
    await click("Kits");
    await row(/^Orchard$/);
    await row(/^Paint world/);
    await row(/^Use building settings/);
    await row(/^Close$/);
    await drag(page,[478,258],[550,330],5);
    await frames(6);
    await drag(page,[620,258],[550,330],5);
    await frames(6);
    await click("Select");
    await page.mouse.click(585,295);
    await frames(5);
    await click("Connect");
    const pair = await scene();
    check("architecture: adjacent rooms offer a single accepted passage",
      pair.joints?.length === 1 && pair.blocks.every(b=>b.profile==="timber" && b.trim && b.windows && b.roof),pair);
    const joined = await forge();
    await click("Inside");
    check("architecture: roof cutaway is local", (await forge()).root === joined.root,await forge());
    await transform(page,dock,"scale");
    await frames(3);
    await drag(page,[550,292],[567,292],4);
    await frames(5);
    const moved = await scene();
    check("architecture: shared partition moves both walls", moved.blocks[0].w > pair.blocks[0].w &&
      moved.blocks[0].x + moved.blocks[0].w === moved.blocks[1].x && moved.blocks[1].w < pair.blocks[1].w,moved);
    await click("Undo");
    check("architecture: linked edit undoes together", (await forge()).root === joined.root,await forge());
    await click("Pan");
    await click("Ground");
    await h.until(async () => !(await forge()).overview,3000);
    await ev(()=>{window.__nswpTest.teleport(-11,5);window.__nswpTest.face(-40,2);});
    await frames(10);
    await h.shot("facade");
    check("architecture: no voxel jobs or page errors", (await forge()).meshing.bytes === before.meshing.bytes && !h.errors.length,h.errors);
    await ctx.close();
  }
  {
    const ctx=await context();
    const h=await open(ctx);
    const {page,ev,forge,frames}=h;
    const dock=page.getByLabel("Forge workspace");
    const click=async name=>{
      if(!await reveal(dock,name))await dock.getByRole("button",{name,exact:true}).click({timeout:4000});
      await frames(4);
    };
    const scene=()=>ev(()=>window.__forge.recipe().studio?.blocks ?? []);
    const draw=async points=>{
      await page.mouse.move(...points[0]);
      await page.mouse.down();
      for(const q of points.slice(1)) await page.mouse.move(...q,{steps:12});
      await page.mouse.up();
      await frames(6);
    };
    const blank = await h.opened();
    check("freehand: blank studio in overview", blank.ok, blank);
    const before=await forge();
    await click("Wall");
    await click("Trace");
    await draw([[340,310],[370,260],[438,245],[486,286],[512,342],[575,370]]);
    const wall=(await scene())[0];
    check("trace: snapped curve keeps a small control set",wall?.type==="wall" && wall.sketch?.points.length===6,wall);
    await click("Floor");
    await draw([[563,207],[728,207],[728,278],[643,278],[643,341],[563,341]]);
    const floor=(await scene())[1];
    check("trace: six-corner concave floor",floor?.type==="floor" && floor.sketch?.points.length===6,floor);
    await click("Room");
    await draw([[332,375],[426,375],[426,429],[500,429],[500,511],[332,511]]);
    const room=(await scene())[2];
    check("trace: concave room with an entrance",room?.type==="room" && room.sketch?.entrance===4,room);
    if(await dock.getByRole("button",{name:"Turn door",exact:true}).count())await click("Turn door");
    else{
      // Build's panel: press a wall of the plan, then move the entrance there.
      const sheet=page.getByLabel("Forge inspector",{exact:true});
      await click("Select");
      await roomPage(sheet,"Openings");
      await sheet.locator('[data-id="fg-room-wall-plan-0"]').click({timeout:4000});
      await sheet.locator('[data-id="fg-room-wall-entrance"]').click({timeout:4000});
      await frames(5);
    }
    check("trace: move entrance to another side",(await scene())[2]?.sketch?.entrance!==room?.sketch?.entrance,await scene());
    await click("Undo");
    await click("Path");
    await click("Snap");
    await draw([[584,468],[612,428],[674,411],[719,445],[784,461]]);
    const path=(await scene())[3];
    const root=(await forge()).root;
    check("trace: free path keeps the bends and width",path?.sketch?.width===1600 && path.sketch.points.length===5,path);
    await click("Select");
    await h.shot("tracing");
    await drag(page,[584,468],[550,486],6);
    await frames(5);
    const changed=(await scene())[3];
    check("trace: reshape first path point",changed?.x<path?.x && changed.sketch.width===1600,changed);
    await click("Undo");
    check("trace: exact undo after reshaping",(await forge()).root===root,await forge());
    await click("Path");
    await click("Hints");
    await page.mouse.move(705,520);
    await page.mouse.down();
    await page.mouse.move(785,462,{steps:5});
    await frames(3);
    check("trace: alignment cue while dragging",await dock.getByText(/End · Aligned/).isVisible(),await dock.textContent());
    await page.mouse.up();
    await frames(6);
    const end=b=>b?.sketch && b.sketch.points.at(-1).map((n,i)=>n+(i?b.z:b.x));
    const tail=(await scene())[4];
    check("trace: magnet matches an existing endpoint",tail && String(end(tail))===String(end(path)),tail);
    await click("Undo");
    await click("Magnet");
    check("trace: disable suggestions without changing the scene",
      await dock.getByRole("button",{name:"No hints",exact:true}).isVisible() && (await forge()).root===root,await forge());
    const opened=await open(ctx,"?root="+root);
    check("trace: all four shapes reopen without terrain jobs during edits",
      (await opened.forge()).root===root && (await opened.forge()).blocks===4 &&
      (await forge()).meshing.bytes===before.meshing.bytes && !opened.errors.length && !h.errors.length,[h.errors,opened.errors]);
    await opened.page.close();
    await page.bringToFront();
    const run = async id => { await ev(id=>window.__nswpTest.controls.run(id),id); await frames(5); };
    await click("Select");
    await page.mouse.click(370,475);
    await frames(5);
    await click("Kits");
    const row=async name=>{await page.getByLabel("Forge inspector").getByRole("button",{name}).first().click({timeout:4000});await frames(5);};
    await row(/^Orchard$/);
    await row(/^Paint world/);
    await row(/^Restyle room/);
    await row(/^Close$/);
    const fitted=(await scene())[2];
    check("trace: selected room accepts an Orchard roof, trim and windows",fitted.profile==="timber" && fitted.roof && fitted.trim && fitted.windows,fitted);
    const styled=(await forge()).root;
    await click("Inside");
    await click("Roofs");
    check("trace: cutaway preserves the freeform building",styled===(await forge()).root,await forge());
    await click("Pan");
    await click("Plant");
    const plantPanel=page.getByLabel("Forge inspector",{exact:true});
    const library=await plantPanel.locator('[data-id="fg-plant-result-0"]').isVisible();
    // The plant library shows designs by name. The short list has a row for each kind.
    const designs={oak:"English Oak",pine:"Scots Pine","group-cover":"Blue Fescue"};
    const choosePlant=async id=>{
      const at=key=>plantPanel.locator('[data-id="fg-plant-'+key+'"]');
      if(library&&designs[id]){
        if(await at("back").isVisible()){await at("back").click({timeout:4000});await frames(4);}
        await plantPanel.locator('[data-id^="fg-plant-result-"]').filter({hasText:designs[id]}).click({timeout:4000});
      }else await at(id).click({timeout:4000});
      await frames(4);
    };
    if(library)await choosePlant("oak");
    await run("fg-natural");
    await draw([[553,294],[535,361],[548,427],[579,515]]);
    await choosePlant("pine");
    await draw([[316,336],[363,337],[410,345]]);
    await choosePlant("group-cover");
    await draw([[372,535],[434,539],[507,542]]);
    const plants=()=>ev(()=>window.__forge.recipe().studio?.plants??[]);
    const planted=await plants();
    check("plant: all three species on the desktop",library ? new Set(planted.map(p=>p.kind)).size===3 :
      ["oak","pine","grass"].every(k=>planted.some(p=>p.kind===k)),planted);
    const garden=(await forge()).root;
    await choosePlant("erase");
    await page.mouse.click(553,294);
    await frames(6);
    check("plant: erase a patch",(await plants()).length<planted.length,await plants());
    await click("Undo");
    check("plant: undo restores the planting",garden===(await forge()).root,await forge());
    await click("Pan");
    await h.shot("garden");
    await click("Ground");
    await h.until(async()=>!(await forge()).overview,3000);
    await ev(()=>{window.__nswpTest.teleport(-7,24);window.__nswpTest.face(-24,2);});
    await frames(12);
    await h.shot("cottage");
    const reopened=await open(ctx,"?root="+garden);
    check("plant: garden and fitted room reopen by hash",(await reopened.forge()).root===garden &&
        (await reopened.ev(()=>window.__forge.recipe().studio?.plants?.length))===planted.length &&
        !reopened.errors.length && !h.errors.length && (await forge()).meshing.bytes===before.meshing.bytes,[h.errors,reopened.errors]);
    const cottage=await open(ctx,"?recipe=/orchard.json");
    await cottage.page.keyboard.press("F2");
    await cottage.ev(()=>{window.__nswpTest.teleport(5.7,2);window.__nswpTest.face(29,4);});
    await cottage.frames(10);
    await cottage.shot("orchard");
    const house=await cottage.ev(()=>window.__forge.recipe().studio);
    check("sample: editable Orchard cottage",house?.blocks[0]?.steps===800 && house?.plants.length>80 && !cottage.errors.length,cottage.errors);
    await cottage.ev(()=>{window.__nswpTest.teleport(-2.05,-5);window.__nswpTest.face(0,0);});
    await cottage.frames(5);
    await cottage.page.keyboard.down("KeyW");
    // A busy machine draws a frame a second, and a frame moves a person 36 cm at the most. Who is stuck stays stuck for 20 s, too.
    const inside=await cottage.until(async()=>await cottage.ev(()=>window.__nswpTest.where()[1]<-8.2),20000);
    await cottage.page.keyboard.up("KeyW");
    check("sample: walk up stairs through traced door",!!inside,await cottage.forge());
    await cottage.page.keyboard.down("KeyS");
    const left=await cottage.until(async()=>await cottage.ev(()=>window.__nswpTest.where()[1]>-5.4),20000);
    await cottage.page.keyboard.up("KeyS");
    check("sample: walk back down to path",!!left,await cottage.forge());
    await ctx.close();
  }
  {
    const ctx = await context();
    const h = await open(ctx);
    const {page,ev,forge,frames}=h;
    const dock=page.getByLabel("Forge workspace");
    const click=async name=>{
      if(!await reveal(dock,name))await dock.getByRole("button",{name,exact:true}).click({timeout:4000});
      await frames(4);
    };
    const blank = await h.opened(), before = blank.forge;
    check("erode: blank studio in overview", blank.ok, blank);
    await click("Erode");
    await click("Runoff");
    await click("Medium");
    await drag(page,[424,315],[550,505]);
    const after=await h.settled(1);
    const edit=await ev(()=>window.__forge.recipe().edits[0]);
    check("erosion: desktop paints a deep band across grid chunks",after && edit?.op==="erode" && edit.strength===3 &&
      edit.pattern==="strata" && edit.pointsMm.length>2 && after.root!==before.root && !h.errors.length,[edit,h.errors]);
    await h.shot("weather-grid");
    await click("Undo");
    check("erosion: undo restores unweathered terrain",(await h.settled(0))?.root===before.root,await forge());
    await click("Redo");
    check("erosion: redo reproduces the saved stroke",(await h.settled(1))?.root===after?.root,await forge());
    const bytes=(await forge()).meshing.bytes;
    await click("Materials");
    const palette=page.getByLabel("Forge inspector",{exact:true});
    await palette.getByRole("button",{name:"Natural ground"}).click({timeout:4000});
    // Let the material change finish rebuilding the inspector before expanding
    // its disclosure. The browser delivers the toggle event asynchronously.
    check("erosion: natural surface selected", await h.until(async () =>
      (await forge()).ready && await ev(() => window.__forge.recipe().studio.surface === "natural"), 4000), await forge());
    const rules = palette.locator("summary").filter({hasText:"Terrain rules"});
    await rules.click();
    await palette.locator('main[data-rules="true"] details[open]').waitFor({timeout:4000});
    for(const [name,value] of [["Rock starts","55"],["Rock layers","75"]]) {
      await palette.getByRole("slider",{name,exact:true}).evaluate((node,n)=>{
        node.value=n;
        node.dispatchEvent(new Event("input"));
        node.dispatchEvent(new Event("change"));
      },value,{timeout:4000});
      await frames(6);
    }
    const studio=await ev(()=>window.__forge.recipe().studio);
    check("erosion: change cutoff without meshing",studio?.paint?.angle===55 && studio.paint.bedding===75 && studio.surface==="natural" &&
      (await forge()).meshing.bytes===bytes && !h.errors.length,[studio,h.errors]);
    const root=(await forge()).root;
    await page.close();
    const saved=await open(ctx,"?root="+root);
    check("erosion: reload preserves paint and cut",(await saved.forge()).root===root &&
      await saved.ev(()=>window.__forge.recipe().edits[0]?.pattern==="strata") && !saved.errors.length,saved.errors);
    await saved.page.close();
    const demo=await open(ctx,"?recipe=/ravine.json");
    await demo.page.keyboard.press("F2");
    await demo.ev(()=>{window.__nswpTest.teleport(-1,4);window.__nswpTest.face(4,10);});
    await demo.frames(12);
    await demo.shot("ravine");
    check("erosion: sample renders both patterns",await demo.ev(()=>new Set(window.__forge.recipe().edits
      .filter(s=>s.op==="erode").map(s=>s.pattern)).size===2) && !demo.errors.length,demo.errors);
    await ctx.close();
  }
  }
  if (only) return;
  // ---- A made-up headset.
  await wristTrial();
  async function wristTrial() {
    const ctx = await context(true, false, true);
    await ctx.addInitScript(() => localStorage.setItem("nswp:comfort",JSON.stringify({
      move:"smooth", turn:"steps", turnStep:45, narrow:false, fade:false, moveHand:"left",
    })));
    const h = await open(ctx, "?seed=7");
    const { page, ev, forge, frames, settled, press } = h;
    // Add mode from the page's bar first: in a headset the bar is the console's.
    check("headset: Add ground pressed on its toolbar", await press(/Add ground/), null);
    await h.until(async () => (await forge())?.mode === "add", 5000);
    await page.locator("nswp-hud").getByRole("button", { name: "Menu", exact: true }).click();
    await ev(() => window.__nswpTest.hud.setOpen(true, "look"));
    const box = await page
      .locator("nswp-hud")
      .getByRole("button", { name: /Enter VR/ })
      .first()
      .boundingBox({ timeout: 15000 })
      .catch(() => null);
    if (box) await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
    const presenting = await h.until(() => ev(() => window.__nswpTest.state.xr === "presenting"), 30000);
    check("headset: in, by a real press", !!presenting, await ev(() => window.__nswpTest.state.xr));
    await ev(() => window.__xr.position.set(0, 1.6, 0));
    await frames(10);
    const m = await forge();
    const f0h = m;
    check("headset: in add mode", m?.mode === "add", m);
    await ev(() => {
      window.__xr.quaternion.set(-Math.sin(Math.PI / 12), 0, 0, Math.cos(Math.PI / 12));
      const l = window.__xr.controllers.left;
      l.position.set(-0.06, 1.3, -0.32);
      l.quaternion.set(0, 0, Math.SQRT1_2, Math.SQRT1_2);
    });
    const consoleState = () => ev(() => window.__nswpTest.console.describe());
    await h.until(async () => (await consoleState()).mount === "wrist", 2500);
    await ev(() => {
      const l = window.__xr.controllers.left;
      l.position.set(.17,1.24,-.43);
      l.quaternion.set(-.270598,-.653281,.270598,.653281);
    });
    await frames(12);
    const auto = await consoleState();
    check("Forge palette opens automatically on the wrist",auto.open && auto.section==="forge" && auto.mount==="wrist",auto);
    await frames(8);
    const missing = await ev(keys => keys.filter(key => !window.__nswpTest.console.sheet.whereIs(key)), ["Worlds","Comments","Team","HUD","Preview","Explore","Select","Path","Raise","Dig","Smooth","Erode","Water","Paint","Plant","Nature","Surfaces","Materials","Sky","Light","Entities","Signs","Volumes","Kits","Particles",...(await ev(()=>!!window.__nswpTest.console.sheet.whereIs("World ▾"))?["Walls and rooms"]:["World","Studio","Wall","Room","Floor"]),"Settings","Done"]);
    check("wrist workspace: all fixed targets visible", !missing.length, missing);
    async function ray(label,drag=0) {
      const ok = await ev(label => {
        const con = window.__nswpTest.console;
        const arch = label==="outside" ? con.workspaceSurface.localToWorld(con.group.position.clone().set(.53,.46,0)).toArray()
          : label==="gap" ? con.workspaceSurface.localToWorld(con.group.position.clone().set(-.105,-.06,0)).toArray()
          : con.sheet.whereIs(label);
        if (!arch) return false;
        let top = window.__nswpTest.console.group; while (top.parent) top = top.parent; let c = null; top.traverse((o) => { if (!c && o.isPerspectiveCamera && o.parent && o.parent !== top) c = o; });
        const rig = c.parent;
        rig.updateMatrixWorld(true);
        const eyes = c.getWorldPosition(c.position.clone());
        const p = rig.worldToLocal(eyes.clone().set(eyes.x + 0.2, eyes.y - 0.2, eyes.z - 0.1));
        const d = rig.worldToLocal(eyes.clone().set(...arch)).sub(p).normalize();
        const w = 1 - d.z;
        const n = Math.hypot(d.y, -d.x, 0, w) || 1;
        const r = window.__xr.controllers.right;
        r.position.set(p.x, p.y, p.z);
        r.quaternion.set(d.y / n, -d.x / n, 0, w / n);
        return true;
      },label);
      check("wrist ray target " + label, ok, await consoleState());
      if (!ok) return;
      await frames(6);
      if (label==="gap") {
        check("No pointer through the transparent editing area",await ev(()=>{
          let scene=window.__nswpTest.console.group;
          while(scene.parent) scene=scene.parent;
          return !scene.getObjectsByProperty("name","forge-palette-ray").some(g=>g.visible);
        }));
        return;
      }
      if(label==="Plant"||label==="outside") {
        check("Controller guide reaches wrist plane at " + label,await ev(outside=>{
          const con=window.__nswpTest.console;
          let scene=con.group; while(scene.parent) scene=scene.parent;
          return scene.getObjectsByProperty("name","forge-palette-ray").some(guide=>{
            if(!guide.visible) return false;
            const end=scene.position.clone().fromBufferAttribute(guide.geometry.attributes.position,1);
            const p=con.workspaceSurface.worldToLocal(end);
            return Math.abs(p.z)<.005 && (outside ? p.x>.5 && !con.scrolling : Math.abs(p.x)<=.5);
          });
        },label==="outside"),await consoleState());
        if(label==="outside") return;
      }
      await ev(() => window.__xr.controllers.right.updateButtonValue("trigger",1));
      await frames(3);
      if (drag) {
        await ev(distance=>{
          const con=window.__nswpTest.console;
          const r=window.__xr.controllers.right;
          const p=con.group.position.clone().setFromMatrixColumn(con.workspaceSurface.matrixWorld,0).normalize();
          r.position.set(r.position.x+distance*p.x,r.position.y+distance*p.y,r.position.z+distance*p.z);
          r.quaternion.set(0,0,0,1); // steer the pointer away, keep the physical drag
        },drag);
        await frames(6);
      }
      await ev(() => window.__xr.controllers.right.updateButtonValue("trigger",0));
      await frames(5);
    }
    for (const [current,mode] of [["Preview","Neutral lighting"],["Neutral","LOD wireframe"],["LOD","Game lighting"]]) {
      await ray(current);
      await ray(mode);
    }
    await ray("outside");
    await ray("gap");
    await ray("Plant");
    // The plant library opens first on the wrist too: a design chosen there is the brush.
    const wristLibrary = await ev(() => window.__nswpTest.controls.view().sections.find(s=>s.id==="forge").items.some(i=>i.id==="fg-plant-result-0"));
    await ray(wristLibrary ? "Silver Birch" : "Forest");
    // A design from the library joins the world as one step of its own: nothing planted, and one undo takes it out again.
    const wristRoot = (await forge()).root;
    if(wristLibrary)check("Wrist: a design joins the world without a plant",
      wristRoot!==m.root && !(await ev(()=>window.__forge.recipe().studio?.plants?.length)),wristRoot);
    const wristRows = () => ev(() => window.__nswpTest.controls.view().sections.find(s=>s.id==="forge").items.map(i=>i.id));
    const forestRows = await wristRows();
    check("Forest brush and plant scale coexist on the wrist",[...(wristLibrary?["fg-plant-back"]:["fg-plant-mix"]),"fg-size-terrain","fg-range-plant"].every(k=>forestRows.includes(k)),forestRows);
    await ray("Brush radius@0.5");
    const wristRadius = await ev(()=>{
      let scene=window.__nswpTest.console.group;
      while(scene.parent)scene=scene.parent;
      const b=scene.getObjectByName("forge-brush");
      return b?.visible && b.scale.x===b.scale.y && b.scale.y===b.scale.z ? b.scale.x : 0;
    });
    const preview = () => ev(() => {
      let scene=window.__nswpTest.console.group;
      while(scene.parent)scene=scene.parent;
      const lines=scene.getObjectsByProperty("name","nswp-controller-ray");
      const brush=scene.getObjectByName("forge-brush");
      return {scale:brush.scale.toArray(),visible:brush.visible,
        clear:lines.length===2 && lines.every(l=>!l.visible) && !scene.getObjectByName("nswp-floor-reticle").visible};
    });
    const wristText=await ev(()=>window.__nswpTest.controls.view().sections.find(s=>s.id==="forge").items.find(i=>i.id==="fg-range-plant")?.slider?.text?.());
    check("Brush draws after water but still clips against solid surfaces", await ev(()=>{
      let scene=window.__nswpTest.console.group;
      while(scene.parent) scene=scene.parent;
      const brush=scene.getObjectByName("forge-brush");
      return brush.material.depthTest && !brush.material.depthWrite && brush.renderOrder>0 &&
        ["forge-water","forge-ocean"].every(name=>scene.getObjectsByProperty("name",name).every(w=>w.renderOrder<brush.renderOrder));
    }));
    check("Editor hides both rays and the floor ring",(await preview()).clear,await preview());
    check("Wrist radius previews without painting",Math.abs(wristRadius-(wristLibrary?8.25:9))<0.4&&wristRadius===parseFloat(wristText)&&(await forge()).root===wristRoot,[wristRadius,wristText]);
    if(wristLibrary){
      await ev(()=>window.__nswpTest.controls.run("forge-undo"));
      await frames(6);
      check("Wrist: one undo takes the design out",(await forge()).root===m.root,await forge());
    }
    await ray("Materials");
    await ray("Texture");
    const textureRows = await wristRows();
    check("Wrist texture picker offers brick and planks",textureRows.includes("fg-mat-type-brick")&&textureRows.includes("fg-mat-type-planks"),textureRows);
    for (const label of await wristWay(page, "Room")) await ray(label);
    check("direct Room", (await forge()).tool==="room", await consoleState());
    await ray("Wall height@0.5");
    const metres = await ev(() => window.__nswpTest.controls.view().sections.find(s=>s.id==="forge").items.find(i=>i.id==="fg-tune-wall-height")?.slider?.text?.());
    check("controller hits wall slider midpoint", Math.abs(parseFloat(metres)-7.25)<.2,metres);
    await ray("Wall height@0.5",.032);
    const dragged = await ev(() => window.__nswpTest.controls.view().sections.find(s=>s.id==="forge").items.find(i=>i.id==="fg-tune-wall-height")?.slider?.text?.());
    check("Held slider follows physical hand travel off the row",parseFloat(dragged)>8 && (await forge()).root===m.root,dragged);
    await ev(() => window.__nswpTest.controls.run("fg-tune-wall-height","500"));
    await ray("Raise");
    check("direct Raise", (await forge()).mode==="add", await consoleState());
    // Aim at the world with Raise active and the palette still open.
    await ev(()=>window.__xr.controllers.right.quaternion.set(-.33,0,0,.944));
    await frames(5);
    const start = await ev(()=>window.__nswpTest.where());
    const initialRadius = (await forge()).radiusM;
    await ev(()=>window.__xr.controllers.left.updateAxes("thumbstick",.92,0));
    await frames(7);
    await ev(()=>window.__xr.controllers.left.updateAxes("thumbstick",0,0));
    await frames(3);
    const finish = await ev(()=>window.__nswpTest.where());
    const walking = await forge(), sphere = await preview();
    check("Strafe while editing on foot with Raise and the palette open",
      !walking.overview && Math.abs(finish[0]-start[0])>.01 && walking.radiusM===initialRadius &&
      sphere.visible && sphere.scale.every(v=>v===sphere.scale[0]) && (await consoleState()).open &&
      walking.root===m.root,{start,finish,initialRadius,after:walking.radiusM,sphere,overview:walking.overview});
    await ev(()=>{void window.__nswpTest.panels.keyboard.ask({title:"Test wrist entry"});});
    await frames(6);
    // Asked for by a scene and not a row of the menu: a sheet of its own in front of the eyes, the palette away for it.
    const typing = await ev(()=>{
      const {panels,console:con}=window.__nswpTest, on=panels.keyboard.boards()[0]?.surface;
      return {up:panels.keyboard.group.visible && !!on?.visible && !panels.keyboard.inMenu, palette:con.open && con.group.visible,
        overlay:!!on && !on.material.depthTest && !on.material.depthWrite};
    });
    check("Words a scene asks for are typed on a sheet of their own above the world",typing.up && !typing.palette && typing.overlay,typing);
    await ev(()=>window.__nswpTest.panels.keyboard.cancel());
    await frames(8);
    check("The palette is back after them",(await consoleState()).open,await consoleState());
    // A row of the palette that is typed into: the palette comes forward with its keys, its field holding what it holds now.
    // Under Materials the page last looked at is still up (Texture, above): Color is pressed for, and done a moment later.
    await ray("Materials");
    await ev(()=>window.__nswpTest.controls.run("fg-mat-channel-color"));
    await frames(6);
    const fieldRow = await ev(()=>{
      const row=window.__nswpTest.controls.view().sections.find(s=>s.id==="forge").items.find(i=>i.id==="fg-mat-color");
      return row ? {label:row.label,holds:row.holds ?? null} : null;
    });
    if(fieldRow)await ev((label)=>window.__nswpTest.console.pressLabelled(label),fieldRow.label);
    await frames(45);
    const written = await ev(()=>{
      const {panels:{keyboard:k},console:con}=window.__nswpTest;
      return {open:k.open,inMenu:k.inMenu,value:k.info().value,layer:k.info().layer,scale:con.group.scale.x,under:k.boards()[0]?.surface.name,
        keys:["f","7","#","q"].map(c=>!!k.pointOf(`kb:${c}`))};
    });
    check("A field of the palette is typed into on the palette itself, large, with what it holds now",
      !!fieldRow && written.open && written.inMenu && written.scale>.99 && !!fieldRow.holds && written.value===fieldRow.holds,{fieldRow,written});
    check("A color opens on the keys for one: its letters, its numbers and #, and no others",
      written.layer==="color" && written.keys.join()==="true,true,true,false",written);
    await h.shot("typing-in-the-palette");
    await ev(()=>window.__nswpTest.panels.keyboard.cancel());
    await frames(45);
    check("Written, the palette is on the wrist again",(await consoleState()).mount==="wrist" && (await consoleState()).scale<1,await consoleState());
    // Back from Materials to the tool that was up before it, as what follows expects.
    await ray("Raise");
    await ray("Done");
    check("Done keeps brush without editing", !(await consoleState()).open && (await forge()).root===m.root, await consoleState());
    // Reach the monitor through the actual wrist inspector. Count a completed
    // XR scene once, regardless of how many eyes the emulator is rendering.
    const monitor = () => ev(() => window.__forge.performance());
    check("monitor off by default", (await monitor()) === null, await monitor());
    await ev(() => window.__nswpTest.console.pressLabelled("Forge"));
    await frames(5);
    await ray("Settings");
    const enabled = await ev(() => window.__nswpTest.console.pressLabelled("Performance monitor"));
    const sample = enabled && await h.until(monitor, 5000);
    const meterFrame = await ev(() => window.__nswpTest.drawn());
    check("headset: scene totals and LOD in monitor", sample?.fps > 0 && sample.peakMs > 0 &&
      sample.calls > 0 && sample.triangles > 0 && sample.views === meterFrame.views &&
      sample.saved >= 0 && sample.saved <= 100 && sample.saved !== null &&
      (await forge()).root === m.root, {enabled, sample, meterFrame});
    if (enabled) {
      await h.shot("performance");
      await ev(() => window.__xr.updateVisibilityState("visible-blurred"));
      const paused = await h.until(async () => (await monitor()) === null, 3000);
      await ev(() => window.__xr.updateVisibilityState("visible"));
      check("monitor pauses on lost focus and samples again", paused && !!await h.until(monitor, 5000), await monitor());
      await ev(() => window.__nswpTest.console.pressLabelled("Forge"));
      await frames(5);
      check("editing palette keeps the monitor active", (await monitor())?.calls > 0 && (await consoleState()).open, await consoleState());
      await ray("Settings");
      await ev(() => window.__nswpTest.console.pressLabelled("Performance monitor"));
      await frames(3);
      await page.waitForTimeout(600);
      check("monitor switches off cleanly", (await monitor()) === null && !(await consoleState()).open, await monitor());
    }
    const shared = await ev(() => window.__nswpTest.controls.view().sections
      .find(s => s.id === "view")?.items.some(i => i.id === "vr-performance"));
    check("kit View has the monitor", shared, await consoleState());
    await ev(() => window.__nswpTest.controls.run("vr-performance"));
    const reading = await h.until(monitor, 5000);
    check("the monitor in View has the XR display and LOD provider", reading?.views === meterFrame.views &&
      reading.detail?.plants?.low >= 0 && reading.detail.saved === reading.saved, reading);
    await ev(() => window.__nswpTest.controls.run("vr-performance"));
    await frames(4);
    check("and stops with a second press", (await monitor()) === null, await monitor());
    // Check the large-text list as well.
    await ev(() => {
      window.__xr.controllers.right.position.set(.35,.75,-.1);
      window.__nswpTest.controls.run("fg-wrist-back");
      window.__nswpTest.controls.setTheme({scale:1.25});
    });
    await frames(4);
    for (const [name, tool] of [["Forge"], ["Build"], ["Room","room"], ["Wall","wall"], ["Floor","floor"], ["Select","select"], ["Path","path"],
      ["‹ Tools"], ["Lighting"], ["Place light","light"], ["‹ Tools"], ["Entities"], ["Place start","spawn"],
      ["‹ Tools"], ["Kits"], ["‹ Tools"], ["Terrain"], ["Dig","dig"], ["Add ground","add"], ["‹ Tools"], ["My Worlds"]]) {
      // "Place start" was called "Player spawn" while "Entities" took the entrance in hand itself.
      const pressed = await ev(n => window.__nswpTest.console.pressLabelled(n) || n === "Place start" && window.__nswpTest.console.pressLabelled("Player spawn"), name);
      await frames(3);
      if (tool) {
        const closed = await consoleState();
        const adjusts = ["room","wall","floor","path","light","dig","add"].includes(tool);
        check("wrist: " + name + " keeps its inspector while adjusting", closed.open, closed);
        if (adjusts) {
          const expected={room:"fg-tune-wall-height",wall:"fg-tune-width",floor:"fg-tune-width",path:"fg-tune-path",light:"fg-light-power-range",dig:"fg-range-sculpt",add:"fg-range-sculpt"}[tool];
          const sliders=await ev(()=>window.__nswpTest.controls.view().sections.find(s=>s.id==="forge" && s.toolRail && s.world).items.filter(i=>i.kind==="slider").map(i=>i.id));
          check("wrist exposes "+name+" adjustments",sliders.includes(expected),sliders);
          if (tool==="room" || tool==="wall") check("wrist independent "+name+" fields",
            sliders.includes("fg-tune-wall-height") && sliders.includes("fg-tune-width") && !sliders.includes("fg-tune-height"),sliders);
        }
        const reopened = closed.open || await ev(() => window.__nswpTest.console.pressLabelled("Forge"));
        await frames(3);
        check("wrist: " + name + " settings reopen", reopened && (await consoleState()).open, await consoleState());
      }
      const f = await forge(), menu = await consoleState();
      if (["Forge","Build","Room","Lighting","Place light"].includes(name)) {
        const ids = await ev(() => window.__nswpTest.controls.view().sections.find(s => s.id === "forge").items.map(r => r.id));
        const [present, absent] = {
          Forge: ["fg-tab-build", "forge-add"],
          Build: ["fg-build-room", "fg-entrance"],
          Room: ["fg-entrance", "fg-light-range"],
          Lighting: ["fg-wrist-sky", "fg-light-range"],
          "Place light": ["fg-light-range-range", "fg-sky"],
        }[name];
        check("wrist shows only relevant controls for " + name, ids.includes(present) && !ids.includes(absent), ids);
      }
      check("wrist: " + name, !!pressed && menu.mount === "wrist" && (!tool || (f.tool ?? f.mode) === tool) && f.root === m.root,
        { pressed, menu, tool: f.tool, mode: f.mode });
    }
    await ev(() => window.__xr.controllers.right.updateButtonValue("trigger", 1));
    await frames(4);
    await ev(() => window.__xr.controllers.right.updateButtonValue("trigger", 0));
    await frames(3);
    await ev(() => window.__nswpTest.controls.setTheme({scale:1}));
    check("wrist: trigger on menu cannot edit", (await forge()).root === m.root && !(await forge()).stroking, await forge());
    await ev(() => {
      window.__nswpTest.console.pressLabelled("Close");
      window.__xr.quaternion.set(0,0,0,1);
      const left = window.__xr.controllers.left;
      left.position.set(-0.3, 0.95, -0.2);
      left.quaternion.set(0,0,0,1);
    });
    await frames(8);
    const resize = async (side,button) => {
      await ev(([side,button])=>window.__xr.controllers[side].updateButtonValue(button,1),[side,button]);
      await frames(2);
      await ev(([side,button])=>window.__xr.controllers[side].updateButtonValue(button,0),[side,button]);
      await frames(2);
      return (await forge()).radiusM;
    };
    const radiusBefore=(await forge()).radiusM;
    const bigger=await resize("right","a-button"), smaller=await resize("left","x-button");
    check("headset: A and X adjust the brush without editing",bigger>radiusBefore && smaller<bigger && (await forge()).root===m.root,{bigger,smaller,radiusBefore});
    const where0 = await ev(() => window.__nswpTest.where());
    const off0 = await ev(() => window.__forge.offset());
    /** The right hand ahead and low, pointing down and ahead at the hills, swept from left to right by `s`. */
    const aim = (s) =>
      ev((s) => {
        const c = window.__xr.controllers.right;
        c.position.set(0.1, 1.2, -0.3);
        // Down 35 degrees, turned from 20 left to 20 right.
        const yaw = (-20 + 40 * s) * (Math.PI / 180),
          pitch = -35 * (Math.PI / 180);
        const cy = Math.cos(-yaw / 2),
          sy = Math.sin(-yaw / 2),
          cp = Math.cos(pitch / 2),
          sp = Math.sin(pitch / 2);
        c.quaternion.set(cy * sp, sy * cp, -sy * sp, cy * cp);
      }, s);
    await aim(0);
    await frames(6);
    await ev(() => window.__xr.controllers.right.updateButtonValue("trigger", 1));
    for (let i = 1; i <= 10; i++) {
      await aim(i / 10);
      await frames(3);
    }
    const offHeld = await ev(() => window.__forge.offset());
    await ev(() => window.__xr.controllers.right.updateButtonValue("trigger", 0));
    const f1 = await settled(1);
    await h.until(async () => !(await forge())?.settling, 5000);
    const where1 = await ev(() => window.__nswpTest.where());
    const after = await ev(() => ({ off: window.__forge.offset(), ground: window.__forge.groundHere() }));
    check("headset: one held trigger sweep is one stroke", !!f1 && f1.strokes === 1, f1);
    check(
      "headset: the trigger on the hills is the Forge's: no step to where it points",
      Math.hypot(where1[0] - where0[0], where1[1] - where0[1]) < 0.05,
      { where0, where1 },
    );
    check("headset: while the trigger is held, the ground they stand on is kept", Math.abs(offHeld - off0) < 1e-6 || (f1?.respawns ?? 0) > 0, {
      off0,
      offHeld,
    });
    check("headset: once the stroke is done, their feet are on the ground", after.ground !== null && Math.abs(after.off - after.ground) < 0.03, {
      after,
      lastSettle: (await forge())?.lastSettle,
    });
    const eyeH = await ev(() => window.__forge.eyeClear());
    check("headset: after the stroke, air round the eye", eyeH === true, eyeH);
    await h.shot("headset-stroke");
    // B on the right hand, with a brush chosen: the stroke undone.
    await ev(() => window.__xr.controllers.right.updateButtonValue("b-button", 1));
    await frames(4);
    await ev(() => window.__xr.controllers.right.updateButtonValue("b-button", 0));
    const u = await settled(0);
    check("headset: B undoes the stroke", !!u && u.redoable === 1 && u.root === f0h.root, { u, f0h: f0h?.root });
    await ev(() => window.__nswpTest.controls.run("forge-view"));
    await h.until(async () => (await forge()).overview, 3000);
    // A real trigger drag in tracked space, with spawn offset. A model
    // positioned relative to the camera rig instead of the head misses here.
    const aimTable = async (x,z,t) => {
      await ev(([x,z,t])=>{
        const c=window.__xr.controllers.right;
        c.position.set(x,1.36,z);
        c.quaternion.set(-Math.SQRT1_2,0,0,Math.SQRT1_2);
        c.updateButtonValue("trigger",t);
      },[x,z,t]);
      await frames(6);
    };
    const run = async (id,value) => { await ev(([id,v]) => window.__nswpTest.controls.run(id,v),[id,value]); await frames(6); };
    await run("fg-tab-entities");
    await run("fg-spawn");
    await aimTable(.11,-.94,1);
    await aimTable(.09,-.90,1);
    await aimTable(.09,-.90,0);
    const entry=await ev(()=>window.__forge.recipe().studio?.entities?.[0]);
    check("headset: place and move entrance with the trigger",entry?.id==="main-entrance" && entry.x>0,entry);
    await run("forge-undo");
    check("headset: one undo restores original root",(await forge()).root===f0h.root,await forge());
    await run("fg-wrist-back");
    await run("fg-tab-build");
    await run("fg-build-room");
    await aimTable(-0.11,-0.94,0);
    await aimTable(-0.11,-0.94,1);
    await aimTable(0.06,-0.80,1);
    await aimTable(0.06,-0.80,0);
    const xrRoom = () => ev(()=>window.__forge.recipe().studio?.blocks[0]);
    const drawn = await xrRoom();
    check("headset: draw on the model at the actual spawn", drawn?.type === "room",await forge());
    await run("fg-build-select");
    await aimTable(0.06,-0.87,0);
    await aimTable(0.06,-0.87,1);
    await aimTable(0.12,-0.87,1);
    await aimTable(0.12,-0.87,0);
    check("headset: trigger pulls the wall without moving the opposite edge", drawn &&
      (await xrRoom())?.w > drawn.w && (await xrRoom()).x === drawn.x,await xrRoom());
    await run("forge-undo");
    await run("forge-undo");
    check("headset: both building gestures undo cleanly", (await forge()).root === f0h.root,await forge());
    await run("fg-build-wall");
    await run("fg-trace");
    await aimTable(-0.16,-0.90,0);
    await aimTable(-0.16,-0.90,1);
    await aimTable(-0.05,-0.99,1);
    await aimTable(0.06,-0.98,1);
    await aimTable(0.15,-0.87,1);
    await aimTable(0.15,-0.87,0);
    const curved=await xrRoom();
    check("headset: trace a curved wall on the tabletop",curved?.type==="wall" && curved.sketch?.points.length>=3,curved);
    await run("forge-undo");
    check("headset: one undo for the whole curve",(await forge()).root===f0h.root,await forge());
    await run("fg-wrist-back");
    await run("fg-tab-terrain");
    await run("fg-wrist-plants");
    const choosePine=()=>ev(()=>{
      const items=window.__nswpTest.controls.view().sections.find(s=>s.id==="forge").items;
      const shelf=items.find(i=>i.id.startsWith("fg-plant-result-")&&i.label==="Scots Pine");
      window.__nswpTest.controls.run(shelf?.id??"fg-plant-pine");
      return !!shelf;
    });
    const pineShelf=await choosePine();
    await frames(5);
    await aimTable(-.08,-.91,0);
    await aimTable(-.08,-.91,1);
    await aimTable(-.08,-.91,0);
    check("headset: a pine planted with the trigger",pineShelf ? await ev(()=>{const all=window.__forge.recipe().studio?.plants;return !!all?.length&&all.every(p=>p.kind===all[0].kind);}) :
      await ev(()=>window.__forge.recipe().studio?.plants?.[0].kind)==="pine",await forge());
    await run("fg-plant-pick");
    await aimTable(-.08,-.91,1);
    await aimTable(-.08,-.91,0);
    if(pineShelf){
      const said=await ev(()=>window.__nswpTest.controls.view().sections.find(s=>s.id==="forge").items.find(i=>i.id==="forge-delete")?.label);
      check("headset: Delete names the pine",said==="Delete Scots Pine",said);
      await run("fg-plant-shape-one");
      await run("fg-plant-tg-height","75"); // counted from the lowest, 30
    }else await run("fg-plant-shape-roots","105");
    const pinned=await ev(()=>window.__forge.recipe().studio?.plants?.[0]);
    check("headset: customize one pine from the wrist",(pineShelf?pinned?.form?.height:pinned?.form?.roots)===105,pinned);
    await run("forge-undo");
    await run("forge-undo");
    await run("forge-undo");
    if(pineShelf)await run("fg-plant-back");
    await choosePine();
    await frames(5);
    const clean = await forge();
    await run("fg-wrist-back");
    await run("fg-wrist-back");
    await run("fg-tab-nature");
    await run("fg-wind");
    await run("fg-wind-power","15");
    check("headset: set wind strength from the wrist", await ev(()=>window.__forge.wind().strength)===15,await forge());
    await run("forge-undo");
    check("headset: undo clears the wind setting",(await forge()).root===clean.root,await forge());
    await run("fg-wind");
    for (const kind of ["river", "forest", "sand", "road"]) {
      await run("fg-wrist-" + ({ river: "water", forest: "forest", sand: "paint", road: "paint" })[kind]);
      await run("fg-land-" + kind);
      if(kind==="road"){
        await run("fg-road-gravel");
        await run("fg-road-width","42");
        await run("fg-road-walk","12");
      }
      await aimTable(-.08,-.91,0);
      await aimTable(-.08,-.91,1);
      await aimTable(.06,-.91,1);
      await aimTable(.06,-.91,0);
      const mark=await ev(()=>window.__forge.recipe().studio?.marks?.at(-1));
      if(kind==="road")check("headset: road section has the chosen surface, width and sidewalks",mark?.road?.surface==="gravel"&&mark.radius===2350&&mark.road.walk===1200,mark);
      check("headset: draw " + kind + " across the tabletop",mark?.kind===kind && mark.points.length>1,mark);
      await run("forge-undo");
      check("headset: one undo restores terrain after "+kind, (await forge()).root===clean.root,await forge());
      await run("fg-wrist-back");
    }
    await run("fg-wrist-back");
    await run("fg-tab-terrain");
    await run("fg-smooth");
    await aimTable(-.06,-.91,0);
    await aimTable(-.06,-.91,1);
    await aimTable(.04,-.91,1);
    await aimTable(.04,-.91,0);
    check("headset: smooth with a trigger sweep", !!(await settled(clean.strokes+1)) &&
      await ev(()=>window.__forge.recipe().edits.at(-1)?.op==="smooth"),await forge());
    await run("forge-undo");
    check("headset: undo smoothing",(await settled(clean.strokes))?.root===clean.root,await forge());
    await run("fg-erode");
    await aimTable(-.08,-.91,0);
    await aimTable(-.08,-.91,1);
    await aimTable(.06,-.91,1);
    await aimTable(.06,-.91,0);
    const eroded = await settled(clean.strokes+1);
    check("headset: sweep runoff with the trigger", eroded &&
      await ev(()=>window.__forge.recipe().edits.at(-1)?.pattern==="runoff"),await forge());
    await run("forge-undo");
    check("headset: terrain and exposure undo together",(await settled(clean.strokes))?.root===clean.root,await forge());
    await run("fg-erode");
    const before = await forge();
    const spread = (span, grip) =>
      ev(
        ([span, grip]) => {
          for (const side of ["left", "right"]) {
            const c = window.__xr.controllers[side];
            c.position.set(side === "left" ? -span : span, 1.1, -0.45);
            c.updateButtonValue("squeeze", grip);
          }
        },
        [span, grip],
      );
    await spread(0.16, 1);
    await frames(6);
    await spread(0.32, 1);
    await frames(6);
    await spread(0.32, 0);
    await frames(6);
    const scaled = await forge();
    check(
      "headset: two grips enlarge the same meshes without an edit",
      before.overview && scaled.scale > before.scale * 1.7 && scaled.root === before.root && scaled.meshing.bytes === before.meshing.bytes,
      { before, scaled },
    );
    await run("fg-wrist-back");
    await ev(() => window.__nswpTest.controls.run("forge-view"));
    check("headset: back to ground", await h.until(async () => !(await forge()).overview, 3000), await forge());
    await run("fg-tab-lighting");
    await run("fg-wrist-sky");
    await ev(()=>window.__nswpTest.controls.run("fg-sky","#102030"));
    const edited = await h.until(async () => {
      const scene = await forge();
      return scene.ready && scene.root !== f0h.root ? scene : null;
    }, 3000);
    check("headset: scene lighting changes are part of the save", !!edited, await forge());
    const status = (tab) => tab.ev(() => window.__nswpTest.controls.view().sections.find((s) => s.id === "my-worlds")?.note);
    await ev(() => window.__nswpTest.controls.run("fg-as", "Private workshop"));
    const confirmed = await h.until(async () => (await status(h))?.includes("Saved to your account"), 12000);
    check(
      "headset: My Worlds confirms after encrypted relay readback",
      confirmed && events.size === 3 && !JSON.stringify([...events.values()]).includes("Private workshop"),
      [await status(h), events.size],
    );
    await ev(() => window.__nswpTest.controls.run("fg-size-check"));
    check("My Worlds: estimate locally without publishing", await h.until(async () => (await status(h))?.includes("Public post ≈"), 3000) && events.size === 3, await status(h));
    await ev(() => window.__nswpTest.controls.run("fg-share"));
    check("My Worlds: public review includes size and still needs confirmation", await h.until(() =>
      ev(() => window.__nswpTest.controls.view().sections.some(s => s.items.some(i => i.id === "fg-post-size" && i.label.includes("Relay limits")))), 3000) && events.size === 3, await status(h));
    await ev(() => window.__nswpTest.controls.run("fg-back"));
    const laptop = await context(false, false, true);
    const tab = await open(laptop, "?seed=32");
    await dismissWelcome(tab);
    const tile = await tab.until(
      () =>
        tab.ev(() =>
          window.__nswpTest.controls
            .view()
            .sections.some((s) => s.items.some((r) => r.id === "fg-tile-0" && r.label.includes("Private workshop"))),
        ),
      5000,
    );
    check(
      "second browser: sees headset save with no local library",
      tile && (await tab.ev(() => !Object.keys(localStorage).some((k) => k.endsWith(":library")))),
      [await status(tab), tile ? "listed" : "not listed within 5 s", await tab.ev(() => Object.keys(localStorage).filter((k) => k.endsWith(":library")))],
    );
    await tab.ev(() => window.__nswpTest.controls.run("fg-tile-0"));
    await tab.ev(() => window.__nswpTest.controls.run("fg-open"));
    check(
      "second browser: opens headset world by verified hash",
      (await tab.until(async () => (await tab.forge()).root === edited?.root, 6000)) && !tab.errors.length,
      [await status(tab), tab.errors],
    );
    await laptop.close();
    check("headset: no page errors", h.errors.length === 0, h.errors);
    timing = { desk: timing, headset: { ...(await forge())?.ms, meshing: (await forge())?.meshing } };
    await ctx.close();
  }
}

// The kit asks for its own two (a visitor's signer in a frame, the room's ICE service): refused here like any other.
const KIT_ASKS = new Set(["https://bitlogin.network", "https://bitblocks-ice.bitunlock.workers.dev"]);
check(
  "sealed: nothing reached anywhere; asked of nowhere but the kit's own two",
  [...asked].every((o) => KIT_ASKS.has(o)),
  [...asked],
);
console.log(JSON.stringify({ results, timing, shots, asked: [...asked] }, null, 2));
if (fail.length) {
  console.error(`forge: ${fail.length} failed:\n  ${fail.join("\n  ")}`);
  process.exit(1);
}
console.log(`forge: all ${Object.keys(results).length} checks passed`);
