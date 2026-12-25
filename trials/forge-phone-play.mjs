// The Forge on a phone, in play: the game's Health and Stamina stand below the tools, upright and lying down, and no words
// about keys or clicking stand anywhere. Signing in, "Signed in as …" stands below the tools. Every press is a finger's. No outside network.
// node --import tsx trials/forge-phone-play.mjs [--vulkan]     (after building the Forge; SHOTS=<folder>, DIST=<folder>)
import { existsSync, mkdirSync, readFileSync } from "node:fs";
import { extname, join, normalize, resolve } from "node:path";
import { chromium } from "playwright-core";
import { simulateAccount } from "./forge-private.mjs";
import { ROOT, SEALED, GRAPHICS, siteRules, fulfill } from "./lib.mjs";

const dist = resolve(process.env.DIST ?? join(ROOT, "sites/forge/dist")), origin = "https://forge.bitblocks.network", shots = process.env.SHOTS;
if (shots) mkdirSync(shots, { recursive: true });
setTimeout(() => { console.error("forge-phone-play: over 4 minutes"); process.exit(2); }, 240000).unref();
const types = { ".html": "text/html", ".js": "text/javascript", ".json": "application/json", ".png": "image/png", ".wasm": "application/wasm", ".webp": "image/webp", ".glb": "model/gltf-binary", ".ogg": "audio/ogg", ".svg": "image/svg+xml" };
let bad = 0;
const check = (name, ok, got = "") => { console.log(ok ? "ok  " : "FAIL", name, ok ? "" : JSON.stringify(got)); if (!ok) bad++; };
const browser = await chromium.launch({ channel: "chrome", headless: true, args: [...SEALED(), ...GRAPHICS, "--mute-audio"] });
try {
  for (const [way, viewport] of (process.argv.includes("--signed-in") ? [["signed in", { width: 390, height: 844 }]] : [["upright", { width: 390, height: 844 }], ["lying down", { width: 844, height: 390 }], ["signed in", { width: 390, height: 844 }]])) {
    const name = (words) => way + ": " + words, errors = [];
    const ctx = await browser.newContext({ viewport, hasTouch: true, isMobile: true, serviceWorkers: "block" });
    await ctx.route("**/*", (route) => {
      const u = new URL(route.request().url());
      if (u.protocol === "blob:" || u.protocol === "data:") return route.continue();
      const file = normalize(join(dist, u.pathname.endsWith("/") ? u.pathname + "index.html" : u.pathname));
      if (u.origin !== origin || !file.startsWith(dist + "/") || !existsSync(file)) return route.abort();
      return fulfill(route, { status: 200, headers: siteRules(dist)(u.pathname), contentType: types[extname(file)] ?? "application/octet-stream", body: readFileSync(file) });
    });
    // The tools with nothing chosen, and an account that comes by itself.
    if (way === "signed in") {
      await simulateAccount(ctx);
      const page = await ctx.newPage();
      await page.goto(origin + "/");
      // The welcome lies over everything until it is pressed away, and "Signed in as …" stays for five seconds.
      // It is left without a press of any kind here, so the words are those a phone shows before the first touch.
      const begin = page.getByRole("button", { name: "Continue on mobile" });
      await begin.waitFor({ timeout: 90000 });
      await begin.evaluate((el) => el.click());
      let a = null, b = null;
      for (let i = 0; i < 40 && !(a && b); i++) {
        await page.waitForTimeout(250);
        [a, b] = await page.evaluate(() => {
          const box = (el) => { const r = el?.getBoundingClientRect(); return r?.height ? { top: r.top, bottom: r.bottom } : null; };
          const pill = [...document.querySelectorAll("*")].map((el) => el.shadowRoot?.querySelector(".as.shown")).find(Boolean);
          return [box(pill), box(document.querySelector('aside[aria-label="Forge workspace"]'))];
        });
      }
      check(name('"Signed in as …" and the tools are both there'), !!a && !!b, [a, b]);
      // The kit looks again a few times a second.
      await page.waitForTimeout(600);
      [a, b] = await page.evaluate(() => {
        const pill = [...document.querySelectorAll("*")].map((el) => el.shadowRoot?.querySelector(".as.shown")).find(Boolean), box = (el) => { const r = el?.getBoundingClientRect(); return r ? { top: r.top, bottom: r.bottom } : null; };
        return [box(pill), box(document.querySelector('aside[aria-label="Forge workspace"]'))];
      });
      check(name('"Signed in as …" stands below the tools'), !!a && !!b && a.top >= b.bottom, [a, b]);
      const hint = await page.evaluate(() => document.querySelector('aside[aria-label="Forge workspace"]').shadowRoot.querySelector("nav[aria-label='Editing tools']").parentNode.querySelector("output")?.textContent ?? "");
      check(name("before any touch the tools speak of fingers"), /pinch/.test(hint) && !/click|wheel|right drag/i.test(hint), hint);
      if (shots) await page.screenshot({ path: join(shots, "phone-play-signed-in.png") });
      await ctx.close();
      continue;
    }
    const page = await ctx.newPage();
    page.on("pageerror", (e) => errors.push(e.message));
    await page.goto(origin + "/?example=woodland-dive");
    await page.waitForFunction(() => window.__nswpTest?.state["forge-ready"], null, { timeout: 90000 });
    const start = page.getByRole("button", { name: /^(Start creating|Continue on mobile)$/ });
    if (await start.isVisible().catch(() => false)) await start.tap();
    const tools = page.locator("aside", { has: page.getByRole("navigation", { name: "Editing tools" }) }).first(), game = page.getByRole("complementary", { name: "Game HUD" });
    await tools.getByRole("button", { name: "Explore", exact: true }).tap();
    await game.getByText("Health").waitFor({ timeout: 30000 });
    await page.waitForTimeout(1200);
    /** Every pair of the tools and a bar of the game that lie over each other. */
    const over = () => page.evaluate(() => {
      const all = [...document.querySelectorAll("aside")], hud = all.find((a) => a.getAttribute("aria-label") === "Game HUD"), tools = all.find((a) => a.shadowRoot?.querySelector("nav[aria-label='Editing tools']")).getBoundingClientRect();
      const bars = [...hud.shadowRoot.querySelectorAll("article")].map((e) => [e.textContent, e.getBoundingClientRect()]).filter(([, r]) => r.height);
      return { bars: bars.length, tools: [tools.top, tools.bottom].map(Math.round), over: bars.filter(([, r]) => r.top < tools.bottom && r.bottom > tools.top && r.left < tools.right && r.right > tools.left).map(([w, r]) => [w, Math.round(r.top)]) };
    });
    const words = () => page.evaluate(() => {
      const out = [], walk = (root) => { for (const n of root.childNodes) {
        if (n.nodeType === 3 && n.data.trim()) { const r = document.createRange(); r.selectNodeContents(n); if (r.getClientRects().length && n.parentElement?.checkVisibility?.({ opacityProperty: true, visibilityProperty: true }) !== false) out.push(n.data.trim()); }
        if (n.nodeType === 1 && !["STYLE", "SCRIPT"].includes(n.tagName)) { walk(n); if (n.shadowRoot) walk(n.shadowRoot); }
      } };
      walk(document.body);
      return out;
    });
    const first = await over();
    check(name("Health and Stamina stand below the tools"), first.bars >= 2 && !first.over.length, first);
    const keys = /\b(click|mouse|wheel|W A S D|WASD|Shift|Ctrl|Esc|press [A-Z]\b)/i;
    check(name("no words about keys or clicking"), !(await words()).some((w) => keys.test(w)), (await words()).filter((w) => keys.test(w)));
    if (shots) await page.screenshot({ path: join(shots, "phone-play-" + way.replace(" ", "-") + ".png") });
    // The words on how to walk go after ten seconds; nothing may slide back under the tools.
    await page.waitForTimeout(11000);
    const later = await over();
    check(name("nor later, when the words on walking have gone"), later.bars >= 2 && !later.over.length, later);
    check(name("still no words about keys"), !(await words()).some((w) => keys.test(w)), (await words()).filter((w) => keys.test(w)));
    check(name("no page errors"), !errors.length, errors);
    await ctx.close();
  }
} finally { await browser.close(); }
console.log(bad ? "forge-phone-play: " + bad + " failed" : "forge-phone-play: all checks passed");
process.exit(bad ? 1 : 0);
