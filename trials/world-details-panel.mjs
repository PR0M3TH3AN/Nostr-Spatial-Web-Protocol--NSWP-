// A world's details as a panel in the world (packages/sdk/src/world-details-panel.ts), pressed at a desk, on a
// phone's size and in a made-up headset (iwer): the gallery stepped through by its arrows, a picture with the wrong
// hash never shown, one at an address the page may not fetch never asked for, a clip checked and played in the kit's
// own video panel, the description on its own page, and Enter. A content-warned world's gallery fetches nothing until
// its press. Every press is a real one: the mouse, a tap, or the controller's trigger, aimed at where the button is.
//
// The page (trials/world-details-panel/page.ts) is bundled here when the trial runs. Its world is a signed
// announcement's as core reads it, with real 360° pictures from sites/previews/ (checked by their hashes) and a real
// webm from the Cathedral's music as its clip, all served by this script from the page's own address.
//
// What is real: the kit's panels and details panel, core's reader and model, three.js, Chrome's WebGL (SwiftShader),
// the presses and the requests. Made up: the world and its announcement, and the headset. Nothing is fetched from
// anywhere but this script.
//
//   npm run trial -- trials/world-details-panel.mjs [desk|phone|headset]
import { createHash } from "node:crypto";
import { mkdirSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { SEALED, ROOT as NSWP, SHOTS, fulfill, releaseRead } from "./lib.mjs";
const pw = await import(`${NSWP}/node_modules/playwright-core/index.mjs`);
const { build } = await import(`${NSWP}/node_modules/esbuild/lib/main.js`);

const PAGE = "https://details.test";
const IWER = readFileSync(join(NSWP, "node_modules", "iwer", "build", "iwer.min.js"), "utf8");
const results = {};
const fail = [];
const check = (name, ok, got) => {
  results[name] = ok ? "ok" : { failed: got ?? null };
  if (!ok) (fail.push(name), console.error(`world-details-panel: failed: ${name}: ${JSON.stringify(got ?? null)}`));
};

// ---- The world's files: two real 360° pictures, a picture served with other bytes than its hash, and a clip.
const previews = Object.values(JSON.parse(readFileSync(join(NSWP, "sites", "previews", "index.json"), "utf8"))).map((p) => `${p.sha256}.webp`);
const FILES = {
  "pano.webp": readFileSync(join(NSWP, "sites", "previews", previews[0])),
  "hall.webp": readFileSync(join(NSWP, "sites", "previews", previews[1])),
  "wrong.webp": readFileSync(join(NSWP, "sites", "previews", previews[2])),
  "walk.webm": readFileSync(join(NSWP, "sites", "cathedral", "music", "handel-messiah-hwv56-04-and-the-glory-of-the-lord", "parts", "viola.webm")),
};
const sha = (b) => createHash("sha256").update(b).digest("hex");
const at = (f) => `${PAGE}/files/${f}`;
const world = {
  d: "museum",
  title: "The Museum",
  url: "https://museum.example/",
  summary: "Three wings of art, a garden, and a hall of doors at the end.",
  description: Array.from({ length: 14 }, (_, i) => `## Wing ${i + 1}\n\nWalk through **wing ${i + 1}**, where the pictures change with the hour and a [guide](https://museum.example/guide) waits by the door.`).join("\n\n"),
  previews: [{ url: at("pano.webp"), type: "pano", sha256: sha(FILES["pano.webp"]), width: 2048, height: 1024 }],
  media: [
    { url: at("hall.webp"), type: "webp", sha256: sha(FILES["hall.webp"]), width: 1920, height: 1080, alt: "The main hall at noon" },
    // Announced with the hall's hash, served with other bytes: never shown.
    { url: at("wrong.webp"), type: "webp", sha256: sha(FILES["hall.webp"]).replace(/^./, (c) => (c === "0" ? "1" : "0")), width: 1920, height: 1080, alt: "Served with the wrong bytes" },
    // At an address no page may fetch unasked (one with a name in it, refused even on a trying host such as this
    // one, where a private address is let through): never asked for.
    { url: "https://someone@garden.example/garden.webp", type: "webp", sha256: "c".repeat(64), width: 1920, height: 1080, alt: "At an address the page won't fetch" },
    { url: at("walk.webm"), type: "webm", sha256: sha(FILES["walk.webm"]), width: 1280, height: 720, alt: "A walk through the garden" },
  ],
  modes: ["immersive-vr", "inline-3d"],
  inputs: ["controllers", "keyboard-mouse", "touch"],
  comfort: { locomotion: "teleport", intensity: "low", seated: "supported" },
  capabilities: ["rooms"],
};
world.warned = { ...world, d: "warned", title: "The Warned Museum", contentWarning: "flashing lights" };

const work = mkdtempSync(join(tmpdir(), "world-details-panel-"));
try {
  await build({ entryPoints: [join(NSWP, "trials", "world-details-panel", "page.ts")], bundle: true, format: "esm", target: "es2022", outfile: join(work, "page.js"), logLevel: "warning", alias: { "@nswp/core": join(NSWP, "packages", "core", "src", "index.ts") } });
  const PAGE_JS = readFileSync(join(work, "page.js"));
  const devices = process.argv.slice(2).filter((a) => ["desk", "phone", "headset"].includes(a));
  for (const device of devices.length ? devices : ["desk", "phone", "headset"]) {
    const n = (s) => `${device}: ${s}`;
    const browser = await pw.chromium.launch({ channel: "chrome", headless: true, args: [...SEALED(), "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
    try {
      const phone = device === "phone";
      const ctx = await browser.newContext({ ignoreHTTPSErrors: true, viewport: phone ? { width: 390, height: 844 } : { width: 1100, height: 700 }, ...(phone ? { hasTouch: true, isMobile: true } : {}) });
      if (device === "headset") await ctx.addInitScript(`${IWER}; window.__xr = new IWER.XRDevice(IWER.metaQuest3, { stereoEnabled: false }); window.__xr.installRuntime({ forceInstall: true });`);
      const asked = new Map();
      const elsewhere = [];
      await ctx.route("**/*", async (route) => {
        const url = new URL(route.request().url());
        if (url.protocol === "data:" || url.protocol === "blob:") return route.continue();
        if (url.origin !== PAGE) return (elsewhere.push(url.href), route.abort());
        if (url.pathname.startsWith("/files/")) {
          const f = url.pathname.slice(7);
          asked.set(f, (asked.get(f) ?? 0) + 1);
          return fulfill(route, { status: 200, contentType: f.endsWith(".webm") ? "video/webm" : "image/webp", body: FILES[f] });
        }
        if (url.pathname === "/world.json") return fulfill(route, { status: 200, contentType: "application/json", body: JSON.stringify(world) });
        if (url.pathname === "/page.js") return fulfill(route, { status: 200, contentType: "text/javascript", body: PAGE_JS });
        return fulfill(route, { status: 200, contentType: "text/html", body: `<!doctype html><meta charset="utf-8"><title>a world's details</title><script type="module" src="/page.js"></script>` });
      });
      const page = await ctx.newPage();
      const errors = [];
      page.on("pageerror", (e) => errors.push(String(e).slice(0, 200)));
      page.on("console", (m) => m.type() === "error" && errors.push(m.text().slice(0, 200)));
      const ev = (fn, a) => page.evaluate(fn, a);
      const until = async (ask, ms = 10000) => {
        const end = Date.now() + ms;
        for (;;) {
          const got = await Promise.resolve().then(ask).catch(() => null);
          if (got || Date.now() > end) return got;
          await page.waitForTimeout(100);
        }
      };
      await page.goto(PAGE, { timeout: 60000 });
      await until(() => ev(() => window.__ready === true), 60000);
      if (device === "headset") {
        await page.getByRole("button", { name: "Enter VR" }).click();
        check(n("a headset session, entered with a real press"), !!(await until(() => ev(() => window.__presenting()), 10000)), null);
        await page.waitForTimeout(500);
      }
      /** Press a button on the panel as a visitor would: the mouse, a tap, or the right trigger aimed at it. */
      const press = async (id) => {
        if (device === "headset") {
          const p = await ev((id) => window.__whereIs(id), id);
          if (!p) return false;
          // From a little below and right of the eyes, toward the button.
          const from = [p[0] + 0.15, p[1] - 0.25, p[2] + 0.6];
          const d = [p[0] - from[0], p[1] - from[1], p[2] - from[2]];
          const len = Math.hypot(...d);
          const u = d.map((x) => x / len);
          // The turn from looking along -Z to looking along u: about (-Z) x u, by half the angle between.
          const c = [u[1], -u[0], 0];
          const wq = 1 - u[2];
          const qn = Math.hypot(c[0], c[1], c[2], wq);
          await ev(([f, q]) => { const x = window.__xr.controllers.right; x.position.set(f[0], f[1], f[2]); x.quaternion.set(q[0], q[1], q[2], q[3]); }, [from, [c[0] / qn, c[1] / qn, c[2] / qn, wq / qn]]);
          await page.waitForTimeout(200);
          await ev(() => window.__xr.controllers.right.updateButtonValue("trigger", 1));
          await releaseRead(page, "right");
          return true;
        }
        const s = await ev((id) => window.__screenOf(id), id);
        if (!s) return false;
        if (phone) await page.touchscreen.tap(s[0], s[1]);
        else {
          await page.mouse.move(s[0], s[1]);
          await page.mouse.down();
          await page.mouse.up();
        }
        await page.waitForTimeout(150);
        return true;
      };
      const view = () => ev(() => window.__view());

      // ---- Opened: the door's own picture first, fetched now and shown once checked.
      await ev(() => window.__open(false));
      const first = await until(async () => ((await view())?.shots[0] === "ready" ? await view() : null), 15000);
      check(n("opened: the door's 360° picture is the first, fetched and shown once its hash matched"), first?.shot === 0 && first.shots[0] === "ready" && asked.get("pano.webp") === 1, { first, asked: Object.fromEntries(asked) });
      check(n("opened: Enter and Close at its foot, no Buy for a free world, About for its description"), ["enter", "close", "about"].every((b) => first?.boxes.includes(b)) && !first?.boxes.includes("buy"), first?.boxes);
      if (device === "headset") {
        // The crossing card's words are about 0.9° high at its distance (crossing-card.ts, ADDRESS): these as large.
        const seen = await ev(() => window.__wordsSeen());
        console.log(`world-details-panel: headset words seen: ${JSON.stringify(seen)}`);
        check(n("in the headset its words are seen at least 0.85° high, the panel about a reach away"), !!seen && seen.degrees >= 0.85 && seen.far >= 0.9 && seen.far <= 1.4, seen);
      }
      mkdirSync(SHOTS, { recursive: true });
      await page.screenshot({ path: join(SHOTS, `world-details-panel-${device}.png`) });

      // ---- The gallery, by its arrows.
      await press("next");
      const hall = await until(async () => ((await view())?.shots[1] === "ready" ? await view() : null), 10000);
      check(n("its arrow steps to its picture, shown once checked"), hall?.shot === 1, await view());
      await press("next");
      const wrong = await until(async () => ((await view())?.shots[2] === "failed" ? await view() : null), 10000);
      check(n("a picture whose bytes don't have its hash is never shown, and says so"), wrong?.shot === 2 && asked.get("wrong.webp") === 1, { view: await view(), asked: Object.fromEntries(asked) });
      await press("next");
      const refused = await until(async () => ((await view())?.shots[3] === "refused" ? await view() : null), 10000);
      check(n("one at an address this page may not fetch is never asked for"), refused?.shot === 3 && !elsewhere.some((u) => u.includes("garden.example")), { view: await view(), elsewhere });
      await press("next");
      const clip = await until(async () => ((await view())?.shots[4] === "ready" ? await view() : null), 15000);
      check(n("a clip is fetched and checked whole, and offers Play"), clip?.shot === 4 && clip.boxes.includes("play") && asked.get("walk.webm") === 1, { view: await view(), asked: Object.fromEntries(asked) });
      await press("play");
      check(n("Play opens it in the kit's own video panel"), !!(await until(async () => (await ev(() => window.__videos())).includes("A walk through the garden"), 5000)), await ev(() => window.__videos()));

      // ---- The description, on its own page, paged.
      await press("about");
      const about = await until(async () => ((await view())?.page === "about" ? await view() : null), 5000);
      check(n("About shows the description on its own page, paged, with Back"), !!about && ["back", "about-text", "page-next"].every((b) => about.boxes.includes(b)), about);
      await press("back");
      check(n("Back returns to the details"), (await until(async () => (await view())?.page === "main", 5000)) === true, await view());

      // ---- Enter: the same as through the door.
      await press("enter");
      check(n("Enter goes through: the page is told, with the world's address"), JSON.stringify(await until(async () => ((await ev(() => window.__entered())).length ? await ev(() => window.__entered()) : null), 5000)) === JSON.stringify(["https://museum.example/"]), await ev(() => window.__entered()));

      // ---- A content-warned world: nothing of its gallery is fetched until its press.
      // The clip's own panel put away first, as a visitor would: it hangs in front too.
      await ev(() => window.__closeVideos());
      const before = new Map(asked);
      await ev(() => window.__open(true));
      await page.waitForTimeout(800);
      const held = await view();
      check(n("a content-warned world's gallery waits behind a press, and nothing of it is fetched"), held?.boxes.includes("reveal") && !held.boxes.includes("next") && [...asked].every(([f, c]) => before.get(f) === c), { held, asked: Object.fromEntries(asked) });
      await press("reveal");
      check(n("its press lets it out"), !!(await until(async () => (await view())?.revealed === true && (await view())?.boxes.includes("next"), 5000)), await view());
      check(n("no page errors"), errors.length === 0, errors);
      await ctx.close();
    } finally {
      await browser.close();
    }
  }
} finally {
  rmSync(work, { recursive: true, force: true });
}
console.log(JSON.stringify(results, null, 1));
if (fail.length) {
  console.error(`world-details-panel: ${fail.length} failed: ${fail.join("; ")}`);
  process.exit(1);
}
console.log(`world-details-panel: ${Object.keys(results).length} checks, all as expected`);
