// No look belongs to one level, one address or one device. This opens every level of ours and a world made new, on a computer and as a
// headset's own browser, and writes down for each which parts of the engine run there: read off the page as it draws, not off the source.
// A "no" without a reason is red. The only reasons: the level has none of it, a hard limit of the shaders, or its maker's own choice.
// Never speed, "preview" or an address. No server, no login, nothing saved. After a build with --tree-gen --quest-tour, with tsx, through
// the machine's lock, before every release:
//   node --import tsx trials/forge-every-world.mjs <dist> <out> [desk|headset|both] [level …]    PART=1/4 takes a quarter; the parts join in <out>
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { chromium } from "playwright-core";
import { GRAPHICS, ROOT, SEALED } from "./lib.mjs";
import { origin, serveForge } from "./forge-seat-page.mjs";
import { castsShadows, resolveSky } from "../sites/forge/src/solar.ts";

const [site = join(ROOT, "sites/forge/dist"), out = join(ROOT, ".shots/every-world"), where = "both", ...only] = process.argv.slice(2);
const QUEST = "Mozilla/5.0 (X11; Linux x86_64; Quest 3S) AppleWebKit/537.36 (KHTML, like Gecko) OculusBrowser/41.0 Chrome/146.0.0.0 VR Safari/537.36";
// Doors to other pages, and a test with none of the engine in it.
const elsewhere = new Set([...JSON.parse(readFileSync(join(ROOT, "sites/forge/dev-doors.json"), "utf8")).doors.map(d => d.id), "empty-room"]);
mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ channel: "chrome", headless: true, args: [...SEALED("127.0.0.1"), ...GRAPHICS, "--mute-audio"] });

