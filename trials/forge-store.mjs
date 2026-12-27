// After node sites/forge/build.mjs --fittings, run node trials/forge-store.mjs desk|phone|headset.
// Three page loads. Only the camera and the display of the pinned copies
// change between photographs. No edits, saves, signer, service or live relay.
import assert from "node:assert/strict";
import { mkdirSync } from "node:fs";
import { join, resolve } from "node:path";
import { chromium } from "playwright-core";
import { ROOT, SEALED, GRAPHICS, SHOTS } from "./lib.mjs";
import { headset, origin, serveForge } from "./forge-seat-page.mjs";

const device = process.argv[2];
assert.ok(["desk", "phone", "headset"].includes(device), "Choose desk, phone or headset");
const phone = device === "phone", xr = device === "headset";
const dist = resolve(process.env.DIST ?? join(ROOT, ".shots", "forge-cuts"));
mkdirSync(SHOTS, { recursive: true });
const started = Date.now();
const browser = await chromium.launch({ channel: "chrome", headless: true, args: [...SEALED(), ...GRAPHICS, "--mute-audio"] });
const errors = [];
const rooms = {
  cabin: {
    floor: .1,
    // First part of each pinned recipe, target height from the floor, camera turn relative to the front.
    pieces: { table: ["Oak plank", .48, 22], chair: ["Seat board", .51, -22],
      stove: ["Hearth stone", 1.45, 18], lamp: ["Foot", .16, 12],
      bed: ["Bed slats", .44, 19], bookshelf: ["Case back", .86, -14], trunk: ["Chest bottom", .26, 23] },
    views: [[-.15, -.85, 46, -21], [-4.28, -3.61, -135, -23], [-1.12, -3.79, 131, -24], [1.36, -1.4, -55, -20]],
  },
  shelf: {
    floor: .1,
    pieces: {
      rug: ["Wool runner", .01, 75], clock: ["Clock case", .186, 5],
      picture: ["Canvas", .263, -5], firewood: ["Rack rail", .17, 8],
      coat: ["Coat", .5, 7], mug: ["Plate foot", .06, -10],
      table: ["Oak plank"], stove: ["Hearth stone"],
    },
    views: [],
  },
  bunker: {
    floor: 0,
    pieces: { desk: ["Rolled edge", .48, 18], locker: ["Recessed plinth", .95, 19],
      bunk: ["Bunk upright", .9, -18], radio: ["Radio case", .16, 15], crate: ["Skid", .26, 24] },
    views: [[3.15, 6, -84, -14], [4.65, 5.55, -107, -21], [5, 7.27, -49, -20], [5.9, 7.4, 35, -18]],
  },
};

