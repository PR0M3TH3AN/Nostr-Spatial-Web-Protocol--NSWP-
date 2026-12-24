// Typing in a headset, as hands do it (packages/sdk/src/keyboard.ts; docs/backlog/the-keyboard-in-vr.md). The owner,
// 2026-12-23: "the keyboard in th forge and bitportal menues needs lots of work."
//
// In the Gallery, in a made-up Quest 3 (iwer): one sentence, typed with the right hand, with the left, and with both in
// turn. Each press lands anywhere on its key or in the gap round it, and the hand dips two degrees while the trigger is
// pulled, as a hand does. Counted: letters wrong, missed and typed twice.
//   - every letter is the one meant, with each hand and with both;
//   - both hands' keys are marked, and a pressed one is seen pressed (a picture);
//   - delete held down goes on, and stops as it is let go; Done, pressed with a dip off the board, hands the words over;
//   - none of those presses reaches what is behind the keyboard.
// With COUNT=1 it only counts, and exits 0: for the same sentence on an older build, where the rest isn't there.
//
// What is real: this checkout's build of the Gallery, its kit, a real Chrome, the world's own rays, select and frame loop.
// Made up: the headset (iwer), the sway and the dip. Nothing is fetched from anywhere else; no room is joined.
//
//   node scripts/build-sites.mjs gallery && npm run trial -- trials/typing-in-vr.mjs
import { existsSync, mkdirSync, readFileSync } from "node:fs";
import { extname, join, normalize } from "node:path";
import { ROOT as NSWP, SHOTS, siteRules, fulfill, releaseRead } from "./lib.mjs";
const pw = await import(`${NSWP}/node_modules/playwright-core/index.mjs`);

const WORLD = "https://gallery.test";
const SIGN_IN = "https://bitlogin.network";
const DIST = join(NSWP, "sites", "gallery", "dist");
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".json": "application/json", ".css": "text/css", ".png": "image/png", ".svg": "image/svg+xml", ".glb": "model/gltf-binary", ".wasm": "application/wasm", ".mp3": "audio/mpeg", ".ogg": "audio/ogg", ".woff2": "font/woff2" };
if (!existsSync(join(DIST, "index.html"))) throw new Error("Build the Gallery first: node scripts/build-sites.mjs gallery");
mkdirSync(SHOTS, { recursive: true });
const IWER = readFileSync(join(NSWP, "node_modules", "iwer", "build", "iwer.min.js"), "utf8");

const results = {};
const fail = [];
const check = (name, ok, got) => {
  results[name] = ok ? "ok" : { failed: got ?? null };
  if (!ok) fail.push(name);
};

// BitLogin's frame, standing in: nobody signed in.
const signerPage = `<!doctype html><meta charset="utf-8"><script>
const say = (m) => parent.postMessage({ nswp: "nswp-signer", v: 1, ...m }, ${JSON.stringify(WORLD)});
addEventListener("message", (e) => { const d = e.data; if (!d || d.nswp !== "nswp-signer") return; if (d.t === "state") say({ t: "state", ...(d.id ? { id: d.id } : {}), unlocked: false }); });
say({ t: "ready" });
</script>`;

