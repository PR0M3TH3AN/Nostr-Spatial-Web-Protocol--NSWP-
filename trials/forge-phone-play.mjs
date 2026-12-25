// The Forge on a phone, in play: the game's Health and Stamina stand below the tools, upright and lying down, and no words
// about keys or clicking stand anywhere. Signing in, "Signed in as …" stands below the tools. Every press is a finger's. No outside network.
// With a panel of the Forge open one note is seen, and it lies on none of the panel's buttons, "Open as a copy" among them.
// And the notes in play, on a phone and at a desk: the newest is whole, and none lies on a button of the game or on "Use".
// node --import tsx trials/forge-phone-play.mjs [--vulkan] [--signed-in | --notes | --panels]     (after building the Forge; SHOTS=<folder>, DIST=<folder>)
import { existsSync, mkdirSync, readFileSync } from "node:fs";
import { extname, join, normalize, resolve } from "node:path";
import { chromium } from "playwright-core";
import { simulateAccount } from "./forge-private.mjs";
import { ROOT, SEALED, GRAPHICS, siteRules, fulfill } from "./lib.mjs";

const dist = resolve(process.env.DIST ?? join(ROOT, "sites/forge/dist")), origin = "https://forge.bitblocks.network", shots = process.env.SHOTS;
if (shots) mkdirSync(shots, { recursive: true });
setTimeout(() => { console.error("forge-phone-play: over 7 minutes"); process.exit(2); }, 420000).unref();
const types = { ".html": "text/html", ".js": "text/javascript", ".json": "application/json", ".png": "image/png", ".wasm": "application/wasm", ".webp": "image/webp", ".glb": "model/gltf-binary", ".ogg": "audio/ogg", ".svg": "image/svg+xml" };
let bad = 0;
const check = (name, ok, got = "") => { console.log(ok ? "ok  " : "FAIL", name, ok ? "" : JSON.stringify(got)); if (!ok) bad++; };
const browser = await chromium.launch({ channel: "chrome", headless: true, args: [...SEALED(), ...GRAPHICS, "--mute-audio"] });
const panels = [["panel upright", { width: 390, height: 844 }], ["panel on a small phone", { width: 375, height: 667 }], ["panel lying down", { width: 667, height: 375 }]];
try {
  for (const [way, viewport] of (process.argv.includes("--panels") ? panels : process.argv.includes("--signed-in") ? [["signed in", { width: 390, height: 844 }]] : [["desk", { width: 1280, height: 720 }], ["upright", { width: 390, height: 844 }], ["lying down", { width: 844, height: 390 }], ["signed in", { width: 390, height: 844 }], ...(process.argv.includes("--notes") ? [] : panels)])) {
    const name = (words) => way + ": " + words, errors = [];
    const ctx = await browser.newContext({ viewport, ...(way === "desk" ? {} : { hasTouch: true, isMobile: true }), serviceWorkers: "block" });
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
    const press = (b) => (way === "desk" ? b.click() : b.tap());
    if (await start.isVisible().catch(() => false)) await press(start);
    const tools = page.locator("aside", { has: page.getByRole("navigation", { name: "Editing tools" }) }).first(), game = page.getByRole("complementary", { name: "Game HUD" });
    if (way.startsWith("panel ")) {
      /** Three notes said beside the open panel `label`: which are seen, which reach the panel, and which of its buttons they lie on. */
      const over = (label, last) => page.evaluate(async ([label, last]) => {
        const panel = [...document.querySelectorAll("aside")].find((a) => a.getAttribute("aria-label") === label);
        // At its end: there its last buttons are lowest.
        for (const el of panel.shadowRoot.querySelectorAll("*")) if (el.scrollHeight > el.clientHeight + 4) el.scrollTop = el.scrollHeight;
        for (const words of ["The first note.", "The second note.", last]) window.__nswpTest.controls.say(words);
        await new Promise((r) => setTimeout(r, 900));
        const box = (el) => el.getBoundingClientRect(), lies = (a, b) => a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top, frame = box(panel);
        const seen = [...document.querySelector("nswp-hud").shadowRoot.querySelectorAll(".says .say")].filter((el) => box(el).height > 1);
        const buttons = [...panel.shadowRoot.querySelectorAll("button,input")].filter((el) => box(el).height && lies(box(el), frame));
        const at = (r) => [r.left, r.top, r.right, r.bottom].map(Math.round);
        return { seen: seen.map((el) => [el.textContent, at(box(el))]), panel: at(frame), buttons: buttons.length, over: seen.filter((n) => lies(box(n), frame)).length, whole: !!seen.length && box(seen.at(-1)).top >= 0 && box(seen.at(-1)).bottom <= innerHeight, on: seen.flatMap((n) => buttons.filter((b) => lies(box(n), box(b))).map((b) => [b.textContent.slice(0, 40), at(box(b))])) };
      }, [label, last]);
      const LONG = "Your last change isn't kept in your account yet. Leave this page open until it is, please.";
      const look = async (label, what) => {
        for (const last of ["Saved.", LONG]) {
          const got = await over(label, last), long = last === LONG ? "a long note, " : "";
          // All three may stand where none of them reaches the panel. Where one does, the newest stands alone.
          check(name(what + ": " + long + "the newest is seen whole, and alone where notes reach the panel"), got.seen.at(-1)?.[0] === last && got.whole && (got.seen.length === 1 || !got.over), got);
          check(name(what + ": " + long + "on none of its buttons"), got.buttons > 1 && !got.on.length, got);
          if (shots) await page.screenshot({ path: join(shots, "phone-" + way.replaceAll(" ", "-") + "-" + what.replaceAll(" ", "-") + (long ? "-long" : "") + ".png") });
        }
      };
      await press(tools.getByRole("button", { name: "HUD", exact: true }));
      const inspector = page.getByLabel("Forge inspector"), worlds = page.getByLabel("Forge worlds", { exact: true });
      await press(inspector.locator('[data-id="fg-hud-radio"]'));
      await press(inspector.locator('[data-id="fg-hud-radio-messages"]'));
      await look("Forge inspector", "Dialogue");
      await press(inspector.getByRole("button", { name: "Close", exact: true }));
      await page.evaluate(() => window.__nswpTest.controls.run("fg-as", "Island"));
      await page.waitForFunction(() => Object.entries(localStorage).some(([k, t]) => k.endsWith("library") && t.includes("Island")), null, { timeout: 30000 });
      await press(tools.getByRole("button", { name: "Worlds", exact: true }));
      await press(worlds.getByRole("button", { name: /^Island ·/ }).first());
      await worlds.getByRole("button", { name: "Open as a copy", exact: true }).waitFor({ timeout: 10000 });
      await look("Forge worlds", "a world in My Worlds");
      check(name("no page errors"), !errors.length, errors);
      await ctx.close();
      continue;
    }
    await press(tools.getByRole("button", { name: "Explore", exact: true }));
    await game.getByText("Health").waitFor({ timeout: 30000 });
    await page.waitForTimeout(1200);
    // Three notes, the last a short or a long one: what is seen of it, and what any of them lies on.
    const notes = (last) => page.evaluate(async (last) => {
      for (const words of ["The first note.", "The second note.", last]) window.__nswpTest.controls.say(words);
      await new Promise((r) => setTimeout(r, 700));
      const every = []; (function walk(root) { for (const el of root.querySelectorAll("*")) { every.push(el); if (el.shadowRoot) walk(el.shadowRoot); } })(document);
      const box = (el) => el.getBoundingClientRect(), says = every.find((el) => el.matches(".says") && !el.closest(".sheet")), clip = box(says);
      const seen = [...says.querySelectorAll(".say")].map((el) => ({ words: el.textContent, r: box(el) })).filter(({ r }) => r.height)
        .map(({ words, r }) => ({ words, whole: r.top >= Math.max(0, clip.top) - 1 && r.bottom <= Math.min(innerHeight, clip.bottom) + 1, top: Math.max(r.top, clip.top), bottom: Math.min(r.bottom, clip.bottom), left: r.left, right: r.right }))
        .filter((n) => n.bottom - n.top > 1);
      const hud = every.find((el) => el.getAttribute("aria-label") === "Game HUD").shadowRoot;
      const buttons = [...hud.querySelectorAll("button"), ...every.filter((el) => el.id === "forge-use")].map((el) => ({ words: el.textContent, r: box(el) })).filter(({ r }) => r.width && r.height);
      const on = seen.flatMap((n) => buttons.filter(({ r }) => n.top < r.bottom && n.bottom > r.top && n.left < r.right && n.right > r.left).map((b) => [n.words.slice(0, 20), b.words]));
      return { newest: seen.some((n) => n.words === last && n.whole), seen: seen.map((n) => [n.words.slice(0, 20), Math.round(n.top), Math.round(n.bottom), n.whole]), buttons: buttons.map((b) => [b.words, Math.round(b.r.top), Math.round(b.r.bottom)]), on };
    }, last);
    if (process.argv.includes("--notes") || way === "desk") {
      const file = (of) => join(shots, "phone-notes-" + way.replace(" ", "-") + "-" + of + ".png");
      const short = await notes("Saved.");
      check(name("the newest of three notes is whole"), short.newest, short);
      check(name("and no note lies on a button"), short.buttons.length > 2 && short.buttons.some(([w]) => /^(Use|E \/ F)\b/.test(w)) && !short.on.length, short);
      if (shots) await page.screenshot({ path: file("short") });
      const long = await notes("Your last change isn't kept in your account yet. Leave this page open until it is, please.");
      check(name("a long one is whole too"), long.newest, long);
      check(name("and lies on no button"), !long.on.length, long);
      if (shots) await page.screenshot({ path: file("long") });
      check(name("no page errors"), !errors.length, errors);
      await ctx.close();
      continue;
    }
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
