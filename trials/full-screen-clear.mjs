// The "Full screen" button at the top never covers the place's name, or its address (BitPortal's finding, 2026-12-21: at
// 390 and 517 wide it did, in every world). The kit's own menu alone, from this checkout's source, on a page with
// nothing else, in a real Chrome at 320, 390, 517, 768 and 1280 wide, with a short name and a long one, with the world's
// own tile beside the menu's and without, and with the button there and gone:
//
//   clear     the button, the name and the tiles are all inside the window, and none is over another;
//   words     a name or an address too long for its box is cut short inside it;
//   middle    wherever the button with its words is clear of them in the middle, that is where it stands;
//   tile      anywhere else it is the icon, 44 px or more each way, and still called "Full screen";
//   sheet     with the menu open at each width, the sheet is over none of them;
//   follows   a window made narrower and wider again, a name that grows, and a press that fills the screen.
//
// A picture of each goes to SHOTS/full-screen-clear. KIT_SRC=<another checkout>/packages/sdk/src draws that one instead,
// for a picture of before. Nothing is fetched.
//
//   npm run trial -- trials/full-screen-clear.mjs
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { SEALED, ROOT as NSWP, SHOTS, fulfill } from "./lib.mjs";
const pw = await import(`${NSWP}/node_modules/playwright-core/index.mjs`);
const { build } = await import(`${NSWP}/node_modules/esbuild/lib/main.js`);

const SRC = process.env.KIT_SRC ?? join(NSWP, "packages", "sdk", "src");
const OUT = join(SHOTS, "full-screen-clear");
mkdirSync(OUT, { recursive: true });
const PAGE = "https://menu.test";
const NAMES = {
  short: ["Your room", "portal.bitblocks.network"],
  long: ["The Observatory of the Seven Quiet Moons", "the-observatory-of-seven-moons.worlds.bitblocks.network"],
};
const WIDTHS = [320, 390, 517, 768, 1280];

const bundle = await build({
  stdin: {
    contents: `import { createControls } from "./ui/model.js"; import { mountHud } from "./ui/hud.js"; import { fullscreenAction } from "./ui/fullscreen.js";
      window.start = (title, address, tile) => {
        const controls = createControls({ title, address });
        controls.add(fullscreenAction(controls, () => false));
        controls.add({ id: "wave", section: "room", label: "Wave", primary: true, act() {} });
        if (tile) controls.worldMenu({ name: "The game", accent: [120, 220, 160], press() {} });
        window.controls = controls;
        window.hud = mountHud(controls);
      };`,
    resolveDir: SRC,
    loader: "ts",
  },
  bundle: true, write: false, format: "iife", target: "es2022", logLevel: "error", nodePaths: [join(NSWP, "node_modules")],
});
const HTML = `<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>menu</title>
<style>html,body{margin:0;height:100%;background:linear-gradient(#233a55,#7d8fa0 46%,#4a5a48 47%,#26301f)}</style><script src="/menu.js"></script>`;

const results = {};
const fail = [];
const check = (name, ok, got) => {
  results[name] = ok ? "ok" : { failed: got ?? null };
  if (!ok) fail.push(name);
};
setTimeout(() => (console.error("full-screen-clear: over 4 minutes, stopped"), process.exit(2)), 240_000).unref();

