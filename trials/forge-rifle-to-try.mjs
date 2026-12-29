// The build that lets somebody try the rifle before its item is signed for good (sites/forge/rifle-to-try.mjs): as a visitor has it, with
// nothing of a trial in the page.
//
//   node --import tsx sites/forge/build.mjs --tree-gen --quest-tour --rifle-to-try=https://<a preview>/<folder>/
//   node trials/forge-rifle-to-try.mjs <folder built> <out> <a build without the switch> [desk|headset|elsewhere|without|account|guest|light|light-headset|lamp|lamp-headset|warm|warm-headset|warm-headset-late|leave …]      about six minutes
//
// The page is served at the address it was built for, by its own rules, with the other build at the top of that site as the preview it stands
// beside. Every other address is shut, and what goes to a relay is written down. `desk`: pressed on the desk it is in hand, fires all it has,
// reloads, F and T turn its lamp and laser on and off, it is put away and taken again. `headset`: taken by hand, the same with the
// controllers. `elsewhere`: the same files at another address offer no rifle. `without`: nor does the other build, at this one.
// `account`, `guest`: somebody signed in comes through a door, takes it, fires, puts it away, leaves with it in hand and comes back. Their key, their bag, the
// sign-in address and the relays are made up here, and willing: they would take and sign whatever is asked. Nothing may name the rifle to any of them.
// `light`, `light-headset`: the room has its finished light, its evening and its close-up walls, as the other build's guard quarters have, and looks
// like them from the same places (pictures of both side by side). `lamp`, `lamp-headset`: the flashlight in that light, with the room's lamps on and
// out, each beside the same without it.
// `warm`, `warm-headset`, `warm-headset-late` (into VR once it is ready): the flashlight's light is made ready while the rifle still lies there, so it shines at the first press; with how long that
// took, and how even the pictures were meanwhile. `laser`: walked, turned and reloaded with the laser on, its beam begins at its lens in every picture
// that is drawn, and goes the way a reload turns the gun. `leave`: nothing is asked when the page is left after walking and firing, but with Ctrl down it is.
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { randomBytes } from "node:crypto";
import { extname, join, resolve, sep } from "node:path";
import { chromium } from "playwright-core";
import * as core from "../packages/core/dist/index.js";
import { ROOT, GRAPHICS, SEALED, fulfill, siteRules } from "./lib.mjs";

const [distArg, outArg, plainArg, ...asked] = process.argv.slice(2);
if (!plainArg) throw Error("Say the folder built, where pictures go, and a build without the switch.");
const dist = resolve(distArg), out = resolve(outArg), plain = resolve(plainArg), cases = asked.length ? asked : ["desk", "headset", "elsewhere", "without", "account", "guest", "light", "light-headset", "lamp", "lamp-headset", "warm", "warm-headset", "warm-headset-late", "leave"], headers = siteRules(dist), plainHeaders = siteRules(plain);
const folder = readdirSync(dist).find((n) => existsSync(join(dist, n, "beside.js"))), at = /(https:\/\/[a-z0-9.-]+)\/[a-z0-9-]+\/(?=items\/[0-9a-f]{64}\.glb)/;
const code = ["app.js", ...readdirSync(join(dist, folder, "chunks")).map((n) => "chunks/" + n)].map((n) => readFileSync(join(dist, folder, n), "utf8")).find((c) => at.test(c)) ?? "";
const model = at.exec(code)?.[1], maker = /pubkey:\s*"([0-9a-f]{64})"/.exec(code)?.[1];
const reloadSound = JSON.parse(readFileSync(join(ROOT, "sites/items/drafts.json"), "utf8")).find((i) => i.d === "rifle").sounds.reload.sha256;
if (!model || !maker) throw Error("This build carries no rifle to try.");
mkdirSync(out, { recursive: true });
const types = { ".html": "text/html", ".js": "text/javascript", ".json": "application/json", ".css": "text/css", ".webp": "image/webp", ".png": "image/png", ".jpg": "image/jpeg", ".ogg": "audio/ogg", ".glb": "model/gltf-binary", ".svg": "image/svg+xml", ".wasm": "application/wasm" };
let bad = 0;
/** The made-up sign-in address in its frame: who is signed in, and a hand that signs any bag it is asked for. */
const signIn = "https://bitlogin.network", signerPage = `<!doctype html><meta charset="utf-8"><script>
const say = (m) => parent.postMessage({ nswp: "nswp-signer", v: 1, ...m }, ${JSON.stringify(model)});
const state = async (id) => { const me = await window.__who(); say({ t: "state", ...(id ? { id } : {}), unlocked: true, remembered: true, offers: ["follows", "messages", "items"], ...me }); };
addEventListener("message", async (e) => {
  const d = e.data;
  if (e.origin !== ${JSON.stringify(model)} || !d || d.nswp !== "nswp-signer") return;
  await window.__asked(JSON.stringify(d));
  if (d.t === "state") return state(d.id);
  if (d.t === "have") return say({ t: "none", id: d.id });
  if (d.t === "bagAdd") return say({ id: d.id, t: "bagAdded", event: JSON.parse(await window.__bagAdd(d.item)) });
  if (d.t === "pass") return say({ t: "refused", id: d.id });
});
state().then(() => say({ t: "ready" }));
</script>`;
const check = (good, text, got) => { console.log((good ? "ok   " : "FAIL ") + text + (good || got === undefined ? "" : ": " + JSON.stringify(got))); if (!good) bad++; };
const browser = await chromium.launch({ channel: "chrome", headless: true, args: [...SEALED(), ...GRAPHICS, "--mute-audio"] });

