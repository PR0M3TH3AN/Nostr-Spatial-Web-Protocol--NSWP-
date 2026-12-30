// The visitor's own gloved hands on the rifle, in the guard room's own light, at a desk and on a phone held upright.
//
//   node --import tsx sites/forge/build.mjs --tree-gen --quest-tour --own-hands --rifle-to-try=https://<a preview>/<folder>/
//   node trials/forge-own-hands.mjs <folder built> <out> [desk|phone …]      about two minutes
//
// The page is served at the address it was built for; every other address is shut. It puts the rifle in hand,
// draws it with each of the gloves, and closer from other sides with a second view. In numbers: the rifle stays where it is whatever is
// worn, no other view has the hands in it, and what they add to a picture.
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { extname, join, resolve, sep } from "node:path";
import { chromium } from "playwright-core";
import { ITEM_KIND } from "../packages/core/dist/index.js";
import { GRAPHICS, SEALED, fulfill, siteRules } from "./lib.mjs";

const [distArg, outArg, ...asked] = process.argv.slice(2);
if (!outArg) throw Error("Say the folder built and where pictures go.");
const dist = resolve(distArg), out = resolve(outArg), headers = siteRules(dist);
const folder = readdirSync(dist).find((n) => existsSync(join(dist, n, "beside.js")));
const code = ["app.js", ...readdirSync(join(dist, folder, "chunks")).map((n) => "chunks/" + n)].map((n) => readFileSync(join(dist, folder, n), "utf8"));
const origin = code.map((c) => /(https:\/\/[a-z0-9.-]+)\/[a-z0-9-]+\/(?=items\/[0-9a-f]{64}\.glb)/.exec(c)?.[1]).find(Boolean);
const maker = code.map((c) => /"Item: Rifle"\]\][^{}]{0,40}pubkey:\s*"([0-9a-f]{64})"/.exec(c)?.[1]).find(Boolean);
if (folder === "hands") throw Error("That name is one of the build's own folders: give it another.");
if (!origin || !maker) throw Error("This build carries no rifle to try.");
mkdirSync(out, { recursive: true });
const types = { ".html": "text/html", ".js": "text/javascript", ".json": "application/json", ".css": "text/css", ".webp": "image/webp", ".png": "image/png", ".jpg": "image/jpeg", ".ogg": "audio/ogg", ".glb": "model/gltf-binary", ".svg": "image/svg+xml", ".wasm": "application/wasm" };
let bad = 0;
const check = (good, text, got) => { console.log((good ? "ok   " : "FAIL ") + text + (good || got === undefined ? "" : ": " + JSON.stringify(got))); if (!good) bad++; };
const browser = await chromium.launch({ channel: "chrome", headless: true, args: [...SEALED(), ...GRAPHICS, "--mute-audio"] });

