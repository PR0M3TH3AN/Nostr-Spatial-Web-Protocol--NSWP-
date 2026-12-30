// node trials/forge-room-light.mjs <built Forge> <picture folder> [desk|headset] [contrast|bounce|lamps|build|daylight|plaster|detail|fixtures|doors|openings|reflections|glass]
// Without a part, run desk then simulated stereo. No real service or relay.
import { chromium } from "playwright-core";
import { mkdirSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { SEALED, GRAPHICS } from "./lib.mjs";
import { origin, serveForge, headset } from "./forge-seat-page.mjs";
import { roomScene, roomCabin, roomDaylight, roomCellar, roomSkylight, roomFrame, roomPane, roomPolish } from "./forge-room-scene.mjs";

const sections=["contrast","bounce","lamps","build","daylight","plaster","detail","fixtures","doors","openings","reflections","glass"];
const [dist, out, part, section] = process.argv.slice(2);
if (!dist || !out || (section && !sections.includes(section)) || (part && !["desk", "headset"].includes(part)))
  throw Error("Give the built Forge folder, output folder and optionally desk or headset and one of "+sections.join(", ")+".");

const fixture = name => JSON.parse(readFileSync(new URL("./forge-room-" + name + ".json", import.meta.url)));
async function pictures(browser, mode, comparison) {
  // Keep the original contrast command for the bunker and Pump House.
  const compareDetail = ["detail","fixtures","doors"].includes(comparison);
  const vr = mode === "headset", folder = comparison==="contrast" ? join(out, mode) : join(out, comparison, mode), start = Date.now(), errors = [];
  mkdirSync(folder, { recursive: true });
  const ctx = await browser.newContext({ serviceWorkers: "block", viewport: { width: 1280, height: 900 } });
  try {
    if (vr) await headset(ctx);
    await ctx.routeWebSocket(/^wss?:\/\//, socket => socket.close());
    await serveForge(ctx, resolve(dist));
    await ctx.route(origin + "/room-light.json", route => route.fulfill({ json: roomScene() }));
    await ctx.route(origin+"/room-cellar.json",route=>route.fulfill({json:roomCellar()}));
    for(const [name,make] of Object.entries({skylight:roomSkylight, shutter:()=>roomFrame(true),
      glass:roomPane, noonGlass:()=>{
        const r=roomPane();r.studio.azimuth=210;r.studio.atmosphere.minutes=720;return r;
      }, clear:()=>roomPane("Clear"), polish:roomPolish, rough:()=>roomPolish(65)})){
      await ctx.route(origin+"/room-"+name+".json",route=>route.fulfill({json:make()}));
    }
    const stone=roomScene();
    stone.studio.blocks[0].cladding="stone";
    stone.studio.lights[2].x=1600;
    await ctx.route(origin+"/room-stone.json",route=>route.fulfill({json:stone}));
    await ctx.route(origin + "/room-cabin.json", route => route.fulfill({ json: roomCabin(fixture("cabin")) }));
    await ctx.route(origin + "/room-dressed.json", route => route.fulfill({ json: fixture("dressed") }));
    for(const [name,clouds,plain] of [["day",12,false],["cloud",100,false],["plaster",12,true]]){
      await ctx.route(origin+"/room-"+name+".json",route=>route.fulfill({json:roomDaylight(clouds,plain)}));
    }
    const page = await ctx.newPage();
    page.setDefaultTimeout(12000);
    page.on("console", m => {
      if (/THREE\.WebGLProgram|shader error|shader failed|GL_INVALID|too many .*samplers|context lost/i.test(m.text()))
        errors.push(m.text().slice(0, 1200));
    });
    page.on("pageerror", e => errors.push(e.message));
    const clean = () => { if (errors.length) throw Error(errors.join("\n")); };
    const frames = async (count = 3) => {
      const before = await page.evaluate(() => window.__nswpTest.framesDrawn());
      await page.waitForFunction(n => window.__nswpTest.framesDrawn() >= n, before + count, { polling: 30 });
      clean();
    };
    async function open(path) {
      await page.goto(origin + "/?" + path, { waitUntil: "domcontentloaded" });
      await page.waitForFunction(() => window.__nswpTest?.state?.["forge-ready"] && window.__forge.theForge().ready);
      clean();
      await page.evaluate(vr => {
        const t = window.__nswpTest, f = window.__forge.theForge();
        if (t.state["forge-open"]?.from !== "recipe") throw Error("Trial world didn't open");
        const rooms = f.blockout.coatings.shade.rooms;
        // It starts on, everywhere. This trial watches it come, so it goes off first.
        if (!rooms.enabled || rooms.reflections) throw Error("The light in rooms must start on, without live reflections");
        rooms.enabled = rooms.bounce = false;
        window.__roomCosts = {};
        // Keep the phase times from the slowest frame as well as each
        // phase's own maximum. The settings press happens outside render.
        const phases=["collect","locate","skyLight","energy","submit","prepare","install"];
        const frame={};
        for (const field of ["warm", ...phases, "render"]) {
          const run = rooms[field];
          rooms[field] = function (...args) {
            if(field==="render")for(const phase of phases)frame[phase]=0;
            const then = performance.now();
            const result = run.apply(this, args);
            const costs = window.__roomCosts;
            const elapsed=performance.now()-then;
            if(field==="render"){
              if(elapsed>(costs.render??-1))window.__roomPeak={...frame};
            }else if(field!=="warm")frame[field]=elapsed;
            costs[field] = Math.max(costs[field] || 0, elapsed);
            return result;
          };
        }
        const capture=f.fx.roomCapture;
        f.fx.roomCapture=function(...args){
          const before=performance.now();
          capture.apply(this,args);
          window.__roomCosts.capture=Math.max(window.__roomCosts.capture||0,performance.now()-before);
        };
        f.blockout.atmosphere.shadowsHere = !vr;
        if (vr) {
          window.__xr.position.set(0, 1.6, 0);
          t.controls.run("vr");
        }
      }, vr);
      if (vr) await page.waitForFunction(() => window.__nswpTest.state.xr === "presenting");
      await page.evaluate(() => {
        const f = window.__forge.theForge();
        if (!f.playing) f.explore(true);
        window.__nswpTest.console.setOpen(false);
      });
      await page.waitForFunction(() => {
        const f = window.__forge.theForge();
        return f.playing && !f.view.active && f.ready && !f.settling;
      });
    }
    async function pair(name, x, z, yaw, pitch, floor = .1, minutes) {
      if(comparison==="lamps")minutes=0;
      await page.evaluate(({ x, z, yaw, pitch, floor, minutes, vr }) => {
        const t = window.__nswpTest, f = window.__forge.theForge(), b = f.blockout;
        if (minutes !== undefined) {
          // Only the disposable test layout. Keep the sun shot free of lamp fill.
          const lights = b.state.lights.map((l, i) => i === 2 ? { ...l, power: minutes === 0 ? 33 : 0 } : l);
          b.apply({ ...b.state, lights, atmosphere: { ...b.state.atmosphere, minutes } });
        }
        f.groundOffset = floor;
        t.teleport(x, z);
        t.face(yaw, vr ? 0 : pitch);
        if (vr) window.__xr.quaternion.set(Math.sin(pitch*Math.PI/360), 0, 0, Math.cos(pitch*Math.PI/360));
      }, { x, z, yaw, pitch, floor, minutes, vr });
      // Give the four nearest bulbs time to fade between owners in the bunker.
      await frames(/guard|corridor/.test(name) ? 24 : 3);
      for (const side of ["off","on"]) {
        const on=side==="on";
        await page.evaluate(on => {
          window.__roomCosts = {};
          window.__roomPeak = undefined;
          window.__roomStart = performance.now();
          window.__forge.theForge().roomLight(on,on);
        }, on);
        await page.waitForFunction(on => {
          const f=window.__forge.theForge(),r=f.blockout.coatings.shade.rooms;
          if(r.reflections!==on || f.fx.probe.auto?.error)throw Error("Room reflection failed");
          if(r.failed)throw Error("Room light worker failed");
          if(!f.roomLight() || !r.detail || r.enabled!==on || r.bounce!==on ||
              r.ready!==on || r.uniforms.fgRoomIndirect.value!==on)return false;
          window.__roomWait=performance.now()-window.__roomStart;
          return true;
        }, on, {polling:25});
        await frames();
        const state = await page.evaluate(() => {
          const f = window.__forge.theForge(), b = f.blockout;
          const r = b.coatings.shade.rooms;
          const stained=b.state.paint?.effects?.glass?.style==="Stained";
          const authored=stained?(b.state.effects??[]).filter(s=>s.kind==="Glass").length:0;
          return { authored, interior:!!r.live?.interior, eye: f.localEye.toArray(), sun: r.enabled && r.uniforms.fgRoomDay.value,
            fit:r.live?.fit,focus:r.live?.focus, panes:r.uniforms.fgPaneCount.value, cube:f.fx.probe.uniforms.roomAuto.value,
            gate:r.live?.gates[0], lampFaces:r.uniforms.fgRoomFaces.value.map(v=>v.y),
            maxMs: window.__roomCosts, peakFrameMs: window.__roomPeak, bounce: r.uniforms.fgRoomIndirect.value, readyMs: r.enabled ? window.__roomWait : 0,
            shadows: b.atmosphere.shadowsDrawn(), programs: f.renderer.info.programs.length };
        });
        if (Math.hypot(state.eye[0]-x, state.eye[2]-z) > .2 || Math.abs(state.eye[1]-floor-1.6) > .45)
          throw Error(name + " missed its viewpoint " + state.eye);
        if (on && (minutes === 720 || minutes === 960) && !state.sun) throw Error("Missing solar map");
        if (on && minutes === 0 && state.sun) throw Error("Unexpected night sun");
        if (on && minutes === 720 && state.shadows === vr) throw Error("Check outdoor shadow setting");
        if(state.cube!==(on && state.interior))throw Error("Check room capture");
        const expected=on?Math.min(6,state.authored):0;
        if(state.panes!==expected)throw Error(name+" has "+state.panes+" active stained panes, expected "+expected);
        if(on && name.includes("shutter") && Math.abs(state.gate-(name.endsWith("open")?2.85:0))>.01)
          throw Error("Check shutter pose");
        if(compareDetail && on){
          if(!state.lampFaces.includes(state.focus<0?48:95) || (minutes!==960 && state.focus<0))throw Error("Lamp detail did not settle");
          if(minutes===960 && !state.fit)throw Error("Missing room fit");
        }
        const file = name + "-" + side;
        await page.screenshot({ path: join(folder, file + ".png"), ...(vr ? {} : { clip: { x: 150, y: 110, width: 1130, height: 740 } }) });
        clean();
        console.log(mode, comparison, file, state);
      }
    }
    if(comparison==="openings"){
      await open("recipe=/room-skylight.json");
      await pair("24-skylight",2.1,2.1,40,-25);
      await pair("25-roof",1.2,1.2,45,38);
      await open("recipe=/room-shutter.json");
      await pair("26-shutter-closed",1.85,1.85,24,-14);
      await page.evaluate(()=>window.__forge.theForge().displays.signals.send(1,true,"trial"));
      await page.waitForFunction(()=>window.__forge.theForge().fx.fixtures.get(0)?.position.x>2.8499);
      await page.waitForFunction(()=>{
        const f=window.__forge.theForge(),live=f.blockout.coatings.shade.rooms.live;
        return f.roomLight() && live?.gates[0]>2.8499 && !live.holdField;
      });
      await pair("27-shutter-open",1.85,1.85,24,-14);
      await pair("28-frame",1.85,1.85,24,-14,.1,960);
    }else if(comparison==="reflections"){
      await open("recipe=/room-polish.json");
      await pair("29-wheel",-.4,-.85,15,-10,.1,720);
      await pair("29b-gate",.2,.85,180,-5,.1,720);
      await pair("30-floor",1.85,1.85,24,-22,.1,0);
      await open("recipe=/room-rough.json");
      await pair("31-rough",1.85,1.85,24,-22,.1,0);
    }else if(comparison==="glass"){
      await open("recipe=/room-clear.json");
      await pair("32-clear",1.85,1.85,24,-14);
      await open("recipe=/room-glass.json");
      await pair("33-stained",1.85,1.85,24,-14);
      await pair("34-stained-patch",.9,1,26,-35);
      await pair("35-stained-late",1.85,1.85,24,-14,.1,960);
      await open("recipe=/room-noonGlass.json");
      await pair("35b-stained-noon",1.85,1.85,24,-14);
    }else if(comparison==="daylight"){
      await open("recipe=/room-day.json");
      await pair("12-side",2.15,2.1,36,-9);
      await pair("13-opposite",-1.65,-1.8,-145,-6);
      await open("recipe=/room-cloud.json");
      await pair("14-overcast",2.15,2.1,36,-9);
      await pair("15-overcast-opposite",-1.65,-1.8,-145,-6);
    }else if(comparison==="plaster"){
      await open("recipe=/room-plaster.json");
      await pair("16-plaster",2.15,2.1,36,5);
      await pair("17-plaster-corner",-.1,.8,63,13);
      await open("recipe=/room-cellar.json");
      await pair("17b-upstairs",2.15,2.1,36,-9,3.5);
      await pair("17c-sealed",2.15,2.1,36,-9);
    }else if(comparison==="detail"){
      await open("recipe=/room-light.json");
      for(const d of [.5,1.5,4])await pair("18-sun-"+d+"m",-2.8+d,-.95,90,-Math.atan(.85/d)*180/Math.PI,.1,960);
      await pair("19-crate",1.85,1.85,24,-14,.1,0);
    }else if(comparison==="fixtures"){
      await open("recipe=/room-cabin.json");
      for(const d of [.5,1.5,4])await pair("20-shelf-"+d+"m",-4.53+d,-3.75,90,-Math.atan(.65/d)*180/Math.PI);
      await open("recipe=/room-stone.json");
      for(const d of [.5,1.5,4])await pair("21-stone-"+d+"m",-2.8+d,-.95,90,-Math.atan(.85/d)*180/Math.PI,.1,960);
    }else if(comparison==="doors"){
      await open("recipe=/room-stone.json");
      for(const d of [.5,1.5,4])await pair("22-door-"+d+"m",.68,2.8-d,180,-12,.1,0);
      for(const d of [.5,1.5,4])await pair("23-lamp-"+d+"m",1.6-Math.sqrt(d*d-.35**2),-.9,-90,Math.asin(.35/d)*180/Math.PI,.1,0);
    }else if (comparison === "build") {
      await open("recipe=/room-cabin.json");
      await pair("03f-moved", -2, -3.75, 90, 0);
      await pair("04-corner", -1.5, -1.3, 42, -4);
      await pair("07-lake", -2, -.65, 0, 7);
      await pair("08-study", 1.7, -2.5, -55, 0);
      await open("recipe=/room-dressed.json");
      await pair("09-guard", 4.5, 5.65, 65, -3, 0);
      await pair("10-corridor", 0, -4, 35, -4, 0);
    } else if(comparison==="bounce"){
      await open("recipe=/room-light.json");
      await pair("01-noon", 1.85, 1.85, 24, -14, .1, 720);
      await pair("02-afternoon", 1.85, 1.85, 24, -14, .1, 960);
      await pair("03-outside", 1, 9, 6, 0, 0);
      await pair("04-night", 1.85, 1.85, 24, -14, .1, 0);
    }else if(comparison==="lamps"){
      await open("recipe=/room-light.json");
      await pair("05-lamp", 7.4, 1.9, -48, -15);
      await pair("06-other-side", 16.6, 1.9, 48, -15);
      await pair("07-upstairs", -8.2, 1.9, 30, -20, 3.5);
      await pair("08-cellar", -8.2, 1.9, 30, -20);
    }else{
      await open("example=bunker");
      await pair("09-guard", 4, 6.7, -24, -3, 0);
      await pair("10-corridor", 0, 2.7, 0, -4, 0);
      await open("recipe=/pump-dusk.json");
      await pair("11-pump", 0, -4.5, 24, -6, 4.1);
    }
    clean();
    const seconds = (Date.now()-start)/1000;
    console.log(mode, comparison, "complete in", seconds, "seconds");
    if (seconds >= 60) throw Error(mode + " exceeded one minute");
  } finally { await ctx.close(); }
}

const browser = await chromium.launch({ channel: "chrome", headless: true, args: [...SEALED(), ...GRAPHICS, "--mute-audio"] });
try {
  for (const mode of part ? [part] : ["desk", "headset"])
    for (const comparison of section ? [section] : sections)
      await pictures(browser, mode, comparison);
} finally { await browser.close(); }