const browser = await pw.chromium.launch({ channel: "chrome", headless: true, args: [...SEALED()] });
try {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  // A headless browser says it has no mouse, and the button is for a desk.
  await ctx.addInitScript(() => {
    const media = window.matchMedia.bind(window);
    window.matchMedia = (q) => (/pointer:\s*fine|hover:\s*hover/.test(q) ? media("all") : media(q));
  });
  await ctx.route("**/*", (route) => {
    const at = new URL(route.request().url());
    if (at.origin !== PAGE) return route.abort();
    return at.pathname === "/menu.js" ? fulfill(route, { status: 200, contentType: "text/javascript", body: bundle.outputFiles[0].text }) : fulfill(route, { status: 200, contentType: "text/html", body: HTML });
  });
  const page = await ctx.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(String(e).slice(0, 200)));
  page.on("console", (m) => m.type() === "error" && !/favicon/.test(m.text()) && errors.push(m.text().slice(0, 200)));
  const settled = () => page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(done, 250)))));
  const read = () =>
    page.evaluate(() => {
      const root = document.querySelector("nswp-hud").shadowRoot;
      const box = (s) => {
        const e = root.querySelector(s);
        const r = e.getBoundingClientRect();
        return r.width > 0 && getComputedStyle(e).visibility !== "hidden" ? { l: r.left, t: r.top, r: r.right, b: r.bottom, w: r.width, h: r.height } : null;
      };
      return { full: box(".full"), id: box(".id"), menu: box(".menu"), tile: box(".world-tile"), sheet: box(".sheet"), words: Math.max(...[...root.querySelectorAll(".id b, .id .mono")].map((e) => e.getBoundingClientRect().right)), at: root.querySelector(".full").dataset.at ?? "middle", wide: innerWidth };
    });
  const over = (a, b) => a && b && a.l < b.r - 0.5 && b.l < a.r - 0.5 && a.t < b.b - 0.5 && b.t < a.b - 0.5;
  const overlaps = (r, names) => names.flatMap((a, i) => names.slice(i + 1).filter((b) => over(r[a], r[b])).map((b) => `${a} over ${b}`));
  const outside = (r) => ["full", "id", "menu", "tile"].filter((k) => r[k] && (r[k].l < 0 || r[k].t < 0 || r[k].r > r.wide));

  for (const [length, [title, address]] of Object.entries(NAMES))
    for (const tile of [false, true]) {
      await page.goto(`${PAGE}/`);
      await page.evaluate(([t, a, w]) => window.start(t, a, w), [title, address, tile]);
      // Past the moment the menu arrives in.
      await page.waitForTimeout(900);
      for (const wide of WIDTHS) {
        const n = `${wide} wide, ${length} name${tile ? ", the world's own tile" : ""}`;
        const file = (what) => join(OUT, `${wide}-${length}${tile ? "-tile" : ""}-${what}.png`);
        await page.setViewportSize({ width: wide, height: wide < 768 ? 700 : 720 });
        await settled();
        const r = await read();
        await page.screenshot({ path: file("shown"), clip: { x: 0, y: 0, width: wide, height: 200 } });
        check(`${n}: nothing over the name, and all of it in the window`, !!r.full && !!r.id && !!r.menu && !!r.tile === tile && !overlaps(r, ["full", "id", "menu", "tile"]).length && !outside(r).length, { ...r, over: overlaps(r, ["full", "id", "menu", "tile"]) });
        check(`${n}: the name and the address end inside their box`, r.words <= r.id.r, r);
        // Where the pill with its words would be, from the widest window's, which always has room for it.
        const half = 55;
        const fits = wide / 2 - half - 8 >= r.id.r && wide / 2 + half + 8 <= (r.tile ?? r.menu).l;
        if (fits) check(`${n}: in the middle, with its words`, r.at === "middle" && Math.abs((r.full.l + r.full.r) / 2 - wide / 2) < 1 && Math.abs(r.full.h - 32) < 1 && r.full.t === 12, r);
        else check(`${n}: the icon, at least 44 px each way, still called Full screen`, r.at !== "middle" && r.full?.w >= 44 && r.full.h >= 44 && (await page.getByRole("button", { name: "Full screen", exact: true }).count()) === 1, r);
        // The menu up: the sheet over none of them.
        await page.evaluate(() => window.hud.setOpen(true));
        await settled();
        const o = await read();
        check(`${n}: the open menu is over none of them`, !!o.sheet && !overlaps(o, ["full", "id", "menu", "tile", "sheet"]).length, { ...o, over: overlaps(o, ["full", "id", "menu", "tile", "sheet"]) });
        await page.evaluate(() => window.hud.setOpen(false));
        // Gone, as when the screen is filled: the name as it was.
        await page.evaluate(() => (Object.defineProperty(document, "fullscreenElement", { configurable: true, get: () => document.documentElement }), document.dispatchEvent(new Event("fullscreenchange"))));
        await settled();
        const g = await read();
        await page.screenshot({ path: file("gone"), clip: { x: 0, y: 0, width: wide, height: 200 } });
        check(`${n}: gone while the screen is filled, and the name doesn't move`, !g.full && JSON.stringify(g.id) === JSON.stringify(r.id), g);
        // The browser gave the screen back: the menu comes up, as it does for a visitor, and is put away.
        await page.evaluate(() => (delete document.fullscreenElement, document.dispatchEvent(new Event("fullscreenchange")), window.hud.setOpen(false)));
      }
    }

  // It follows: the window, the name, and the press.
  await page.goto(`${PAGE}/`);
  await page.evaluate(([t, a]) => window.start(t, a, false), NAMES.short);
  await page.setViewportSize({ width: 1280, height: 720 });
  await settled();
  const wide = await read();
  await page.setViewportSize({ width: 390, height: 700 });
  await settled();
  const narrow = await read();
  await page.setViewportSize({ width: 1280, height: 720 });
  await settled();
  check("a window made narrow and wide again: the icon, then back in the middle just as it was", wide.at === "middle" && narrow.at !== "middle" && JSON.stringify((await read()).full) === JSON.stringify(wide.full), { wide, narrow });
  await page.setViewportSize({ width: 390, height: 700 });
  await settled();
  await page.evaluate(() => { window.asked = 0; document.documentElement.requestFullscreen = async () => void window.asked++; });
  await page.getByRole("button", { name: "Full screen", exact: true }).click();
  check("a press on the icon asks for the screen", (await page.evaluate(() => window.asked)) === 1);
  check("no page error", !errors.length, errors);
} finally {
  await browser.close();
}
console.log(JSON.stringify(results, null, 1));
if (fail.length) {
  console.error(`full-screen-clear: ${fail.length} failed: ${fail.join("; ")}`);
  process.exit(1);
}
console.log(`full-screen-clear: ${Object.keys(results).length} checks, all as expected`);
