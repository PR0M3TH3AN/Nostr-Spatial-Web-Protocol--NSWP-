// The BitAgents tab in a world's own menu (docs/backlog/bitagents-tab-in-every-world.md): right after Travel, at a desk,
// on a phone, and on the forearm in a made-up Quest 3 (iwer), there in an ordinary headset browser and in one that shows a
// page's windows (BitBrowser, by its one word `nswp.can("windows")`). For each:
//
//   place    Travel first, BitAgents second, and no BitAgents row under Travel any more;
//   words    one large button that says before the press where it leads;
//   opens    on the forearm, opened by a real trigger on the arch, both tabs are in sight; and again after the strip was
//            slid along with its own arrow, the menu put away and opened anew (it used to stay where it was slid);
//   press    in BitBrowser it opens their client's own page, and the headset session goes on.
//
// Pictures go to SHOTS/bitagents-tab. Nobody is signed in and nobody's name is in them. What is real: this checkout's
// build of the Gallery under its own content rules, its kit, a real Chrome, real presses. Made up: the headset and its
// hands, and the browser's word. No window opens: `window.open` is caught. Nothing but this machine's address resolves.
//
//   node scripts/build-sites.mjs gallery && npm run trial -- trials/bitagents-tab.mjs
import { existsSync, mkdirSync, readFileSync } from "node:fs";
import { extname, join, normalize } from "node:path";
import { ROOT as NSWP, SEALED, SHOTS, siteRules, fulfill, releaseRead, headsetFrames } from "./lib.mjs";
const pw = await import(`${NSWP}/node_modules/playwright-core/index.mjs`);

const WORLD = "https://gallery.test";
const SIGN_IN = "https://bitlogin.network";
const DIST = join(NSWP, "sites", "gallery", "dist");
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".json": "application/json", ".css": "text/css", ".png": "image/png", ".svg": "image/svg+xml", ".glb": "model/gltf-binary", ".ogg": "audio/ogg" };
if (!existsSync(join(DIST, "index.html"))) throw new Error("Build the Gallery first: node scripts/build-sites.mjs gallery");
const OUT = join(SHOTS, "bitagents-tab");
mkdirSync(OUT, { recursive: true });
const IWER = readFileSync(join(NSWP, "node_modules", "iwer", "build", "iwer.min.js"), "utf8");
const LEAVES = { label: "Go to your agents", detail: "They open in your room. Its way back brings you here, where you stand." };
const OPENS = { label: "Open BitAgents", detail: "Opens here. You stay in this world." };

const results = {};
const fail = [];
const check = (name, ok, got) => {
  results[name] = ok ? "ok" : { failed: got ?? null };
  if (!ok) fail.push(name);
  console.log(`${ok ? "ok" : "FAILED"}: ${name}${ok ? "" : ` ${JSON.stringify(got)}`}`);
};
const signerPage = `<!doctype html><meta charset="utf-8"><script>
const say = (m) => parent.postMessage({ nswp: "nswp-signer", v: 1, ...m }, ${JSON.stringify(WORLD)});
addEventListener("message", (e) => { const d = e.data; if (!d || d.nswp !== "nswp-signer") return; if (d.t === "state") say({ t: "state", ...(d.id ? { id: d.id } : {}), unlocked: false }); });
say({ t: "ready" });
</script>`;

const browser = await pw.chromium.launch({ channel: "chrome", headless: true, args: [...SEALED(), "--use-angle=gl", "--enable-gpu", "--ignore-gpu-blocklist"] });
const timer = setTimeout(() => {
  console.error("bitagents-tab: out of time (5 minutes)");
  process.exit(2);
}, 300000);
timer.unref();