async function open(path, headset) {
  const ctx = await browser.newContext({ serviceWorkers: "block", viewport: { width: 900, height: 640 }, ...(headset && { userAgent: QUEST }) }), page = await ctx.newPage();
  await ctx.routeWebSocket(/^wss?:\/\//, ws => ws.close());
  await serveForge(ctx, resolve(site));
  await ctx.addInitScript(() => { if (window === top) localStorage.setItem("kit:seen", "1"); });
  await page.goto(origin + path);
  await page.waitForFunction(() => (window.__nswpTest?.state["forge-ready"] || window.__nswpTest?.state["forge-error"]) && window.__forge?.theForge?.()?.ready, undefined, { timeout: 60000 });
  return { ctx, page };
}
/** In the page. Each reading by itself: what a build doesn't have, or has under another name, says so in its place. */
const read = () => {
  const f = window.__forge.theForge(), r = f.renderer, gl = r.getContext(), b = f.blockout, shade = b.coatings.shade, fine = b.coatings.fine, s = b.state, a = b.atmosphere, faults = [];
  const ask = (name, way) => { try { return way(); } catch (e) { faults.push(name + ": " + e.message); } };
  const programs = [], seen = new Set();
  f.kit.scene.traverseVisible((o) => { if (!o.isMesh) return; for (const m of [o.material].flat()) {
    const p = m && r.properties.get(m).currentProgram; if (!p || seen.has(p.id)) continue; seen.add(p.id);
    const n = gl.getProgramParameter(p.program, gl.ACTIVE_UNIFORMS), has = new Set(); for (let i = 0; i < n; i++) has.add(gl.getActiveUniform(p.program, i).name.split(/[[.]/)[0]);
    programs.push(has);
  } });
  const drawn = (...names) => programs.filter(p => names.some(n => p.has(n))).length, effects = s.effects ?? [], plants = ask("plants", () => b.visiblePlants) ?? [];
  const { light, atmosphere, climate, sun, fill, azimuth, elevation, sky } = s;
  return {
    faults, playing: f.playing, programs: programs.length, studio: { light, atmosphere, climate, sun, fill, azimuth, elevation, sky },
    walls: s.blocks.length, finished: !!b.placeLit || !!shade.rooms.place?.ready,
    bounce: { probes: ask("probes", () => +(shade.probes.uniforms.fgProbeEye?.value.w ?? shade.probes.uniforms.mode?.value ?? 0) > 0 && drawn("fgProbes", "fgProbeEye") > 0), room: ask("room bounce", () => shade.rooms.uniforms.fgRoomIndirect.value && drawn("fgRoomFlux") > 0) },
    sunShadow: ask("sun", () => b.roomSun.castShadow && r.shadowMap.enabled && !!b.roomSun.shadow.map),
    lamps: { hung: ask("lamps", () => b.lampTotal) ?? 0, spots: effects.filter(e => e.kind === "Lamp").length, fires: effects.filter(e => e.kind === "Fire").length, roomShadow: ask("lamp shadows", () => shade.rooms.uniforms.fgRoomOn.value && drawn("fgRoomDepth") > 0), spotShadow: drawn("spotShadowMap") > 0 },
    detail: { walls: ask("wall detail", () => fine?.on) ?? false, state: ask("detail state", () => fine?.state), things: ask("things", () => fine?.things && fine.on) ?? false, close: ask("close", () => fine?.close.on) ?? false },
    models: s.models?.length ?? s.objects?.length ?? 0,
    plants: { all: plants.length, grown: plants.filter(p => /^(tree|plant)[A-Z]$/.test(p.kind)).length, kinds: [...new Set(plants.map(p => p.kind))].slice(0, 12) },
    water: { there: ask("water", () => b.water.visible && !!b.plan?.wet) ?? false, mirror: drawn("bankPlane") > 0, ripples: ask("ripples", () => !!b.water.ripples) },
    sky: { air: !!atmosphere, space: !!atmosphere?.space, clouds: ask("clouds", () => a.reading().clouds), cloudShade: ask("cloud shade", () => a.cloudShadows), effects: ask("sky effects", () => ["billows", "towers", "valley", "front"].filter(k => a.skyEffectOn(k))) },
    weather: { air: ask("air", () => !!a.air?.enabled), rain: ask("rain", () => !!a.rain?.enabled), falls: effects.filter(e => /^(Rain|Snow|Fog|Mist)$/.test(e.kind)).map(e => e.kind), climate },
  };
};
const none = (why) => ({ say: "none here", why }), yes = (why = "") => ({ say: "yes", why }), no = (why) => ({ say: "NO", why }), part = (why) => ({ say: "PART", why });
/** Every part, and why not where not. `none here` is a reason. `NO` and `PART` are red unless their maker chose so. */
function judge(n) {
  const s = n.studio, lamps = n.lamps.hung + n.lamps.spots + n.lamps.fires, plain = !s.atmosphere;
  const sky = s.atmosphere ? resolveSky(s, s.climate) : undefined;
  return {
    "bounced light": n.finished ? yes("finished ahead") : n.bounce.probes ? yes(n.bounce.room ? "probes and room field" : "probes") : n.bounce.room ? part("in the room one stands in only") : no("not switched on"),
    "sun shadows": n.sunShadow ? yes() : s.light === "bare" ? { say: "chosen", why: "its maker chose the bare light" } : s.light === "soft" && !castsShadows(s) ? { say: "chosen", why: "its maker chose soft light" }
      : sky && (sky.sunPower <= 0 || sky.deep && sky.shade <= .2) ? none(sky.sunPower <= 0 ? "no sun at this hour" : "overcast") : no(plain ? "a flat sky" : "off on this device or never chosen"),
    "lamp shadows": !lamps ? none("no lamps") : n.finished ? yes("finished ahead") : n.lamps.roomShadow ? part("walls of the room one stands in") : n.lamps.spotShadow ? part("one spot only") : no(n.walls ? "lamps shine through walls" : "not switched on"),
    "close-up detail": n.detail.walls && n.detail.things && n.detail.close ? yes() : n.detail.walls || n.detail.things || n.detail.close ? part(["walls", "things", "close"].filter(k => !n.detail[k]).map(k => k + " no").join(", ")) : !n.walls && !n.models ? none("no walls or things") : no("off"),
    "new plants": !n.plants.all ? none("no plants") : n.plants.grown === n.plants.all ? yes() : n.plants.grown ? part(`${n.plants.grown} of ${n.plants.all}`) : no(n.plants.kinds.join(" ")),
    "water": !n.water.there ? none("no water") : n.water.mirror && n.water.ripples ? yes() : n.water.mirror || n.water.ripples ? part(n.water.mirror ? "no ripples" : "no mirror") : no("no mirror, no ripples"),
    "sky and clouds": n.sky.space ? none("no air") : !n.sky.air ? no("a flat colour, no sky") : !n.sky.clouds ? none("clear") : n.sky.cloudShade && n.sky.effects.length ? yes() : part("flat clouds, no shade on the ground"),
    "weather": n.weather.air || n.weather.rain || n.weather.falls.length ? yes([...n.weather.falls, n.weather.air && "air"].filter(Boolean).join(" ")) : none("dry"),
  };
}
const file = join(out, "every-world.json"), report = existsSync(file) ? JSON.parse(readFileSync(file, "utf8")) : {};
let red = 0;
try {
  let ids = only;
  if (!ids.length) {
    const { ctx, page } = await open("/?tour=worlds", false);
    ids = ["a new world", ...(await page.evaluate(() => window.__nswpTest.controls.view().sections.flatMap(s => s.items).flatMap(i => /^dev-door-(.+)$/.exec(i.id)?.[1] ?? []))).filter(id => !elsewhere.has(id))];
    await ctx.close();
    if (ids.length < 20) throw Error("The tour's list has only " + ids.length + " stops.");
  }
  const [at, of] = (process.env.PART ?? "1/1").split("/").map(Number);
  for (const headset of where === "both" ? [false, true] : [where === "headset"]) for (const id of ids.filter((_, i) => i % of === at - 1)) {
    const device = headset ? "headset" : "desk", key = id + " · " + device;
    let it;
    try {
      it = await open(id === "a new world" ? "/" : "/?tour=" + id, headset);
      const { page } = it, said = await page.evaluate(() => window.__nswpTest.state["forge-error"]);
      if (said) throw Error("did not open: " + said);
      // As somebody who walks about in it. Then what comes in later has come.
      await page.evaluate(() => { const f = window.__forge.theForge(); if (!f.playing) window.__nswpTest.controls.run("fg-explore"); });
      await page.waitForTimeout(5000);
      const now = await page.evaluate(read), parts = judge(now), bad = Object.entries(parts).filter(([, p]) => p.say === "NO" || p.say === "PART");
      report[key] = { id, device, now, parts };
      if (bad.length || now.faults.length) red++;
      console.log(`${bad.length ? "RED " : "ok  "}${key}: ${Object.entries(parts).map(([n, p]) => `${n} ${p.say}${p.why ? " (" + p.why + ")" : ""}`).join(" | ")}${now.faults.length ? " | NOT READ: " + now.faults.join("; ") : ""}`);
    } catch (e) { red++; report[key] = { id, device, failed: String(e.message).split("\n")[0] }; console.log("RED " + key + ": " + report[key].failed); }
    finally { await it?.ctx.close().catch(() => {}); writeFileSync(file, JSON.stringify(report, null, 1)); }
  }
} finally { await browser.close(); }
const rows = Object.values(report), heads = Object.keys(rows.find(r => r.parts)?.parts ?? {});
writeFileSync(join(out, "every-world.md"), [`| level | device | ${heads.join(" | ")} |`, `|${"---|".repeat(heads.length + 2)}`, ...rows.map(r => `| ${r.id} | ${r.device} | ${r.parts ? heads.map(h => r.parts[h].say + (r.parts[h].why ? ": " + r.parts[h].why : "")).join(" | ") : r.failed} |`)].join("\n") + "\n");
console.log(red ? red + " of these are not like the others without a reason" : "Every one of these has all of it");
process.exitCode = red ? 1 : 0;
