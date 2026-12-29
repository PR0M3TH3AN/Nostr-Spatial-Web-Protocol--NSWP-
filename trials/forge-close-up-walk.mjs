// The guard bunker with its finished light and its walls' close-up detail, in a window of this machine's Chrome, to walk round in until it is closed.
//
//   WALK=only sh trials/forge-close-up.sh             as built, bright
//   EVENING=1 WALK=only sh trials/forge-close-up.sh   the evening, with its flicker, beams and dust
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
  await page.waitForFunction(() => window.__nswpTest?.state["forge-tour"] === "guard" && window.__forge.theForge().group.userData.close, null, { timeout: 90000 });
  await page.evaluate(async (evening) => {
    const f = window.__forge.theForge(), rooms = f.blockout.coatings.shade.rooms, { close, evening: e } = f.group.userData, from = performance.now();
    close.on = true; e.on = evening;
    while (performance.now() - from < 40000 && !(rooms.place.ready && f.blockout.coatings.fine?.on !== false && close.room?.ready(close.setup) && (!evening || e.effects?.settled))) await new Promise((next) => requestAnimationFrame(next));
    if (!rooms.place.ready) throw Error("The room's light wasn't there");
    document.getElementById("not-yet")?.remove();
  }, !!process.env.EVENING);
  console.log("The room is open and finished. W, A, S and D or the arrows walk, the mouse looks round.");
  console.log("Walk up to the broken wall over the desk, and to the tiles behind the bunk.");
  console.log("The switches are under Menu, then BitPortal, then Travel: Close-up detail, and Evening atmosphere for the warmer, dimmer light. Close the window when you're done.");
  await page.waitForEvent("close", { timeout: 0 });
} finally { await browser.close(); }
