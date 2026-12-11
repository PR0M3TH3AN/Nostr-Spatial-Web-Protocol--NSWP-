// A round being played, in a world made with another engine (Godot, or any): `NSWP.playing()` in the engine script,
// `Nswp.set_playing()` in the Godot addon, as the Arcade's `controls.setPlaying` (spec §21.3).
//
// What is real: this checkout's own engine script (engines/nswp-engine.js, so run `npm run build:engine` first), in a
// real Chrome. What is a stand-in: the engine (a bare page that loads only the script and calls what an engine would,
// as trials/menu-above-engine.mjs does), and, for the second half, the page above (it answers `here` and keeps the
// words, as a client would). Every other request is refused, and every WebSocket is answered here with nothing.
//
// - Alone: the world's own menu. A round begins: the bar and the world's name step aside, one mark stays, a line
//   says the bar comes back when the round ends; it ends: the bar is back.
// - Under a client: the world's description says `playing: true` while the round is played, and nothing once it ends.
//
//   npm run build:engine && npm run trial -- trials/engine-playing.mjs
import { existsSync, mkdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { SEALED, ROOT as NSWP, SHOTS, fulfill } from "./lib.mjs";
const pw = await import(`${NSWP}/node_modules/playwright-core/index.mjs`);

const CLIENT = "https://client.test";
const WORLD = "https://hall.test";
const ENGINE = join(NSWP, "engines", "nswp-engine.js");
if (!existsSync(ENGINE)) throw new Error("Build the engine script first: npm run build:engine");
const engineJs = readFileSync(ENGINE, "utf8");
const shots = join(SHOTS, "engine-playing");
mkdirSync(shots, { recursive: true });
const worldPage = `<!doctype html><html><head><meta charset="utf-8"><title>A bare page</title><meta name="nswp:title" content="The Bare Hall"><meta name="nswp:accent" content="#7bd88f"><script src="nswp-engine.js"></script></head><body style="margin:0;background:#1d2430"></body></html>`;
const clientPage = `<!doctype html><meta charset="utf-8"><title>stand-in client</title>
<style>html,body{margin:0;height:100%}iframe{border:0;width:100%;height:100%}</style>
<iframe id="view" src="${WORLD}/"></iframe>
<script>
const view = document.getElementById("view");
const say = (word) => view.contentWindow.postMessage({ nswp: "menu", ...word }, ${JSON.stringify(WORLD)});
window.heard = [];
addEventListener("message", (e) => {
  if (e.source !== view.contentWindow || !e.data || typeof e.data !== "object") return;
  window.heard.push(e.data);
  if (e.data.nswp === "here") say({ has: true, v: 1 });
});
</script>`;

const results = {};
const fail = [];
const check = (name, ok, got) => {
  results[name] = ok ? "ok" : { failed: got ?? null };
  if (!ok) fail.push(name);
};
const browser = await pw.chromium.launch({ args: [...SEALED()], channel: "chrome", headless: true });
const visit = async (start) => {
  const ctx = await browser.newContext({ ignoreHTTPSErrors: true, viewport: { width: 1100, height: 700 } });
  await ctx.routeWebSocket(/^wss?:\/\//, (ws) => ws.onMessage((m) => {
    try {
      const msg = JSON.parse(String(m));
      if (msg[0] === "REQ") ws.send(JSON.stringify(["EOSE", msg[1]]));
    } catch { /* not a relay's word */ }
  }));
  await ctx.route("**/*", (route) => {
    const url = new URL(route.request().url());
    if (url.protocol === "data:" || url.protocol === "blob:") return route.continue();
    if (url.origin === CLIENT) return fulfill(route, { status: 200, contentType: "text/html; charset=utf-8", body: clientPage });
    if (url.origin === WORLD) return url.pathname === "/nswp-engine.js" ? fulfill(route, { status: 200, contentType: "text/javascript; charset=utf-8", body: engineJs }) : url.pathname === "/" ? fulfill(route, { status: 200, contentType: "text/html; charset=utf-8", body: worldPage }) : fulfill(route, { status: 404, body: "" });
    return route.abort();
  });
  const page = await ctx.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(String(e).slice(0, 200)));
  await page.goto(start, { timeout: 60000 });
  const world = () => (start.startsWith(WORLD) ? page.mainFrame() : page.frames().find((f) => f.url().startsWith(WORLD)));
  const until = async (ask, ms = 15000) => {
    const end = Date.now() + ms;
    for (;;) {
      const got = await Promise.resolve().then(ask).catch(() => null);
      if (got || Date.now() > end) return got;
      await page.waitForTimeout(100);
    }
  };
  await until(() => world()?.evaluate(() => typeof window.NSWP?.playing === "function"));
  await page.waitForTimeout(800);
  await world().evaluate(() => window.NSWP.menu(JSON.stringify({ title: "The Bare Hall" })));
  await page.waitForTimeout(800);
  return { ctx, page, world, until, errors, view: () => world().evaluate(() => JSON.parse(window.NSWP.view())) };
};

