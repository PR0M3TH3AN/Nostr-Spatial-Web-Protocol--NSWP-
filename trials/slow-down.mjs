// BitLogin asks sites to slow down, and the kit waits (protocol/10-identity.md, "Limits" and "A pass from the signer").
// Someone signs in in the Grove. The first room pass is refused with `why: "slow"`: the page asks again by itself a
// minute later, tells them once that they are a guest for a moment, and they are known, with no reload. Meanwhile they write a post, and that is
// refused as slow too: "One moment, then try again." stands where the no would, their words are back in the box, and
// Enter sends them.
//
// Then the page is opened again with a signer that goes silent once it has said who is signed in: the same line, with
// "isn't answering".
//
// What is real: this checkout's own build of the Grove, in a real Chrome, typed with the keyboard, and the minute.
// What is stood in: BitLogin's hidden signer (a made-up key, which signs here), and every relay. Nothing is fetched
// from anywhere else.
//
//   node scripts/build-sites.mjs grove && npm run trial -- trials/slow-down.mjs     (SHOTS=<folder> for pictures)
import { existsSync, mkdirSync, readFileSync } from "node:fs";
import { extname, join, normalize } from "node:path";
import { SEALED, ROOT as NSWP, siteRules, fulfill } from "./lib.mjs";
const pw = await import(`${NSWP}/node_modules/playwright-core/index.mjs`);
const { buildRoomPass, finalizeEvent, getPublicKey } = await import(`${NSWP}/packages/core/dist/index.js`);
setTimeout(() => {
  console.log("stopped: three minutes were not enough");
  process.exit(2);
}, 3 * 60_000).unref();

const WORLD = "https://grove.test";
const SIGN_IN = "https://bitlogin.network";
const DIST = join(NSWP, "sites", "grove", "dist");
const SHOTS = process.env.SHOTS;
if (SHOTS) mkdirSync(SHOTS, { recursive: true });
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".json": "application/json", ".css": "text/css", ".png": "image/png", ".svg": "image/svg+xml", ".glb": "model/gltf-binary", ".ogg": "audio/ogg", ".webp": "image/webp", ".wav": "audio/wav", ".mp3": "audio/mpeg", ".woff2": "font/woff2" };
if (!existsSync(join(DIST, "index.html"))) throw new Error("Build the Grove first: node scripts/build-sites.mjs grove");
/** A made-up key for the stand-in, used nowhere else. */
const KEY = new Uint8Array(32).fill(41);
const ME = getPublicKey(KEY);
const BUSY = "The room sees you as a guest for a moment. bitlogin.network is busy, trying again.";
const SILENT = "The room sees you as a guest for a moment. bitlogin.network isn't answering, trying again.";
const WORDS = "Lanterns are lit in the Grove tonight.";

const results = {};
const fail = [];
const check = (name, ok, got) => {
  results[name] = ok ? "ok" : { failed: got ?? null };
  if (!ok) fail.push(name);
};

/** BitLogin's hidden signer, stood in: signed in at once. What it answers to a pass and a note is decided out here. */
const signerPage = (silent) => `<!doctype html><meta charset="utf-8"><script>
const WORLD = ${JSON.stringify(WORLD)};
const say = (m) => parent.postMessage({ nswp: "nswp-signer", v: 1, ...m }, WORLD);
const state = (id) => say({ t: "state", ...(id ? { id } : {}), unlocked: true, pubkey: ${JSON.stringify(ME)}, name: "Test Person", remembered: true });
addEventListener("message", async (e) => {
  const d = e.data;
  if (e.origin !== WORLD || !d || d.nswp !== "nswp-signer") return;
  if (${silent} && window.told) return;
  if (d.t === "state") return (window.told = true), state(d.id);
  if (d.t === "pass" || d.t === "sign") say({ id: d.id, ...(await window.__answer(d)) });
});
say({ t: "ready" });
</script>`;

/** The second visit: the signer goes silent. */
let silent = false;
const passes = [];
const notes = [];
const slow = { t: "refused", why: "slow" };
const answer = (d) => {
  const list = d.t === "pass" ? passes : notes;
  list.push(Date.now());
  if (list.length === 1) return slow;
  const now = Math.floor(Date.now() / 1000);
  if (d.t === "pass") return { t: "signed", event: finalizeEvent(buildRoomPass({ session: d.session, origin: WORLD, name: "Test Person", createdAt: now }), KEY) };
  return { t: "signed", event: finalizeEvent({ kind: d.event.kind, content: d.event.content, tags: [...d.event.tags, ["nswp:world", WORLD]], created_at: now }, KEY) };
};