const open = async (o) => {
  const errors = [];
  const ctx = await browser.newContext({ ignoreHTTPSErrors: true, ...(o.phone ? { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true } : { viewport: o.vr ? { width: 2200, height: 1400 } : { width: 1100, height: 700 } }) });
  if (o.vr) await ctx.addInitScript(`${IWER}; window.__xr = new IWER.XRDevice(IWER.metaQuest3, { stereoEnabled: false }); window.__xr.installRuntime({ forceInstall: true });`);
  await ctx.addInitScript((windows) => {
    window.__opened = [];
    window.open = (...a) => (window.__opened.push(a.map(String)), null);
    if (windows) window.nswp = { can: (name) => name === "windows" };
  }, !!o.windows);
  await ctx.route("**/*", (route) => {
    const url = new URL(route.request().url());
    if (url.protocol === "data:" || url.protocol === "blob:") return route.continue();
    if (url.origin === SIGN_IN && url.pathname === "/signer/") return fulfill(route, { status: 200, contentType: "text/html; charset=utf-8", body: signerPage });
    if (url.origin !== WORLD) return route.abort();
    const on = normalize(join(DIST, url.pathname.endsWith("/") ? `${url.pathname}index.html` : url.pathname));
    if (!on.startsWith(DIST) || !existsSync(on)) return fulfill(route, { status: 404, contentType: "text/plain", body: "not here" });
    return fulfill(route, { status: 200, contentType: TYPES[extname(on)] ?? "application/octet-stream", headers: siteRules(DIST)(url.pathname), body: readFileSync(on) });
  });
  const page = await ctx.newPage();
  page.on("pageerror", (e) => errors.push(String(e).slice(0, 200)));
  const until = async (ask, ms = 15000) => {
    const end = Date.now() + ms;
    for (;;) {
      const got = await Promise.resolve().then(ask).catch(() => null);
      if (got || Date.now() > end) return got;
      await page.waitForTimeout(100);
    }
  };
  await page.goto(`${WORLD}/`, { timeout: 60000 });
  if (!(await until(() => page.evaluate(() => window.__nswpTest?.state?.ready === true), 60000))) throw new Error(`the Gallery didn't start: ${JSON.stringify(errors)}`);
  return { page, ctx, errors, until };
};
/** The first two tabs, and the rows of each, as the menu holds them. */
const tabs = (page) => page.evaluate(() => window.__nswpTest.controls.view().sections.slice(0, 2).map((s) => ({ id: s.id, label: s.label, rows: s.items.map((i) => ({ id: i.id, label: i.label, detail: i.detail, tone: i.tone })) })));
const holds = async (where, page, words) => {
  const got = await tabs(page);
  check(`${where}: Travel first and BitAgents right after it`, got[0]?.id === "travel" && got[1]?.id === "agents" && got[1]?.label === "BitAgents", got);
  check(`${where}: no BitAgents row under Travel any more`, !got[0]?.rows.some((r) => r.id === "agents"), got[0]);
  check(`${where}: one large button that says where it leads`, got[1]?.rows.length === 1 && got[1].rows[0].label === words.label && got[1].rows[0].detail === words.detail && got[1].rows[0].tone === "primary", got[1]);
};

const flat = async (where, phone) => {
  const { page, ctx, errors, until } = await open({ phone });
  await holds(where, page, LEAVES);
  await page.evaluate(() => window.__nswpTest.hud.setOpen(true, "travel"));
  await page.waitForTimeout(900);
  const tab = page.locator("nswp-hud").getByRole("tab", { name: "BitAgents" }).first();
  check(`${where}: its tab can be pressed`, await until(() => tab.isVisible(), 5000), null);
  await tab.click({ timeout: 5000 }).catch(() => {});
  await page.waitForTimeout(700);
  const seen = await page.evaluate(() => {
    const r = document.querySelector("nswp-hud")?.shadowRoot?.querySelector("section.sheet .rows .row.primary");
    return r ? r.textContent : null;
  });
  check(`${where}: pressed, the button and its words are drawn`, !!seen?.includes(LEAVES.label) && seen.includes(LEAVES.detail), seen);
  await page.screenshot({ path: join(OUT, `${phone ? "phone" : "desk"}.png`) });
  check(`${where}: no page errors`, errors.length === 0, errors);
  await ctx.close();
};

