import { catalog, verifyLevel } from "./src/doors.ts";
import { compile } from "./showcase.mjs";
import { chromium } from "playwright-core";
import { SEALED, siteRules } from "../../trials/lib.mjs";
import { join, extname } from "node:path";
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { createHash } from "node:crypto";
const dir = fileURLToPath(new URL(".", import.meta.url)),
  dist = join(dir, "dist"),
  rules = siteRules(dist);
const outDir = join(dir, "door", "previews"),
  screens = join(dir, "../../.shots/showcase");
mkdirSync(screens, { recursive: true });
const browser = await chromium.launch({
  channel: "chrome",
  headless: true,
  args: [...SEALED(), ...(process.env.FORGE_SOFTWARE_GL ? ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"] : ["--use-angle=vulkan", "--enable-features=Vulkan", "--enable-gpu"]), "--ignore-gpu-blocklist"],
});
const SOFT = { width: 256, height: 128, bytes: 16 * 1024 };
/** A page to draw the soft copies in: nothing loads in it. */
let softPage = null;
/**
 * The small, soft copy of a picture (its bytes, base64): drawn down small and back up to 256x128, which softens it
 * without darkening its edges, then saved as WebP at the highest quality that keeps it within 16 KB.
 */
const softOf = async (base64) => {
  softPage ??= await browser.newPage();
  return softPage.evaluate(
    async ({ b64, soft }) => {
      const bytes = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
      const full = await createImageBitmap(new Blob([bytes], { type: "image/webp" }));
      const small = new OffscreenCanvas(96, 48);
      const s = small.getContext("2d");
      s.imageSmoothingQuality = "high";
      s.drawImage(full, 0, 0, 96, 48);
      const out = new OffscreenCanvas(soft.width, soft.height);
      const o = out.getContext("2d");
      o.imageSmoothingQuality = "high";
      o.drawImage(small, 0, 0, soft.width, soft.height);
      for (const quality of [0.85, 0.7, 0.5, 0.3]) {
        const blob = await out.convertToBlob({ type: "image/webp", quality });
        if (blob.size <= soft.bytes) {
          const buf = new Uint8Array(await blob.arrayBuffer());
          let bin = "";
          for (const b of buf) bin += String.fromCharCode(b);
          return { base64: btoa(bin), width: soft.width, height: soft.height };
        }
      }
      throw new Error("the soft picture would be over 16 KB");
    },
    { b64: base64, soft: SOFT },
  );
};
const keepFile = (name, shot, what) => {
  const bytes = Buffer.from(shot.base64, "base64");
  const sha256 = createHash("sha256").update(bytes).digest("hex");
  writeFileSync(join(outDir, `${sha256}.webp`), bytes);
  console.log(`${name}${what}: ${shot.width}x${shot.height}, ${bytes.length} bytes, ${sha256}`);
  return { sha256, width: shot.width, height: shot.height, bytes: bytes.length };
};
/** A picture taken, and its soft copy made from the same capture. */
const keep = async (name, shot) => ({ ...keepFile(name, shot, ""), soft: keepFile(name, await softOf(shot.base64), " (soft)") });

try {
  const levels = await compile();
  for (const row of catalog)
    if (!levels.some((d) => d.slug === row.slug)) {
      const event = JSON.parse(readFileSync(join(dir, "door", "posts", row.post + ".json")));
      levels.push({ ...row, doc: await verifyLevel(row, event) });
    }
  for (const { slug, doc } of levels) {
    if (process.env.ONLY && !process.env.ONLY.split(",").includes(slug)) continue;
    const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
    const errors = [];
    page.on("pageerror", (e) => errors.push(String(e)));
    await page.routeWebSocket(/^wss?:/, (ws) => ws.close());
    await page.route("**/*", (route) => {
      const u = new URL(route.request().url());
      if (u.origin !== "https://forge.test") return route.abort();
      const path = u.pathname === "/" || u.pathname === "/" + slug ? "/index.html" : u.pathname;
      if (path === "/level.json") return route.fulfill({ json: doc.recipe });
      const types = {
        ".js": "text/javascript",
        ".html": "text/html",
        ".json": "application/json",
        ".glb": "model/gltf-binary",
        ".png": "image/png",
        ".ogg": "audio/ogg",
      };
      try {
        return route.fulfill({
          body: readFileSync(join(dist, path)),
          contentType: types[extname(path)] ?? "application/octet-stream",
          headers: rules(u.pathname),
        });
      } catch {
        return route.fulfill({ status: 404 });
      }
    });
    const published = process.argv.includes("--doors");
    await page.goto("https://forge.test/" + (published ? slug : "?recipe=/level.json"));
    await page
      .waitForFunction(() => window.__nswpTest?.state?.["forge-ready"] && window.__nswpTest.state.ready, null, { timeout: 75000 })
      .catch((e) => {
        throw Error(e + " " + errors.join());
      });
    if (published && doc.recipe.studio?.entities) {
      const check=await page.evaluate(()=>window.__forge.arrival());
      if(!check.ok)throw Error(slug+" "+check.message);
    }
    if (doc.recipe.studio.backdrop)
      await page.waitForFunction(() => window.__nswpTest.state.forge.skyTriangles > 0, null, { timeout: 30000 });
    const data = await page.evaluate(() => ({
      root: window.__nswpTest.state.forge.root,
      eye: window.__forge.eyeClear(),
      at: window.__nswpTest.where(),
      count: window.__nswpTest.drawn(),
    }));
    console.log(slug, data, errors);
    if (errors.length || data.root !== doc.info.root || !data.eye) throw Error("arrival failed " + doc.info.root);
    await page.waitForTimeout(600);
    if (process.argv.includes("--pictures")) {
      const shot = await page.evaluate(() => window.__nswpTest.capturePreview(2048));
      const picture = await keep(slug, shot);
      writeFileSync(
        join(dir, "door", slug + ".previews.json"),
        JSON.stringify(
          {
            root: doc.info.root,
            previews: [picture, picture.soft].map(({ sha256, width, height }, i) => ({
              url: "https://forge.bitblocks.network/previews/" + sha256 + ".webp",
              type: i ? "pano-soft" : "pano",
              sha256,
              width,
              height,
            })),
          },
          null,
          2,
        ) + "\n",
      );
    }
    const hiddenStyle = await page.addStyleTag({
      content: "body > :not(#stage):not(script):not(style),#stage>:not(canvas){visibility:hidden!important}",
    });
    const pose = {
      woodland: [1.8, 5.25, 5, 1],
      emberwick: [0, 3, 0, 5],
      "signal-nine": [0, 5, 0, 9],
      afterlight: [0, 3, 0, 15],
      "court-of-the-sun": [0, 6, 0, 8],
      switchyard: [0, 2, 0, 7],
    }[slug] ?? [0, 4, 0, 0];
    await page.evaluate(([x, z, yaw, pitch]) => {
      window.__nswpTest.teleport(x, z);
      window.__nswpTest.face(yaw, pitch);
    }, pose);
    await page.waitForTimeout(600);
    await page.screenshot({ path: join(screens, slug + ".png") });
    if (published && ["woodland", "emberwick", "afterlight", "signal-nine", "court-of-the-sun", "switchyard"].includes(slug)) {
      await hiddenStyle.evaluate((el) => el.remove());
      const visitButton = page.getByRole("button", { name: "Visit", exact: true }).first();
      if (!(await visitButton.isVisible())) throw Error("No Visit control");
      const visit = await page.evaluate(() => {
        const b = window.__nswpTest;
        return [b.entryPlaces(), b.state.forge.exploring, localStorage.getItem("forge:last"), b.controls.run("visit-companion")];
      });
      console.log("visit", visit);
      if (!visit[1] || visit[2] || !visit[3] || !visit[0].every((v) => v.ok)) throw Error("Invalid visit");
      await page
        .waitForFunction(() => ["guide", "companion"].every((k) => window.__nswpTest.state["forge-" + k] !== undefined), null, {
          timeout: 10000,
        })
        .catch(() => {});
      const agents = await page.evaluate(() => ["guide", "companion"].map((k) => window.__nswpTest.state["forge-" + k]));
      console.log(agents, errors);
      if (!agents.every(Boolean) || errors.length) throw Error("Local agent failed");
      await page.evaluate(() => window.__nswpTest.controls.run("visit-guide"));
      await page.waitForTimeout(800);
      await page.screenshot({ path: join(screens, slug + "-agents.png") });
      if (slug === "woodland") {
        // Walk along the dry bank. The other levels have a central path.
        await page.evaluate(() => window.__nswpTest.teleport(0, 8));
        await page.waitForFunction(() => window.__nswpTest.state["forge-follower"]?.[1] > 4.3, null, {timeout:10000});
        await page.evaluate(() => window.__nswpTest.controls.run("visit-companion"));
        if (errors.length) throw Error(errors.join());
        await page.close();
        continue;
      }
      await page.evaluate(() => window.__nswpTest.teleport(0, -3));
      await page.waitForFunction(() => window.__nswpTest.state["forge-follower"]?.[1] < 2.6, null, { timeout: 10000 });
      await page.evaluate(() => window.__nswpTest.controls.run("visit-companion"));
      const end = { emberwick: -11.6, "signal-nine": -14.4, afterlight: -24, "court-of-the-sun": -15, switchyard: -16.5 }[slug];
      const blocked = await page.evaluate(async (end) => {
        const t = window.__nswpTest;
        let last = performance.now();
        for (let z = -3; z >= end;) {
          if (!window.__forge.canStand(0, z)) return [z, window.__forge.offset()];
          t.teleport(0, z);
          const now = await new Promise(requestAnimationFrame);
          z -= 2.4 * Math.max(0.001, Math.min(0.05, (now - last) / 1000));
          last = now;
        }
        return null;
      }, end);
      if (blocked) throw Error(slug + " blocked on centre walk " + blocked);
      if (errors.length) throw Error(errors.join());
    }
    await page.close();
  }
} finally {
  await browser.close();
}
