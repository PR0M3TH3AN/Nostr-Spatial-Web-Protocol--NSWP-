// The light of a flashlight on a held thing in a kit world (packages/sdk/src/held-light.ts): its shadows lie where they have to, no
// picture takes long at the first press, and off it isn't there.
//
//   node trials/held-light.mjs [desk|headset …]      after `npm run build -w @nswp/core`; its page is made here, under a minute
//
// A room of our own with sixty materials that each have a program of their own. A thin post stands between the lamp and the wall:
// from where the lens and the post are, the trial works out where the shadow is and looks there, before and after the hand turns by
// 10 degrees, in a headset with both eyes. Sealed: every request is answered here. Pictures in SHOTS/held-light/ (never committed).
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { chromium } from "playwright-core";
import { ROOT, SHOTS, GRAPHICS, SEALED, fulfill } from "./lib.mjs";

const asked = process.argv.slice(2), cases = asked.length ? asked : ["desk", "headset"], out = join(SHOTS, "held-light"), PAGE = "https://held-light.test";
const QUEST = "Mozilla/5.0 (X11; Linux x86_64; Quest 3S) AppleWebKit/537.36 (KHTML, like Gecko) OculusBrowser/41.0 Chrome/146.0.0.0 VR Safari/537.36";
mkdirSync(out, { recursive: true });
const work = mkdtempSync(join(tmpdir(), "held-light-"));
execFileSync(join(ROOT, "node_modules/.bin/esbuild"), [join(ROOT, "trials/held-light-entry.ts"), "--bundle", "--format=esm", "--log-level=warning", `--outfile=${join(work, "page.js")}`]);
const code = readFileSync(join(work, "page.js"));
rmSync(work, { recursive: true });
let bad = 0;
const check = (good, text) => { console.log((good ? "ok   " : "FAIL ") + text); if (!good) bad++; };
const browser = await chromium.launch({ channel: "chrome", headless: true, args: [...SEALED(), ...GRAPHICS] });
try {
  for (const name of cases) {
    const headset = name === "headset", ctx = await browser.newContext({ viewport: headset ? { width: 1600, height: 900 } : { width: 1280, height: 800 }, ...(headset && { userAgent: QUEST }) });
    if (headset) await ctx.addInitScript(readFileSync(join(ROOT, "node_modules/iwer/build/iwer.min.js"), "utf8") + "; window.__xr=new IWER.XRDevice(IWER.metaQuest3,{stereoEnabled:true}); window.__xr.installRuntime({forceInstall:true}); window.__xr.position.y=1.5;");
    await ctx.route("**/*", (route) => { const { pathname } = new URL(route.request().url()); return pathname === "/page.js" ? fulfill(route, { contentType: "text/javascript", body: code }) : pathname === "/" ? fulfill(route, { contentType: "text/html", body: '<!doctype html><meta charset="utf-8"><script type="module" src="/page.js"></script>' }) : route.abort(); });
    const page = await ctx.newPage(), said = [];
    page.on("console", (m) => { if (["error", "warning"].includes(m.type()) && !/Failed to load/.test(m.text())) said.push(m.text().slice(0, 400)); });
    page.on("pageerror", (e) => said.push(String(e)));
    const held = (what, ...a) => page.evaluate(([what, a]) => window.__held[what](...a), [what, a]);
    const shot = async (n) => (await page.screenshot({ path: join(out, `${name}-${n}.png`) })).toString("base64");
    const read = (picture, points) => page.evaluate(async ([s, points]) => {
      const i = await createImageBitmap(new Blob([Uint8Array.from(atob(s), (c) => c.charCodeAt(0))])), c = new OffscreenCanvas(i.width, i.height).getContext("2d", { willReadFrequently: true }); c.drawImage(i, 0, 0);
      if (!points) return Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256", c.getImageData(0, 0, i.width, i.height).data))).join();
      return points.map(([x, y]) => { const d = c.getImageData(Math.round(x * i.width) - 2, Math.round(y * i.height) - 2, 5, 5).data; let n = 0; for (let k = 0; k < d.length; k += 4) n += d[k] + d[k + 1] + d[k + 2]; return n / 75; });
    }, [picture, points]);
    await page.goto(PAGE + "/");
    await page.waitForFunction(() => document.title === "ready", undefined, { timeout: 15_000 });
    if (headset) await held("vr");
    await page.waitForTimeout(1200);
    await page.evaluate(() => { window.__held.work.length = 0; });
    await held("hold"); await held("aim", 0);
    // What it holds is drawn from now on, so the picture without the light is this one.
    await page.waitForTimeout(100);
    const off = await shot("off");
    await page.waitForFunction(() => window.__held.ready(), undefined, { timeout: 20_000 });
    const making = await page.evaluate(() => Math.max(...window.__held.work.splice(0)));
    check((await read(await shot("ready"))) === (await read(off)), `${name}: made ready, the picture is the same one`);
    await page.evaluate(() => { window.__held.gaps.length = 0; window.__held.work.length = 0; });
    await held("on", true); await page.waitForTimeout(600);
    const press = await page.evaluate(() => Math.max(...window.__held.work));
    check(press < 50, `${name}: at the first press the longest picture took the page ${press.toFixed(0)} ms (while it was made ready: ${making.toFixed(0)})`);
    let was;
    for (const turn of [0, 10]) {
      await held("aim", turn); await page.waitForTimeout(200);
      const places = await held("places"), on = await shot("on-" + turn);
      for (let eye = 0; eye < (headset ? 2 : 1); eye++) {
        const points = (list) => list.map(({ seen }) => (headset ? [(seen[eye][0] + eye) / 2, seen[eye][1]] : seen[eye])), which = `${name}${headset ? [", left eye", ", right eye"][eye] : ""}, hand turned by ${turn}`;
        const lit = await read(on, points(places)), dark = await read(off, points(places)), more = lit.map((v, i) => v - dark[i]), sides = Math.min(more[1], more[2]);
        check(sides > 12 && more[0] < sides * .35, `${which}: the shadow is where it has to be (${more.map((v) => v.toFixed(0)).join(", ")} of 255 more in it, left and right of it)`);
        if (turn) { const [old] = await read(on, points(was)), [oldDark] = await read(off, points(was)); check(old - oldDark > sides * .5, `${which}: it has left where it was`); }
      }
      was = places;
    }
    await held("clear"); await held("aim", 4, -9); await page.waitForTimeout(200); await shot("chair");
    await held("aim", 14, -4); await page.waitForTimeout(200); await shot("figure");
    await held("on", false); await held("aim", 0); await page.waitForTimeout(200);
    check((await held("lights")) === 0, `${name}: off, there is no light in the scene`);
    await held("on", true); await held("others"); await page.waitForFunction(() => window.__held.lights() === 3, undefined, { timeout: 20_000 }); await page.waitForTimeout(300); await shot("three-lamps");
    check(!said.length, `${name}: the page has nothing to complain of${said.length ? ": " + said[0] : ""}`);
    await ctx.close();
  }
} finally { await browser.close(); }
console.log(bad ? `${bad} failed` : "The kit's light throws its shadows where they have to be.");
process.exit(bad ? 1 : 0);
