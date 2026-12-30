// A world with a scene (world format 54), played at a desk, on a phone and in a made-up headset: two characters talk as somebody comes
// near, turned to each other, each line on time and always in view, and a press plays it again.
//
//   node --import tsx trials/forge-story.mjs [dist] [out] [desk|phone|headset]
//
// Nothing is published. Every host but the page itself is refused.
import { chromium } from "playwright-core";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { ROOT, GRAPHICS, SEALED } from "./lib.mjs";
import { origin, serveForge } from "./forge-seat-page.mjs";
import { normalize, recipeText } from "../sites/forge/src/voxel/recipe.ts";
import { studio } from "../sites/forge/src/voxel/studio.ts";
import { lab, cast, speakers, SEVEN, MARLOW } from "../sites/forge/test/lab-scene.ts";
import { lineLasts } from "../sites/forge/src/story-play.ts";

const dist = resolve(process.argv[2] ?? "sites/forge/dist"), out = resolve(process.argv[3] ?? ".shots/story"), only = process.argv[4];
mkdirSync(out, { recursive: true });
setTimeout(() => { console.error("forge-story: over 6 minutes"); process.exit(2); }, 360000).unref();
let bad = 0;
const report = {}, check = (name, ok, got) => { if (!ok) bad++; console.log((ok ? "ok    " : "FAIL  ") + name + (ok || got === undefined ? "" : "  " + JSON.stringify(got).slice(0, 600))); };
// Somebody of a person's height on the floor between them, so a picture shows how large everything is.
const person = { id: 9, who: "villager", x: 0, y: 0, z: -400, turn: 0, size: 100, mode: "stay", ring: 3000 };
const world = recipeText(normalize({ seed: 7, terrain: { baseMm: 0, heightMm: 0 }, studio: { ...studio(), cast: [...cast.map((a) => ({ ...a, z: 1000 })), person], scenes: [lab], speakers } }));
check("the world asks for format 54", JSON.parse(world).format === 54, JSON.parse(world).format);
const ways = { desk: { viewport: { width: 1280, height: 800 } }, phone: { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 }, headset: { viewport: { width: 1280, height: 860 } } };
const browser = await chromium.launch({ channel: "chrome", headless: true, args: [...SEALED(), ...GRAPHICS, "--mute-audio", "--autoplay-policy=no-user-gesture-required"] });
try {
  for (const [way, options] of Object.entries(ways)) {
    if (only && only !== way) continue;
    const errors = [], ctx = await browser.newContext({ serviceWorkers: "block", ...options });
    if (way === "headset") await ctx.addInitScript(readFileSync(join(ROOT, "node_modules/iwer/build/iwer.min.js"), "utf8") + "; window.__xr=new IWER.XRDevice(IWER.metaQuest3,{stereoEnabled:true}); window.__xr.installRuntime({forceInstall:true}); window.__xr.position.set(0,1.64,0);");
    await ctx.routeWebSocket(/^wss?:\/\//, (ws) => ws.close());
    await serveForge(ctx, dist);
    await ctx.route((u) => u.pathname === "/lab.json", (r) => r.fulfill({ contentType: "application/json", body: world }));
    const page = await ctx.newPage();
    page.setDefaultTimeout(60000);
    page.on("pageerror", (e) => errors.push(e.message.slice(0, 300)));
    page.on("console", (m) => { if (/THREE\.WebGLProgram|shader error|GL_INVALID|Content Security/i.test(m.text())) errors.push(m.text().slice(0, 300)); });
    await page.goto(origin + "/?recipe=/lab.json");
    await page.waitForFunction(() => { const f = window.__forge?.theForge?.(); return window.__nswpTest?.state?.["forge-ready"] && f?.ready && !f.refining && f.cast?.stats().members?.length === 3; });
    await page.getByRole("button", { name: /^(Start creating|Continue on mobile)$/ }).click({ timeout: 3000 }).catch(() => {});
    check(way + ": nothing is said while the world is only edited", await page.evaluate(() => !window.__forge.theForge().mechanics.play));
    // What is said is written down by the page itself, for each picture.
    await page.evaluate(() => {
      const f = window.__forge.theForge(), rows = (window.__said = []);
      const look = () => {
        const s = f.story.story?.speaking[0], w = f.story.shown?.words, text = w ? [...w.box.children].map((e) => e.textContent).filter(Boolean).join(": ") : "", last = rows.at(-1), index = s ? s.index : -1;
        if (!last || last.index !== index || last.text !== text) rows.push({ index, text, from: performance.now(), pictures: 1, voiced: false, ahead: !!w?.ahead.visible, xr: f.inXR });
        else { last.pictures++; last.voiced ||= !!f.story.shown?.voice.player.speaking; last.ahead ||= !!w?.ahead.visible;
          last.yaws = Object.fromEntries(f.cast.view.members.map((m) => [m.a.id, Math.round((m.pos.yaw * 180) / Math.PI)])); }
        setTimeout(look, 16);
      };
      look();
    });
    if (way === "headset") {
      // Worn first, so the opening lines are read in there.
      if (!await page.evaluate(() => window.__nswpTest.controls.run("vr"))) throw Error("no headset");
      await page.waitForFunction(() => window.__nswpTest.state.xr === "presenting");
    }
    if (!await page.evaluate(() => window.__nswpTest.controls.run("fg-explore"))) throw Error("no Explore");
    const on = (i) => page.waitForFunction((i) => window.__said.at(-1).index === i && window.__said.at(-1).pictures > 45, i, { polling: 50 });
    // What else stands at the foot of the view while they talk: neither of the kit's two tips.
    const tips = () => page.evaluate(() => {
      const said = window.__forge.theForge().kit.scene.getObjectByName("nswp-said"), host = document.querySelector("nswp-hud");
      return { page: [...(host?.shadowRoot?.querySelectorAll(".say") ?? [])].filter((e) => e.getClientRects().length && /^(Playing: your controls|Look at your wrist)/.test(e.textContent)).map((e) => e.textContent), worn: !!said?.visible && said.layers.mask !== 0 && /^(Playing|Look at your wrist)/.test(window.__nswpTest.console.saying) };
    });
    const during = [];
    for (const i of [0, 1, 2]) { await on(i); during.push(await tips()); await page.screenshot({ path: join(out, `${way}-${i + 1}.png`) }); }
    check(way + ": no tip of the kit stands beside the words", during.every((t) => !t.page.length && !t.worn), during);
    const wide = await page.evaluate(() => { const b = document.querySelector(".forge-story-words"), r = b.getBoundingClientRect(), [name, text] = [...b.children].map((e) => ({ top: e.getBoundingClientRect().top, rows: Math.round(e.getBoundingClientRect().height / parseFloat(getComputedStyle(e).lineHeight)), color: getComputedStyle(e).color })); return { left: r.left, right: innerWidth - r.right, name, text }; });
    report[way + "Box"] = wide;
    if (way !== "headset") check(way + ": the name has its own yellow row, the words at most two under it, inside the screen", wide.name.top < wide.text.top && wide.name.color === "rgb(255, 215, 121)" && wide.text.rows <= 2 && wide.left >= 0 && Math.abs(wide.left - wide.right) < 2, wide);
    await page.waitForFunction(() => window.__said.some((r) => r.index === 3) && window.__said.at(-1).index === -1);
    await page.waitForTimeout(1500);
    await page.screenshot({ path: join(out, way + "-4-after.png") });
    if (way === "headset") check("headset: the tip about the menu comes once they are done", (await tips()).worn, await page.evaluate(() => window.__nswpTest.console.saying));
    const rows = await page.evaluate(() => window.__said), lines = [0, 1, 2, 3].map((i) => rows.filter((r) => r.index === i && r.text)), first = lines.map((r) => r[0]);
    report[way] = { rows };
    const names = { [SEVEN]: "Seven", [MARLOW]: "Marlow" };
    check(way + ": every line is shown once, as it was written", lines.every((r, i) => r.length === 1 && r[0].text === names[lab.lines[i].by] + ": " + lab.lines[i].text), rows);
    const starts = [0, 1, 2, 3].map((i) => rows.find((r) => r.index === i)?.from), pace = (id) => speakers.find((s) => s.id === id).voice.pace;
    const off = [1, 2, 3].map((i) => Math.round(starts[i] - starts[i - 1] - 1000 * lineLasts(lab.lines[i - 1].text, pace(lab.lines[i - 1].by))));
    report[way].offMs = off;
    check(way + ": each line comes when it should, within 0.15 s", off.every((n) => Math.abs(n) < 150), off);
    check(way + ": " + (way === "headset" ? "low ahead" : "at the foot of the screen"), first.every((r) => r && r.ahead === (way === "headset") && r.xr === (way === "headset")), first);
    const y = first[1]?.yaws ?? {}, facing = Math.abs(((y[SEVEN] - y[MARLOW] + 540) % 360) - 180);
    check(way + ": they are turned to each other", facing > 150, y);
    report[way].voiced = first.map((r) => !!r?.voiced);
    console.log("      voices heard: " + JSON.stringify(report[way].voiced));
    check(way + ": the first line is heard", report[way].voiced[0] === true, report[way].voiced);
    const box = await page.evaluate(() => { const b = document.querySelector(".forge-story-words"); return [b?.textContent, b?.style.opacity]; });
    check(way + ": the words are gone afterwards", box[0] === "" && box[1] === "0", box);
    if (way !== "headset") {
      // On foot to Seven, looking at it.
      const runs = () => page.evaluate(() => window.__forge.theForge().mechanics.play.count(0));
      check(way + ": it was played once", await runs() === 1, await runs());
      await page.evaluate(() => { const f = window.__forge.theForge(); f.story.bodies[0].userData.use(); });
      await page.waitForTimeout(700);
      check(way + ": pressed, it is played again", await runs() === 2, await runs());
    }
    check(way + ": no errors", !errors.length, errors);
    await ctx.close();
  }
} catch (e) { check("went to the end", false, e.message); }
finally { writeFileSync(join(out, "report.json"), JSON.stringify(report, null, 1)); await browser.close(); }
console.log(bad ? bad + " wrong" : "all right");
process.exit(bad ? 1 : 0);
