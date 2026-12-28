// The guard room's tour stop in a page of its own, as the timing and the walk both open it.
import { origin, serveForge } from "./forge-seat-page.mjs";

/** The room, ready, with its evening still off. `errors` fills with whatever goes wrong while it is open. */
export async function guardRoom(ctx, dist) {
  await ctx.routeWebSocket(/^wss?:\/\//, (ws) => ws.close());
  await serveForge(ctx, dist);
  const page = await ctx.newPage(), errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => { if (/THREE\.WebGLProgram|shader error|GL_INVALID|CONTEXT_LOST_WEBGL/i.test(m.text())) errors.push(m.text().slice(0, 300)); });
  await page.goto(origin + "/?tour=guard");
  await page.waitForFunction(() => window.__nswpTest?.state["forge-tour"] === "guard", null, { timeout: 90000 });
  await page.waitForFunction(() => window.__forge.theForge().blockout.coatings.shade.rooms.ready, null, { timeout: 60000 });
  await page.waitForFunction(() => window.__forge.theForge().group.userData.evening, null, { timeout: 10000 });
  return { page, errors };
}

/** The new lamp shadows under the evening's light, in place and with nothing left to work out. Half a minute or so in the background, once for a page. */
export async function newShadows(page, held, ms = 300_000) {
  await page.evaluate(async (held) => {
    const f = window.__forge.theForge();
    f.blockout.coatings.shade.rooms.sharp = true;
    f.group.userData.evening.held = held;
    // Until the lamps have been told.
    for (let i = 0; i < 4; i++) await new Promise((next) => requestAnimationFrame(next));
  }, held);
  await page.waitForFunction(() => {
    const f = window.__forge.theForge(), r = f.blockout.coatings.shade.rooms, e = f.group.userData.evening.effects;
    if (r.mask.failed) throw Error("The new shadows could not be baked");
    return !!e?.baked && e.settled && r.near.ready;
  }, null, { timeout: ms, polling: 500 });
}
