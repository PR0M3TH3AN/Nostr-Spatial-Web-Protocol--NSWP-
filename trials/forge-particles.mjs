// The particle editor in a real browser, as a person uses it: the fire's color and height changed at a desk, an effect made
// from nothing, placed, painted, edited, undone, saved and opened again; then a phone and a made-up headset.
//
//   node --import tsx sites/forge/build.mjs --tree-gen --quest-tour
//   node --import tsx trials/forge-particles.mjs [dist] [out] [desk] [phone] [headset]
//
// Nothing is published. Every host but the page itself is refused.
import { chromium } from "playwright-core";
import { mkdirSync } from "node:fs";
import { join, resolve } from "node:path";
import { GRAPHICS, SEALED } from "./lib.mjs";
import { headset, origin, serveForge } from "./forge-seat-page.mjs";
import { newRecipe, normalize, recipeText } from "../sites/forge/src/voxel/recipe.ts";

const dist = resolve(process.argv[2] ?? "sites/forge/dist"), out = resolve(process.argv[3] ?? ".shots/particles");
const asked = process.argv.slice(4), modes = asked.length ? asked : ["desk", "phone", "headset"];
mkdirSync(out, { recursive: true });
const meadow = recipeText(normalize(newRecipe(7)));
setTimeout(() => { console.error("forge-particles: over 6 minutes"); process.exit(2); }, 360000).unref();
let bad = 0;
const check = (name, ok, got) => { if (!ok) bad++; console.log((ok ? "ok    " : "FAIL  ") + name + (got === undefined || ok ? "" : "  " + JSON.stringify(got))); };
const forge = (page, f, arg) => page.evaluate("(" + f + ")(window.__forge.theForge()," + JSON.stringify(arg ?? null) + ")");
const effects = (page) => forge(page, (f) => ({ kit: f.blockout.state.paint?.effects ?? null, placed: f.blockout.state.effects ?? [], root: f.root, made: JSON.stringify([f.blockout.state.paint?.effects ?? null, f.blockout.state.effects ?? []]) }));
/** Whether this placed one plays the world's own effect. Its number is drawn by chance. */
const plays = (e, i) => !!e.placed[i]?.own && e.placed[i].own === e.kit?.own?.[0]?.id;
const until = async (what, ok = Boolean, ms = 10000) => { const end = Date.now() + ms; for (;;) { const got = await what(); if (ok(got) || Date.now() > end) return got; await new Promise((r) => setTimeout(r, 60)); } };
const ready = (page) => page.waitForFunction(() => { const f = window.__forge?.theForge?.(); return window.__nswpTest?.state?.["forge-ready"] && f?.ready && !f.refining && f.openParticles; }, undefined, { timeout: 60000 });

