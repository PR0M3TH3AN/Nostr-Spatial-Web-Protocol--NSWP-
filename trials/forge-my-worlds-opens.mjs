// Before every release: My Worlds opens, and the page goes on answering, signed in with a made-up account and as a guest, on a desk and
// on the wrist; Dev Worlds too, where the build has it. No account of anybody's and no outside network. About a minute.
// node --import tsx trials/forge-my-worlds-opens.mjs [<static folder of a build>]     (SHOTS=<folder> for pictures)
import { existsSync, mkdirSync } from "node:fs";
import { join } from "node:path";
import { chromium } from "playwright-core";
import { simulateAccount } from "./forge-private.mjs";
import { headset, origin, serveForge } from "./forge-seat-page.mjs";
import { GRAPHICS, ROOT, SEALED } from "./lib.mjs";

const dist = process.argv[2] ?? join(ROOT, "sites/forge/dist"), shots = process.env.SHOTS, SOON = 2000;
if (!existsSync(join(dist, "app.js"))) { console.error("no build in " + dist); process.exit(2); }
if (shots) mkdirSync(shots, { recursive: true });
setTimeout(() => { console.error("forge-my-worlds-opens: over 4 minutes"); process.exit(2); }, 240000).unref();
let bad = 0;
const check = (n, ok, got) => { console.log(ok ? "ok  " : "FAIL", n, got === undefined ? "" : JSON.stringify(got)); if (!ok) bad++; };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms)), LATE = "no answer";
const within = (p, ms) => Promise.race([p.catch((e) => String(e.message).slice(0, 200)), sleep(ms).then(() => LATE)]);

async function visit(device, account) {
  // A browser each: a page that stands still holds on to its own.
  const browser = await chromium.launch({ channel: "chrome", headless: true, args: [...SEALED(), ...GRAPHICS, "--mute-audio"] });
  const name = (words) => device + (account ? ", signed in: " : ", a guest: ") + words, xr = device === "headset", errors = [];
  try {
    const ctx = await browser.newContext({ serviceWorkers: "block", viewport: { width: 1280, height: 900 } });
    if (xr) await headset(ctx);
    await serveForge(ctx, dist);
    if (account) await simulateAccount(ctx); else await ctx.routeWebSocket(/^wss?:/, (ws) => ws.close());
    const page = await ctx.newPage(), ev = (f, a) => page.evaluate(f, a);
    page.on("pageerror", (e) => errors.push(e.message));
    await page.goto(origin + "/");
    await page.waitForFunction(() => window.__nswpTest?.state?.["forge-ready"] === true, null, { timeout: 60000 });
    const begin = page.getByRole("button", { name: "Start creating" });
    if (await begin.isVisible().catch(() => false)) await begin.click();
    const note = () => { const s = window.__nswpTest.controls.view().sections.find((s) => s.id === "my-worlds"); return String(typeof s?.note === "function" ? s.note() : s?.note); };
    if (account) await page.waitForFunction(`/in your account/.test((${note})())`, null, { timeout: 40000 });
    if (xr) { await ev(() => window.__nswpTest.controls.run("vr")); await page.waitForFunction(() => window.__nswpTest.state.xr === "presenting", null, { timeout: 30000 }); }
    await page.waitForTimeout(1000);
    /** Presses something, and says how long the page took until it drew again and could say what it shows. */
    const press = async (words, act, seen) => {
      const from = Date.now(), done = act();
      done.catch(() => {});
      const got = await within(done.then(() => ev(() => new Promise((r) => requestAnimationFrame(() => setTimeout(() => r("answers")))))), SOON), ms = Date.now() - from;
      check(name(words + ", and the page answers within 2 s"), got === "answers", got === "answers" ? ms : got);
      if (got !== "answers") return false;
      // Still after a while, with whatever the list looked up meanwhile.
      await page.waitForTimeout(1500);
      const still = await within(ev(seen), SOON);
      check(name(words + ", and it shows its rows"), Array.isArray(still) && still.length > 1, still === LATE ? LATE : still?.length ?? still);
      if (shots) await within(page.screenshot({ path: join(shots, "opens-" + device + (account ? "-account" : "-guest") + "-" + words.replace(/\W+/g, "-") + ".png") }), 8000);
      return Array.isArray(still);
    };
    const rows = () => { const is = (v) => (typeof v === "function" ? v() : v); return window.__nswpTest.controls.view().sections.find((s) => s.id === "my-worlds")?.items.filter((i) => !is(i.hidden)).map((i) => i.id); };
    const open = xr ? () => ev(() => { window.__nswpTest.console.setOpen(true, "here"); window.__nswpTest.controls.signal("show:my-worlds"); }) : () => page.getByLabel("Forge workspace").locator("[data-tool=Worlds]").click({ timeout: SOON });
    if (!(await press("My Worlds opens", open, rows))) return;
    if ((await ev(rows)).includes("fg-dev")) await press("Dev Worlds opens", () => ev(() => { window.__nswpTest.controls.run("fg-dev"); }), rows);
    check(name("no errors on the page"), !errors.length, errors.slice(0, 3));
  } catch (e) { check(name("came through"), false, String(e.message).slice(0, 300)); } finally { await within(browser.close(), 5000); }
}
await visit("desk", true); await visit("headset", true); await visit("desk", false);
console.log(bad ? bad + " red" : "all green"); process.exit(bad ? 1 : 0);