const QUEST = "Mozilla/5.0 (X11; Linux x86_64; Quest 3S) AppleWebKit/537.36 (KHTML, like Gecko) OculusBrowser/41.0 Chrome/146.0.0.0 VR Safari/537.36";
const spots = { bunk: [4.9, 7.2, 16, -12], desk: [5, 6.5, 270, -20], locker: [5.7, 7, 333, -10] };
/** Two pictures side by side, and how far apart their upper part is: the middle difference of a point, of 255. */
async function beside(page, a, b, file, upper = 1) {
  const got = await page.evaluate(async ({ two, upper }) => {
    const maps = await Promise.all(two.map(async (t) => createImageBitmap(new Blob([Uint8Array.from(atob(t), (c) => c.charCodeAt(0))], { type: "image/png" }))));
    const { width: w, height: h } = maps[0], c = new OffscreenCanvas(w * 2, h), g = c.getContext("2d", { willReadFrequently: true });
    maps.forEach((m, i) => g.drawImage(m, i * w, 0));
    const [x, y] = [g.getImageData(0, 0, w, h).data, g.getImageData(w, 0, w, h).data];
    let sum = 0; const n = w * 4 * Math.floor(h * upper); for (let i = 0; i < n; i++) if (i % 4 < 3) sum += Math.abs(x[i] - y[i]);
    const bytes = new Uint8Array(await (await c.convertToBlob({ type: "image/png" })).arrayBuffer());
    let text = ""; for (let i = 0; i < bytes.length; i += 30000) text += String.fromCharCode(...bytes.subarray(i, i + 30000));
    return { apart: sum / ((n / 4) * 3), picture: btoa(text) };
  }, { two: [a, b].map((p) => p.toString("base64")), upper });
  writeFileSync(file, Buffer.from(got.picture, "base64"));
  return got.apart;
}
async function run(name) {
  const headset = name.includes("headset"), origin = name === "elsewhere" ? "https://forge.bitblocks.network" : model;
  const ctx = await browser.newContext({ serviceWorkers: "block", viewport: name.startsWith("light") || name.startsWith("lamp") ? { width: 1280, height: 800 } : { width: 1100, height: 700 }, ...(headset && { userAgent: QUEST }) }), told = [], faults = [], top = new Set(), got = new Set();
  if (headset) await ctx.addInitScript(readFileSync(join(ROOT, "node_modules/iwer/build/iwer.min.js"), "utf8") + "; window.__xr=new IWER.XRDevice(IWER.metaQuest3,{stereoEnabled:true}); window.__xr.installRuntime({forceInstall:true});");
  await ctx.addInitScript(() => { if (!matchMedia("(pointer: coarse)").matches) { const media = window.matchMedia.bind(window); window.matchMedia = (q) => (/pointer:\s*fine/.test(q) ? media("all") : media(q)); } });
  // Somebody signed in, with a bag of their own on the relays: one thing in it, which isn't the rifle.
  const signed = name === "account" || name === "guest", secret = randomBytes(32), pubkey = core.getPublicKey(secret), asked = [], relay = [];
  const bags = () => relay.filter((e) => e.kind === core.BAG_KIND && e.pubkey === pubkey);
  if (signed) {
    relay.push(core.finalizeEvent(core.changeBag(null, { add: `${core.ITEM_KIND}:${"ab".repeat(32)}:kettle`, now: Math.floor(Date.now() / 1000) - 3600, fromNothing: true }), secret));
    await ctx.exposeFunction("__who", () => ({ pubkey, name: "Trial visitor", more: ["items"], ...(name === "guest" ? { guest: true } : {}) }));
    await ctx.exposeFunction("__asked", (m) => void asked.push(m));
    await ctx.exposeFunction("__bagAdd", (item) => JSON.stringify(core.finalizeEvent(core.changeBag(core.newestBag(bags(), pubkey), { add: item, now: Math.floor(Date.now() / 1000) }), secret)));
  }
  const bagWas = JSON.stringify(bags());
  await ctx.routeWebSocket(/^wss?:\/\//, (ws) => ws.onMessage((raw) => {
    told.push(String(raw));
    try {
      const m = JSON.parse(String(raw));
      if (m[0] === "EVENT") { relay.push(m[1]); ws.send(JSON.stringify(["OK", m[1].id, true, ""])); }
      if (m[0] !== "REQ") return;
      for (const f of m.slice(2)) for (const e of relay) if ((!f.kinds || f.kinds.includes(e.kind)) && (!f.authors || f.authors.includes(e.pubkey))) ws.send(JSON.stringify(["EVENT", m[1], e]));
      ws.send(JSON.stringify(["EOSE", m[1]]));
    } catch { /* not a relay's */ }
  }));
  await ctx.route("**/*", (route) => {
    const url = new URL(route.request().url());
    if (["blob:", "data:"].includes(url.protocol)) return route.continue();
    if (signed && url.origin === signIn && url.pathname === "/signer/") return route.fulfill({ contentType: "text/html", body: signerPage });
    if (url.origin !== origin) return route.abort();
    const beside = url.pathname.startsWith(`/${folder}/`), from = beside ? dist : plain;
    if (!beside && name !== "without") top.add(url.pathname);
    const file = resolve(from, "." + url.pathname + (url.pathname.endsWith("/") ? "index.html" : ""));
    if (!file.startsWith(from + sep) || !existsSync(file)) { faults.push("not there: " + url.pathname); return route.fulfill({ status: 404, body: "" }); }
    got.add(url.pathname);
    // With the trial's own handle on the Forge.
    return fulfill(route, { headers: (beside ? headers : plainHeaders)(url.pathname), contentType: types[extname(file)] ?? "application/octet-stream", body: file.endsWith("/app.js") ? readFileSync(file, "utf8").replace(/groundHere:\(\)=>([\w$]+)\?\./, "theForge:()=>$1,$&") : readFileSync(file) });
  });
  const page = await ctx.newPage(), ev = (fn, arg) => page.evaluate(fn, arg), wait = (ms) => page.waitForTimeout(ms);
  page.on("pageerror", (e) => faults.push(String(e).slice(0, 300)));
  page.on("console", (m) => { if (/Content Security|Shader Error|world frame:|item|refused/i.test(m.text()) && ["error", "warning"].includes(m.type()) && !/ERR_FAILED/.test(m.text())) faults.push(m.text().slice(0, 300)); });
  const until = async (ask, ms = 20000) => { const end = Date.now() + ms; for (;;) { const got = await Promise.resolve().then(ask).catch(() => null); if (got || Date.now() > end) return got; await wait(100); } };
  const lies = () => ev(() => window.__nswpTest.thing("nswp-laid-rifle")), play = () => ev(() => window.__nswpTest.play()), words = async () => (await play())?.words, lit = () => ev(() => window.__nswpTest.lit());
  const shot = (n) => page.screenshot({ path: join(out, `${name}-${n}.png`) });
  const button = async (side, id, ms = 150) => { await ev(([s, b]) => window.__xr.controllers[s].updateButtonValue(b, 1), [side, id]); await wait(ms); await ev(([s, b]) => window.__xr.controllers[s].updateButtonValue(b, 0), [side, id]); await wait(150); };
  try {
    const door = signed ? core.buildArrivalUrl(`${origin}/${folder}/`, { airlock: "https://portal.bitblocks.network/go/", signer: signIn }) : `${origin}/${folder}/`;
    await page.goto(name === "without" ? origin + "/?tour=guard" : door, { waitUntil: "load" });
    await page.waitForFunction((n) => (n === "elsewhere" ? window.__nswpTest?.state.ready : window.__nswpTest?.state["forge-ready"]), name, { timeout: 90_000 });
    if (name === "elsewhere" || name === "without") {
      await wait(5000);
      check(!(await lies()) && !(await ev(() => window.__nswpTest.controls.all?.().some((a) => /^bag-offer/.test(a.id)))), `${name}: no rifle is offered`);
      check(![...got].some((p) => p.includes("/items/")), `${name}: and none of its files is asked for`);
      await shot("1");
      // That what goes to a relay is really seen here: one question, asked from the page.
      if (name === "without") check(await ev(() => new Promise((done) => { const w = new WebSocket("wss://relay.example"); w.onopen = () => w.send('["REQ","seen",{}]'); w.onmessage = () => done(true); setTimeout(() => done(false), 4000); })) && told.some((m) => m.includes('"seen"')), "without: a question to a relay would have been seen");
      return;
    }
    const vr = async () => { await ev(() => window.__nswpTest.controls.run("vr")); await until(() => ev(() => window.__nswpTest.state.xr === "presenting")); await ev(() => { window.__xr.position.set(0, 1.6, 0); window.__xr.controllers.right.position.set(.3, .8, .1); window.__xr.controllers.left.position.set(-.3, .8, .1); }); };
    const stand = async (spot) => { await ev(([x, z, yaw, pitch]) => { window.__nswpTest.teleport(x, z); window.__nswpTest.face(yaw, pitch); }, spot); await wait(1500); };
    /** The room's light as the page has it: finished ahead, which of its two, the evening's flicker, beams and dust, and the walls' close-up detail. */
    const light = () => ev(() => { const f = window.__forge.theForge(), { evening, close } = f.group.userData; return { finished: f.blockout.placeLit === true, which: f.blockout.coatings.shade.rooms.place.mood, evening: evening?.on === true && evening.inPlace === true, walls: close?.on === true, sheets: window.__nswpTest.state["forge-fine"]?.state }; });
    const settled = () => until(async () => { const l = await light(); return l.finished && l.evening && l.sheets === "drawn" && l; }, 20000);
    /** A row of the menu pressed until it says what it should: its words change a moment after the press. */
    const set = async (id, end) => {
      const said = () => ev((id) => { const r = window.__nswpTest.controls.view().sections.flatMap((x) => x.items).find((r) => r.id === id); return (typeof r?.label === "function" ? r.label() : r?.label) ?? ""; }, id);
      for (let i = 0; i < 8 && !(await said()).endsWith(end); i++) { await ev((id) => window.__nswpTest.controls.run(id), id); await wait(100); }
      const now = await said(); check(now.endsWith(end), `${name}: ${now || id + " isn't in the menu"}`);
    };
    /** The failing bulb held still, once the light has been read as it comes: two pictures a moment apart differ by its flicker alone. */
    const steady = () => set("fg-evening-flicker", "Steady");
    if (name.startsWith("light")) {
      if (headset) await vr();
      const here = await settled(), pictures = {};
      check(!!here && here.which === "evening" && here.walls, `${name}: the room's finished light, its evening and its close-up walls are on`, await light());
      await steady();
      for (const [n, spot] of Object.entries(spots)) { await stand(spot); pictures[n] = await page.screenshot(); }
      await page.goto(origin + "/?tour=guard", { waitUntil: "load" });
      await page.waitForFunction(() => window.__nswpTest?.state["forge-ready"], undefined, { timeout: 90_000 });
      if (headset) await vr();
      const there = await settled();
      check(JSON.stringify(here) === JSON.stringify(there), `${name}: just as the other build's guard quarters have them (${JSON.stringify(there)})`, here);
      await steady();
      for (const [n, spot] of Object.entries(spots)) {
        await stand(spot);
        // The upper half: under it lie the rifle, which is another model where it is only looked at, and the page's first notes.
        const apart = await beside(page, pictures[n], await page.screenshot(), join(out, `${name}-${n}-here-and-there.png`), .5);
        check(apart < 4, `${name}: ${n}, from the same place, looks the same (${apart.toFixed(2)} of 255 apart)`);
      }
      return;
    }
    if (name.startsWith("warm")) {
      if (name === "warm-headset") await vr();
      // One picture after the other, and in which of them the light was ready, the rifle in hand, and the light on. It is pressed as soon as it is in hand.
      await ev(() => {
        const f = window.__forge.theForge(), { torch } = f, { before } = torch, w = (window.__warm = { from: performance.now(), pictures: [] });
        torch.before = function (...a) {
          before.apply(this, a);
          if (!a[5]) return;
          const now = performance.now() - w.from, { lamp } = f.kit.lamps.has("");
          w.pictures.push(now);
          if (this.prepared) w.ready ??= now;
          if (lamp && w.inHand === undefined) { w.inHand = now; setTimeout(() => window.__nswpTest.lit("", { lamp: true })); }
          if (this.shines) w.shines ??= now;
        };
      });
    }
    const at = (await until(lies, 30000))?.world;
    check(!!at, `${name}: the rifle lies on the desk`);
    if (!at) return;
    if (name.startsWith("warm")) {
      // Stood there and looked for a while, as anyone does before they reach for it.
      const early = await until(() => ev(() => window.__warm.ready), 12000), gaps = await ev(() => window.__warm.pictures.map((t, i, all) => t - (all[i - 1] ?? 0)));
      console.log(`     ${name}: ${gaps.length} pictures while it lay there, the longest ${gaps.slice(1).sort((a, b) => b - a).slice(0, 5).map(Math.round).join(", ")} ms; ${gaps.filter((g) => g > 50).length} over 50 ms`);
      check(!!early, `${name}: the light is ready before the rifle is taken${early ? `, ${(early / 1000).toFixed(1)} s after the room` : ""}`);
    }
    let presses = 0;
    /** Taken off the desk as a person does it: with the dot of the view on it and a click, or by hand. The first press may only ask. */
    const take = async () => {
      presses = 0;
      if (headset) {
        await ev(([x, , z]) => { window.__nswpTest.teleport(x, z + .55); window.__nswpTest.face(0, 0); }, at);
        await wait(1200);
        for (; presses < 4 && (await lies()); presses++) {
          await ev((p) => { const c = window.__xr.controllers; c.right.position.set(p[0], p[1] + .03, p[2]); c.right.quaternion.set(-.38, 0, 0, .925); c.left.position.set(-.3, .9, .05); }, (await lies()).local);
          await wait(500); await button("right", "squeeze", 250); await wait(1200);
        }
      } else {
        await ev(([x, , z]) => { window.__nswpTest.teleport(x + .15, z + .95); window.__nswpTest.face(2, 0); }, at);
        await page.mouse.move(550, 350 + 38 * Math.PI / 180 / .0022, { steps: 4 }); await wait(900);
        for (; presses < 4 && (await lies()); presses++) { await page.mouse.down(); await page.mouse.up(); await wait(1200); }
      }
      return until(async () => (await play())?.script === "running" && !(await lies()), 8000);
    };
    const ready = async () => {
      if (headset) await ev(() => { const c = window.__xr.controllers; c.right.position.set(.1, 1.36, -.3); c.right.quaternion.set(-.087, 0, 0, .996); c.left.position.set(.02, 1.35, -.62); c.left.quaternion.set(-.087, 0, 0, .996); });
      else await page.mouse.move(550, 350, { steps: 4 });
    };
    const fire = async () => { if (headset) await button("right", "trigger", 60); else { await page.mouse.down(); await page.mouse.up(); } };
    if (name === "leave") {
      const asks = [], leaving = async () => { const had = asks.length; await page.close({ runBeforeUnload: true }).catch(() => {}); await new Promise((done) => setTimeout(done, 700)); return { asked: asks.length > had, closed: page.isClosed() }; };
      const wouldAsk = () => ev(() => !dispatchEvent(new Event("beforeunload", { cancelable: true })));
      page.on("dialog", (d) => { asks.push(d.type()); void d.dismiss(); });
      await ev(() => window.__nswpTest.face(120, 0)); await page.mouse.move(550, 350); await page.mouse.down(); await page.mouse.up(); await wait(800);
      await page.keyboard.down("KeyW"); await wait(300); await page.keyboard.up("KeyW");
      check(!(await wouldAsk()), "leave: after a click and a walk nothing would be asked");
      await page.keyboard.down("ControlLeft"); check((await leaving()).asked && !page.isClosed(), "leave: closed with Ctrl down, it asks, and the page stays");
      await page.keyboard.up("ControlLeft"); check(!(await wouldAsk()), "leave: Ctrl let go, nothing would be asked");
      await page.keyboard.down("ControlLeft"); check(await wouldAsk(), "leave: Ctrl down again, it would"); await ev(() => dispatchEvent(new Event("blur"))); check(!(await wouldAsk()), "leave: the window has lost the keys, and nothing would be asked"); await page.keyboard.up("ControlLeft");
      // The question took the mouse from the page, which is Escape to the kit: whoever stays is in the menu, and Escape closes it.
      check(await until(() => ev(() => window.__nswpTest.hud.open), 3000), "leave: whoever stayed finds the menu open"); await wait(300); await page.keyboard.press("Escape");
      check(await until(() => ev(() => !window.__nswpTest.hud.open), 3000), "leave: and Escape closes it"); await wait(1500);
      await page.mouse.move(550, 350); await page.mouse.down(); await page.mouse.up(); await wait(800);
      check(await take(), "leave: the rifle is in hand"); await fire(); await wait(300); check((await play()).sent > 0, "leave: and fired");
      const end = await leaving(); check(!end.asked && end.closed, "leave: walked, taken, fired and closed: nothing is asked", end);
      return;
    }
    if (headset) {
      if (!(await ev(() => window.__nswpTest.state.xr === "presenting"))) await ev(() => window.__nswpTest.controls.run("vr"));
      check(await until(() => ev(() => window.__nswpTest.state.xr === "presenting")), "headset: in the made-up headset");
      await ev(() => window.__xr.position.set(0, 1.6, 0));
    } else {
      await ev(() => window.__nswpTest.face(120, 0)); await page.mouse.move(550, 350); await page.mouse.down(); await page.mouse.up(); await wait(800);
    }
    check(await take(), `${name}: taken off the desk it is in hand, its script runs and the desk is empty (${presses} presses)`, await play());
    if (name.startsWith("warm")) {
      const lit = await until(() => ev(() => window.__warm.shines), 30000), w = await ev(() => window.__warm), after = lit - w.inHand;
      console.log(`     ${name}: ready ${((w.ready - w.inHand) / 1000).toFixed(1)} s after it was in hand; the longest picture in the second and a half after the press ${Math.round(Math.max(...w.pictures.map((t, i) => (t > w.inHand && t < w.inHand + 1500 ? t - w.pictures[i - 1] : 0))))} ms`);
      const even = (from, to) => { const g = w.pictures.flatMap((t, i, all) => (i && t > from && t <= to ? [t - all[i - 1]] : [])).sort((a, b) => b - a); return `${g.length} pictures, half of them under ${Math.round(g[g.length >> 1])} ms, ${g.filter((x) => x > 50).length} over 50, the longest ${g.slice(0, 3).map(Math.round).join(", ")}`; };
      const early = w.ready < w.inHand;
      console.log(`     ${name}: while the light is made, ${early ? "before" : "after"} it is taken: ${even(early ? 0 : w.inHand, w.ready)}; in the 3 s ${early ? "after that" : "before that"}: ${early ? even(w.ready, Math.min(w.inHand, w.ready + 3000)) : even(w.inHand - 3000, w.inHand)}`);
      check(after < 250, `${name}: pressed as soon as it is in hand, it shines at once (${Math.round(after)} ms)`);
      return;
    }
    if (name.startsWith("lamp")) {
      await ready(); await settled();
      for (const dark of [false, true]) {
        if (dark) {
          // Its lamps out: the finished light taken down to a twentieth, in the pictures it is kept in, and the evening's beams off.
          await ev(() => {
            const f = window.__forge.theForge(), m = f.blockout.coatings.shade.rooms.place.shown, low = 24 / (2 ** 10 - 1), to = Uint8Array.from({ length: 256 }, (_, v) => Math.round((Math.log2(((2 ** ((10 * v) / 255) - 1) * low * .05) / low + 1) / 10) * 255));
            for (const t of [m.walls, m.pieces, m.sky]) { const d = t.image.data; for (let i = 0; i < d.length; i++) if (i % 4 < 3) d[i] = to[d[i]]; t.needsUpdate = true; }
            const b = f.blockout, s = b.state; s.atmosphere = { clouds: 32, scale: 55, speed: 0, haze: 24, shadows: true, ...s.atmosphere, minutes: 1410 }; b.atmosphere.apply(s, b.water.sky, b.water.sunlight);
          });
          for (const id of ["fg-evening-tube", "fg-evening-spot", "fg-evening-window", "fg-evening-dust"]) await set(id, "Off");
          await steady(); await wait(1200);
        }
        for (const [n, spot] of Object.entries(headset ? { bunk: spots.bunk } : spots)) {
          await stand(spot); await ev(() => window.__nswpTest.lit("", { lamp: true })); await wait(1200);
          const lamp = await page.screenshot(); await ev(() => window.__nswpTest.lit("", { lamp: false })); await wait(700);
          const apart = await beside(page, lamp, await page.screenshot(), join(out, `${name}-${n}-${dark ? "dark" : "lamps-on"}.png`));
          check(apart > (dark ? 2 : .5), `${name}: ${n}, ${dark ? "in the dark" : "with the room's lamps on"}, the flashlight shows (${apart.toFixed(2)} of 255)`);
        }
      }
      return;
    }
    if (signed) {
      const here = () => ev(() => window.__nswpTest.signer()?.state === "unlocked"), away = () => ev((m) => [`bag-offer-${m}-rifle`, `bag-${m}-rifle`].some((id) => window.__nswpTest.controls.run(id)), maker.slice(0, 8));
      check(await until(here), `${name}: they are signed in here`);
      await ready(); await wait(500);
      const sent = (await play()).sent; await fire();
      check(await until(async () => (await play()).sent > sent, 3000), `${name}: it fires`);
      check((await away()) && (await until(lies, 6000)), `${name}: put away, it lies on the desk again`);
      check(await take(), `${name}: taken again, and they leave with it in hand`);
      await wait(5000);
      await page.goto(origin + "/?tour=guard", { waitUntil: "load" });
      await page.waitForFunction(() => window.__nswpTest?.state["forge-ready"], undefined, { timeout: 90_000 });
      check((await until(here)) && !(await play())?.item, `${name}: the next page knows them, and has no rifle in their hand`, await play());
      await wait(4000);
      // Another arrival, not only another fragment of the same page.
      await page.goto(door, { waitUntil: "load" });
      await page.waitForFunction(() => window.__nswpTest?.state["forge-ready"], undefined, { timeout: 90_000 });
      check((await until(here)) && (await until(lies, 20000)), `${name}: back again, it lies on the desk`);
      await wait(5000);
      const kept = await ev((k) => [localStorage.getItem("nswp:bag:" + k), Object.entries(localStorage).concat(Object.entries(sessionStorage)).flat().join(" ")], pubkey);
      check(JSON.stringify(bags()) === bagWas, `${name}: their bag on the relays is byte for byte what it was`, bags().map((b) => core.bagIn(b)));
      check(!kept[0] || `[${kept[0]}]` === bagWas, `${name}: and so is the copy on their device`);
      check(!kept[1].includes(`${maker}:rifle`), `${name}: nothing kept in the browser would bring it anywhere`);
      check(!asked.some((m) => m.includes(maker)), `${name}: the sign-in address was never told of it (${asked.length} messages)`, asked.filter((m) => m.includes(maker)).slice(0, 1).map((m) => m.slice(0, 160)));
      check(told.some((m) => m.startsWith('["REQ"') && m.includes(pubkey) && m.includes(`${core.BAG_KIND}`)), `${name}: their bag was looked for on the next page, so the made-up relays were heard`);
      return;
    }
    if (name === "laser") {
      await ready(); await ev(() => { window.__nswpTest.teleport(4.9, 7.2); window.__nswpTest.face(16, -8); }); await page.keyboard.press("t"); await wait(2500); await shot("1-still");
      check((await lit()).laser, "laser: it is on");
      // In each picture, as it was drawn: how far the beam's first point is from the lens, on the screen and in the world, and the beam's way against the gun's.
      await ev(() => {
        const f = window.__forge.theForge(); let scene = f.group; while (scene.parent) scene = scene.parent;
        const before = scene.onAfterRender, seen = (window.__beam = []);
        scene.onAfterRender = function (renderer, s, camera, ...more) {
          before.call(this, renderer, s, camera, ...more);
          if (renderer.getRenderTarget() && !renderer.xr.isPresenting) return;
          const lamp = f.kit.lamps.lasers.find((l) => l.own), beam = s.children.find((c) => c.isMesh && c.visible && c.geometry.getAttribute("position")?.count === 18), lens = lamp?.model.getObjectByName("laser");
          if (!lens || !beam) return void seen.push(null);
          const at = beam.geometry.getAttribute("position"), V = camera.position.constructor, from = new V().fromBufferAttribute(at, 1), to = new V().fromBufferAttribute(at, 16), here = new V().setFromMatrixPosition(lens.matrixWorld);
          const e = lens.matrixWorld.elements, way = new V(-e[8], -e[9], -e[10]).normalize(), eye = new V().setFromMatrixPosition(camera.matrixWorld), a = from.clone().project(camera), b = here.clone().project(camera);
          seen.push({ off: from.distanceTo(here), px: Math.hypot((a.x - b.x) * innerWidth, (a.y - b.y) * innerHeight) / 2, turn: (to.sub(from).normalize().angleTo(way) * 180) / Math.PI, eye: eye.toArray(), way: way.toArray() });
        };
      });
      const measured = async (what, more = () => true) => {
        const all = (await ev(() => window.__beam.splice(0))), got = all.filter(Boolean), most = (k) => Math.max(...got.map((x) => x[k]));
        const walked = got.length ? Math.hypot(...got[0].eye.map((x, i) => x - got.at(-1).eye[i])) : 0;
        check(got.length > 5 && got.length === all.length && most("off") < 1e-3 && most("px") < .5 && more(got, walked), `laser: ${what}, its beam begins at its lens in all ${got.length} pictures (${(most("off") * 1000).toFixed(2)} mm, ${most("px").toFixed(2)} px off at the most; ${walked.toFixed(1)} m walked)`, { of: all.length });
        return got;
      };
      await wait(500); await measured("standing");
      await page.keyboard.down("KeyS"); await wait(500); await shot("2-walking"); await wait(400); await page.keyboard.up("KeyS"); await page.keyboard.down("KeyD"); await wait(700); await shot("3-walking-aside"); await page.keyboard.up("KeyD");
      await measured("walking", (_, walked) => walked > .5);
      for (let i = 0; i < 14; i++) { await page.mouse.move(550 + (i % 2 ? 160 : -160), 350, { steps: 5 }); if (i === 7) await shot("4-turning"); }
      await measured("turning about", (got) => got.some((x) => Math.hypot(...x.way.map((v, i) => v - got[0].way[i])) > .1));
      await page.mouse.move(550, 350, { steps: 5 }); await fire(); await wait(400); await measured("firing");
      await page.keyboard.press("r"); await wait(500); await shot("5-reloading"); await wait(500); await shot("6-reloading"); await wait(500); await shot("7-reloading"); await wait(1500);
      const got = await measured("reloading"), level = got[0].way, tipped = got.filter((x) => Math.acos(Math.min(1, x.way.reduce((s, v, i) => s + v * level[i], 0))) * 180 / Math.PI > 8);
      check(tipped.length > 5 && Math.max(...tipped.map((x) => x.turn)) < 1, `laser: while the gun is tipped up, the beam goes the way it points (${Math.max(...tipped.map((x) => x.turn)).toFixed(1)} degrees off at the most, in ${tipped.length} pictures)`);
      await shot("8-reloaded");
      return;
    }
    // By the bunk, looking at it.
    await ready(); await ev(() => { window.__nswpTest.teleport(4.9, 7.2); window.__nswpTest.face(16, -12); }); await wait(4000); await shot("2-in-hand");
    const full = await words(), first = await play();
    for (let i = 0; i < 40 && /^[1-9]/.test((await words()) ?? ""); i++) { await fire(); if (i === 3 || i === 7) await shot(`3-firing-${i + 1}`); await wait(headset ? 40 : 190); }
    const after = await play();
    check(after.sent - first.sent === 30, `${name}: thirty presses that count, thirty rounds (${full} to ${after.words})`, after.sent - first.sent);
    check(after.strikes?.marks > 0 && after.heard.some((h) => h.startsWith("shot")) && after.heard.some((h) => h.startsWith("case")), `${name}: marks where they struck, the shot and its case heard`, { strikes: after.strikes, heard: after.heard });
    await shot("4-marks");
    // The last round spent, it may reload by itself; else as a person does.
    if (!/Reload/.test((await words()) ?? "")) { if (headset) await button("right", "b-button"); else await page.keyboard.press("r"); }
    await wait(700); await shot("5-reloading");
    check(await until(async () => (await words()) === full, 9000), `${name}: reloaded (${await words()})`);
    check([...got].some((p) => p.includes(reloadSound)), `${name}: with the reload sound the owner chose`);
    const press = async (what) => {
      if (headset) { await button("left", "trigger"); return; }
      await page.keyboard.press(what);
    };
    if (headset) { await ev(() => { const g = window.__nswpTest.thing("laser")?.local; if (g) window.__xr.controllers.left.position.set(g[0] - .03, g[1] - .05, g[2] + .19); }); await wait(500); }
    const round = [], look = async (n) => { await wait(n ? 2200 : 300); const l = await lit(); round.push([l.lamp, l.laser].map(Number).join("")); if (n) await shot(n); };
    if (headset) { await press(); await look("6-flashlight"); await press(); await look("7-laser"); await press(); await look("8-both"); await press(); await look(); }
    else { await press("f"); await look("6-flashlight"); await press("t"); await look("8-both"); await press("f"); await look("7-laser"); await press("t"); await look(); }
    check(round.join() === (headset ? "10,01,11,00" : "10,11,01,00"), `${name}: flashlight and laser on and off, by ${headset ? "the front hand's trigger" : "F and T"}`, round);
    // Put away as from the Bag: a press on its tile there.
    const away = await ev((m) => [`bag-offer-${m}-rifle`, `bag-${m}-rifle`].some((id) => window.__nswpTest.controls.run(id)), maker.slice(0, 8));
    check(away && (await until(lies, 6000)) && !(await play())?.item, `${name}: put away, it lies on the desk again`, await play());
    check(await take(), `${name}: and is taken up again (${presses} presses)`, await play());
    await ready(); await wait(600);
    const again = (await play()).sent; await fire();
    check(await until(async () => (await play()).sent > again, 3000), `${name}: and fires again`);
  } catch (e) { check(false, `${name}: ${String(e.message).split("\n")[0]}`); }
  finally {
    check(!faults.length, `${name}: no fault in the page`, faults.slice(0, 2));
    if (top.size) console.log(`     ${name}: asked for from the preview it stands beside: ${[...top].join(" ")}`);
    check(!told.some((m) => m.includes(maker)), `${name}: no relay heard of the key it is signed with (${told.length} messages went out)`);
    check(!told.some((m) => m.startsWith('["EVENT"')), `${name}: nothing was sent to a relay to keep`, told.filter((m) => m.startsWith('["EVENT"')).slice(0, 1).map((m) => m.slice(0, 200)));
    await ctx.close();
  }
}
try { for (const name of cases) await run(name); } finally { await browser.close(); }
console.log(bad ? `${bad} failed` : "The rifle can be tried from this build's own files.");
process.exit(bad ? 1 : 0);