async function open(browser, options, xr = false) {
  const ctx = await browser.newContext({ serviceWorkers: "block", ...options }), errors = [];
  await ctx.routeWebSocket(/^wss?:\/\//, (ws) => ws.close());
  if (xr) await headset(ctx);
  await serveForge(ctx, dist);
  await ctx.route((u) => u.pathname === "/meadow.json", (r) => r.fulfill({ contentType: "application/json", body: meadow }));
  const page = await ctx.newPage();
  page.setDefaultTimeout(15000);
  page.on("pageerror", (e) => errors.push(e.message.slice(0, 300)));
  page.on("console", (m) => { if (/THREE\.WebGLProgram|shader error|GL_INVALID|too many/i.test(m.text())) errors.push(m.text().slice(0, 600)); });
  await page.goto(origin + "/?recipe=/meadow.json");
  await ready(page);
  // The greeting comes a moment after the world, and its menus once it is gone.
  if (!xr) await page.getByRole("button", { name: /^(Start creating|Continue on mobile)$/ }).click({ timeout: 3000 }).catch(() => {});
  return { ctx, page, errors, shot: (name) => page.screenshot({ path: join(out, name + ".png") }) };
}
/** The last change has landed: until then Undo passes over a press, and the world's root is still the one before. */
const landed = (page) => until(() => forge(page, (f) => f.ready && !f.refining));
const panelOf = (page) => page.locator('aside[aria-label="Particle editor"]');
/** Types into the box beside a slider. */
const type = async (panel, name, value) => { const box = panel.getByRole("textbox", { name, exact: true }); await box.fill(String(value)); await box.press("Enter"); };

/** Looks at the notes ten times a second from now on: how many stand there at once, for how long, and on what that can be pressed. */
const watchNotes = (page) => page.evaluate(() => {
  const says = document.querySelector("nswp-hud").shadowRoot.querySelector(".says"), seen = { most: 0, said: {}, on: [] }, box = (e) => { const r = e.getBoundingClientRect(); return r.width && r.height ? r : null; };
  const presses = (n, out = []) => { for (const e of n.querySelectorAll("*")) { if (e.matches("button,input,select,summary,a") && !e.closest(".says")) out.push(e); if (e.shadowRoot) presses(e.shadowRoot, out); } return out; };
  const top = (x, y) => { let e = document.elementFromPoint(x, y); for (let i; e?.shadowRoot && (i = e.shadowRoot.elementFromPoint(x, y)) && i !== e;) e = i; return e; };
  clearInterval(window.__notesWatch);
  window.__notes = seen;
  window.__notesWatch = setInterval(() => {
    const notes = [...says.children].filter(box);
    seen.most = Math.max(seen.most, notes.length);
    for (const n of notes) seen.said[n.textContent] = (seen.said[n.textContent] ?? 0) + 0.1;
    // The older ones go away while a new one is put in its place, in the same moment. A look in between would count both.
    if (notes.length) for (const e of presses(document)) {
      const b = box(e);
      if (b) for (const n of notes) {
        const r = box(n), l = Math.max(r.left, b.left), t = Math.max(r.top, b.top), right = Math.min(r.right, b.right), foot = Math.min(r.bottom, b.bottom);
        if (right - l < 2 || foot - t < 2) continue;
        const at = top((l + right) / 2, (t + foot) / 2), name = (e.getAttribute("aria-label") || e.textContent || e.type || e.tagName).trim().slice(0, 30);
        if (at && (at === e || e.contains(at)) && !seen.on.includes(name)) seen.on.push(name);
      }
    }
  }, 100);
});
const notes = (page) => page.evaluate(() => window.__notes);

/** One of the three, from its first press to its last. Where it stops, a picture says why, and the next one goes on. */
async function part(mode, browser, options, walk) {
  if (!modes.includes(mode)) return;
  const at = await open(browser, options, mode === "headset");
  try { await walk(at); } catch (e) { check(mode + ": went to the end", false, e.message.slice(0, 700)); await at.shot(mode + "-stopped").catch(() => {}); }
  check(mode + ": no errors", !at.errors.length, at.errors);
  await at.ctx.close();
}
const browser = await chromium.launch({ channel: "chrome", headless: true, args: [...SEALED(), ...GRAPHICS, "--mute-audio"] });
try {
  await part("desk", browser, { viewport: { width: 1504, height: 1003 } }, async ({ page, shot }) => {
    const panel = panelOf(page);
    const { root: start, made: untouched } = await effects(page);
    const inMenu = page.locator('aside[aria-label="Forge workspace"]').getByRole("button", { name: "Particles", exact: true });
    check("desk: Particles stands in the left menu, whatever is folded there", await inMenu.isVisible());
    await shot("desk-0-menu");
    await inMenu.click();
    check("desk: Particles in the left menu opens the panel", await until(() => panel.isVisible()));
    check("desk: opening it changes nothing", (await effects(page)).root === start);
    await page.waitForTimeout(1500);
    await shot("desk-1-fire");
    // By daylight the edges of the preview show.
    await panel.getByRole("combobox", { name: "Backdrop" }).selectOption("Day");
    await page.waitForTimeout(400);
    await shot("desk-1-fire-by-day");
    await panel.getByRole("combobox", { name: "Backdrop" }).selectOption("Dark");
    // The fire's color, typed as it is shown, and its height with the slider and a mouse.
    await type(panel, "First color as a number", "#2f6bff");
    const blue = await until(() => effects(page), (e) => e.kit?.recipes?.Fire?.tint === 0x2f6bff);
    check("desk: the fire's color", blue.kit?.recipes?.Fire?.tint === 0x2f6bff, blue.kit);
    const speed = panel.getByRole("slider", { name: "Speed", exact: true });
    await speed.scrollIntoViewIfNeeded();
    const box = await speed.boundingBox(), at = Number(await speed.inputValue()) / 1000, y = box.y + box.height / 2, x = box.x + 7 + (box.width - 14) * at;
    await page.mouse.move(x, y);
    await page.mouse.down();
    for (let i = 1; i <= 10; i++) await page.mouse.move(x + i * 5, y);
    check("desk: a drag is seen before it is saved", (await effects(page)).made === blue.made);
    await page.mouse.up();
    const tall = await until(() => effects(page), (e) => e.made !== blue.made);
    check("desk: letting go saves the taller fire", tall.kit?.recipes?.Fire?.speed > 1400, tall.kit?.recipes?.Fire?.speed);
    await page.waitForTimeout(1500);
    await shot("desk-2-blue-tall-fire");
    await page.keyboard.press("Control+z");
    check("desk: one Undo for the height", (await until(() => effects(page), (e) => e.made === blue.made)).made === blue.made);
    await landed(page);
    await page.keyboard.press("Control+z");
    check("desk: one more for the color", (await until(() => effects(page), (e) => e.made === untouched)).made === untouched);

    // An effect from nothing.
    await panel.getByRole("button", { name: "New effect" }).click();
    await until(() => effects(page), (e) => e.kit?.own?.length === 1);
    await page.waitForTimeout(2500);
    await shot("desk-3-new-effect");
    const name = panel.getByRole("textbox", { name: "Name of the effect" });
    await name.fill("Marsh light");
    await name.press("Enter");
    await panel.getByRole("button", { name: "Star", exact: true }).click();
    for (const [setting, value] of [["Born per second", 40], ["Speed in m/s", 0.8]]) {
      await type(panel, setting, value);
    }
    await type(panel, "First color as a number", "#7dff9a");
    const made = await until(() => effects(page), (e) => e.kit?.own?.[0]?.tint === 0x7dff9a);
    check("desk: a new effect with a name, a look and a color", made.kit?.own?.[0]?.name === "Marsh light" && made.kit.own[0].look === "Star" && made.kit.own[0].tint === 0x7dff9a, made.kit?.own?.[0]);
    check("desk: and the two numbers typed just before", made.kit?.own?.[0]?.rate === 40 && made.kit.own[0].speed === 800, made.kit?.own?.[0]);
    await page.waitForTimeout(1500);
    await shot("desk-3-own-effect");

    // Placed and painted.
    await panel.getByRole("button", { name: "Place in the world" }).click();
    check("desk: Place gives the world back", await until(async () => !(await panel.isVisible())));
    await page.waitForTimeout(600);
    await page.mouse.click(700, 640);
    const one = await until(() => effects(page), (e) => e.placed.length === 1);
    check("desk: one tap places it", plays(one, 0) && one.placed[0]?.kind === "Emitter", one.placed);
    await page.waitForTimeout(2000);
    await shot("desk-4-placed");
    await inMenu.click();
    await panel.getByRole("button", { name: "Paint a patch" }).click();
    await page.waitForTimeout(400);
    await page.mouse.move(420, 760);
    await page.mouse.down();
    for (let i = 1; i <= 20; i++) { await page.mouse.move(420 + i * 18, 760 + 20 * Math.sin(i / 3)); await page.waitForTimeout(16); }
    await page.mouse.up();
    const two = await until(() => effects(page), (e) => e.placed.length === 2);
    check("desk: a stroke paints a patch of it", plays(two, 1) && two.placed[1]?.kind === "Paint" && two.placed[1]?.path?.length > 1, two.placed.length);
    await page.waitForTimeout(2500);
    await shot("desk-5-patch");

    // A placed one: chosen with a press on it, edited, and what it is made of changed.
    await forge(page, (f) => f.setMode("off", "select"));
    await page.mouse.click(700, 625);
    check("desk: a press on a placed effect chooses it", await until(() => forge(page, (f) => f.blockout.tool === "effect" && f.fx.selected === 0)));
    check("desk: and moves nothing", (await effects(page)).made === two.made);
    const inspector = page.getByRole("button", { name: /^All effect tools/ }).first();
    check("desk: its own few settings come first", await until(() => inspector.isVisible()) && !(await page.getByRole("button", { name: "Lamp", exact: true }).isVisible()));
    const edit = page.getByRole("button", { name: /^Edit Marsh light/ }).first();
    check("desk: a chosen one offers to edit its effect", await until(() => edit.isVisible()));
    await shot("desk-6-chosen");
    await edit.click();
    await until(() => panel.isVisible());
    check("desk: which opens it in the panel", await panel.isVisible() && await name.inputValue() === "Marsh light");
    await type(panel, "First color as a number", "#ff7ddc");
    const pink = await until(() => effects(page), (e) => e.kit?.own?.[0]?.tint === 0xff7ddc);
    check("desk: the placed ones change with it", pink.kit?.own?.[0]?.tint === 0xff7ddc);
    await panel.getByRole("button", { name: "Done" }).click();
    await page.waitForTimeout(1500);
    await shot("desk-7-edited");
    await page.keyboard.press("Control+z");
    const back = await until(() => effects(page), (e) => e.kit?.own?.[0]?.tint === 0x7dff9a);
    check("desk: Undo in the world takes that back", back.kit?.own?.[0]?.tint === 0x7dff9a && back.placed.length === 2);

    // Kept on this device, and opened again.
    await landed(page);
    const { root } = await effects(page);
    await until(() => page.evaluate(() => localStorage.getItem("forge:last")), (r) => r === root);
    await page.goto(origin + "/?resume=1");
    await ready(page);
    const again = await effects(page), format = await forge(page, (f) => f.recipe().format);
    check("desk: still there after a reload", again.root === root && again.made === back.made && again.placed.length === 2 && again.kit?.own?.[0]?.name === "Marsh light", again);
    check("desk: the world says format 48", format === 48, format);
    await page.waitForTimeout(2500);
    await shot("desk-8-reloaded");
  });

  await part("phone", browser, { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true }, async ({ page, shot }) => {
    const panel = panelOf(page);
    await shot("phone-0-start");
    await watchNotes(page);
    await page.getByRole("button", { name: "Particles", exact: true }).first().tap();
    await page.waitForTimeout(1500);
    await shot("phone-1-fire");
    await panel.getByRole("combobox", { name: "Backdrop" }).selectOption("Day");
    await page.waitForTimeout(400);
    await shot("phone-1-fire-by-day");
    check("phone: nothing is wider than the screen", await panel.evaluate((h) => h.shadowRoot.querySelector(".side").scrollWidth <= 390));
    await panel.getByRole("button", { name: "Candle", exact: true }).tap();
    await type(panel, "First color as a number", "#40ff70");
    const green = await until(() => effects(page), (e) => e.kit?.own?.[0]?.tint === 0x40ff70);
    check("phone: a ready-made effect becomes one's own with its first change", green.kit?.own?.[0]?.name === "Candle 2", green.kit);
    await page.waitForTimeout(1000);
    await shot("phone-2-changed");
    check("phone: it says where the change is kept", Object.keys((await notes(page)).said).some((w) => w.includes("Candle 2")), await notes(page));
    await forge(page, (f) => f.refuse("Try a shorter name."));
    check("phone: a refusal is there at once, though another note still stood", await until(async () => (await notes(page)).said["Try a shorter name."], Boolean, 700), await notes(page));
    await page.waitForTimeout(6000);
    const told = await notes(page), unasked = /only in this browser/;
    check("phone: one note at a time", told.most === 1, told);
    check("phone: and never on anything that can be pressed", !told.on.length, told.on);
    check("phone: what nobody asked about waits until the panel is closed", !Object.keys(told.said).some((w) => unasked.test(w)), told.said);
    await panel.getByRole("button", { name: "Place in the world" }).tap();
    await page.waitForTimeout(600);
    await page.touchscreen.tap(195, 480);
    const placed = await until(() => effects(page), (e) => e.placed.length === 1);
    check("phone: a tap places it", plays(placed, 0), placed.placed);
    await page.waitForTimeout(2000);
    await shot("phone-3-placed");
    check("phone: and is said then", await until(() => page.getByText(unasked).first().isVisible(), Boolean, 12000));
    // Another panel that fills the screen, with nothing on it but what can be pressed: it makes room at its foot.
    await page.getByRole("button", { name: "Done", exact: true }).first().tap();
    await page.getByRole("button", { name: "Plant", exact: true }).first().tap();
    await page.waitForTimeout(1500);
    await watchNotes(page);
    await forge(page, (f) => { f.kit.controls.say("The first note."); f.refuse("The second one, with a few more words in it."); });
    await page.waitForTimeout(700);
    await shot("phone-4-plants");
    const plants = await notes(page);
    check("phone: the same over the plants", plants.most === 1 && !plants.on.length && Object.keys(plants.said).length > 0, plants);
  });
  await part("phone", browser, { viewport: { width: 844, height: 390 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true }, async ({ page, shot }) => {
    await page.getByRole("button", { name: "Particles", exact: true }).first().tap();
    check("phone, lying down: the panel opens", await until(() => panelOf(page).isVisible()));
    await watchNotes(page);
    await forge(page, (f) => { f.kit.controls.say("The first note."); f.refuse("The second one, with a few more words in it than fit in a line."); });
    await page.waitForTimeout(1500);
    await shot("phone-5-lying");
    const lying = await notes(page);
    check("phone, lying down: one note, and on nothing that can be pressed", lying.most === 1 && !lying.on.length && Object.keys(lying.said).length > 0, lying);
  });

  await part("headset", browser, { viewport: { width: 1200, height: 800 } }, async ({ page, shot }) => {
    const run = (id, v) => page.evaluate(([id, v]) => window.__nswpTest.controls.run(id, v), [id, v]);
    const rows = () => page.evaluate(() => { const is = (v) => typeof v === "function" ? v() : v; return window.__nswpTest.controls.view().sections.flatMap((s) => s.items).filter((i) => i.id.startsWith("fg-particle-") && !is(i.hidden)).map((i) => ({ id: i.id, label: is(i.label), on: is(i.on) })); });
    await page.evaluate(() => { window.__xr.position.set(0, 1.6, 0); window.__nswpTest.controls.run("vr"); });
    await page.waitForFunction(() => window.__nswpTest.state.xr === "presenting");
    await forge(page, (f) => f.openParticles());
    await page.waitForTimeout(2000);
    // The head turned to the menu on the left arm for a picture, and back.
    const atArm = async (name) => {
      await page.evaluate(() => window.__xr.quaternion.set(0, 0.32, 0, 0.947));
      await page.waitForTimeout(700);
      await shot(name);
      await page.evaluate(() => window.__xr.quaternion.set(0, 0, 0, 1));
    };
    const wrist = await rows();
    check("headset: the wrist says what is open and what can be done with it", ["name", "place", "paint", "done"].every((r) => wrist.some((w) => w.id === "fg-particle-" + r)), wrist);
    await shot("headset-1-fire");
    await atArm("headset-2-wrist");
    await run("fg-wrist-particle-look");
    await page.waitForTimeout(300);
    const color = (await rows()).find((r) => /-tint$/.test(r.id))?.id;
    check("headset: a page has the settings of its section", !!color, await rows());
    await run(color);
    await run(color + "-ink-0", "220");
    const blue = await until(() => effects(page), (e) => e.kit?.recipes?.Fire?.tint !== undefined);
    check("headset: the fire's hue from the wrist", (blue.kit?.recipes?.Fire?.tint & 255) > 200, blue.kit?.recipes?.Fire?.tint);
    await page.waitForTimeout(1200);
    await atArm("headset-3-blue-fire");
    await run("fg-wrist-home");
    await page.waitForTimeout(200);
    await forge(page, (f) => { if (!f.particles.shown) f.openParticles(); f.wrist.open("particle-pick"); });
    await page.waitForTimeout(300);
    await run("fg-particle-pick-new");
    await until(() => effects(page), (e) => e.kit?.own?.length === 1);
    await forge(page, (f) => f.wrist.open());
    await run("fg-particle-place");
    await page.waitForTimeout(500);
    check("headset: Place gives the world back with the effect in hand", await forge(page, (f) => !f.particles.shown && f.blockout.tool === "effect" && !!f.fx.draft.own && f.fx.draft.own === f.blockout.state.paint.effects.own[0].id));
    // One pull of the trigger, at the ground two steps ahead.
    await page.evaluate(() => { const c = window.__xr.controllers.right; c.position.set(0.25, 1.3, -0.35); c.quaternion.set(-0.38, 0, 0, 0.925); });
    await page.waitForTimeout(400);
    await page.evaluate(() => window.__xr.controllers.right.updateButtonValue("trigger", 1));
    await page.waitForTimeout(200);
    await page.evaluate(() => window.__xr.controllers.right.updateButtonValue("trigger", 0));
    const placed = await until(() => effects(page), (e) => e.placed.length === 1);
    check("headset: the trigger places it", plays(placed, 0), placed.placed);
    await page.waitForTimeout(2000);
    await shot("headset-4-placed");
  });
  console.log(bad ? bad + " didn't pass" : "All passed");
} finally { await browser.close(); }
process.exit(bad ? 1 : 0);