const arm = async (where, windows) => {
  const { page, ctx, errors, until } = await open({ vr: true, windows });
  await page.evaluate(() => window.__nswpTest.hud.setOpen(true, "look"));
  const enter = page.locator("nswp-hud").getByRole("button", { name: /Enter VR/ }).first();
  await until(() => enter.isVisible(), 10000);
  const vr = await enter.boundingBox({ timeout: 5000 }).catch(() => null);
  if (vr) await page.mouse.click(vr.x + vr.width / 2, vr.y + vr.height / 2);
  check(`${where}: a real press starts a session`, !!(await until(() => page.evaluate(() => window.__nswpTest.state.xr === "presenting"), 30000)), null);
  await page.waitForTimeout(800);
  await holds(where, page, windows ? OPENS : LEAVES);
  // Looking down at the forearm, the head tipped 30 degrees; the left hand out in front, palm up; the right at the side.
  await page.evaluate(() => {
    window.__xr.quaternion.set(-Math.sin(Math.PI / 12), 0, 0, Math.cos(Math.PI / 12));
    const c = window.__nswpTest.console;
    let top = c.group;
    while (top.parent) top = top.parent;
    let cam = null;
    top.traverse((o) => { if (!cam && o.isPerspectiveCamera && o.parent && o.parent !== top) cam = o; });
    const rig = cam.parent;
    rig.updateMatrixWorld(true);
    const eyes = cam.getWorldPosition(cam.position.clone());
    const at = rig.worldToLocal(eyes.clone().set(eyes.x - 0.06, eyes.y - 0.3, eyes.z - 0.32));
    const l = window.__xr.controllers.left;
    l.position.set(at.x, at.y, at.z);
    l.quaternion.set(0, 0, Math.SQRT1_2, Math.SQRT1_2);
    const r = window.__xr.controllers.right;
    r.position.set(0.25, 0.9, -0.2);
    r.quaternion.set(0, 0, 0, 1);
  });
  await headsetFrames(page);
  const described = () => page.evaluate(() => window.__nswpTest.console.describe());
  const where3 = (label) => page.evaluate((label) => window.__nswpTest.console.sheet?.whereIs(label) ?? null, label);
  /** The arch, where it is drawn. */
  const arch = () => page.evaluate(() => {
    const o = window.__nswpTest.console.group.getObjectByName("nswp-arch");
    return o?.visible ? o.getWorldPosition(o.position.clone()).toArray() : null;
  });
  /** Point the right controller at a place, from beside the eyes, and pull its trigger. */
  const pressAt = async (target) => {
    if (!target) return;
    await page.evaluate((target) => {
      const c = window.__nswpTest.console;
      let top = c.group;
      while (top.parent) top = top.parent;
      let cam = null;
      top.traverse((o) => { if (!cam && o.isPerspectiveCamera && o.parent && o.parent !== top) cam = o; });
      const rig = cam.parent;
      rig.updateMatrixWorld(true);
      const eyes = cam.getWorldPosition(cam.position.clone());
      const p = rig.worldToLocal(eyes.clone().set(eyes.x + 0.2, eyes.y - 0.2, eyes.z - 0.1));
      const d = rig.worldToLocal(eyes.clone().set(...target)).sub(p).normalize();
      const w = 1 - d.z;
      const n = Math.hypot(d.y, -d.x, 0, w) || 1;
      const r = window.__xr.controllers.right;
      r.position.set(p.x, p.y, p.z);
      r.quaternion.set(d.y / n, -d.x / n, 0, w / n);
    }, target);
    await page.waitForTimeout(350);
    await page.evaluate(() => window.__xr.controllers.right.updateButtonValue("trigger", 1));
    await page.waitForTimeout(150);
    await releaseRead(page);
    await page.waitForTimeout(400);
  };
  const aside = () => page.evaluate(() => { const r = window.__xr.controllers.right; r.position.set(0.25, 0.9, -0.2); r.quaternion.set(0, 0, 0, 1); });
  const openByArch = async () => {
    await pressAt(await until(arch, 6000));
    const d = await until(async () => { const d = await described(); return d.open && d.mount === "wrist" ? d : null; }, 5000);
    await aside();
    await page.waitForTimeout(700);
    return d;
  };
  const both = async () => ({ travel: !!(await where3("Travel")), agents: !!(await where3("BitAgents")), section: (await described()).section });

  check(`${where}: the arch, pressed, opens the menu on the forearm`, !!(await openByArch()), await described());
  const first = await both();
  check(`${where}: it opens with Travel and BitAgents in sight`, first.travel && first.agents, first);
  await page.screenshot({ path: join(OUT, `arm-${windows ? "bitbrowser" : "elsewhere"}-opened.png`) });

  if (!windows) {
    // Slid along by the strip's own arrow until Travel is out of sight, put away, and opened again.
    for (let i = 0; i < 6 && (await where3("Travel")); i++) await pressAt(await where3("tabs-right"));
    const slid = await both();
    check(`${where}: slid along, Travel is out of sight`, !slid.travel, slid);
    await pressAt(await arch());
    check(`${where}: the arch puts the menu away`, !!(await until(async () => !(await described()).open, 5000)), await described());
    await aside();
    await page.waitForTimeout(500);
    await openByArch();
    const again = await both();
    check(`${where}: opened again, Travel and BitAgents are in sight again`, again.travel && again.agents, again);
  }

  await pressAt(await where3("BitAgents"));
  await aside();
  await page.waitForTimeout(700);
  const up = await described();
  check(`${where}: its tab, pressed, is the one up`, up.section === "agents", up.section);
  await page.screenshot({ path: join(OUT, `arm-${windows ? "bitbrowser" : "elsewhere"}-tab.png`) });
  if (windows) {
    await pressAt(await where3(OPENS.label));
    const opened = await until(async () => { const o = await page.evaluate(() => window.__opened); return o.length ? o : null; }, 5000);
    check(`${where}: the button opens their client's own page, once, with no handle on it`, opened?.length === 1 && /^https:\/\/[^/]+\/agents\/$/.test(opened[0][0]) && opened[0][2] === "noopener", opened);
    check(`${where}: and they stay in the headset and in the world`, await page.evaluate(() => window.__nswpTest.state.xr === "presenting" && location.origin === "https://gallery.test"), null);
  }
  check(`${where}: no page errors`, errors.length === 0, errors);
  await ctx.close();
};

for (const [where, run] of [["at a desk", () => flat("at a desk", false)], ["on a phone", () => flat("on a phone", true)], ["on the arm", () => arm("on the arm", false)], ["on the arm in BitBrowser", () => arm("on the arm in BitBrowser", true)]]) {
  try {
    await run();
  } catch (e) {
    check(`${where}: ran to its end`, false, String(e?.stack ?? e).slice(0, 600));
  }
}
await browser.close();
console.log(`\nbitagents-tab: ${Object.keys(results).length - fail.length} of ${Object.keys(results).length} passed; pictures in ${OUT}`);
if (fail.length) {
  console.log(`failed: ${fail.join(" | ")}`);
  process.exit(1);
}
