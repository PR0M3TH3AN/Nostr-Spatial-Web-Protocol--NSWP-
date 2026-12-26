// The lines the kit says over the view never lie on a game's own buttons (the Forge, 2026-12-25: with a phone lying down,
// "Inventory" and "Map" were under two notes and couldn't be pressed). The kit's own menu and its game HUD
// (`createGameHud`) alone, from this checkout's source, on a page with nothing else, in a real Chrome, touched as a phone
// is, upright and lying down, and at a desk:
//
//   clear     three lines said: none over a button at the foot, and all of them in the window;
//   pressed   a press in the middle of each of those buttons reaches the button;
//   back      the game HUD put away: the lines stand where they always do.
//
// Pictures go to SHOTS/notes-clear-of-game-buttons. KIT_SRC=<another checkout>/packages/sdk/src draws that one instead.
// Nothing is fetched.
//
//   npm run trial -- trials/notes-clear-of-game-buttons.mjs
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { SEALED, ROOT as NSWP, SHOTS, fulfill } from "./lib.mjs";
const pw = await import(`${NSWP}/node_modules/playwright-core/index.mjs`);
const { build } = await import(`${NSWP}/node_modules/esbuild/lib/main.js`);

const SRC = process.env.KIT_SRC ?? join(NSWP, "packages", "sdk", "src");
const OUT = join(SHOTS, "notes-clear-of-game-buttons");
mkdirSync(OUT, { recursive: true });
const PAGE = "https://menu.test";
const bundle = await build({
  stdin: {
    contents: `import { createControls } from "./ui/model.js"; import { mountHud } from "./ui/hud.js"; import { createGameHud } from "./game-hud.js"; import { gamePiece } from "./ui/game-layout.js";
      const controls = createControls({ title: "Harbor", address: "forge.test", presence: "quiet" });
      mountHud(controls);
      const game = createGameHud({ schema: "game-layout/1", pieces: [gamePiece("toolbar"), { ...gamePiece("menu"), slot: "bottom right" }] });
      window.pressed = [];
      const button = (id, label) => ({ id, label, press: () => window.pressed.push(label) });
      const buttons = [button("journal", "Field journal"), button("refill", "Refill air"), button("inventory", "Inventory"), button("map", "Map"), button("menu", "Bag items")];
      window.kit = { controls, game: (up) => (up ? game.update({}, buttons, false) : game.hide()) };`,
    resolveDir: SRC,
    loader: "ts",
  },
  bundle: true, write: false, format: "iife", target: "es2022", logLevel: "error", nodePaths: [join(NSWP, "node_modules")],
});
const HTML = `<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>game</title>
<style>html,body{margin:0;height:100%;background:#51707b}</style><body><script src="/menu.js"></script>`;

const results = {};
const fail = [];
const check = (name, ok, got) => {
  results[name] = ok ? "ok" : { failed: got ?? null };
  if (!ok) fail.push(name);
};
setTimeout(() => (console.error("notes-clear-of-game-buttons: over 2 minutes, stopped"), process.exit(2)), 120_000).unref();

const browser = await pw.chromium.launch({ channel: "chrome", headless: true, args: [...SEALED()] });
try {
  for (const [way, viewport, touch] of [["upright", { width: 390, height: 844 }, true], ["lying down", { width: 844, height: 390 }, true], ["at a desk", { width: 1280, height: 720 }, false]]) {
    const ctx = await browser.newContext({ viewport, isMobile: touch, hasTouch: touch });
    await ctx.route("**/*", (route) => {
      const at = new URL(route.request().url());
      if (at.origin !== PAGE) return route.abort();
      return at.pathname === "/menu.js" ? fulfill(route, { status: 200, contentType: "text/javascript", body: bundle.outputFiles[0].text }) : fulfill(route, { status: 200, contentType: "text/html", body: HTML });
    });
    const page = await ctx.newPage();
    const errors = [];
    page.on("pageerror", (e) => errors.push(String(e).slice(0, 200)));
    await page.goto(`${PAGE}/`);
    await page.waitForTimeout(900);
    await page.evaluate(() => window.kit.controls.say("Before the game."));
    await page.waitForTimeout(500);
    const before = await page.evaluate(() => innerHeight - document.querySelector("nswp-hud").shadowRoot.querySelector(".says").getBoundingClientRect().bottom);
    await page.evaluate(() => window.kit.game(true));
    await page.evaluate(() => ["Mira: Welcome to the spring. Refill your air at the station.", "Playing: your controls are behind the mark.", "Saved."].forEach((x) => window.kit.controls.say(x)));
    await page.waitForTimeout(500);
    const read = () => page.evaluate(() => {
      const box = (e) => { const r = e.getBoundingClientRect(); return { l: Math.round(r.left), t: Math.round(r.top), r: Math.round(r.right), b: Math.round(r.bottom) }; };
      const of = (host, what) => [...document.querySelector(host).shadowRoot.querySelectorAll(what)].filter((e) => e.getBoundingClientRect().height > 0);
      return { lines: of("nswp-hud", ".says .say").map(box), buttons: of('aside[aria-label="Game HUD"]', "nav button").map((e) => ({ label: e.textContent, ...box(e) })), wide: innerWidth, tall: innerHeight };
    });
    const at = await read();
    await page.screenshot({ path: join(OUT, `${way.replaceAll(" ", "-")}.png`) });
    const over = at.buttons.filter((b) => at.lines.some((l) => l.l < b.r && b.l < l.r && l.t < b.b && b.t < l.b)).map((b) => b.label);
    check(`${way}: three lines, none over a button, all in the window`, at.lines.length === 3 && at.buttons.length === 5 && !over.length && at.lines.every((l) => l.t >= 0 && l.b <= at.tall && l.l >= 0 && l.r <= at.wide), { over, ...at });
    for (const b of at.buttons) await (touch ? page.touchscreen.tap((b.l + b.r) / 2, (b.t + b.b) / 2) : page.mouse.click((b.l + b.r) / 2, (b.t + b.b) / 2));
    const pressed = await page.evaluate(() => window.pressed);
    check(`${way}: a press on each button reaches it`, JSON.stringify(pressed) === JSON.stringify(at.buttons.map((b) => b.label)), pressed);
    await page.evaluate(() => (window.kit.game(false), window.kit.controls.say("Back to editing.")));
    await page.waitForTimeout(500);
    const after = await read();
    check(`${way}: with the game put away, where they always stand`, !after.buttons.length && Math.abs(after.tall - after.lines.at(-1)?.b - before) < 1, { before, ...after });
    check(`${way}: no page error`, !errors.length, errors);
    await ctx.close();
  }
} finally {
  await browser.close();
}
console.log(JSON.stringify(results, null, 1));
if (fail.length) {
  console.error(`notes-clear-of-game-buttons: ${fail.length} failed: ${fail.join("; ")}`);
  process.exit(1);
}
console.log("notes-clear-of-game-buttons: all as expected");
