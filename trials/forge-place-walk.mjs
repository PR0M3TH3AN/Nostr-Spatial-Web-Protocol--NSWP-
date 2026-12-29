// The guard bunker in a window of this machine's Chrome, to walk round in until it is closed.
//
//   WALK=only sh trials/forge-place-light.sh       as built, bright
//   EVENING=1 WALK=only sh trials/forge-place-light.sh   the evening, with its flicker, beams and dust
import { chromium } from "playwright-core";
import { GRAPHICS, SEALED } from "./lib.mjs";
import { origin, serveForge } from "./forge-seat-page.mjs";
import { resolve } from "node:path";

const browser = await chromium.launch({ channel: "chrome", headless: false, args: [...SEALED(), ...GRAPHICS, "--start-maximized"] });
try {
  const ctx = await browser.newContext({ serviceWorkers: "block", viewport: null });
  await ctx.routeWebSocket(/^wss?:\/\//, (ws) => ws.close());
  await serveForge(ctx, resolve(process.argv[2] ?? "sites/forge/dist"));
  // Nothing of the room shows before all of it is there.
  await ctx.addInitScript(() => { const cover = document.createElement("style"); cover.id = "not-yet"; cover.textContent = "html::after{content:'Getting the room ready ...';position:fixed;inset:0;background:#111;color:#ddd;font:20px sans-serif;display:grid;place-items:center;z-index:2147483647}"; const put = () => (document.documentElement ? document.documentElement.append(cover) : setTimeout(put, 1)); put(); });
  const page = await ctx.newPage();
  await page.goto(origin + "/?tour=guard&extras=off");
  await page.waitForFunction(() => window.__nswpTest?.state["forge-tour"] === "guard", null, { timeout: 90000 });
  await page.evaluate(async (evening) => {
    const f = window.__forge.theForge(), rooms = f.blockout.coatings.shade.rooms, e = f.group.userData.evening, from = performance.now();
    if (evening) e.on = true;
    while (performance.now() - from < 40000 && !(rooms.place.ready && f.blockout.coatings.fine?.on !== false && (!evening || (e.effects?.baked && e.effects.settled)))) await new Promise((next) => requestAnimationFrame(next));
    if (!rooms.place.ready) throw Error("The room's light wasn't there");
    document.getElementById("not-yet")?.remove();
  }, !!process.env.EVENING);
  console.log("The room is open and finished. W, A, S and D or the arrows walk, the mouse looks round.");
  console.log("For the evening light press Menu, then BitPortal, then Travel. Close the window when you're done.");
  await page.waitForEvent("close", { timeout: 0 });
} finally { await browser.close(); }
