// The rifle with its flashlight and its laser among the desk's keys, in the Forge on this machine: what each key does
// with it in hand and without; its shot along the sight of someone who was looking closer; and crouched, that its muzzle and
// lamp come down with the eyes and no shot begins behind the wall it is put through.
//
//   node --import tsx sites/forge/build.mjs --tree-gen --quest-tour
//   node --import tsx trials/forge-rifle-lamp.mjs [<dist> [<pictures>]]            about a minute; no server, no login
//
// By real keys and presses, in a small yard (sites/forge/test/desk-course.ts) with a switch. Real: this checkout's Forge as
// built, its content rules, and the rifle's unsigned description, model and script from sites/items, tried as its maker would.
// Every host but the Forge is refused.
import { existsSync, mkdirSync, readFileSync } from "node:fs";
import { extname, join, resolve, sep } from "node:path";
import { chromium } from "playwright-core";
import { ROOT, GRAPHICS, SEALED, SHOTS, fulfill, siteRules } from "./lib.mjs";
import { recipeText } from "../sites/forge/src/voxel/recipe.ts";
import { at, yard } from "../sites/forge/test/desk-course.ts";
import { defaults } from "../sites/forge/src/signs.ts";

const [distArg = join(ROOT, "sites/forge/dist"), outArg = join(SHOTS, "rifle-lamp")] = process.argv.slice(2);
const dist = resolve(distArg), out = resolve(outArg), origin = "https://forge.localhost", headers = siteRules(dist);
mkdirSync(out, { recursive: true });
setTimeout(() => { console.error("forge-rifle-lamp: over 4 minutes"); process.exit(2); }, 240_000).unref();
const types = { ".html": "text/html", ".js": "text/javascript", ".json": "application/json", ".css": "text/css", ".webp": "image/webp", ".png": "image/png", ".jpg": "image/jpeg", ".ogg": "audio/ogg", ".glb": "model/gltf-binary", ".svg": "image/svg+xml", ".wasm": "application/wasm" };
const rifle = JSON.parse(readFileSync(join(ROOT, "sites/items/drafts.json"), "utf8")).find((i) => i.d === "rifle"), TRIED = `37303:${"0".repeat(64)}:rifle`;
// A wall far off to shoot at, a thin wall to stand against, one of 0.65 m, and a switch at the eyes' height.
const base = yard([at("wall", 0, -20, 12, .2, 0, 5), at("wall", 14, -20, 12, .2, 0, 5), at("wall", 18, 0, 4, .1, 0, 3), at("wall", 12, 0, 4, .1, 0, .65), at("wall", -6, 0, 3, .2, 0, 3)]);
const recipe = recipeText({ ...base, studio: { ...base.studio, signs: [{ ...defaults, id: "123456789abc", x: -6000, y: 5500, z: 110, action: "toggle", text: "Lights", switch: "Right" }] } });
let bad = 0;
const near = (a, b, by) => Math.abs(a - b) <= by;
const check = (name, ok, got) => { console.log(ok ? "ok  " : "FAIL", name, got === undefined ? "" : JSON.stringify(got).slice(0, 420)); if (!ok) bad++; };