const browser = await pw.chromium.launch({ channel: "chrome", headless: true, args: ["--use-angle=gl", "--enable-gpu", "--ignore-gpu-blocklist", "--host-resolver-rules=MAP * ~NOTFOUND"] });
try {
  const ctx = await browser.newContext({ ignoreHTTPSErrors: true, viewport: { width: 1100, height: 700 } });
  const timer = setTimeout(() => {
    console.error("typing-in-vr: out of time");
    process.exit(2);
  }, 240000);
  timer.unref();
  await ctx.addInitScript(`${IWER}; window.__xr = new IWER.XRDevice(IWER.metaQuest3, { stereoEnabled: false }); window.__xr.installRuntime({ forceInstall: true });`);
  const elsewhere = new Set();
  await ctx.route("**/*", (route) => {
    const url = new URL(route.request().url());
    if (url.protocol === "data:" || url.protocol === "blob:") return route.continue();
    if (url.origin === SIGN_IN && url.pathname === "/signer/") return fulfill(route, { status: 200, contentType: "text/html; charset=utf-8", body: signerPage });
    // The kit's TURN service is answered as it answers a page not of bitblocks.network: no TURN. Nothing goes to it.
    if (url.origin === "https://bitblocks-ice.bitunlock.workers.dev") return fulfill(route, { status: 403, contentType: "text/plain", body: "" });
    if (url.origin !== WORLD) {
      elsewhere.add(url.origin);
      return route.abort();
    }
    const on = normalize(join(DIST, url.pathname.endsWith("/") ? `${url.pathname}index.html` : url.pathname));
    if (!on.startsWith(DIST) || !existsSync(on)) return fulfill(route, { status: 404, contentType: "text/plain", body: "not here" });
    return fulfill(route, { status: 200, contentType: TYPES[extname(on)] ?? "application/octet-stream", headers: siteRules(DIST)(url.pathname), body: readFileSync(on) });
  });
  const page = await ctx.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(String(e).slice(0, 200)));
  const until = async (ask, ms = 15000) => {
    const end = Date.now() + ms;
    for (;;) {
      const got = await Promise.resolve().then(ask).catch(() => null);
      if (got || Date.now() > end) return got;
      await page.waitForTimeout(150);
    }
  };
  await page.goto(`${WORLD}/`, { timeout: 60000 });
  await until(() => page.evaluate(() => window.__nswpTest?.state?.ready === true), 60000);
  await page.evaluate(() => window.__nswpTest.hud.setOpen(true, "look"));
  const enter = page.locator("nswp-hud").getByRole("button", { name: /Enter VR/ }).first();
  await until(() => enter.isVisible(), 10000);
  const box = await enter.boundingBox();
  if (box) await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
  check("a real press starts a session in the made-up headset", await until(() => page.evaluate(() => window.__nswpTest.state.xr === "presenting"), 30000), null);
  await page.waitForTimeout(800);

  /** Point a controller at a place in the room, from below and beside the eyes, as a hand held out does: hands apart. */
  const aimAt = (side, target) =>
    page.evaluate(
      ([side, target]) => {
        const c = window.__nswpTest.console;
        let top = c.group;
        while (top.parent) top = top.parent;
        let cam = null;
        top.traverse((o) => {
          if (!cam && o.isPerspectiveCamera && o.parent && o.parent !== top) cam = o;
        });
        const rig = cam.parent;
        rig.updateMatrixWorld(true);
        const eyes = cam.getWorldPosition(cam.position.clone());
        const from = eyes.clone().set(eyes.x + (side === "right" ? 0.25 : -0.25), eyes.y - 0.25, eyes.z);
        const a = rig.worldToLocal(from.clone());
        const b = rig.worldToLocal(eyes.clone().set(...target));
        const d = b.clone().sub(a).normalize();
        const v = { x: d.y, y: -d.x, z: 0 };
        const w = 1 - d.z;
        const n = Math.hypot(v.x, v.y, v.z, w) || 1;
        const ctl = window.__xr.controllers[side];
        ctl.position.x = a.x;
        ctl.position.y = a.y;
        ctl.position.z = a.z;
        ctl.quaternion.x = v.x / n;
        ctl.quaternion.y = v.y / n;
        ctl.quaternion.z = v.z / n;
        ctl.quaternion.w = w / n;
      },
      [side, target],
    );
  const trigger = async (side) => {
    await page.evaluate((side) => window.__xr.controllers[side].updateButtonValue("trigger", 1), side);
    await page.waitForTimeout(120);
  };
  const release = async (side) => {
    await releaseRead(page, side);
    await page.waitForTimeout(300);
  };
  const kb = () => page.evaluate(() => window.__nswpTest.panels.keyboard.info());
  const place = (key) => page.evaluate((k) => window.__nswpTest.panels.keyboard.pointOf(`kb:${k}`)?.toArray() ?? null, key);
  /** The board's own right and up in the room, to be off a key's middle by so many metres of it. */
  const along = await (async () => {
    await page.evaluate(() => void (window.__got = window.__nswpTest.panels.keyboard.ask({ title: "Typing", value: "" }).then((text) => (window.__answered = { text }))));
    await page.waitForTimeout(700);
    const [q, p, z] = [await place("q"), await place("p"), await place("z")];
    const unit = (v) => { const n = Math.hypot(...v); return v.map((x) => x / n); };
    const right = unit(p.map((x, i) => x - q[i]));
    const down = z.map((x, i) => x - q[i]);
    const over = down.reduce((sum, x, i) => sum + x * right[i], 0);
    // Half the way to the next key beside it, and below it: a press lands on its key or in the gap round it.
    const far = (a, b) => Math.hypot(...a.map((x, i) => x - b[i])) / 2;
    return { right, down: unit(down.map((x, i) => x - right[i] * over)), half: [far(q, await place("w")), far(await place("g"), await place("t"))] };
  })();
  const off = (at, x, y) => at.map((v, i) => v + along.right[i] * x + along.down[i] * y);
  // The same "chance" every time.
  let seed = 7;
  const chance = () => ((seed = (seed * 16807) % 2147483647) / 2147483647) * 2 - 1;
  /** One press: somewhere on the key or its gap, the trigger pulled, the hand sinking 28 mm on the board (two degrees), let go. */
  const strike = async (side, key, dip = 0.028, holds = 50) => {
    const middle = await place(key);
    const at = off(middle, chance() * along.half[0], chance() * along.half[1] * 0.95);
    await aimAt(side, at);
    await page.waitForTimeout(70);
    await page.evaluate((side) => window.__xr.controllers[side].updateButtonValue("trigger", 1), side);
    await page.waitForTimeout(holds);
    await aimAt(side, off(at, 0, dip));
    await page.waitForTimeout(holds);
    await releaseRead(page, side);
    await page.waitForTimeout(50);
  };
  /** Letters wrong, missed and too many, the fewest that make one text of the other. */
  const slips = (meant, typed) => {
    const [n, m] = [meant.length, typed.length];
    const best = Array.from({ length: n + 1 }, (_a, i) => Array.from({ length: m + 1 }, (_b, j) => (i && j ? null : { cost: i + j, wrong: 0, missed: i, extra: j })));
    for (let i = 1; i <= n; i++)
      for (let j = 1; j <= m; j++) {
        const same = meant[i - 1] === typed[j - 1];
        const to = [
          { of: best[i - 1][j - 1], cost: same ? 0 : 1, wrong: same ? 0 : 1, missed: 0, extra: 0 },
          { of: best[i - 1][j], cost: 1, wrong: 0, missed: 1, extra: 0 },
          { of: best[i][j - 1], cost: 1, wrong: 0, missed: 0, extra: 1 },
        ].map(({ of, ...d }) => Object.fromEntries(Object.keys(d).map((k) => [k, of[k] + d[k]])));
        best[i][j] = to.sort((a, b) => a.cost - b.cost)[0];
      }
    return best[n][m];
  };
  const SENTENCE = "meet me at the bell at nine";
  const clear = async () => {
    await page.evaluate(() => { const k = window.__nswpTest.panels.keyboard; for (let n = k.info().value.length; n > 0; n--) k.press("kb:back"); });
    await page.waitForTimeout(100);
  };
  const counted = {};
  for (const [name, hand] of [["the right hand", () => "right"], ["the left hand", () => "left"], ["both in turn", (i) => (i % 2 ? "left" : "right")]]) {
    await clear();
    for (const side of ["left", "right"]) await aimAt(side, [0, 40, -20]);
    let i = 0;
    for (const c of SENTENCE) await strike(hand(i++), c === " " ? "space" : c);
    const typed = (await kb()).value.toLowerCase();
    counted[name] = { typed, ...slips(SENTENCE, typed) };
    if (!process.env.COUNT) check(`${name}: every letter is the one meant`, typed === SENTENCE, counted[name]);
  }
  console.log(JSON.stringify({ counted }, null, 1));

  if (!process.env.COUNT) {
    // Both hands on a key, one pressing.
    await aimAt("left", await place("f"));
    await aimAt("right", await place("k"));
    await page.waitForTimeout(300);
    const marks = () => page.evaluate(() => { const m = window.__nswpTest.panels.keyboard.group.children.find((c) => c.name === "nswp-key-marks"); return m?.visible ? m.geometry.drawRange.count / 180 : 0; });
    check("both hands' keys are marked", (await marks()) === 2, await marks());
    await page.evaluate(() => window.__xr.controllers.right.updateButtonValue("trigger", 1));
    await page.waitForTimeout(150);
    await page.screenshot({ path: join(SHOTS, "typing-in-vr-both-hands.png") });
    await releaseRead(page, "right");

    // Delete, held.
    await aimAt("left", [0, 40, -20]);
    await aimAt("right", await place("back"));
    await page.waitForTimeout(200);
    const before = (await kb()).value.length;
    await page.evaluate(() => window.__xr.controllers.right.updateButtonValue("trigger", 1));
    await page.waitForTimeout(1300);
    await releaseRead(page, "right");
    const after = (await kb()).value.length;
    await page.waitForTimeout(600);
    check("delete held down goes on, and stops as it is let go", before - after >= 4 && (await kb()).value.length === after, { before, after, later: (await kb()).value.length });

    // Done, with a dip off the board, and the menu behind untouched.
    const words = (await kb()).value;
    const said = await page.evaluate(() => ({ door: window.__nswpTest.crossing?.(), at: window.__nswpTest.console.open }));
    seed = 7;
    await strike("right", "done", 0.12, 15);
    const got = await until(() => page.evaluate(() => window.__answered ?? null), 3000);
    check("Done, pressed with a dip off the board, hands the words over", got?.text === words, { got, words });
    await page.waitForTimeout(400);
    const now = await page.evaluate(() => ({ door: window.__nswpTest.crossing?.(), at: window.__nswpTest.console.open }));
    check("that press is nobody else's", JSON.stringify(now) === JSON.stringify(said), { said, now });
  }

  check("nothing went wrong on the page", errors.length === 0, errors);
  check("nothing was asked of anywhere else", elsewhere.size === 0, [...elsewhere]);
} finally {
  await browser.close();
}

console.log(JSON.stringify(results, null, 2));
const total = Object.keys(results).length;
console.log(fail.length ? `\n${fail.length} of ${total} checks failed: ${fail.join("; ")}` : `\nall ${total} checks passed`);
process.exit(fail.length ? 1 : 0);
