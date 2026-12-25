// The live site as a guest, once on a phone and once at a desk: it opens, and in Play the newest of three notes is whole and lies on
// no button of the game. Every other address is closed, so nothing is sent anywhere, and nobody is signed in.
// Only after a release: BUILD=<the live build's name> SHOTS=<folder> node trials/forge-live-look.mjs
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { chromium } from "playwright-core";
const site = "https://forge.bitblocks.network/", want = process.env.BUILD, D = process.env.SHOTS;
if (!want || !D) { console.error("BUILD=<the live build's name> SHOTS=<folder> are needed"); process.exit(2); }
mkdirSync(D, { recursive: true });
setTimeout(() => { console.error("over 4 minutes"); process.exit(2); }, 240000).unref();
const browser = await chromium.launch({ channel: "chrome", headless: true, args: ["--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE forge.bitblocks.network", "--use-angle=vulkan", "--enable-features=Vulkan", "--ignore-gpu-blocklist", "--mute-audio"] });
let bad = 0; const check = (name, ok, got = "") => { console.log(ok ? "ok  " : "FAIL", name, ok ? "" : JSON.stringify(got)); if (!ok) bad++; };
const build = (await (await fetch(site + "nswp-build.json", { cache: "no-store" })).json()).build;
check("the live build is the one asked for", build === want, build);
for (const [way, viewport, phone] of [["phone", { width: 390, height: 844 }, true], ["desk", { width: 1280, height: 720 }, false]]) {
  const ctx = await browser.newContext({ viewport, serviceWorkers: "block", ...(phone ? { hasTouch: true, isMobile: true, deviceScaleFactor: 2 } : {}) }), page = await ctx.newPage(), errors = [];
  page.on("pageerror", (e) => errors.push(e.message)); page.on("dialog", (d) => void d.accept().catch(() => {}));
  const ready = () => page.waitForFunction(() => window.__nswpTest?.state["forge-ready"], null, { timeout: 100000 });
  try {
    await page.goto(site); await ready(); await page.waitForTimeout(2500); await page.screenshot({ path: join(D, way + "-1-opens.png") });
    await page.goto(site + "?example=woodland-dive"); await ready();
    const begin = page.getByRole("button", { name: phone ? "Continue on mobile" : "Start creating" });
    if (await begin.isVisible().catch(() => false)) await (phone ? begin.tap() : begin.click());
    if (!await page.evaluate(() => window.__nswpTest.state.forge?.exploring)) await page.evaluate(() => window.__nswpTest.controls.run("fg-explore"));
    await page.getByText("Health").first().waitFor({ timeout: 40000 }); await page.waitForTimeout(1500);
    const got = await page.evaluate(async () => {
      const last = "Your last change isn't kept in your account yet. Leave this page open until it is, please.";
      for (const words of ["The first note.", "The second note.", last]) window.__nswpTest.controls.say(words);
      await new Promise((r) => setTimeout(r, 700));
      const every = []; (function walk(root) { for (const el of root.querySelectorAll("*")) { every.push(el); if (el.shadowRoot) walk(el.shadowRoot); } })(document);
      const box = (el) => { const { top, bottom, left, right, width, height } = el.getBoundingClientRect(); return { top, bottom, left, right, width, height }; }, says = every.find((el) => el.matches(".says") && !el.closest(".sheet")), clip = box(says);
      const seen = [...says.querySelectorAll(".say")].map((el) => ({ words: el.textContent, r: box(el) })).filter(({ r }) => r.height && Math.min(r.bottom, clip.bottom) - Math.max(r.top, clip.top) > 1);
      const newest = seen.find((n) => n.words === last), hud = every.find((el) => el.getAttribute("aria-label") === "Game HUD")?.shadowRoot;
      const buttons = [...(hud?.querySelectorAll("button") ?? []), ...every.filter((el) => el.id === "forge-use")].map((el) => ({ words: el.textContent, r: box(el) })).filter(({ r }) => r.width && r.height);
      const tools = document.querySelector('aside[aria-label="Forge workspace"]'), health = every.find((el) => el.children.length === 0 && el.textContent.trim() === "Health");
      return { whole: !!newest && newest.r.top >= Math.max(0, clip.top) - 1 && newest.r.bottom <= Math.min(innerHeight, clip.bottom) + 1, seen: seen.map((n) => [n.words.slice(0, 16), n.r]), buttons: buttons.length,
        on: seen.flatMap((n) => buttons.filter(({ r }) => n.r.top < r.bottom && n.r.bottom > r.top && n.r.left < r.right && n.r.right > r.left).map((b) => b.words)), tools: tools && box(tools), health: health && box(health) };
    });
    await page.screenshot({ path: join(D, way + "-2-play-note.png") });
    check(way + ": the newest note is whole", got.whole, got); check(way + ": no note lies on a button of the game", got.buttons > 0 && !got.on.length, got);
    if (phone) check("phone: Health stands below the tools", !!got.tools && !!got.health && got.health.top >= got.tools.bottom - 1, [got.tools, got.health]);
    check(way + ": no page errors", !errors.length, errors);
  } catch (e) { bad++; console.log("FAIL", way, e.message.split("\n")[0]); await page.screenshot({ path: join(D, way + "-stopped.png") }).catch(() => {}); }
  await ctx.close();
}
await browser.close(); process.exit(bad ? 1 : 0);