try {
  // ---- Alone: the world's own menu.
  {
    const v = await visit(`${WORLD}/`);
    const hud = v.page.locator("nswp-hud");
    // The world's name and address, on the title card in the HUD's corner: what steps aside with the bar. (A bare page
    // has no keys on its bar, so the card is what shows the step aside here.)
    const shown = () => hud.getByText("hall.test", { exact: true }).evaluateAll((all) => all.filter((b) => b.checkVisibility()).length);
    check("alone: the engine script has playing()", await v.world().evaluate(() => typeof window.NSWP.playing === "function" && window.NSWP.VERSION === 21));
    const before = { presence: (await v.view()).presence, buttons: await shown() };
    await v.page.screenshot({ path: join(shots, "1-alone-before-a-round.png") });
    await v.world().evaluate(() => window.NSWP.playing("1"));
    const during = await v.until(async () => ((await v.view()).presence === "quiet" ? { presence: "quiet", buttons: await shown() } : null), 5000);
    const marks = await hud.getByRole("button").evaluateAll((all) => all.filter((b) => b.checkVisibility()).length);
    const line = await hud.getByText("Playing: your controls are behind the mark.").first().isVisible().catch(() => false);
    await v.page.screenshot({ path: join(shots, "2-alone-while-a-round-is-played.png") });
    await v.world().evaluate(() => window.NSWP.playing("0"));
    const after = await v.until(async () => ((await v.view()).presence === "full" ? { presence: "full", buttons: await shown() } : null), 5000);
    await v.page.screenshot({ path: join(shots, "3-alone-after-the-round.png") });
    results["alone: drawn as, and buttons shown, before, during and after a round"] = { before, during, after };
    check("alone: while a round is played the world's name steps aside with the bar, and a mark stays", before.presence === "full" && before.buttons === 1 && !!during && during.buttons === 0 && marks >= 1, { before, during, marks });
    check("alone: a line says the controls are behind the mark", line);
    check("alone: the moment the round ends the bar is back", !!after && after.buttons === before.buttons, { before, after });
    check("alone: no page errors", v.errors.length === 0, v.errors);
    await v.ctx.close();
  }
  // ---- Under a client: what the world says of itself.
  {
    const v = await visit(`${CLIENT}/`);
    const described = () => v.page.evaluate(() => window.heard.filter((w) => w.nswp === "menu" && w.world).map((w) => w.world).at(-1) ?? null);
    await v.until(async () => (await described())?.title === "The Bare Hall");
    check("under a client: no round, nothing said of one", (await described())?.playing === undefined, await described());
    await v.world().evaluate(() => window.NSWP.playing("1"));
    check("under a client: a round played is said upward, `playing: true`", !!(await v.until(async () => (await described())?.playing === true, 5000)), await described());
    await v.world().evaluate(() => window.NSWP.playing("0"));
    check("under a client: and its end", !!(await v.until(async () => (await described())?.playing === undefined, 5000)), await described());
    check("under a client: no page errors", v.errors.length === 0, v.errors);
    await v.ctx.close();
  }
} finally {
  await browser.close();
}
console.log(JSON.stringify(results, null, 1));
if (fail.length) {
  console.error(`engine-playing: ${fail.length} failed: ${fail.join("; ")}`);
  process.exit(1);
}
console.log(`engine-playing: ${Object.values(results).filter((r) => r === "ok").length} checks, all as expected`);
