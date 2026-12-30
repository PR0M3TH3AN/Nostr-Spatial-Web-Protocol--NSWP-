// node --import tsx sites/forge/build.mjs --face-cuts --far
// node trials/forge-far.mjs .shots/forge-cuts .shots/far desk|headset
import { mkdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { extname, resolve, sep, join } from "node:path";
import { farBudget, slowest } from "./forge-far-budget.mjs";
import { chromium } from "playwright-core";
import { ROOT, SEALED, GRAPHICS, fulfill, siteRules } from "./lib.mjs";

const [dir, out, mode] = process.argv.slice(2);
if (!dir || !out || !["desk", "headset"].includes(mode)) throw Error("Give <dist> <out> desk|headset.");
const dist = resolve(dir),
  world = "https://forge.bitblocks.network",
  headers = siteRules(dist);
const folder = resolve(out, mode);
mkdirSync(folder, { recursive: true });
const timeout = setTimeout(() => {
  console.error("Far pictures trial exceeded 190 seconds.");
  process.exit(2);
}, 190000);
const browser = await chromium.launch({
  channel: "chrome",
  headless: true,
  args: [...SEALED(), ...GRAPHICS, "--mute-audio"],
});
const types = {
  ".html": "text/html",
  ".bin": "application/octet-stream",
  ".js": "text/javascript",
  ".css": "text/css",
  ".json": "application/json",
  ".wasm": "application/wasm",
  ".png": "image/png",
  ".webp": "image/webp",
  ".svg": "image/svg+xml",
  ".ogg": "audio/ogg",
};
const errors = [],
  report = { mode, emulated: mode === "headset", samples: [], errors };
try {
  const ctx = await browser.newContext({ viewport: { width: 1600, height: 900 }, serviceWorkers: "block" });
  await ctx.routeWebSocket(/^wss?:\/\//, (ws) => ws.close());
  await ctx.route("**/*", (route) => {
    const url = new URL(route.request().url());
    if (["data:", "blob:"].includes(url.protocol)) return route.continue();
    if (url.origin !== world) return route.abort();
    const file = resolve(dist, "." + (url.pathname === "/" ? "/index.html" : url.pathname));
    if (!file.startsWith(dist + sep) || !statSync(file, { throwIfNoEntry: false })?.isFile())
      return fulfill(route, { status: 404 });
    return fulfill(route, {
      path: file,
      headers: headers(url.pathname),
      contentType: types[extname(file)] ?? "application/octet-stream",
    });
  });
  if (report.emulated) {
    const iwer = readFileSync(join(ROOT, "node_modules/iwer/build/iwer.min.js"), "utf8");
    await ctx.addInitScript(
      iwer +
        "; window.__xr=new IWER.XRDevice(IWER.metaQuest3,{stereoEnabled:true}); window.__xr.installRuntime({forceInstall:true});",
    );
  }
  const page = await ctx.newPage();
  page.on("pageerror", (e) => errors.push(e.message.slice(0, 240)));
  page.on("console", (msg) => {
    if (msg.type() === "error") errors.push(msg.text().slice(0, 360));
  });
  page.setDefaultTimeout(24000);
  await page.goto(world + "/?far=1", { waitUntil: "domcontentloaded" });
  await page.waitForFunction(() => Boolean(window.farTrial));
  Object.assign(
    report,
    await page.evaluate(() => ({
      bytes: window.farTrial.bytes,
      timing: window.farTrial.timing,
    })),
  );
  if (report.bytes > 16_000_000 || report.timing.length !== 10) errors.push("Check sheet count or memory.");
  const shot = async (m, count = 9, light = "Morning", style = "pictures", highlight = false) => {
    const data = await page.evaluate(
      (args) => window.farTrial.show(...args),
      [m, count, light, style, highlight, report.emulated],
    );
    report.samples.push({ ...data, style, highlight });
    if (style === "pictures" && m >= 17 && (data.mixed.draws !== 1 || data.mixed.triangles !== 2 * (count + 1)))
      errors.push("Expected one shared picture draw.");
    await page.screenshot({
      path: join(folder, [m, count, light, style, highlight ? "marked" : "plain"].join("-") + ".png"),
    });
  };
  for (const m of [15, 25, 40, 80]) await shot(m);
  await shot(25, 30, "Evening");
  await shot(25, 100, "Rain");
  await shot(25, 100, "Morning", "models");
  await shot(25, 100, "Morning", "auto", true);
  // Pause at a known instant, then use the visible controls for the live
  // placement path. Each stop gets two draws before reading either eye.
  await shot(40, 9, "Morning", "auto");
  await page.getByRole("button",{name:"Town square"}).click();
  const ready=async n=>{
    await page.waitForFunction(n=>{
      const v=window.farTrial.square();
      if (v?.failed) throw Error("Missing square pictures");
      return v?.ready===17 && v.requested===n;
    },n,{timeout:40000});
  };
  await ready(17);
  report.square=[];
  function record(sample) {
    report.square.push(sample);
    const step=slowest(sample);
    if (!report.slowestStep || step.ms>report.slowestStep.ms)
      report.slowestStep={...step,observedAt:sample.name};
    if (!sample.slowestStep?.work || !Number.isFinite(sample.upload?.ms))
      errors.push("Missing town timing breakdown at "+sample.name);
    if (!Number.isFinite(sample.peakPixelBytes)) errors.push("Missing peak picture bytes at " + sample.name);
    const error=farBudget(sample);
    if(error) errors.push(error);
  }
  const stop=async(name,m)=>{
    await page.locator("#distance").evaluate((slider,d)=>{
      slider.value=String(d);
      slider.dispatchEvent(new Event("input",{bubbles:true}));
    },m);
    const value=await page.evaluate(async()=>{
      for(let i=0;i<3;i++) await new Promise(requestAnimationFrame);
      return window.farTrial.square();
    });
    record({name,m,...value});
    await page.screenshot({path:join(folder,"town-"+name+"-"+m+".png")});
    return value;
  };
  const distances=[6,15,22,24,25,27,29,30,40];
  const seen=new Map();
  for(const m of distances){
    const v=await stop("out",m);
    seen.set(m,JSON.stringify(v.coverage));
    if(m===6 && v.coverage.length) errors.push("Unexpected near pictures");
    if(m===40 && (v.draws!==2 || v.triangles!==120 || v.coverage.length!==60))
      errors.push("Expected 60 pictures in two draws.");
    if(m===40 && (v.rendererCalls!==3 || v.rendererTriangles!==122))
      errors.push("Expected two picture draws and the ground before entering VR.");
  }
  for(const m of distances.reverse()){
    const v=await stop("back",m);
    if(JSON.stringify(v.coverage)!==seen.get(m)) errors.push("Coverage changed at "+m+" m");
  }
  await page.locator("#mode").getByText("Models",{exact:true}).click();
  const reference=await stop("reference",40);
  if(reference.coverage.length) errors.push("Reference still shows pictures");
  await page.locator("#mode").getByText("Auto",{exact:true}).click();
  await page.getByRole("button",{name:"Evening"}).click();
  await stop("evening",40);
  await page.getByRole("button",{name:"Repaint chairs"}).click();
  await ready(18);
  await stop("paint",40);
  await page.getByRole("button",{name:"Undo paint"}).click();
  await ready(19);
  await stop("undo",40);
  await page.getByRole("button",{name:"Play",exact:true}).click();
  await page.waitForTimeout(450);
  await stop("walk",33);
  if (report.emulated) {
    await page.getByRole("button",{name:"Side by side"}).click();
    const guard = await page.evaluate(() => window.farTrial.show(6, 9, "Morning", "pictures", false, true));
    if (guard.pictures || guard.vanPicture) errors.push("Pictures inside stereo guard");
    await page.evaluate(() => {
      window.__xr.position.set(0, 1.6, 0);
      window.farTrial.show(25, 9, "Morning", "auto", true, true);
    });
    await page.getByRole("button",{name:"Town square"}).click();
    await ready(17);
    await stop("before-vr",35);
    // show() froze the comparison. Exercise the moving cast in both eyes.
    await page.getByRole("button",{name:"Play",exact:true}).click();
    await page.locator("#xr").click();
    await page.waitForFunction(() => window.farTrial.presenting());
    await page.waitForTimeout(350);
    await page.screenshot({ path: join(folder, "stereo.png") });
    for(const z of [-8,-22,-8,0]){
      await page.evaluate(z=>window.__xr.position.set(0,1.6,z),z);
      await page.waitForTimeout(330);
      const data=await page.evaluate(()=>window.farTrial.square());
      record({name:"head",z,...data});
      await page.screenshot({path:join(folder,"stereo-"+report.square.length+".png")});
    }
  }
} finally {
  if(report.slowestStep) console.log("Slowest town step",report.slowestStep);
  clearTimeout(timeout);
  await browser.close();
  writeFileSync(join(folder, "results.json"), JSON.stringify(report, null, 2));
}
if (errors.length) throw Error(errors.join("\n"));
console.log(report);