const browser = await pw.chromium.launch({ channel: "chrome", headless: true, args: [...SEALED(), "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
try {
  const ctx = await browser.newContext({ ignoreHTTPSErrors: true, viewport: { width: 1280, height: 800 } });
  await ctx.exposeFunction("__answer", answer);
  const sent = new Set();
  await ctx.routeWebSocket(/^wss?:\/\//, (ws) => {
    ws.onMessage((m) => {
      let msg;
      try { msg = JSON.parse(String(m)); } catch { return; }
      if (msg[0] === "REQ") ws.send(JSON.stringify(["EOSE", msg[1]]));
      if (msg[0] === "EVENT") {
        if (msg[1].kind === 1) sent.add(msg[1].content);
        ws.send(JSON.stringify(["OK", msg[1].id, true, ""]));
      }
    });
  });
  await ctx.route("**/*", (route) => {
    const url = new URL(route.request().url());
    if (url.protocol === "data:" || url.protocol === "blob:") return route.continue();
    if (url.origin === SIGN_IN && url.pathname === "/signer/") return fulfill(route, { status: 200, contentType: "text/html; charset=utf-8", body: signerPage(silent) });
    if (url.origin !== WORLD) return route.abort();
    const on = normalize(join(DIST, url.pathname.endsWith("/") ? `${url.pathname}index.html` : url.pathname));
    if (!on.startsWith(DIST) || !existsSync(on)) return fulfill(route, { status: 404, contentType: "text/plain", body: "not here" });
    return fulfill(route, { status: 200, contentType: TYPES[extname(on)] ?? "application/octet-stream", headers: siteRules(DIST)(url.pathname), body: readFileSync(on) });
  });
  const page = await ctx.newPage();
  let loads = 0;
  page.on("load", () => loads++);
  const said = [];
  await page.exposeFunction("__said", (t) => said.push(t));
  await page.goto(`${WORLD}/`, { timeout: 60000 });
  await page.waitForFunction(() => window.__nswpTest?.state?.ready === true && document.querySelector("nswp-hud"), null, { timeout: 60000 });
  await page.evaluate(() => window.__nswpTest.controls.onSay((t) => window.__said(t)));
  await page.waitForFunction(() => window.__nswpTest.signer?.()?.state === "unlocked", null, { timeout: 20000 }).catch(() => {});
  const until = async (fn, ms) => {
    for (const end = Date.now() + ms; Date.now() < end; await page.waitForTimeout(200)) if (await fn()) return true;
    return false;
  };
  const card = () => page.evaluate(() => window.__nswpTest.controls.view().sections.find((s) => s.id === "you")?.card ?? null);
  const box = () =>
    page.evaluate(() => {
      const root = document.querySelector("nswp-hud").shadowRoot;
      return {
        field: root.querySelector(".chat form input, .chat form textarea")?.value ?? null,
        said: [...root.querySelectorAll(".chat .said")].map((e) => e.textContent).join(""),
        posts: [...root.querySelectorAll(".chat li.post")].map((e) => e.textContent),
      };
    });

  check("signed in, and the first pass was refused as slow", await until(() => passes.length === 1, 10_000), passes.length);
  await page.waitForTimeout(500);
  check("nobody in the room has their name yet", (await card())?.proven === false, await card());

  await page.evaluate(() => window.__nswpTest.controls.signal("toggle:feed"));
  await page.waitForTimeout(500);
  await page.keyboard.type(WORDS);
  await page.keyboard.press("Enter");
  await until(async () => (await box()).said !== "", 5000);
  const no = await box();
  if (SHOTS) await page.screenshot({ path: join(SHOTS, "slow-post.png") });
  check("a post refused as slow: 'One moment, then try again.' stands where the no would", no.said === "One moment, then try again.", no);
  check("and what they wrote is back in the box", no.field === WORDS, no);
  check("and shown once, as not sent", no.posts.length === 1 && /Not sent/.test(no.posts[0]), no.posts);
  await page.keyboard.press("Enter");
  await until(() => sent.size > 0, 8000);
  await page.waitForTimeout(500);
  const yes = await box();
  check("Enter again sends it", sent.has(WORDS) && notes.length === 2 && /^Sent out/.test(yes.said), { sent: [...sent], notes: notes.length, yes });
  check("and it is there once, with the box empty", yes.posts.length === 1 && !/Not sent/.test(yes.posts[0]) && yes.field === "", yes);

  check("the pass is asked for again by itself", await until(() => passes.length === 2, 75_000), passes.length);
  const waited = (passes[1] - passes[0]) / 1000;
  check("a minute after the first, and not before", waited >= 59.9 && waited < 75, waited);
  check("and then they are known here, by name", await until(async () => (await card())?.proven === true, 5000), await card());
  check("with no reload", loads === 1, loads);
  check("they were told once why they were a guest for now", said.filter((t) => t === BUSY).length === 1, said);
  check("and the room says who it sees, once it does", said.includes("The room sees you as Test Person now."), said);
  if (SHOTS) await page.screenshot({ path: join(SHOTS, "slow-known.png") });

  silent = true;
  const again = await ctx.newPage();
  // Nothing kept from the first visit: its pass would still be good.
  await again.addInitScript(() => sessionStorage.clear());
  await again.goto(`${WORLD}/`, { timeout: 60000 });
  await again.waitForFunction(() => window.__nswpTest?.signer?.()?.state === "unlocked", null, { timeout: 60000 }).catch(() => {});
  const note = () => again.evaluate(() => { const n = window.__nswpTest.controls.view().sections.find((s) => s.id === "you")?.note; return typeof n === "function" ? n() : (n ?? null); });
  check("a signer that goes silent: You says that it isn't answering, and is being asked again", await until(async () => (await note()) === SILENT, 15_000), await note());
  if (SHOTS) await again.screenshot({ path: join(SHOTS, "slow-silent.png") });
} finally {
  await browser.close();
}

console.log(JSON.stringify(results, null, 2));
const total = Object.keys(results).length;
console.log(fail.length ? `\n${fail.length} of ${total} checks failed: ${fail.join("; ")}` : `\nslow-down: all ${total} checks passed`);
process.exit(fail.length ? 1 : 0);
