// The echo check's pages work end to end (trials/pages/echo-check/, scripts/echo-check.mjs), before the owner tries
// them with his Quest 3S and a laptop. What can't be tried here is the question itself (whether the laptop hears its
// own voice back): that is the Quest's echo canceller, and only the real headset can tell. What is tried here is
// everything around it, for both ways of opening the microphone:
//   - the Quest's page frames the world, and in "Handed" the world is sandboxed (an origin of its own) with no
//     microphone, and is handed the sound;
//   - the laptop's page and the world meet in the room by the code;
//   - the laptop hears the Quest (its meter moves, from Chrome's made-up microphone on the Quest's side), and the world
//     plays the laptop's voice.
// The pages are served at the Gallery's local copy's /trial-pages/echo-check/, under the Gallery's own content rules,
// as the local service answers them. The relay is a stand-in, answered here. No name resolves but the Gallery's.
//
//   node scripts/echo-check.mjs && npm run build && npm run trial -- trials/echo-check.mjs
import { existsSync, readFileSync } from "node:fs";
import { extname, join, normalize } from "node:path";
import { ROOT as NSWP, siteRules, fulfill } from "./lib.mjs";
const pw = await import(`${NSWP}/node_modules/playwright-core/index.mjs`);

const GALLERY = "https://gallery.localhost";
const PAGES = join(NSWP, "trials", "pages", "echo-check");
const DIST = join(NSWP, "sites", "gallery", "dist");
if (!existsSync(join(PAGES, "top.js"))) throw new Error("Make the pages' scripts first: node scripts/echo-check.mjs");
if (!existsSync(join(DIST, "index.html"))) throw new Error("Build the sites first: npm run build");
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8" };

const relay = [];
const subs = new Set();
const matches = (f, e) => (!f.kinds || f.kinds.includes(e.kind)) && (!f.authors || f.authors.includes(e.pubkey)) && (!f.since || e.created_at >= f.since) && Object.entries(f).every(([k, v]) => !k.startsWith("#") || e.tags.some((t) => t[0] === k.slice(1) && v.includes(t[1])));
const results = {};
const fail = [];
const check = (name, ok, got) => {
  results[name] = ok ? "ok" : { failed: got ?? null };
  if (!ok) fail.push(name);
};
setTimeout(() => {
  console.error("echo-check: over five minutes, stopped: something waited with no end");
  process.exit(2);
}, 5 * 60 * 1000).unref();

// The two meet by WebRTC on this machine: Chrome's `.local` names for its own addresses resolve nowhere here.
const browser = await pw.chromium.launch({ channel: "chrome", headless: true, args: ["--host-resolver-rules=MAP * ~NOTFOUND", "--disable-features=WebRtcHideLocalIpsWithMdns", "--use-fake-ui-for-media-stream", "--use-fake-device-for-media-stream", "--autoplay-policy=no-user-gesture-required"] });
const device = async (name) => {
  const ctx = await browser.newContext({ ignoreHTTPSErrors: true, viewport: { width: 900, height: 700 } });
  await ctx.routeWebSocket(/^wss?:\/\//, (ws) => ws.onMessage((raw) => {
    let m;
    try { m = JSON.parse(String(raw)); } catch { return; }
    if (m[0] === "EVENT") { const e = m[1]; if (!(e.kind >= 20000 && e.kind < 30000)) relay.push(e); ws.send(JSON.stringify(["OK", e.id, true, ""])); for (const s of subs) if (s.filters.some((f) => matches(f, e))) try { s.ws.send(JSON.stringify(["EVENT", s.id, e])); } catch {} }
    else if (m[0] === "REQ") { const filters = m.slice(2); for (const e of relay) if (filters.some((f) => matches(f, e))) ws.send(JSON.stringify(["EVENT", m[1], e])); ws.send(JSON.stringify(["EOSE", m[1]])); subs.add({ ws, id: m[1], filters }); }
    else if (m[0] === "CLOSE") for (const s of subs) if (s.ws === ws && s.id === m[1]) subs.delete(s);
  }));
  await ctx.route("**/*", (route) => {
    const url = new URL(route.request().url());
    if (url.origin !== GALLERY || !url.pathname.startsWith("/trial-pages/echo-check/")) return route.abort();
    const rest = url.pathname.slice("/trial-pages/echo-check/".length) || "index.html";
    const on = normalize(join(PAGES, rest));
    if (!on.startsWith(PAGES) || !existsSync(on)) return fulfill(route, { status: 404, body: "" });
    // The Gallery's own headers, as the local service sends them for a trial's page.
    return fulfill(route, { status: 200, contentType: TYPES[extname(on)] ?? "application/octet-stream", headers: siteRules(DIST)(url.pathname), body: readFileSync(on) });
  });
  const page = await ctx.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(`${name}: ${String(e).slice(0, 200)}`));
  // A load refused here is said by its address: the kit's room asks the ICE servers' own host for its relays for
  // connections (TURN), which this trial answers for nobody, and that is not the page's fault.
  const refusedHere = new Set();
  page.on("requestfailed", (q) => refusedHere.add(new URL(q.url()).host));
  page.on("console", (m) => m.type() === "error" && !(/Failed to load resource: net::ERR_FAILED/.test(m.text()) && [...refusedHere].every((h) => /^bitblocks-ice\./.test(h))) && errors.push(`${name}: ${m.text().slice(0, 200)}`));
  page.on("requestfailed", (q) => !/^bitblocks-ice\./.test(new URL(q.url()).host) && errors.push(`${name}: refused ${q.url().slice(0, 120)}`));
  return { ctx, page, errors };
};

