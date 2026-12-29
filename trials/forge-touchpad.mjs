// Getting around the map and the Studio without a mouse: the three buttons in the corner and two fingers on a touchpad, at a laptop's size.
// The buttons may cover nothing and be covered by nothing, a held one follows the pointer off the button, and a wheel zooms as ever.
// node --import tsx trials/forge-touchpad.mjs [small] [large]     (after building Forge; without a word both sizes)
// DIST=<folder> another build, SHOTS=<folder> pictures. About a minute and a half. Sealed.
import { goTo, pressTool, reveal } from "./forge-tools.mjs";
import { bad, browser, check, errors, open, pose, shaders, turned, off, until } from "./forge-touchpad-page.mjs";

const parts = process.argv.slice(2).filter((a) => !a.startsWith("--"));
setTimeout(() => { console.error("forge-touchpad: over 4 minutes"); process.exit(2); }, 200000).unref();
try {
  for (const [size, width, height] of [["small", 1366, 768], ["large", 1600, 1000]]) {
    if (parts.length && !parts.includes(size)) continue;
    const d = await open("/near.json", { size: { width, height } }), { page } = d, b = (k) => page.locator(`[data-steer=${k}]`);
    /** Nothing lies over the three, and they lie over nothing one could press. */
    const free = (where) => d.ev(() => {
      const deep = (x, y) => { let at = document.elementFromPoint(x, y); while (at?.shadowRoot) { const inner = at.shadowRoot.elementFromPoint(x, y); if (!inner || inner === at) break; at = inner; } return at; };
      const all = []; const walk = (root) => { for (const el of root.querySelectorAll("*")) { all.push(el); if (el.shadowRoot) walk(el.shadowRoot); } }; walk(document);
      const three = all.filter((el) => el.dataset?.steer), box = three[0]?.parentElement.getBoundingClientRect();
      if (three.length !== 3 || !box.width) return { three: three.length, box };
      const reached = three.every((el) => { const r = el.getBoundingClientRect(); return [[.5, .5], [.1, .1], [.9, .9]].every(([x, y]) => { const at = deep(r.left + r.width * x, r.top + r.height * y); return el === at || el.contains(at); }); });
      const under = all.filter((el) => el.matches("button,input,select,output,.compass,section,.inspector,.options") && !three.includes(el)).filter((el) => {
        const r = el.getBoundingClientRect(); if (r.width < 2 || r.height < 2 || !el.checkVisibility({ visibilityProperty: true, opacityProperty: true })) return false;
        return r.left < box.right && r.right > box.left && r.top < box.bottom && r.bottom > box.top;
      }).map((el) => el.className + " " + (el.getAttribute("aria-label") ?? el.textContent).slice(0, 40));
      return { reached, under, inside: box.right <= innerWidth && box.left > 0, box: [box.left, box.top, box.right, box.bottom].map(Math.round) };
    }).then((g) => { check(size + ", " + where + ": the three stand free", g.reached && !g.under.length && g.inside, g); return g; });
    await d.from([-5, 4.04, 7], .4, .9, 30);
    await free("map"); await d.pic(size + "-map");
    for (const kind of ["move", "zoom", "turn"]) {
      const r = await b(kind).boundingBox(), was = await pose(d);
      await page.mouse.move(r.x + r.width / 2, r.y + r.height / 2); await page.mouse.down();
      // Well away from the button, over the map.
      await page.mouse.move(r.x - 60, r.y + 130, { steps: 6 }); await page.mouse.up(); await page.waitForTimeout(80);
      const now = await pose(d);
      check(size + ", held " + kind, kind === "move" ? off(now, was) > .01 && turned(now, was) < 1e-3 : kind === "zoom" ? now.size !== was.size || off(now, was) > .01 : turned(now, was) > .1, { turned: turned(now, was), off: off(now, was), size: now.size / was.size });
      check(size + ", " + kind + " isn't chosen by a drag", (await b(kind).getAttribute("aria-pressed")) === "false");
    }
    await d.from([-5, 4.04, 7], .4, .9, 30);
    await b("turn").click(); await page.mouse.move(width / 2, height / 2);
    check(size + ": a click keeps it", await until(async () => (await b("turn").getAttribute("aria-pressed")) === "true"));
    check(size + ": the line below says how", await until(async () => await page.getByText("Drag to turn the view · Esc when done").count() === 1)); await d.pic(size + "-turn-chosen");
    let was = await pose(d); await page.mouse.down(); await page.mouse.move(width / 2 + 90, height / 2 + 20, { steps: 5 }); await page.mouse.up();
    check(size + ": a drag in the view turns it", turned(await pose(d), was) > .3);
    await page.keyboard.press("Escape");
    check(size + ": Escape ends it", await until(async () => (await b("turn").getAttribute("aria-pressed")) === "false"));
    // A made-up scroll always calls itself a wheel's full notch. Only one that goes both ways at once is plainly fingers,
    // and on a busy machine each may count as a gesture of its own.
    was = await pose(d); for (let i = 0; i < 12; i++) { await page.mouse.wheel(6, 1); await page.waitForTimeout(16); }
    let now = await pose(d); check(size + ": two fingers turn it", turned(now, was) > .2 && Math.abs(now.size - was.size) < 1e-6, turned(now, was));
    await page.waitForTimeout(300); was = now; await page.keyboard.down("Space"); for (let i = 0; i < 12; i++) { await page.mouse.wheel(6, 1); await page.waitForTimeout(16); } await page.keyboard.up("Space");
    now = await pose(d); check(size + ": with Space they move it", turned(now, was) < 1e-3 && off(now, was) > .01, off(now, was));
    await page.waitForTimeout(300); was = now; await page.mouse.wheel(0, -100); await page.waitForTimeout(80);
    now = await pose(d); check(size + ": a wheel zooms", turned(now, was) < 1e-3 && (now.size !== was.size || off(now, was) > 1e-4));
    // Build: a wall is chosen, with its panel and its handles; and the tool in hand.
    await page.locator("[data-tool=Fit]").first().click(); await d.settled();
    await d.ev(() => { const f = window.__forge.it(); f.blockout.tool = "select"; f.blockout.pick = { light: false, index: 3 }; f.blockout.highlight(); f.kit.controls.add(); }); await d.settled();
    await free("a room chosen"); await d.pic(size + "-build-chosen");
    const dock = page.getByLabel("Forge workspace", { exact: true });
    await pressTool(dock, "Wall"); await d.settled();
    await free("Wall in hand"); await d.pic(size + "-build-wall");
    await pressTool(dock, "Raise"); await d.settled();
    await free("Raise in hand"); await d.pic(size + "-raise");
    // Every tool of the menu, each with its panel.
    for (const name of ["Room", "Floor", "Path", "Dig", "Smooth", "Erode", "Water", "Paint", "Plant", "Nature", "Heightmap", "Surfaces", "Materials", "Sky", "Settings"]) {
      const inHand = await reveal(dock, name), at = page.locator(`[data-tool="${name}"]:visible, .bm.rack [data-build="${name}"]:visible`).first();
      // Finish and Scene are folded shut on a low screen.
      if (!await at.isVisible()) for (const head of ["Finish", "Scene"]) { const h = page.getByRole("button", { name: new RegExp("^" + head) }).first(); if (!await at.isVisible() && await h.isVisible()) { await h.click(); await page.waitForTimeout(200); } }
      if (!await at.isVisible()) { console.log("     not in the menu at this size: " + name); continue; }
      if (!inHand) await at.click();
      await d.settled();
      // The library and the material editor cover the whole view: then there is nothing to move, and no buttons either.
      if (await d.ev(() => document.elementFromPoint(innerWidth * .6, innerHeight * .5)?.tagName !== "CANVAS")) check(size + ", " + name + " covers the view: no buttons", !await b("turn").isVisible()); else await free(name);
      if (["Water", "Nature", "Heightmap", "Plant", "Materials", "Sky", "Settings"].includes(name)) await d.pic(size + "-" + name.toLowerCase());
    }
    await page.locator("[data-tool=Select]").first().click(); await d.settled();
    // An agent that builds along has its bar at the top.
    await d.ev(() => { window.__forge.it().guest = { update() {}, leaving() {}, look() {}, pause() {}, building: true, atWork: "Claude is building · 14 of 40 pieces" }; }); await page.waitForTimeout(400);
    await free("an agent at work"); await d.pic(size + "-agent");
    await d.ev(() => { window.__forge.it().guest = undefined; }); await page.waitForTimeout(300);
    await page.keyboard.press("Escape");
    await goTo(page, "Studio"); await page.locator('aside[aria-label="Studio"] .shelf').waitFor(); await page.waitForTimeout(700);
    await free("Studio"); await d.pic(size + "-studio");
    const bench = () => d.ev(() => { const { yaw, pitch, zoom, offset } = window.__forge.it().bench; return { yaw, pitch, zoom, x: offset.x }; });
    was = await bench(); const r = await b("turn").boundingBox(); await page.mouse.move(r.x + 18, r.y + 18); await page.mouse.down(); await page.mouse.move(r.x - 82, r.y + 58, { steps: 5 }); await page.mouse.up();
    now = await bench(); check(size + ", Studio: held Turn turns the model", now.yaw !== was.yaw && now.pitch !== was.pitch && now.zoom === was.zoom, [was, now]);
    await page.mouse.move(width / 2, height / 2); was = now; for (let i = 0; i < 10; i++) { await page.mouse.wheel(6, 2); await page.waitForTimeout(16); }
    now = await bench(); check(size + ", Studio: two fingers turn it", now.yaw !== was.yaw && now.zoom === was.zoom, [was, now]);
    await page.waitForTimeout(300); was = now; await page.mouse.wheel(0, -100); await page.waitForTimeout(80); now = await bench(); check(size + ", Studio: a wheel zooms", now.zoom > was.zoom && now.yaw === was.yaw);
    await d.pic(size + "-studio-turned"); await d.ctx.close();
  }
  check("no errors on the page", !errors.length, errors); check("no shader errors", !shaders.length, shaders);
} finally { await browser.close(); }
console.log(bad ? bad + " red" : "all green");
process.exit(bad ? 1 : 0);
