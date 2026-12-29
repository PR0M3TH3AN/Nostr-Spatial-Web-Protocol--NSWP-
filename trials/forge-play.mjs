// Sealed Forge built site. Real signed item and catalog, local responses and a guest hold in place of a real account.
import { ROOT, HOST, GRAPHICS, SEALED, siteRules, fulfill, SHOTS } from "./lib.mjs";
import { join, extname } from "node:path";
import { existsSync, readFileSync, mkdirSync } from "node:fs";
import assert from "node:assert/strict";
import { reveal } from "./forge-tools.mjs";
const pw = await import(ROOT + "/node_modules/playwright-core/index.mjs");
const site = "https://" + HOST + ":4399",
  dist = join(ROOT, "sites/forge/dist");
// Both editor URLs need explicit Vercel routes. Keep the isolated runner out of that policy.
const { headers } = JSON.parse(readFileSync(join(dist, "vercel.json")));
const rules = siteRules(dist);
for (const source of ["/", "/index\\.html"]) {
  assert.ok(headers.some((rule) => rule.source === source), "Missing editor header route " + source);
}
assert.deepEqual(rules("/"), rules("/index.html"));
assert.match(rules("/")["Content-Security-Policy"], /connect-src [^;]*https:/);
assert.match(rules("/item-box.html")["Content-Security-Policy"], /default-src 'none'/);
assert.equal(rules("/item-box.html")["Permissions-Policy"], undefined);
const catalog = JSON.parse(readFileSync(join(ROOT, "sites/forge/door/catalog.json")));
const item = JSON.parse(readFileSync(join(ROOT, "sites/items/dart-blaster.event.json")));
const coord = item.kind + ":" + item.pubkey + ":" + item.tags.find((t) => t[0] === "d")[1];
const browser = await pw.chromium.launch({
  channel: "chrome",
  headless: true,
  args: [...SEALED(HOST), ...GRAPHICS],
});
const errors = [];
mkdirSync(SHOTS, { recursive: true });
try {
  const ctx = await browser.newContext({ ignoreHTTPSErrors: true, viewport: { width: 1220, height: 760 } });
  await ctx.routeWebSocket(/^wss?:/, (ws) =>
    ws.onMessage((m) => {
      const [t, id, ...filters] = JSON.parse(String(m));
      if (t !== "REQ") return;
      if (filters.some((f) => f.kinds?.includes(item.kind) && f.authors?.includes(item.pubkey)))
        ws.send(JSON.stringify(["EVENT", id, item]));
      ws.send(JSON.stringify(["EOSE", id]));
    }),
  );
  await ctx.route("**/*", (route) => {
    const u = new URL(route.request().url());
    if (["data:", "blob:"].includes(u.protocol)) return route.continue();
    if (u.origin === "https://portal.bitblocks.network" && u.pathname === "/go/")
      return route.fulfill({ status: 200, contentType: "text/html", body: "<title>Sealed Airlock</title>" });
    const asset = u.origin === "https://grove.bitblocks.network" && /^\/items\/[0-9a-f]{64}\.[a-z0-9]+$/.test(u.pathname);
    if (!asset && u.origin !== site) return route.abort();
    const name = u.pathname === "/" || catalog.some((r) => "/" + r.slug === u.pathname) ? "/index.html" : u.pathname;
    const file = join(asset ? join(ROOT, "sites/grove/dist") : dist, name);
    if (!existsSync(file)) return route.fulfill({ status: 404 });
    const mime = {
      ".wasm": "application/wasm",
      ".js": "text/javascript",
      ".html": "text/html",
      ".json": "application/json",
      ".webp": "image/webp",
      ".glb": "model/gltf-binary",
      ".ogg": "audio/ogg",
    };
    return fulfill(route, {
      status: 200,
      headers: asset ? { "access-control-allow-origin": "*" } : siteRules(dist)(u.pathname),
      contentType: mime[extname(file)] ?? "application/octet-stream",
      body: readFileSync(file),
    });
  });
  const page = await ctx.newPage();
  page.setDefaultTimeout(15000);
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => {
    if (m.type() === "error" && /content security|shader|ReferenceError|RangeError|TypeError/i.test(m.text()))
      errors.push(m.text().slice(0, 180));
  });
  const wait = (fn) => page.waitForFunction(fn, null, { timeout: 15000 });
  const load = async (path) => {
    await page.goto(site + path);
    await wait(() => window.__nswpTest?.state?.["forge-ready"]);
  };
  const dock = page.getByLabel("Forge workspace"),
    sheet = page.getByLabel("Forge inspector");
  const click = async (parent, name) => {
    if (parent === dock && typeof name === "string") await reveal(dock, name);
    await parent
      .getByRole("button", { name, exact: typeof name === "string" })
      .first()
      .click();
  };
  const equip = async () => {
    const result = await page.evaluate(async (coord) => {
      const h = window.__nswpTest.hold;
      const first = await h(coord);
      return first.ok ? first : await h(coord);
    }, coord);
    assert.equal(result.ok, true, JSON.stringify(result));
    await wait(() => JSON.stringify(window.__nswpTest.play()).includes('"running"'));
  };
  const hold = async () => {
    await equip();
    await page.mouse.click(733, 330);
    await wait(() => window.__nswpTest.play().sent > 0);
    await page.evaluate(() => window.__nswpTest.hold(""));
  };
  await load("/");
  // This test uses toolbar buttons and absolute mouse positions throughout.
  // Select Casual before Explore so pointer unlock never exits the test.
  if (await page.evaluate(() => window.__nswpTest.controls.view().sections.some(s =>
    s.items.some(i => i.id === "fps" && /intense/i.test(i.label)))))
    assert.ok(await page.evaluate(() => window.__nswpTest.controls.run("fps")));
  await click(dock, "Ground");
  await wait(() => !window.__nswpTest.state.forge.overview && window.__nswpTest.state.forge.ready);
  await page.evaluate(() => document.activeElement?.blur());
  await page.keyboard.press("Space");
  assert.equal(await page.evaluate(() => window.__nswpTest.jump.airborne), false);
  await click(dock, "Explore");
  await wait(() => window.__nswpTest.state.forge.exploring && window.__nswpTest.state.forge.ready);
  await page.evaluate(() => document.activeElement?.blur());
  await page.keyboard.press("Space");
  await wait(() => window.__nswpTest.jump.airborne);
  await wait(() => !window.__nswpTest.jump.airborne);
  console.log("Space is reserved in Edit and jumps and lands in Explore");
  await click(dock, "Jump");
  await wait(() => window.__nswpTest.jump.airborne);
  await wait(() => !window.__nswpTest.jump.airborne);
  await hold();
  console.log("Signed item responds to mouse in Explore");
  await click(dock, "Edit");
  await click(dock, "Overview");
  await wait(() => window.__nswpTest.state.forge.overview && window.__nswpTest.state.forge.ready);
  await page.mouse.move(610, 430);
  await page.mouse.down({ button: "right" });
  await page.mouse.move(690, 295, { steps: 8 });
  await page.mouse.up({ button: "right" });
  await wait(() => window.__nswpTest.state.forge.tilt > 0.1);
  await click(dock, "Fit");
  await wait(() => window.__nswpTest.state.forge.ready && window.__nswpTest.state.forge.tilt === 0);
  await click(dock, "Volumes");
  await click(sheet, /Type · Boundary/);
  await click(sheet, /Type · Trigger/);
  await click(sheet, /Audio · notice/);
  await click(sheet, /Preview audio/);
  await wait(() => window.__nswpTest.state["forge-audio"]?.cue === "press");
  await page.screenshot({ path: join(SHOTS, "forge-volume-settings.png") });
  await click(sheet, "Close");
  await page.mouse.move(505, 362);
  await page.mouse.down();
  await page.mouse.move(622, 456, { steps: 6 });
  await page.mouse.up();
  await wait(() => window.__nswpTest.state.forge.zones === 1 && window.__nswpTest.state.forge.ready);
  assert.equal(await page.evaluate(() => window.__forge.recipe().studio.zones[0].kind), "sound");
  await click(dock, "Pan");
  await page.mouse.dblclick(610, 380);
  await wait(() => !window.__nswpTest.state.forge.overview);
  console.log("Orbit, fit, volume inspector, audio preview, drag and street view");
  const draft = await page.evaluate(() => localStorage.getItem("forge:last"));
  assert.ok(draft);
  const size = page.viewportSize();
  await page.setViewportSize({ width: 390, height: 844 });
  await load("/");
  await dock.getByRole("button", { name: /^Go on with / }).click();
  await wait(() => window.__forge.recipe()?.studio?.zones?.[0]?.kind === "sound");
  assert.equal(await page.evaluate(() => window.__nswpTest.state.forge.root), draft);
  await page.setViewportSize(size);
  await load("/");
  await click(dock, "Start new");
  await wait(() => window.__nswpTest.state.forge.zones === 0);
  assert.equal(await page.evaluate(() => localStorage.getItem("forge:last")), draft);
  await dock.getByRole("button", { name: /^Go on with / }).waitFor({ state: "hidden" });
  console.log("Phone resumes the exact draft and desktop can dismiss without overwriting it");
  await wait(() => window.__nswpTest.state.forge.overview && window.__nswpTest.state.forge.ready);
  await click(dock, "Volumes");
  await click(sheet, "Close");
  await page.mouse.move(484, 276);
  await page.mouse.down();
  await page.mouse.move(720, 306, { steps: 6 });
  await page.mouse.up();
  await wait(() => window.__nswpTest.state.forge.zones === 1 && window.__nswpTest.state.forge.ready);
  const boundary = await page.evaluate(() => window.__forge.recipe().studio.zones[0]);
  assert.equal(boundary.kind, "boundary");
  assert.ok(boundary.w > 2000 && boundary.d > 500, JSON.stringify(boundary));
  await click(dock, "Volumes");
  await click(sheet, /^Type · Boundary/);
  await wait(() => window.__forge.recipe().studio.zones[0].kind === "trigger" && window.__nswpTest.state.forge.ready);
  await click(sheet, "Close");
  await click(dock, "Undo");
  await wait(() => window.__forge.recipe().studio.zones[0].kind === "boundary" && window.__nswpTest.state.forge.ready);
  await click(dock, "Explore");
  await wait(() => !window.__nswpTest.state.forge.overview && window.__nswpTest.state.forge.exploring);
  const edge = (boundary.z + boundary.d / 2) / 1000;
  assert.equal(await page.evaluate((b) => window.__forge.canStand(b.x / 1000, b.z / 1000), boundary), false);
  await page.evaluate(
    ([x, z]) => {
      window.__nswpTest.teleport(x, z);
      window.__nswpTest.face(0, 0);
    },
    [boundary.x / 1000, edge + 1.2],
  );
  await page.keyboard.down("w");
  await page.waitForFunction((e) => window.__nswpTest.where()[1] < e + 0.55, edge, { timeout: 4000 });
  await page.waitForTimeout(500);
  await page.keyboard.up("w");
  const stopped = await page.evaluate(() => window.__nswpTest.where()[1]);
  assert.ok(stopped >= edge && stopped < edge + 0.55, JSON.stringify({ stopped, edge }));
  console.log("Boundary drag, edit, undo and blocked walking");
  // Change the same boundary to a water portal. Let the real crossing build
  // its confirmation URL, but stop at the local stand-in for the Airlock.
  await click(dock, "Edit");
  await click(dock, "Volumes");
  for (const [name, kind] of [
    ["Boundary", "trigger"],
    ["Trigger", "sound"],
    ["Sound & music", "door"],
    ["Door", "portal"],
  ]) {
    await click(sheet, "Type · " + name);
    await page.waitForFunction(
      (k) => window.__forge.recipe().studio.zones[0].kind === k && window.__nswpTest.state.forge.ready,
      kind,
    );
  }
  await click(sheet, "Close");
  await click(dock, "Explore");
  await wait(() => window.__nswpTest.controls.meantThings().some((t) => t.says?.startsWith("Travel · ")));
  await page.waitForTimeout(200);
  await page.evaluate(() => {
    const c = window.__nswpTest.controls;
    c.meanOn("use", c.meantThings().find((t) => t.says?.startsWith("Travel · ")).thing);
  });
  await page.waitForURL("https://portal.bitblocks.network/go/**");
  const travel = new URLSearchParams(new URL(page.url()).hash.slice(1));
  assert.equal(travel.get("ask"), "1");
  assert.equal(travel.get("url"), "https://forge.bitblocks.network/woodland");
  assert.match(travel.get("to"), /^naddr1/);
  console.log("Water portal handed the approved Woodland address to the Airlock with confirmation");
  for (const row of catalog) {
    await load("/" + row.slug);
    if (row.slug === "woodland-dive") {
      // This door replaced the generic Guide with an authored actor.
      await wait(() => window.__nswpTest.talks()[0]?.name === "Mira");
      await page.getByText("Field journal", { exact: true }).first().click();
      await page.locator("nswp-hud").getByText("Talk to Mira", { exact: true }).first().click();
      await wait(() => window.__nswpTest.talks()[0]?.open && window.__nswpTest.talks()[0].lines.includes("How do I refill?"));
      assert.equal(await page.evaluate(() => !!window.__nswpTest.state["forge-guide"]), false);
      console.log("Woodland Dive authored dialogue ready");
      continue;
    }
    await wait(() => window.__nswpTest.controls.meantThings().some((t) => t.says === "Talk to guide"));
    await page.evaluate(() => {
      const c = window.__nswpTest.controls;
      c.meanOn("use", c.meantThings().find((t) => t.says === "Talk to guide").thing);
    });
    await wait(() => window.__nswpTest.state["forge-conversation"]?.includes("Guide"));
    const people = page.locator("nswp-hud");
    await people.getByText(/Guide ·/).first().waitFor();
    await click(people, /Say hello/);
    await wait(() => window.__nswpTest.state["forge-conversation"]?.includes("Welcome to"));
    await page.evaluate(() => window.__nswpTest.hud.setOpen(false));
    if (row.slug === "woodland") {
      await hold();
      await page.evaluate(() => window.__nswpTest.controls.run("visit-companion"));
      await wait(() => window.__nswpTest.state["forge-companion"]);
      await page.evaluate(() => window.__nswpTest.controls.run("visit-ask", "hello"));
      await wait(() => window.__nswpTest.state["forge-conversation"]?.includes("Companion"));
    }
    console.log(row.slug, "local dialogue ready");
  }
  await load("/?recipe=/pump-house.json");
  await click(dock, "Explore");
  await wait(() => window.__nswpTest.state.forge.exploring && window.__forge.effects().physics);
  const aim = async (x, pitch) => {
    await page.evaluate(([x,pitch]) => {
      window.__nswpTest.teleport(x,4.75);
      window.__nswpTest.face(0,pitch);
    },[x,pitch]);
    await page.waitForTimeout(450);
  };
  await aim(4.55, -17);
  await equip();
  // Aim directly through the pickup target. A 'use' meaning must not absorb the shot.
  await page.mouse.click(610,380,{delay:60});
  await wait(() => window.__nswpTest.play().landings.some(l => l.object === "Mesh:forge-crate") &&
    window.__forge.effects().boxes[2][2] < 0);
  assert.equal(await page.evaluate(() => window.__forge.effects().held), undefined);
  await aim(3.8, -8);
  await page.mouse.click(610,380,{delay:60});
  await wait(() => window.__forge.effects().boxes[1] === null);
  await wait(() => window.__forge.effects().boards === 4);
  assert.deepEqual(await page.evaluate(() => window.__forge.effects().trace.filter(s => s.source === "impact")
    .map(s => [s.channel,s.on])), [[5,true]]);
  console.log("Signed darts push a crate, break the orange crate and trigger the lift once");
  await page.evaluate(() => window.__nswpTest.hold(""));
  await load("/?items=none");
  assert.equal((await page.evaluate((c) => window.__nswpTest.hold(c), coord)).ok, false);
  assert.deepEqual(errors, []);
  console.log("Opt-out refused item. No page errors.");
} catch (e) {
  console.error(errors);
  throw e;
} finally {
  await browser.close();
}
