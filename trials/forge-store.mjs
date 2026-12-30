// After node sites/forge/build.mjs --fittings --store, run node trials/forge-store.mjs desk|phone|headset.
// Two room loads and the same isolated portraits used in the Store.
// Preview only. No edits, saves, signer, service or live relay.
import assert from "node:assert/strict";
import { copyFileSync, mkdirSync, readdirSync } from "node:fs";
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
    // First part of each pinned recipe.
    pieces: { table: "Oak plank", chair: "Seat board",
      stove: "Hearth stone", lamp: "Foot",
      bed: "Bed slats", bookshelf: "Case back", trunk: "Chest bottom" },
    views: [[-.15, -.85, 46, -21], [-4.28, -3.61, -135, -23], [-1.12, -3.79, 131, -24], [1.36, -1.4, -55, -20]],
  },
  bunker: {
    floor: 0,
    pieces: { desk: "Rolled edge", locker: "Recessed plinth",
      bunk: "Bunk upright", radio: "Radio case", crate: "Skid" },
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
  let shots = 0, screen = 0;
  const portraits = readdirSync(join(dist,"shelf")).filter(name=>name.endsWith(".png")).sort();
  assert.equal(portraits.length,42,"Use a fresh --fittings build");
  for (const [place, { floor, pieces, views }] of Object.entries(rooms)) {
    await page.goto(origin + "/?example=" + place + "-furnished");
    await page.waitForFunction(() => {
      const f = window.__forge?.theForge?.();
      return window.__nswpTest?.state?.["forge-ready"] && f?.ready && !f.switching && !f.refining && !f.pending && !f.transitioning;
    }, null, { timeout: 30000 });
    if (phone) {
      const mobile = page.getByRole("button", { name: /^(Start creating|Continue on mobile)$/ });
      if (await mobile.isVisible()) await mobile.tap();
    }
    const models = await page.evaluate(pieces => {
      const f = window.__forge.theForge(), s = f.blockout.state;
      if (!s.blocks[0]?.fittings) throw Error("Use the --fittings build");
      return Object.fromEntries(Object.entries(pieces).map(([name, first]) => {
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
          for (const copy of batch.copies) copy.hidden = show === "off";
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
        return { patches: contact[0]?.count ?? 0, contacts: contact.length, batches: draws.length + contact.length, models: new Set(draws.map(o => o.name)).size };
      }, Object.values(models).map(m => "forge-object-" + m.hash));
      assert.equal(counts.models, show === "all" ? Object.keys(models).length : 0);
      // The bunker keeps two original desks and two beds when we hide our five pieces.
      const patches = place === "bunker" ? (show === "off" ? 4 : 19) : (show === "off" ? 0 : 25);
      assert.equal(counts.contacts, patches ? 1 : 0, label + " contact draws");
      assert.equal(counts.patches, patches, label + " contact patches");
      assert.ok(counts.batches <= 25);
      const path = join(SHOTS, "forge-store-" + device + "-" + place + "-" + label + ".png");
      await page.screenshot({ path });
      console.log(path, counts.batches, "active furniture batches");
      shots++;
    }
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

    if (place === "cabin") {
      // The exact neutral-ground PNGs are the deliverable. Do not photograph
      // a screenshot of a card, with editor chrome or a second resampling.
      await page.evaluate(async names=>{
        for(const name of names) {
          const img=new Image();
          img.src="./shelf/"+name;
          await img.decode();
          if(img.naturalWidth!==512 || img.naturalHeight!==384)throw Error(name);
        }
      }, portraits);
      for(const name of portraits){
        copyFileSync(join(dist,"shelf",name),join(SHOTS,"forge-store-"+device+"-shelf-"+name));
        shots++;
      }
      const store=page.getByLabel("Forge workspace",{exact:true}).locator('[data-tool="Store"]');
      if(await store.count()) {
        const front=join(SHOTS,"forge-store-"+device+"-front.png");
        if(xr) {
          await page.evaluate(()=>{
            window.__xr.quaternion.set(0,0,0,1);
            window.__nswpTest.face(0,0);
            window.__nswpTest.controls.signal("show:forge");
          });
          await page.waitForFunction(()=>window.__nswpTest.console.sheet?.whereIs("Store"));
          assert.ok(await page.evaluate(()=>window.__nswpTest.controls.run("arm-store")));
          await page.waitForFunction(()=>window.__nswpTest.console.sheet?.whereIs("Spindle chair"));
          await page.waitForTimeout(300);
          await page.screenshot({path:front});
          assert.ok(await page.evaluate(()=>window.__nswpTest.controls.run("fg-store-chair")));
        } else {
          await store.click();
          const panel=page.getByRole("dialog",{name:"Store"});
          await panel.waitFor();
          await panel.getByText("Everything here is free",{exact:true}).waitFor();
          const cards=panel.locator("[data-model]");
          assert.equal(await cards.count(),portraits.length);
          await cards.locator("img").evaluateAll(images=>Promise.all(images.map(img=>img.decode())));
          const layout = await cards.evaluateAll(nodes => {
            const gallery = nodes[0].parentElement;
            const box = el => el.getBoundingClientRect();
            const first = box(nodes[0]);
            const clipped = nodes.filter(card => {
              const title = card.querySelector("strong");
              const c = box(card), pic = box(card.querySelector("img")), label = box(title);
              return !title.textContent.trim() || Math.abs(pic.height - c.width * .75) > 1 ||
                Math.abs(pic.top-c.top) > 1 || c.height < pic.height + 34 ||
                label.height < 34 || label.top < pic.bottom - 1 ||
                label.bottom > c.bottom + 1 || title.scrollWidth > title.clientWidth;
            }).map(card => card.dataset.model);
            gallery.scrollTop = gallery.scrollHeight;
            const end = box(nodes.at(-1)), frame = box(gallery);
            const scrolls = gallery.scrollTop > 0 && gallery.scrollWidth <= gallery.clientWidth &&
              end.top >= frame.top && end.bottom <= frame.bottom;
            gallery.scrollTop = 0;
            return {columns:nodes.filter(card => box(card).top === first.top).length,
              height:first.height, clipped, scrolls};
          });
          console.log("Store cards",layout);
          assert.equal(layout.columns,phone ? 2 : 4);
          assert.ok(layout.height >= (phone ? 140 : 200));
          assert.deepEqual(layout.clipped,[]);
          assert.ok(layout.scrolls,"Last card reachable inside Store");
          await page.screenshot({path:front});
          await panel.getByRole("searchbox").fill("spindle");
          assert.equal(await cards.count(),1);
          await cards.first().click();
        }
        screen++;
        await page.waitForFunction(()=>window.__forge.theForge().store?.previewing);
        assert.equal(await page.evaluate(()=>window.__forge.theForge().placing?.model.parts[0].name),"Seat board");
        if(xr) assert.ok(await page.evaluate(()=>window.__nswpTest.controls.run("fg-release")));
        else await page.keyboard.press("Escape");
        await page.waitForFunction(()=>!window.__forge.theForge().placing);
      } else console.log("Shelf only. Use --fittings --store to include the Store screen.");
    }
  }
  await ctx.close();
  assert.deepEqual(errors, []);
  assert.equal(shots, 63);
  const seconds = (Date.now() - started) / 1000;
  console.log(device, shots + screen, "pictures", seconds, "seconds");
  assert.ok(seconds < 60, "Device took " + seconds + " seconds");
} finally {
  await browser.close();
}