const browser = await chromium.launch({ channel: "chrome", headless: true, args: [...SEALED(), ...GRAPHICS, "--mute-audio"] });
const ctx = await browser.newContext({ serviceWorkers: "block", viewport: { width: 1280, height: 800 } });
await ctx.addInitScript((t) => { window.__nswpTrial = t; const media = window.matchMedia.bind(window); window.matchMedia = (q) => (/pointer:\s*fine/.test(q) ? media("all") : media(q)); }, { gate: true, trying: [rifle], itemsOffered: [TRIED] });
await ctx.routeWebSocket(/^wss?:\/\//, (ws) => ws.close());
await ctx.route("**/*", (route) => {
  const url = new URL(route.request().url()), path = url.pathname;
  if (["data:", "blob:"].includes(url.protocol)) return route.continue();
  if (/^\/items\/[0-9a-f]{64}\.[a-z0-9]+$/.test(path)) { const f = join(ROOT, "sites/items/models", path.slice(7)); return existsSync(f) ? fulfill(route, { contentType: types[extname(f)] ?? "application/octet-stream", headers: { "access-control-allow-origin": "*" }, body: readFileSync(f) }) : route.abort(); }
  if (url.origin !== origin) return route.abort();
  if (path === "/yard.json") return fulfill(route, { contentType: "application/json", body: recipe });
  const file = resolve(dist, "." + path + (path.endsWith("/") ? "index.html" : ""));
  if (!file.startsWith(dist + sep) || !existsSync(file)) return fulfill(route, { status: 404, body: "not here" });
  const body = file.endsWith("/app.js") ? readFileSync(file, "utf8").replace(/groundHere:\(\)=>([\w$]+)\?\./, "it:()=>$1,$&") : readFileSync(file);
  return fulfill(route, { headers: headers(path), contentType: types[extname(file)] ?? "application/octet-stream", body });
});
const page = await ctx.newPage(), errors = [], { keyboard, mouse } = page, wait = (ms) => page.waitForTimeout(ms), ev = (f, a) => page.evaluate(f, a);
page.on("pageerror", (e) => errors.push(String(e.stack ?? e).slice(0, 300)));
const until = async (ask, ms = 8000, every = 60) => { for (const end = Date.now() + ms; ; await wait(every)) { const got = await Promise.resolve().then(ask).catch(() => null); if (got || Date.now() > end) return got; } };
const shot = (n) => page.screenshot({ path: join(out, n + ".png") });
try {
  await page.goto(origin + "/?recipe=/yard.json");
  check("the yard is ready", await until(() => ev(() => window.__nswpTest?.state?.["forge-ready"] === true), 90000));
  await wait(800);
  const bar = page.getByLabel("Forge workspace");
  if (await bar.getByRole("button", { name: "Explore", exact: true }).isVisible().catch(() => false)) await bar.getByRole("button", { name: "Explore", exact: true }).click();
  await until(() => ev(() => window.__forge.it().exploring && !window.__forge.it().view.active));
  await until(() => ev(() => { const f = window.__forge.it(); return f.ready && !f.switching && !f.refining && !f.pending; }), 15000);
  await ev(() => {
    const T = window.__nswpTest, f = () => window.__forge.it(), cam = () => f().kit.drawnWith.camera, V = f().group.position.constructor;
    const used = []; const d = f().displays, use = d.use;
    d.use = function (what, key) { used.push(key ?? "press"); return use.call(this, what, key); };
    window.__R = {
      used,
      // Everything a key may have changed.
      now() { const p = T.play(), b = T.brisk?.(), lit = T.lit(); return { lamp: lit.lamp, laser: lit.laser, sent: p?.sent ?? 0, reloads: /Reload/.test(p?.words ?? ""), used: used.length, closer: +(b?.zoom ?? 1).toFixed(2) > 1, low: !!b?.down, slow: !!b?.slow, sight: !!T.view().sighting, menu: !!T.hud.open }; },
      place() { const c = cam(), eye = c.getWorldPosition(new V()), p = T.play(), l = f().kit.lamps.lamps[0]; const g = f().groundOffset; return { eye: eye.y, z: eye.z, muzzle: p?.muzzle ?? null, lamp: l ? l.at.toArray() : null, ground: g }; },
      // How far off the middle of the picture a point is, in pixels, as it is drawn now.
      off(at) { const c = cam(), v = new V(...at).project(c); return Math.hypot((v.x * innerWidth) / 2, (v.y * innerHeight) / 2); },
    };
  });
  const now = () => ev(() => window.__R.now()), place = () => ev(() => window.__R.place());
  const go = async (x, z, yaw = 0, pitch = 0) => { await ev(([x, z, a, p]) => { window.__nswpTest.teleport(x, z); window.__nswpTest.face(a, p); }, [x, z, yaw, pitch]); await wait(500); };
  await ev(() => { if (!window.__nswpTest.fps.enabled) window.__nswpTest.controls.run("fps"); if (window.__nswpTest.hud.open) window.__nswpTest.hud.setOpen(false); });
  await mouse.move(640, 400);
  if (!(await ev(() => !!document.pointerLockElement))) await mouse.click(640, 300);
  check("the mouse looks round, and the livelier way is on", !!(await until(() => ev(() => !!document.pointerLockElement && window.__nswpTest.brisk()))));

  const viewWide = () => ev(() => window.__nswpTest.view().fov), wide = await viewWide();
  // What each key does: everything that is different while it is held, and after it is let go.
  const does = async (key, hold = 450) => {
    const a = await now(); await (key === "Right" ? mouse.down({ button: "right" }) : key === "Left" ? mouse.down() : keyboard.down(key)); await wait(hold);
    const b = await now(); await (key === "Right" ? mouse.up({ button: "right" }) : key === "Left" ? mouse.up() : keyboard.up(key)); await wait(650);
    const c = await now(), differs = (x, y) => Object.keys(x).filter((k) => x[k] !== y[k]);
    return [...new Set([...differs(a, b), ...differs(a, c)])];
  };
  const KEYS = { KeyF: 1, KeyE: 1, KeyT: 1, KeyR: 1, KeyZ: 1, KeyC: 1, ControlLeft: 1, AltLeft: 1, Right: 1, Left: 1 };
  const table = async (say, wanted) => { for (const key of Object.keys(KEYS)) { const got = await does(key); check(`${say}: ${key} does ${wanted[key].join() || "nothing"}`, got.join() === wanted[key].join(), got); if (key === "Right" && wanted.Right[0] === "sight") await does("Right"); if (key === "KeyR" && wanted.KeyR.length) await until(async () => !(await now()).reloads, 6000); } };
  const free = { KeyF: [], KeyE: [], KeyT: [], KeyR: [], KeyZ: ["closer"], KeyC: ["low"], ControlLeft: ["low"], AltLeft: ["slow"], Right: ["closer"], Left: ["closer"] };
  await go(0, 10); await table("nothing in hand", free);
  await go(-6, 1.5);
  check("the switch is in reach", !!(await until(() => ev(() => !!window.__forge.it().displays.focus), 4000)));
  const hint = () => page.locator("#forge-use").innerText().catch(() => "");
  check("its hint names both keys", /E \/ F/.test(await hint()), await hint());
  for (const key of ["KeyF", "KeyE"]) check(`nothing in hand, at the switch: ${key} uses it, once`, (await does(key)).join() === "used");
  check("each press used it once", (await now()).used === 2, await ev(() => window.__R.used));

  await go(0, 10);
  for (let i = 0; i < 3 && !(await ev((c) => window.__nswpTest.hold(c), TRIED))?.ok; i++) await wait(400);
  check("the rifle is in hand, with a lamp", !!(await until(() => ev(() => window.__nswpTest.play()?.script === "running" && window.__forge.it().kit.lamps.has("").lamp), 20000)));
  // Pressed at once, before its light is ready: something says so. Pressed again it is off, and once more on; the light comes by itself.
  const early = await ev(() => { const { controls } = window.__nswpTest, { say } = controls; window.__R.said = []; controls.say = (...a) => (window.__R.said.push(a[0]), say(...a)); return window.__forge.it().torch.prepared; });
  await keyboard.press("KeyF"); await wait(60); const once = (await now()).lamp; await keyboard.press("KeyF"); await wait(60); const off = !(await now()).lamp; await keyboard.press("KeyF");
  const twice = await ev(() => ({ prepared: window.__forge.it().torch.prepared, lamp: window.__nswpTest.lit().lamp, said: window.__R.said }));
  check("before its light is ready F turns the flashlight on, off and on, and it says that it is warming up", !early && !twice.prepared && once && off && twice.lamp && twice.said.includes("Flashlight warming up…"), { early, once, off, twice });
  check("and its light comes by itself", !!(await until(() => ev(() => window.__forge.it().torch.shines && window.__nswpTest.lit().lamp), 30000)));
  await keyboard.press("KeyF"); await wait(200); check("then F puts it out", !(await now()).lamp);
  await wait(3200);
  const held = { ...free, KeyF: ["lamp"], KeyT: ["laser"], KeyR: ["reloads"], Right: ["sight"], Left: ["sent"] };
  // One fired first, or there is nothing to reload.
  await does("Left"); await table("the rifle in hand", held);
  await ev(() => window.__nswpTest.lit("", { lamp: false, laser: false }));
  await keyboard.down("AltLeft"); check("walking slowly on Alt, F is still the lamp", (await does("KeyF")).join() === "lamp"); await keyboard.up("AltLeft");
  await keyboard.down("KeyC"); await wait(500); check("crouched, F is still the lamp", (await does("KeyF")).join() === "lamp"); await keyboard.up("KeyC"); await wait(500);
  await go(-6, 1.5); await until(() => ev(() => !!window.__forge.it().displays.focus), 4000); await wait(300);
  check("at the switch, its hint names E alone", /(^|\s)E\s/.test(await hint()) && !/F/.test((await hint()).split("·")[0]), await hint());
  check("the rifle in hand, at the switch: F is the lamp", (await does("KeyF")).join() === "lamp");
  check("the rifle in hand, at the switch: E uses it, once", (await does("KeyE")).join() === "used");
  check("and it was used once more", (await now()).used === 3, await ev(() => window.__R.used));
  await shot("at-the-switch");

  /** Fire once, and where that very shot landed. */
  const fire = async () => {
    const had = (await ev(() => window.__nswpTest.play().landings.map((l) => l.id))); await mouse.down(); await mouse.up();
    return until(async () => (await ev(() => window.__nswpTest.play().landings)).find((l) => !had.includes(l.id)), 4000, 20);
  };
  // Looking closer, then the sight up: the shot is where the dot is.
  const shots = async (say, before) => {
    // Level at the wall 20 m off: coming to a button turned the view.
    await go(0, 0); await before(); await ev(() => window.__nswpTest.face(0, 0)); await wait(200);
    const hit = await fire();
    await wait(500);
    return { off: hit ? +(await ev((p) => window.__R.off(p), hit.at)).toFixed(1) : null, at: hit?.at.map((v) => +v.toFixed(2)), fov: (await ev(() => window.__nswpTest.view())).fov, say };
  };
  const raise = async () => { await mouse.click(640, 400, { button: "right" }); await wait(900); }, lower = async () => { if ((await now()).sight) await mouse.click(640, 400, { button: "right" }); await wait(700); };
  const plain = await shots("sight", raise); await shot("through-the-sight"); await lower();
  const zoomed = await shots("Z", async () => { await keyboard.down("KeyZ"); await wait(600); }); await shot("closer-without-sight"); await keyboard.up("KeyZ"); await wait(400);
  const both = await shots("Z, then sight", async () => { await keyboard.down("KeyZ"); await wait(600); await raise(); }); await shot("closer-then-sight"); await keyboard.up("KeyZ"); await wait(300); await lower();
  const again = await shots("sight, then Z", async () => { await raise(); await keyboard.down("KeyZ"); await wait(600); }); await keyboard.up("KeyZ"); await wait(300); await lower();
  for (const s of [plain, zoomed, both, again]) check(`${s.say}: a shot at 20 m lands under the dot`, s.off !== null && s.off < 14, s);
  check("the sight is as wide after looking closer as without", near(plain.fov, both.fov, .2) && near(plain.fov, again.fov, .2), [plain.fov, both.fov, again.fov]);
  await go(0, 10); check("and all of it over, the view is as wide as ever", near(await viewWide(), wide, .1), [wide, await viewWide()]);

  // Crouched: the thing comes down with the eyes, and its shot begins on this side of a wall.
  await go(0, 10); const tall = await place(); await keyboard.down("KeyC"); await wait(700); const low = await place();
  const drop = tall.eye - low.eye;
  check("crouched, the muzzle and the lamp are as far down as the eyes", drop > .8 && near(tall.muzzle[1] - low.muzzle[1], drop, .02) && near(tall.lamp[1] - low.lamp[1], drop, .02), { drop: +drop.toFixed(3), muzzle: +(tall.muzzle[1] - low.muzzle[1]).toFixed(3), lamp: +(tall.lamp[1] - low.lamp[1]).toFixed(3) });
  await keyboard.up("KeyC"); await wait(500);
  const against = async (x, crouch) => {
    await go(x, .8); await keyboard.down("KeyW"); await wait(500); await keyboard.up("KeyW"); if (crouch) { await keyboard.down("KeyC"); await wait(700); }
    const p = await place(), hit = await fire(); await wait(300);
    await shot(`against-${x}-${crouch ? "crouched" : "standing"}`); if (crouch) { await keyboard.up("KeyC"); await wait(500); }
    const at = hit?.at;
    return { eyeZ: +p.z.toFixed(2), muzzleZ: p.muzzle[2], muzzleY: +(p.muzzle[1]).toFixed(2), lands: at?.map((v) => +v.toFixed(2)) };
  };
  for (const crouch of [false, true]) { const r = await against(18, crouch); check(`${crouch ? "crouched" : "standing"} against a thin wall, its muzzle through it, the shot stops on this side`, r.muzzleZ < -.05 && r.lands?.[2] > 0, r); }
  const over = await against(12, false), into = await against(12, true);
  check("standing at a wall of 0.65 m the shot goes over it", over.lands?.[2] < -19, over);
  check("crouched there, with the eyes over it and the thing below its top, the shot stops on this side", into.lands?.[2] > 0, into);
  check("no page errors", !errors.length, errors);
} catch (e) { bad++; console.log("STOPPED", String(e.stack ?? e).slice(0, 900)); await shot("stopped").catch(() => {}); }
await browser.close();
console.log(bad ? `forge-rifle-lamp: ${bad} failed` : "forge-rifle-lamp: as expected");
process.exit(bad ? 1 : 0);
