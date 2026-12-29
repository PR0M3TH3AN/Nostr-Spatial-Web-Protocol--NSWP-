// The guard room's tour stop in a page of its own, as the timing and the walk both open it.
import { origin, serveForge } from "./forge-seat-page.mjs";
import { writeFileSync } from "node:fs";

/** The room, ready, with its evening still off. `errors` fills with whatever goes wrong while it is open. */
export async function guardRoom(ctx, dist) {
  await ctx.routeWebSocket(/^wss?:\/\//, (ws) => ws.close());
  await serveForge(ctx, dist);
  const page = await ctx.newPage(), errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => { if (/THREE\.WebGLProgram|shader error|GL_INVALID|CONTEXT_LOST_WEBGL/i.test(m.text())) errors.push(m.text().slice(0, 300)); });
  await page.goto(origin + "/?tour=guard&extras=off");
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
    return !!e?.baked && e.settled && (r.place?.ready || r.near.ready);
  }, null, { timeout: ms, polling: 500 });
}

/**
 * What the world draws, as a file, without the menus over it. Taken from the canvas inside a frame: Playwright's own screenshot can wait
 * for ever for a browser that draws as fast as it can.
 */
export async function picture(page, file) {
  const url = await page.evaluate(() => new Promise((done, fail) => {
    const { renderer } = window.__forge.theForge(), own = renderer.render;
    setTimeout(() => { renderer.render = own; fail(Error("No frame was drawn to take a picture of")); }, 60000);
    renderer.render = function (scene, camera) {
      own.call(renderer, scene, camera);
      if (renderer.getRenderTarget()) return;
      renderer.render = own;
      done(renderer.domElement.toDataURL("image/png"));
    };
  }));
  writeFileSync(file, Buffer.from(url.slice(url.indexOf(",") + 1), "base64"));
}