const run = async (mode) => {
  const quest = await device("Quest");
  await quest.page.goto(`${GALLERY}/trial-pages/echo-check/`, { timeout: 60000 });
  const button = quest.page.getByRole("button", { name: mode === "handed" ? /^Handed/ : /^Its own/ });
  const box = await button.boundingBox({ timeout: 5000 }).catch(() => null);
  if (box) await quest.page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
  const code = await quest.page.locator("#code").textContent({ timeout: 10000 }).catch(() => null);
  const laptop = await device("Laptop");
  await laptop.page.goto(`${GALLERY}/trial-pages/echo-check/talk.html`, { timeout: 60000 });
  await laptop.page.locator("#code").fill(code ?? "");
  const start = await laptop.page.locator("#start").boundingBox({ timeout: 5000 }).catch(() => null);
  if (start) await laptop.page.mouse.click(start.x + start.width / 2, start.y + start.height / 2);
  // The laptop hears the Quest: its meter moves (the made-up microphone beeps), within a while.
  let heard = 0;
  for (let i = 0; i < 120 && heard < 0.02; i++) {
    heard = Math.max(heard, Number(await laptop.page.locator("#level").evaluate((m) => m.value).catch(() => 0)));
    await laptop.page.waitForTimeout(250);
  }
  const questSays = await quest.page.locator("#status").textContent().catch(() => null);
  const laptopSays = await laptop.page.locator("#status").textContent().catch(() => null);
  const sandboxed = await quest.page.locator("iframe").getAttribute("sandbox").catch(() => null);
  const errors = [...quest.errors, ...laptop.errors];
  await quest.ctx.close();
  await laptop.ctx.close();
  return { mode, code, heard, questSays, laptopSays, sandboxed, errors };
};

const handed = await run("handed");
const own = await run("own");
results.runs = [handed, own];
check("Handed: the world is sandboxed, has the sound handed to it, and is in the room with the laptop", handed.sandboxed === "allow-scripts" && /In the room with 1 other/.test(handed.questSays ?? ""), handed);
check("Handed: the laptop hears the Quest, through the world", handed.heard >= 0.02, handed);
check("Its own: the world opens the microphone itself, and is in the room with the laptop", handed.code !== own.code && own.sandboxed === null && /In the room with 1 other/.test(own.questSays ?? ""), own);
check("Its own: the laptop hears the Quest", own.heard >= 0.02, own);
check("the laptop is in the room with the Quest, both times", [handed, own].every((r) => /In the room with 1 other/.test(r.laptopSays ?? "")), [handed.laptopSays, own.laptopSays]);
check("no page errors", [handed, own].every((r) => r.errors.length === 0), [handed.errors, own.errors]);
await browser.close();
console.log(JSON.stringify(results, null, 1));
if (fail.length) {
  console.error(`echo-check: ${fail.length} failed: ${fail.join("; ")}`);
  process.exit(1);
}
console.log("echo-check: as expected");