async function run(name) {
  const phone = name === "phone", size = phone ? { width: 390, height: 844 } : { width: 1280, height: 800 };
  const ctx = await browser.newContext({ serviceWorkers: "block", viewport: size, ...(phone && { hasTouch: true, isMobile: true, deviceScaleFactor: 2 }) }), faults = [];
  await ctx.addInitScript(() => { if (!matchMedia("(pointer: coarse)").matches) { const media = window.matchMedia.bind(window); window.matchMedia = (q) => (/pointer:\s*fine/.test(q) ? media("all") : media(q)); } });
  await ctx.routeWebSocket(/^wss?:\/\//, (ws) => ws.onMessage((raw) => { try { const m = JSON.parse(String(raw)); if (m[0] === "REQ") ws.send(JSON.stringify(["EOSE", m[1]])); } catch { /* not a relay's */ } }));
  await ctx.route("**/*", (route) => {
    const url = new URL(route.request().url());
    if (["blob:", "data:"].includes(url.protocol)) return route.continue();
    if (url.origin !== origin) return route.abort();
    const file = resolve(dist, "." + url.pathname + (url.pathname.endsWith("/") ? "index.html" : ""));
    if (!file.startsWith(dist + sep) || !existsSync(file)) { if (url.pathname.startsWith(`/${folder}/`)) faults.push("not there: " + url.pathname); return route.fulfill({ status: 404, body: "" }); }
    // With the trial's own handle on the Forge.
    return fulfill(route, { headers: headers(url.pathname), contentType: types[extname(file)] ?? "application/octet-stream", body: file.endsWith("/app.js") ? readFileSync(file, "utf8").replace(/groundHere:\(\)=>([\w$]+)\?\./, "theForge:()=>$1,$&") : readFileSync(file) });
  });
  const page = await ctx.newPage(), ev = (fn, arg) => page.evaluate(fn, arg), wait = (ms) => page.waitForTimeout(ms);
  page.on("pageerror", (e) => faults.push(String(e).slice(0, 300)));
  page.on("console", (m) => { if (/Content Security|Shader Error|world frame:|refused/i.test(m.text()) && ["error", "warning"].includes(m.type()) && !/ERR_FAILED/.test(m.text())) faults.push(m.text().slice(0, 300)); });
  const until = async (ask, ms = 20000) => { const end = Date.now() + ms; for (;;) { const got = await Promise.resolve().then(ask).catch(() => null); if (got || Date.now() > end) return got; await wait(100); } };
  const shot = (n) => page.screenshot({ path: join(out, `${name}-${n}.png`) });
  const lies = () => ev(() => window.__nswpTest.thing("nswp-laid-rifle"));
  try {
    await page.goto(`${origin}/${folder}/`, { waitUntil: "load" });
    await page.waitForFunction(() => window.__nswpTest?.state["forge-ready"], null, { timeout: 90_000 });
    await until(() => ev(() => { const f = window.__forge.theForge(); return f.blockout.placeLit === true && f.group.userData.evening?.on && window.__nswpTest.state["forge-fine"]?.state === "drawn"; }), 30000);
    // Put in hand by the page's own handle: that it is taken off the desk by a press is the rifle's own trial's (forge-rifle-to-try.mjs).
    check(!!(await until(lies, 30000)), `${name}: the rifle lies on the desk`);
    // The first asking may only ask whether its own script may run, as the first press does.
    let said = null;
    for (let i = 0; i < 5 && !said?.ok; i++) { said = await ev((item) => window.__nswpTest.hold(item), `${ITEM_KIND}:${maker}:rifle`); console.log(`     ${name}: ${JSON.stringify(said)}`); await wait(800); }
    await until(async () => !(await lies()), 15000);
    check(!(await lies()), `${name}: the rifle is in hand`);
    // The scene's own handles, for what follows.
    const there = await until(() => ev(() => {
      const f = window.__forge.theForge(); let scene = f.group; while (scene.parent) scene = scene.parent;
      const o = scene.getObjectByName("nswp-own-hands"), hands = o?.userData.hands;
      if (!hands?.shown) return null;
      const camera = o.parent, model = camera.children.find((c) => c !== o && c.matrix.elements.every((v, i) => Math.abs(v - o.matrix.elements[i]) < 1e-6) && c.getObjectByProperty("isMesh", true));
      window.__h = { f, scene, o, hands, camera, model, renderer: f.renderer };
      return !!model;
    }), 20000);
    check(!!there, `${name}: their hands are on it`);
    if (!there) { await shot("0-none"); return; }
    const place = () => ev(() => { const m = window.__h.model; return [...m.position.toArray(), ...m.quaternion.toArray()]; });
    const wear = async (look) => { await ev((l) => window.__h.hands.wear(l), look); await until(() => ev((l) => window.__h.hands.look === l && window.__h.hands.shown, look)); await wait(500); };
    /** A picture from a place in the rifle's own space. */
    const from = async (n, eye, to, fov, finger = 0) => {
      const url = await ev(([eye, to, fov, finger]) => {
        const { scene, camera, model, renderer, hands, o } = window.__h, V = camera.position.constructor, c = new camera.constructor(); c.layers.mask = camera.layers.mask; c.far = camera.far;
        hands.finger(finger); hands.place({ model, size: [.098, .275, .882], grips: [{ at: [.036, .087, .221] }, { at: [.005, .155, -.075] }], side: "right" }, 1);
        scene.updateMatrixWorld(true);
        c.fov = fov; c.near = .02; c.aspect = renderer.domElement.width / renderer.domElement.height; c.updateProjectionMatrix();
        const at = model.localToWorld(new V(...eye)), up = new V(0, 1, 0);
        c.matrixAutoUpdate = true; c.position.copy(at); c.up.copy(up); c.lookAt(model.localToWorld(new V(...to))); c.updateMatrixWorld(true);
        renderer.setRenderTarget(null); renderer.render(scene, c);
        const url = renderer.domElement.toDataURL("image/png"); hands.finger(0); return url;
      }, [eye, to, fov, finger]);
      writeFileSync(join(out, `${name}-${n}.png`), Buffer.from(url.split(",")[1], "base64"));
    };
    const stand = async (sx, sz, yaw, pitch) => { await ev(([a, b, c, d]) => { window.__nswpTest.teleport(a, b); window.__nswpTest.face(c, d); }, [sx, sz, yaw, pitch]); await wait(2500); };
    await stand(4.9, 7.2, 16, phone ? -8 : -12);
    /** How bright what is drawn of the hands is, and how much of the picture they are. */
    const lightOn = () => ev(() => {
        const { scene, camera, renderer } = window.__h, gl = renderer.getContext(), w = gl.drawingBufferWidth, h = gl.drawingBufferHeight, layer = camera.layers.mask;
        const draw = (mask) => { camera.layers.mask = mask; renderer.setRenderTarget(null); renderer.render(scene, camera); const px = new Uint8Array(w * h * 4); gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, px); return px; };
        const a = draw(layer), b = draw(layer & ~(1 << 29)); camera.layers.mask = layer;
        let n = 0, sum = 0; for (let i = 0; i < a.length; i += 4) if (Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2]) > 6) { n++; sum += (a[i] + a[i + 1] + a[i + 2]) / 3; }
        return { part: n / (w * h), mean: sum / n };
      });
    const was = await place();
    for (const look of ["work", "bulky", "bare"]) {
      await wear(look); await shot(`${look}-room`);
      // How bright what is drawn of them is, by the room's own light: with none of it a glove is nearly black.
      const bright = await lightOn();
      check(bright.part > .002 && bright.mean > 40, `${name}: the room lights the ${look} hands (${bright.mean.toFixed(0)} of 255, on ${(100 * bright.part).toFixed(1)}% of the picture)`, bright);
      const now = await place(), off = Math.hypot(...[0, 1, 2].map((i) => now[i] - was[i])) * 1000, turned = 2 * Math.acos(Math.min(1, Math.abs([3, 4, 5, 6].reduce((s, i) => s + now[i] * was[i], 0)))) * 180 / Math.PI;
      check(off <= .1 && turned <= .1, `${name}: with ${look} hands the rifle is where it was (${off.toFixed(4)} mm, ${turned.toFixed(4)}°)`);
      if (!phone) {
        await from(`${look}-left`, [-.108, .33, .371], [-.03, .13, -.05], 26);
        await from(`${look}-left-side`, [-.30, .24, -.02], [-.01, .16, -.08], 36);
        await from(`${look}-left-below`, [.10, -.10, -.26], [-.005, .15, -.07], 36);
        await from(`${look}-left-far`, [.30, .20, -.05], [0, .165, -.09], 36);
        await from(`${look}-right`, [.30, .17, .30], [.02, .09, .20], 38);
        await from(`${look}-right-inner`, [-.27, .13, .26], [0, .10, .20], 38);
        await from(`${look}-trigger`, [.24, .12, .05], [.01, .11, .18], 36, 1);
      }
    }
    await wear("work");
    await stand(5, 6.5, 270, phone ? -8 : -12); await shot("work-desk");
    if (!phone) {
      await ev(() => window.__nswpTest.sight(true)); await wait(1200);
      for (const look of ["bulky", "bare", "work"]) { await wear(look); await shot(`${look}-sights`); }
      await ev(() => window.__nswpTest.sight(false)); await wait(800);
      const dim = await lightOn();
      await page.keyboard.press("f"); await wait(900); await shot("work-flashlight");
      const lit = await lightOn();
      check(lit.mean > dim.mean * 1.05, `${name}: the flashlight lights their hands as it does the rifle (${dim.mean.toFixed(0)}, then ${lit.mean.toFixed(0)} of 255)`);
      // The flashlight's own shadows: the same picture with their hands and without them is the same where the hands are not.
      const cast = await ev(() => {
        const { scene, camera, renderer } = window.__h, gl = renderer.getContext(), w = gl.drawingBufferWidth, h = gl.drawingBufferHeight, half = Math.floor(h * .55), layer = camera.layers.mask;
        const draw = (mask) => { camera.layers.mask = mask; renderer.setRenderTarget(null); renderer.render(scene, camera); const px = new Uint8Array(w * half * 4); gl.readPixels(0, h - half, w, half, gl.RGBA, gl.UNSIGNED_BYTE, px); return px; };
        const a = draw(layer), b = draw(layer & ~(1 << 29)); camera.layers.mask = layer;
        let off = 0, light = 0; for (let i = 0; i < a.length; i++) { off = Math.max(off, Math.abs(a[i] - b[i])); light += a[i]; }
        return { off, light: light / a.length, lit: window.__nswpTest.lit().lamp };
      });
      check(cast.lit && cast.light > 20 && cast.off <= 2, `${name}: with the flashlight on, their hands throw no shadow on the room (${cast.off} of 255 apart)`, cast);
      await page.keyboard.press("f"); await wait(500);
    }
    // Real presses filmed as they are drawn; and in every frame drawn, how far each palm is from where it lay on the rifle.
    const cdp = await ctx.newCDPSession(page);
    const film = async (n, act, ms) => {
      const pictures = join(out, `film-${n}`), kept = []; mkdirSync(pictures, { recursive: true });
      const keep = ({ data, metadata, sessionId }) => { kept.push([metadata.timestamp, data]); void cdp.send("Page.screencastFrameAck", { sessionId }).catch(() => {}); };
      cdp.on("Page.screencastFrame", keep);
      await ev(() => {
        const { o, model } = window.__h, gun = model.getObjectByName("gun"), trigger = model.getObjectByName("trigger"), bone = (side) => { let b; o.traverse((x) => { if (x.isSkinnedMesh && x.name.includes("glove") && x.name.endsWith(side)) b = x.skeleton.bones.find((k) => k.name === "wrist"); }); return b; };
        const V = model.position.constructor, M = model.matrix.constructor, wrists = { left: bone("left"), right: bone("right") }, palms = { left: new V(-.002, .148, -.076), right: new V(.02, .09, .225) };
        const inHand = {}, onGun = {}; for (const s of ["left", "right"]) { inHand[s] = model.localToWorld(palms[s].clone()); onGun[s] = gun.worldToLocal(inHand[s].clone()); wrists[s].worldToLocal(inHand[s]); }
        const rest = trigger.quaternion.clone(), was = model.matrix.clone(), eye = new M(), seen = [];
        const look = () => { const r = { t: performance.now(), drawn: trigger.quaternion.angleTo(rest), aim: Math.max(...model.matrix.elements.map((v, i) => Math.abs(v - was.elements[i]))) };
          for (const s of ["left", "right"]) r[s] = wrists[s].localToWorld(inHand[s].clone()).distanceTo(gun.localToWorld(onGun[s].clone())) * 1000;
          seen.push(r); window.__film = requestAnimationFrame(look); };
        window.__seen = seen; window.__film = requestAnimationFrame(look);
      });
      await cdp.send("Page.startScreencast", { format: "jpeg", quality: 92, everyNthFrame: 1 });
      await wait(300); await act(); await wait(ms);
      await cdp.send("Page.stopScreencast"); cdp.off("Page.screencastFrame", keep);
      const seen = await ev(() => { cancelAnimationFrame(window.__film); return window.__seen; });
      let list = ""; kept.forEach(([at, data], i) => { const f = join(pictures, String(i).padStart(3, "0") + ".jpg"); writeFileSync(f, Buffer.from(data, "base64")); list += `file '${f}'\nduration ${((kept[i + 1]?.[0] ?? at + .033) - at).toFixed(4)}\n`; });
      writeFileSync(join(pictures, "list.txt"), list);
      const most = (k) => Math.max(...seen.map((r) => r[k]));
      console.log(`     ${name}: ${n}: ${kept.length} pictures, ${seen.length} frames, trigger drawn in ${seen.filter((r) => r.drawn > .01).length}, palms at most ${most("left").toFixed(3)} and ${most("right").toFixed(3)} mm off`);
      return { seen, most };
    };
    /** What is true of every reload: the front hand goes and comes back, the main one stays, and the rifle is held up to be seen meanwhile. */
    const reloaded = (full, who) => {
      check(full.most("left") > 100, `${who}: the front hand leaves the fore-end to reload`, full.most("left"));
      check(full.most("right") < .05 && full.seen.at(-1).left < .05, `${who}: the main hand stays, and the front one is back where it lay`, [full.most("right"), full.seen.at(-1).left]);
      check(full.most("aim") > .1 && full.seen.at(-1).aim < .0005, `${who}: the rifle is held up while it reloads, and is back where it was held`, [full.most("aim"), full.seen.at(-1).aim]);
    };
    if (!phone) {
      await stand(4.9, 7.2, 16, -12);
      const press = async () => { await page.mouse.down(); await page.mouse.up(); };
      // The first press only catches the mouse.
      await page.mouse.move(size.width / 2, size.height / 2); await press(); await wait(1500);
      const one = await film("shot", press, 1500);
      check(one.most("drawn") > .2, `${name}: a press fires the rifle`);
      check(one.most("left") < .05 && one.most("right") < .05, `${name}: through a shot both palms stay on the rifle in every frame drawn`, [one.most("left"), one.most("right")]);
      check(one.most("aim") < .0005, `${name}: and the rifle stays where it is held`, one.most("aim"));
      await film("five", async () => { for (let i = 0; i < 5; i++) { await press(); await wait(220); } }, 1500);
      const full = await film("reload", () => page.keyboard.press("r"), 3000);
      reloaded(full, name);
      const aimed = await film("aim", async () => { await ev(() => window.__nswpTest.sight(true)); await wait(700); await press(); await wait(500); await ev(() => window.__nswpTest.sight(false)); }, 900);
      check(aimed.most("left") < .05 && aimed.most("right") < .05, `${name}: both palms stay on it while they aim and fire`, [aimed.most("left"), aimed.most("right")]);
      await film("lights", async () => { for (const k of ["f", "t", "t", "f"]) { await page.keyboard.press(k); await wait(450); } }, 300);
      await stand(4.9, 7.2, 270, -8);
      const ran = await film("run", async () => { await page.keyboard.down("ShiftLeft"); await page.keyboard.down("w"); await wait(900); await page.keyboard.up("w"); await page.keyboard.up("ShiftLeft"); }, 900);
      check(ran.most("aim") > .02 && ran.seen.at(-1).aim < .0005, `${name}: it is carried low while they run, and is back where it was held`, [ran.most("aim"), ran.seen.at(-1).aim]);
      await stand(4.9, 7.2, 16, -12);
    } else {
      // By their thumb, the phone upright and then on its side.
      const tap = async (words) => { const b = await page.getByRole("button", { name: words, exact: true }).first().boundingBox(); await page.touchscreen.tap(b.x + b.width / 2, b.y + b.height / 2); };
      for (const [way, view] of [["upright", size], ["sideways", { width: size.height, height: size.width }]]) {
        await page.setViewportSize(view); await wait(2500);
        await tap("Fire"); await wait(900);
        reloaded(await film(`reload-${way}`, () => tap("Reload"), 3000), `${name}, ${way}`);
      }
      await page.setViewportSize(size); await wait(1500);
    }
    const cost = await ev(() => {
      const { scene, camera, renderer, hands, o, model } = window.__h, gl = renderer.getContext(), px = new Uint8Array(4), info = renderer.info;
      const draw = () => { info.autoReset = false; info.reset(); const t = performance.now(); renderer.render(scene, camera); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); const ms = performance.now() - t, r = { ms, calls: info.render.calls, triangles: info.render.triangles }; info.autoReset = true; return r; };
      const held = { model, size: [.098, .275, .882], grips: [{ at: [.036, .087, .221] }, { at: [.005, .155, -.075] }], side: "right" };
      const layer = camera.layers.mask, w = [], n = [];
      for (let i = 0; i < 60; i++) { camera.layers.mask = layer; const a = draw(); camera.layers.mask = layer & ~(1 << 29); const b = draw(); if (i > 9) { w.push(a); n.push(b); } }
      camera.layers.mask = layer;
      const mid = (a) => a.map((x) => x.ms).sort((p, q) => p - q)[a.length >> 1], each = [];
      for (let i = 0; i < 600; i++) { const t = performance.now(); for (let k = 0; k < 10; k++) hands.place(held, .016); each.push((performance.now() - t) / 10); }
      each.sort((p, q) => p - q);
      return { withMs: mid(w), withoutMs: mid(n), calls: w[0].calls - n[0].calls, triangles: w[0].triangles - n[0].triangles, placeMs95: each[570], textures: info.memory.textures };
    });
    console.log(`     ${name}: ${JSON.stringify(cost)}`);
    check(cost.calls > 0 && cost.calls <= 4 && cost.triangles <= 12000, `${name}: they add ${cost.calls} draws and ${cost.triangles} triangles, and only to the visitor's own view`);
    check(cost.placeMs95 < 1, `${name}: putting them in place takes ${cost.placeMs95.toFixed(3)} ms at the 95th percentile`);
    // Put away and taken up again: last, for it is another copy of the rifle then.
    const rifle = `${ITEM_KIND}:${maker}:rifle`;
    await film("away-taken", async () => { await ev(() => window.__nswpTest.hold("")); await wait(900); await ev((item) => window.__nswpTest.hold(item), rifle); }, 1200);
    const left = await ev(() => { const { camera, model } = window.__h; return { old: !!model.parent, held: camera.children.filter((o) => o.getObjectByName("trigger")).length }; });
    check(!left.old && left.held === 1, `${name}: what was put away is gone, and one rifle is in hand again`, left);
  } catch (e) {
    check(false, `${name}: ${String(e).slice(0, 400)}`); await shot("0-stopped").catch(() => {});
  } finally {
    check(!faults.length, `${name}: nothing went wrong in the page`, faults.slice(0, 6));
    await ctx.close();
  }
}
try { for (const name of asked.length ? asked : ["desk", "phone"]) await run(name); } finally { await browser.close(); }
console.log(bad ? `${bad} failed` : "all good"); process.exit(bad ? 1 : 0);
