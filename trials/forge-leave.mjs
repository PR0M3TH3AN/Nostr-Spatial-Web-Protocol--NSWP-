// "Leave site?" comes only while leaving would lose something: not for a fresh, a changed and kept, or a saved world, but for a line
// being drawn, a change this device couldn't keep, and a comment that isn't saved. A guest; no outside network.
// node --import tsx trials/forge-leave.mjs      (after building Forge; DIST=<folder>)
import { readFileSync, existsSync } from "node:fs";
import { join, extname, normalize, resolve } from "node:path";
import { chromium } from "playwright-core";
import { ROOT, SEALED, GRAPHICS, siteRules, fulfill } from "./lib.mjs";

const dist = resolve(process.env.DIST ?? join(ROOT, "sites/forge/dist")), origin = "https://forge.bitblocks.network";
setTimeout(() => { console.error("forge-leave: over 3 minutes"); process.exit(2); }, 180000).unref();
const types = { ".html": "text/html", ".js": "text/javascript", ".json": "application/json", ".wasm": "application/wasm", ".webp": "image/webp", ".svg": "image/svg+xml", ".png": "image/png", ".css": "text/css" };
let bad = 0;
const check = (name, ok, got) => { console.log(ok ? "ok  " : "FAIL", name, ok || got === undefined ? "" : JSON.stringify(got)); if (!ok) bad++; };
// The page's own engine, for this trial only.
const opened = (js) => { const out = js.replace(/groundHere:\(\)=>([\w$]+)\?\./, "it:()=>$1,$&"); if (out === js) throw Error("the engine wasn't found in app.js"); return out; };
const browser = await chromium.launch({ channel: "chrome", headless: true, args: [...SEALED(), ...GRAPHICS, "--mute-audio"] });
const errors = [];
try {
  const ctx = await browser.newContext({ viewport: { width: 1000, height: 760 }, serviceWorkers: "block" });
  await ctx.addInitScript(() => { if (window === top) localStorage.setItem("kit:seen", "1"); });
  await ctx.route("**/*", (route) => {
    const u = new URL(route.request().url());
    if (u.protocol === "blob:" || u.protocol === "data:") return route.continue();
    if (u.origin !== origin) return route.abort();
    const file = normalize(join(dist, u.pathname.endsWith("/") ? u.pathname + "index.html" : u.pathname));
    if (!file.startsWith(dist + "/") || !existsSync(file)) return route.abort();
    const body = readFileSync(file);
    return fulfill(route, { status: 200, headers: siteRules(dist)(u.pathname), contentType: types[extname(file)] ?? "application/octet-stream", body: u.pathname === "/app.js" ? opened(body.toString("utf8")) : body });
  });
  const page = await ctx.newPage(), asked = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("dialog", (d) => { asked.push(d.type()); void d.accept().catch(() => {}); });
  const ev = (fn, arg) => page.evaluate(fn, arg);
  const until = async (what, ms = 20000) => { const end = Date.now() + ms; while (Date.now() < end) { if (await what()) return true; await new Promise((r) => setTimeout(r, 100)); } return false; };
  const arrive = async () => { await page.goto(origin + "/"); await page.waitForFunction(() => window.__nswpTest?.state["forge-ready"], null, { timeout: 45000 }); await settled(); };
  const settled = () => until(() => ev(() => { const f = window.__forge.it(); return f.ready && !f.switching && !f.pending; }));
  /** What the browser is told when the page is about to go. */
  const asks = () => ev(() => !dispatchEvent(new Event("beforeunload", { cancelable: true })));
  const stroke = () => ev(async () => { const f = window.__forge.it(), V = f.brush.position.constructor; f.useShape(); f.begin(new V(-6, 1, -6), "mouse"); f.extend(new V(6, 1, 6)); });
  const release = () => ev(() => { window.__forge.it().end(); });

  await arrive();
  check("the Forge still counts as played, which holds the keys", await ev(() => window.__nswpTest.controls.view().playing === true));
  check("a fresh, empty world: no question", !(await asks()));
  if (!(await ev(() => window.__forge.it().view.active))) { await ev(() => window.__forge.it().toggleView(true)); await settled(); }
  await stroke();
  check("while a line is drawn: it asks", await asks());
  await release();
  check("the line landed", await settled() && await ev(() => window.__forge.it().strokes) === 1, await ev(() => window.__forge.it().strokes));
  check("a change this device has: no question", await until(async () => !(await asks()), 5000));
  // The device refuses the next one, in the small store and the large one.
  await ev(() => { const no = () => { throw new DOMException("full", "QuotaExceededError"); }; window.__put = [Storage.prototype.setItem, IDBObjectStore.prototype.put]; Storage.prototype.setItem = no; IDBObjectStore.prototype.put = no; });
  await stroke(); await release(); await settled();
  check("a change this device couldn't keep: it asks", await asks());
  await ev(() => { [Storage.prototype.setItem, IDBObjectStore.prototype.put] = window.__put; });
  await stroke(); await release(); await settled();
  check("the next one is kept again: no question", await until(async () => !(await asks()), 5000));

  await ev(() => window.__nswpTest.controls.run("fg-as", "Island"));
  check("a saved world: no question", await until(() => ev(() => /Island/.test(JSON.stringify(window.__nswpTest.controls.view().sections.find((s) => s.id === "my-worlds")?.items.map((i) => typeof i.label === "function" ? i.label() : i.label))))) && await until(async () => !(await asks()), 5000));

  // A comment: asked from its first line until it is saved.
  await ev(() => { const f = window.__forge.it(); f.pen.enabled || window.__nswpTest.controls.run("fg-tab-comments"); });
  check("comments are open", await until(() => ev(() => !!window.__forge.it().pen.book)));
  await ev(() => { const p = window.__forge.it().pen; p.book.append({ mode: "surface", pointsMm: [[0, 0, 0]] }, { positionMm: [0, 2000, 0], xyzw: [0, 0, 0, 1], projection: [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, -1, -1, 0, 0, -0.1, 0], scale: 1, xr: false }, "Amber"); }).catch((e) => check("a drawing was made", false, e.message));
  check("a comment that isn't saved: it asks", await asks());
  // The browser's own question, really: a press on the page first, or it never comes.
  await page.mouse.click(500, 400);
  await page.reload(); await page.waitForFunction(() => window.__nswpTest?.state["forge-ready"], null, { timeout: 45000 }); await settled();
  check("the browser really asked, once", asked.join() === "beforeunload", asked);
  await page.mouse.click(500, 400);
  await page.reload(); await page.waitForFunction(() => window.__nswpTest?.state["forge-ready"], null, { timeout: 45000 });
  check("and not for the page that found it all on this device", asked.length === 1, asked);
  check("no page errors", !errors.length, errors);
} catch (e) { bad++; console.log("STOPPED", String(e).slice(0, 600)); } finally { await browser.close(); }
console.log(bad ? "bad " + bad : "all good"); process.exit(bad ? 1 : 0);
