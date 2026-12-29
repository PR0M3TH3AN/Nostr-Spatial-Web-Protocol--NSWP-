// The guard quarters as they open, and "What this room costs" in them with turns of a second (&costs=short is &costs=1 with those; a
// real headset ignores it): each part goes away and comes back, the room is the same afterwards, also after a stop, and the pieces
// go to a pretend BitPulse, every turn once. Under 200 seconds. node trials/forge-room-costs.mjs <quest-tour build> <pictures> desk|headset
import assert from "node:assert/strict";
import { mkdirSync, writeFileSync } from "node:fs";
import { chromium } from "playwright-core";
import { GRAPHICS, SEALED } from "./lib.mjs";
import { headset, origin, serveForge } from "./forge-seat-page.mjs";

const [dist, pictures, mode] = process.argv.slice(2), vr = mode === "headset";
assert.ok(dist && pictures && (vr || mode === "desk"), "Expected <quest-tour build> <pictures> desk|headset");
mkdirSync(pictures, { recursive: true });
setTimeout(() => { console.log("Out of time"); process.exit(2); }, 200000).unref();
const QUEST = "Mozilla/5.0 (X11; Linux x86_64; Quest 3S) AppleWebKit/537.36 (KHTML, like Gecko) OculusBrowser/41.0 Chrome/146.0.0.0 VR Safari/537.36";
const browser = await chromium.launch({ channel: "chrome", headless: true, args: [...SEALED(), ...GRAPHICS, "--mute-audio"] });
try {
  const ctx = await browser.newContext({ serviceWorkers: "block", viewport: { width: 1280, height: 900 }, ...(vr && { userAgent: QUEST }) }), sent = [], errors = [];
  await ctx.routeWebSocket(/^wss?:\/\//, (w) => w.close());
  if (vr) await headset(ctx);
  await serveForge(ctx, dist);
  await ctx.route((url) => url.origin !== origin, (route) => {
    const r = route.request();
    if (r.method() !== "POST") return route.fallback();
    sent.push(JSON.parse(r.postData()));
    return route.fulfill({ status: 204, headers: { "access-control-allow-origin": origin } });
  });
  const page = await ctx.newPage(), ev = (f, a) => page.evaluate(f, a);
  page.setDefaultTimeout(90000);
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => { if (/THREE\.WebGL|shader error|GL_INVALID|CONTEXT_LOST/i.test(m.text()) && !/KHR_parallel/.test(m.text())) errors.push(m.text().slice(0, 300)); });
  const rows = () => ev(() => window.__nswpTest.controls.view().sections.flatMap((s) => s.items).filter((i) => /^fg-costs/.test(i.id) && !(typeof i.hidden === "function" ? i.hidden() : i.hidden)).map((i) => (typeof i.label === "function" ? i.label() : i.label)));
  const run = (id) => ev((id) => { if (!window.__nswpTest.controls.run(id)) throw Error("The menu has no " + id); }, id);
  const costs = (what) => ev((what) => { const c = window.__forge.theForge().group.userData.costs, r = c.run; return { at: r?.at ?? 0, name: r?.order[r.at], phase: r?.phase, running: c.running, order: r?.order, made: r?.made, list: c.list, turns: what === "turns" ? r.turns : undefined }; }, what);
  const until = async (so, what, ms = 150000) => { for (const from = Date.now(); ; ) { const c = await costs(); if (so(c)) return c; assert.ok(Date.now() - from < ms, what + ": " + JSON.stringify({ ...c, order: 0 })); await page.waitForTimeout(100); } };
  const open = () => page.goto(origin + "/?tour=guard&costs=short");
  const ready = () => page.waitForFunction(() => window.__nswpTest?.state["forge-ready"] && window.__forge.theForge().group.userData.costs);
  const wear = async () => { await ready(); await ev(() => { window.__xr.position.set(0, 1.6, 0); window.__nswpTest.controls.run("vr"); }); await page.waitForFunction(() => window.__nswpTest.state.xr === "presenting"); };
  const shot = (name) => page.screenshot({ path: `${pictures}/costs-${mode}-${name}.png` });
  /** A picture of the menu on this test's own tab: on the arm in a headset; on a screen as a person gets there, by the arch and BitPortal's half of the menu. */
  const menu = async (name) => {
    const hud = page.locator("nswp-hud"), tab = hud.getByRole("tab", { name: "What this room costs", exact: true });
    if (vr) await ev(() => { const l = window.__xr.controllers.left; l.position.set(.17, 1.24, -.43); l.quaternion.set(-.270598, -.653281, .270598, .653281); window.__nswpTest.controls.signal("show:room-costs"); });
    else if (!(await tab.isVisible())) {
      const kits = hud.getByRole("tab", { name: "BitPortal's menu", exact: true });
      if (!(await kits.isVisible())) await hud.getByRole("button", { name: "Menu", exact: true }).click({ timeout: 8000 });
      await page.waitForTimeout(500);
      if (await kits.isVisible()) await kits.click({ timeout: 8000 });
      await tab.click({ timeout: 8000 });
    }
    await page.waitForTimeout(1200);
    await shot(name);
    if (!vr) await page.keyboard.press("Escape");
  };
  /** The brightest channel beside the middle of the picture and of each eye. */
  const brightest = async (picture) => {
    const other = await ctx.newPage();
    try {
      return await other.evaluate(async (from) => {
        const image = new Image(); image.src = "data:image/png;base64," + from; await image.decode();
        const c = document.createElement("canvas"); c.width = image.width; c.height = image.height;
        const g = c.getContext("2d"); g.drawImage(image, 0, 0);
        return [.5, .25, .75].map((x) => Math.max(...g.getImageData(Math.round(image.width * x) - 30, Math.round(image.height / 2) - 30, 1, 1).data.slice(0, 3)));
      }, picture.toString("base64"));
    } finally { await other.close(); }
  };
  /** What stands, how it is hidden and which numbers the walls get: the same before and after, or something was not put back. */
  const room = () => ev(() => {
    const f = window.__forge.theForge(), { close, evening } = f.group.userData, all = [];
    f.group.traverse((o) => { if (o.material) all.push(o.name + ":" + o.layers.mask); });
    const fine = f.blockout.coatings.fine;
    return JSON.stringify([all.sort(), f.kit.scene.background?.uuid ?? f.kit.scene.background?.getHex?.() ?? null, close.held ?? null, evening.held ?? null, close.on, evening.on, evening.lent, f.blockout.coatings.shade.contacts.amount.value, fine.on, fine.kept, fine.close.on, close.room.damage.mode, f.frameBudget.holding, !!f.sceneFrame]);
  });

  /** Every choice that a row changes. */
  const own = () => ev(() => { const f = window.__forge.theForge(), { close, evening } = f.group.userData, b = f.blockout, { enabled, bounce, baked, sharp, flicker } = b.coatings.shade.rooms;
    return JSON.stringify([evening.on, evening.setup, close.on, close.setup, b.planting.lowPoly, b.planting.middleLOD, b.atmosphere.shadowsHere ?? null, f.handButtons.setting, { enabled, bounce, baked, sharp, flicker }, !!f.kit.monitor?.active]); });

  const from = Date.now(), said = () => Math.round((Date.now() - from) / 1000) + " s";
  // The guard quarters as they open, a second, three and eight seconds after they can be seen.
  await open();
  await page.waitForFunction(() => { const f = window.__forge?.theForge?.(); return f?.ready && f.group.visible; }, undefined, { polling: 50 });
  if (vr) await wear();
  const seen = Date.now();
  for (const s of [1, 3, 8]) { await page.waitForTimeout(Math.max(0, s * 1000 - (Date.now() - seen))); await shot("opens-" + s + "s"); }
  const on = await ev(() => { const { close, evening } = window.__forge.theForge().group.userData; return { evening: evening.on, close: close.on, damage: close.room?.damage?.mode, cheaper: close.setup.cheaper, window: evening.setup.window, wet: close.setup.mirror }; });
  console.log("opens with", JSON.stringify(on));
  assert.deepEqual(on, { evening: true, close: true, damage: "shapes", cheaper: vr, window: vr ? "light" : "full", wet: "off" });

  // The start line, on the bar and in the menu.
  await ready();
  const before = await rows(), was = await room();
  console.log("before\n  " + before.join("\n  "));
  assert.ok(before.some((l) => l.startsWith("What this room costs \u00b7 about ")), "The row that starts it");
  assert.ok(before.some((l) => l.includes("Twice the whole room goes dark for a few seconds")), "That it goes dark is said before the start");
  assert.ok(before.some((l) => (vr ? /^A test's result goes to BitPulse by itself, when it ends or in pieces while it runs: / : /^On a screen the results only stand here/).test(l)), "Where the results go stands before the start");
  await menu("1-start");

  // Every row that changes the picture is pressed first. The run measures the room as it opens all the same, and gives all of it back.
  const plan = () => ev(() => { const { room } = window.__forge.theForge().group.userData.costs; return [room.parts(), room.choices(), room.whole(), room.changed()]; }), fresh = await plan(), untouched = await own();
  const pressed = await ev(() => {
    const c = window.__nswpTest.controls, up = (i) => !(typeof i.hidden === "function" ? i.hidden() : i.hidden), all = c.view().sections.flatMap((s) => s.items).filter(up).map((i) => i.id);
    const ids = all.filter((id) => (/^fg-(evening|close)-/.test(id) && !/-(time|share|goes|send|when|status|again|typed|shafts-bar|line-\d)$/.test(id)) || ["fg-access-trees", "fg-access-sun-shadows", "fg-access-button-names", "vr-performance"].includes(id));
    // The two whole halves last: their own rows are gone after that.
    ids.push("fg-evening", "fg-close");
    for (const id of ids) c.run(id);
    return ids;
  });
  await page.waitForTimeout(2500);
  const mine = await own();
  console.log("pressed first:", pressed.join(" "), "\n  ", mine);
  assert.ok(pressed.length > 18 && mine !== untouched);
  assert.deepEqual(await plan(), fresh, "What it would measure is the same, whatever was switched");
  const changed = await room();
  await shot("1-changed");

  // One whole run.
  const start = Date.now();
  await run("fg-costs-now");
  if (vr) {
    // The first press from the bar shows what goes where. The next one starts.
    assert.equal((await costs()).running, false, "Nothing starts before it was shown what is sent");
    await page.waitForTimeout(1200); await shot("1-told");
    await run("fg-costs-now");
  }
  assert.ok((await rows()).some((l) => l.startsWith("Stop measuring")));
  await until((c) => c.phase === "count" && c.name === "full", "the first full room"); await shot("2-full");
  assert.equal(await own(), untouched, "All of it stands as the room opens while it is measured");
  await until((c) => c.phase === "count" && c.name === "furniture", "furniture away"); await shot("2-furniture-away");
  await until((c) => c.phase === "count" && c.name === "nothing", "nothing drawn"); const nothing = await shot("3-nothing");
  const light = await brightest(nothing);
  console.log("with nothing drawn the brightest is", light.join(", "), "of 255");
  assert.ok(Math.max(...light) <= 8, "The picture with nothing drawn is black");
  const whole = await until((c) => !c.running, "the end");
  assert.equal(whole.at, whole.order.length, "All turns: " + JSON.stringify(await rows()));
  await page.waitForTimeout(1500);
  const { turns } = await costs("turns");
  console.log(whole.order.length, "turns in", Math.round((Date.now() - start) / 1000), "s; other shaders were made before the first turn for:", whole.made.join(", ") || "none");
  for (const t of turns) console.log("  " + t.name.padEnd(16), String(t.frames).padStart(4), "pictures", t.seconds.toFixed(2), "s, longest", Math.round(t.longestMs), "ms, graphics", t.gpuMs?.toFixed(2) ?? "?", "ms, page", t.cpuMs?.toFixed(1), "ms, draws", Math.round(t.draws), "triangles", Math.round(t.triangles), "programs", t.programs);
  assert.equal(new Set(turns.map((t) => t.programs)).size, 1, "No program was made once counting began");
  assert.deepEqual([await room(), await own()], [changed, mine], "The room as the visitor had it after a whole run");
  // Hidden is not drawn: these parts have draws of their own.
  const mean = (name, what) => { const all = turns.filter((t) => t.name === name); return all.reduce((n, t) => n + t[what], 0) / all.length; };
  for (const name of ["furniture", "small-pieces", "nothing"]) assert.ok(mean(name, "draws") < mean("full", "draws"), name + " was still drawn");
  const after = await rows();
  console.log("after\n  " + after.join("\n  "));
  assert.ok(whole.list.length >= 16 && after.includes(whole.list[0]), "The list stands in the menu");
  if (!vr) assert.equal(await page.locator("nswp-hud").getByRole("tab", { name: "What this room costs", exact: true }).getAttribute("aria-selected"), "true", "The menu opens on the list by itself");
  await menu("4-list");
  if (vr) {
    let first = 0;
    for (const b of sent) { assert.deepEqual([b.v, b.synthetic, b.session, b.planned, b.first, b.run], [16, true, "xr-emulated", whole.order.length, first, sent[0].run]); first += b.turns.length; }
    assert.deepEqual(sent.flatMap((b) => b.turns.map((t) => t[0])), whole.order, "Every turn once, in order");
    assert.ok(after.some((l) => l.startsWith("BitPulse has all of it so far")));
    writeFileSync(`${pictures}/costs-pieces.json`, JSON.stringify(sent));
    assert.ok(sent.every((b) => b.settings === "set"), "Each piece says that all settings were the test's own");
    console.log(sent.length, "pieces, the longest", Math.max(...sent.map((b) => JSON.stringify(b).length)), "bytes; the picture", JSON.stringify(sent[0].picture));
  } else assert.equal(sent.length, 0, "Nothing goes from a screen");
  console.log("whole run done after", said());

  // Another one, left for a moment and then stopped in the middle: the room is whole again, and it can go on in another page.
  await run("fg-costs");
  await until((c) => c.running && c.at === 0, "a new start");
  await until((c) => c.phase === "count" && c.at === 6, "past the first full room");
  if (vr) {
    await ev(() => window.__xr.updateVisibilityState("hidden")); await page.waitForTimeout(1500);
    const off = await costs();
    assert.deepEqual([off.phase, off.at, off.running], ["away", 6, true], "It waits while the headset is off");
    await ev(() => window.__xr.updateVisibilityState("visible"));
    await until((c) => c.at === 7, "the turn again");
  }
  await run("fg-costs");
  await page.waitForTimeout(800);
  assert.equal((await costs()).running, false);
  assert.deepEqual([await room(), await own()], [changed, mine], "The room as the visitor had it after a stop");
  // Also with nothing drawn: the sky's own color comes back.
  await ev(() => window.__forge.theForge().group.userData.costs.room.away("nothing")); await page.waitForTimeout(400);
  assert.notEqual(await room(), changed);
  await ev(() => window.__forge.theForge().group.userData.costs.room.away("full"));
  assert.equal(await room(), changed, "The room as it was after nothing");
  await open(); await ready();
  if (vr) {
    const flat = await rows();
    assert.ok(!flat.some((l) => l.startsWith("Go on where it stopped")) && flat.some((l) => l.endsWith(" · go on in VR")), "Outside VR it says where it can go on: " + JSON.stringify(flat));
    await wear(); await page.waitForTimeout(1500);
  }
  assert.ok((await rows()).some((l) => l.startsWith("Go on where it stopped")), "It can go on in another page");
  assert.deepEqual(errors, []);
  console.log("GREEN", mode, Math.round((Date.now() - from) / 1000), "s");
} finally { await browser.close(); }