try {
  const ctx = await browser.newContext({ serviceWorkers: "block", isMobile: phone, hasTouch: phone,
    viewport: phone ? { width: 375, height: 812 } : { width: xr ? 1600 : 1280, height: 900 } });
  await ctx.routeWebSocket(/^wss?:\/\//, ws => ws.close());
  if (xr) await headset(ctx);
  await serveForge(ctx, dist);
  const page = await ctx.newPage();
  page.setDefaultTimeout(12000);
  page.on("pageerror", e => errors.push(e.message));
  page.on("console", m => { if (/THREE\.WebGLProgram|shader error|GL_INVALID/i.test(m.text())) errors.push(m.text().slice(0, 500)); });
  let shots = 0;
  for (const [place, { floor, pieces, views }] of Object.entries(rooms)) {
    await page.goto(origin + "/?example=" + (place === "shelf" ? "cabin-shelf" : place + "-furnished"));
    await page.waitForFunction(() => {
      const f = window.__forge?.theForge?.();
      return window.__nswpTest?.state?.["forge-ready"] && f?.ready && !f.switching && !f.refining && !f.pending && !f.transitioning;
    }, null, { timeout: 30000 });
    if (phone) {
      const mobile = page.getByRole("button", { name: "Continue on mobile", exact: true });
      if (await mobile.isVisible()) await mobile.tap();
    }
    const models = await page.evaluate(pieces => {
      const f = window.__forge.theForge(), s = f.blockout.state;
      if (!s.blocks[0]?.fittings) throw Error("Use the --fittings build");
      return Object.fromEntries(Object.entries(pieces).map(([name, [first]]) => {
        const asset = s.models.find(a => a.model.parts[0].name === first);
        if (!asset || f.objects.groups.get(asset.hash)?.copies.length !== asset.poses.length)
          throw Error("Missing placement for " + name);
        return [name, { hash: asset.hash, ...asset.poses[0] }];
      }));
    }, pieces);
    if (xr) {
      await page.evaluate(() => window.__xr.position.set(0, 1.6, 0));
      if (!await page.evaluate(() => window.__nswpTest.state.xr === "presenting"))
        await page.getByLabel("Forge workspace", { exact: true }).locator('[data-tool="VR"]').click();
      await page.waitForFunction(() => window.__nswpTest.state.xr === "presenting");
    }
    async function picture(label, show, view, zoom = 1) {
      await page.evaluate(({ models, floor, show, view: [x, z, yaw, pitch], xr, zoom }) => {
        const f = window.__forge.theForge();
        for (const [name, { hash }] of Object.entries(models)) {
          const batch = f.objects.groups.get(hash);
          for (const copy of batch.copies) {
            copy.hidden = !(name === "table" && show === "mug") && show !== "all" && (name !== show || copy.slot !== 0);
            // Portraits stand the lifted pieces on the floor. Change only
            // the render copy, never the version's own pinned pose.
            if (name === "lamp" || name === "radio") {
              const liftMm = show === name ? 0 : models[name].liftMm;
              copy.pose = { ...copy.pose, liftMm };
              const y = floor + liftMm / 1000;
              copy.center.y += y - copy.matrix.elements[13];
              copy.matrix.elements[13] = y;
            }
          }
          batch.draw();
        }
        f.objects.updateContacts((x,z,from) => f.blockout.floor(x,z,from,-Infinity), f.blockout.state.effects);
        f.groundOffset = floor;
        window.__nswpTest.teleport(x, z);
        window.__nswpTest.face(yaw, xr ? 0 : pitch);
        if (xr) {
          const half = pitch * Math.PI / 360;
          window.__xr.quaternion.set(Math.sin(half), 0, 0, Math.cos(half));
        } else {
          f.camera.zoom = zoom;
          f.camera.updateProjectionMatrix();
        }
      }, { models, floor, show, view, xr, zoom });
      await page.waitForTimeout(260);
      const counts = await page.evaluate(hashes => {
        const f = window.__forge.theForge();
        const draws = f.group.children.filter(o => o.visible && o.count && hashes.includes(o.name));
        const contact = f.group.children.filter(o => o.name === "studio-contact" && o.visible && o.count);
        return { contacts: contact.length, batches: draws.length + contact.length, models: new Set(draws.map(o => o.name)).size };
      }, Object.values(models).map(m => "forge-object-" + m.hash));
      assert.equal(counts.models, show === "all" ? Object.keys(models).length : show === "off" ? 0 : show === "mug" ? 2 : 1);
      if (show !== "off") assert.equal(counts.contacts,
        ["clock","picture","coat"].includes(show) ? 0 : 1, label + " contact draws");
      assert.ok(counts.batches <= 25);
      const path = join(SHOTS, "forge-store-" + device + "-" + place + "-" + label + ".png");
      await page.screenshot({ path });
      console.log(path, counts.batches, "active furniture batches");
      shots++;
    }
    async function alone(name, distance) {
      const p = models[name], [, height, turn] = pieces[name];
      const yaw = p.yaw + turn, a = yaw * Math.PI / 180;
      const lift = place === "shelf" ? (p.liftMm ?? 0)/1000 : 0;
      const pitch = Math.atan2(height + lift - 1.6, distance) * 180 / Math.PI;
      // Give wide pieces room on the portrait screen. Leave the headset lenses alone.
      const zoom = place === "shelf" ?
        ({rug: phone ? .57 : .92, clock: phone ? 1.45 : 2.5, picture: phone ? .8 : 1.9,
          firewood: phone ? 1.45 : 2.45, coat: phone ? .95 : 1.35, mug: phone ? 2 : 3.4})[name] :
        ["bed","bunk"].includes(name) ? (phone ? .4 : .84) :
        phone && ["desk","table","bookshelf","trunk","crate"].includes(name) ? .54 :
        name === "stove" ? .55 : ["lamp","radio"].includes(name) ? 2.3 : 1;
      await picture(name + "-" + distance + "m", name,
        [p.x / 1000 + distance * Math.sin(a), p.z / 1000 + distance * Math.cos(a), yaw, pitch], zoom);
    }
    for (const name of Object.keys(pieces)) if (pieces[name].length > 1) await alone(name, 1.5);
    if (place === "cabin") {
      await picture("lamp-0.5m", "all", [-2.85, -2.45, 0, -54], 1.5);
      await picture("blanket-0.5m", "all", [2.51, -3.06, 0, -60], 1.35);
      await picture("embers", "all", [-3.12, -1.23, 90, -48], 2.4);
    } else if (place === "bunker") {
      await picture("locker-0.5m", "all", [5.946, 5.07, -90, -49]);
      await picture("radio-0.5m", "all", [6.1, 6.66, -90, -48], 1.55);
    }
    for (const [i, view] of views.entries())
      for (const show of ["off", "all"]) await picture((i + 1) + (show === "off" ? "-off" : "-on"), show, view);
  }
  await ctx.close();
  assert.deepEqual(errors, []);
  assert.equal(shots, 39);
  const seconds = (Date.now() - started) / 1000;
  console.log(device, shots, "pictures", seconds, "seconds");
  assert.ok(seconds < 60, "Device took " + seconds + " seconds");
} finally {
  await browser.close();
}
