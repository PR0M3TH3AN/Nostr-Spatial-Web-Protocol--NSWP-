// A door that stays shut, walked into for real (docs/backlog/a-failed-door-says-what-to-do.md): the visitor is put a
// step back out of it, told what to do in the words for that reason, and the door works again. At a desk, with W, and
// on a phone, with a finger on the door. The world is this checkout's Grove, or a template world's build (TPL_DIST).
//
//   - the browser says the world couldn't be reached (it rejects, named NetworkError);
//   - the browser fails some other way (it rejects);
//   - an older browser's plain no (it settles false, and can't say why);
//   - a browser that has said it all on its own screen (it settles false, and can say why): nothing is said here;
//   - an ordinary browser (docs/backlog/stopped-on-the-way-out.md), sent to the visitor's Airlock, whose page never
//     comes: an empty answer (a 204), no answer at all, and Stop pressed while it loads. By a door; and the
//     empty answer by three rows of the menu: Home, the main place, and one that goes to the visitor's own client;
//   - the same browser with an Airlock that answers late, after they were let go of: the page still comes.
//
// What is real: the world as built, its own content rules, the kit in it, the keys and the finger. Stand-ins: the
// browser that takes doors itself (`window.nswp`), and the Airlock's answer. Stop is the browser's own, pressed through
// Chrome's debugging port (`Page.stopLoading`), as a script can't press the button. Nothing leaves this machine.
//
//   npm run build && npm run trial -- trials/door-stays-shut.mjs
//   TPL_DIST=/path/to/nswp-world-template/dist npm run trial -- trials/door-stays-shut.mjs
import { existsSync, mkdirSync, readFileSync } from "node:fs";
import { extname, join, normalize } from "node:path";
import { SEALED, SHOTS, ROOT as NSWP, siteRules, fulfill } from "./lib.mjs";
const pw = await import(`${NSWP}/node_modules/playwright-core/index.mjs`);

setTimeout(() => (console.error("door-stays-shut: gave up after 8 minutes"), process.exit(2)), 8 * 60_000).unref();
const WORLD = "https://grove.test";
const DIST = process.env.TPL_DIST || join(NSWP, "sites", "grove", "dist");
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".json": "application/json", ".css": "text/css", ".png": "image/png", ".svg": "image/svg+xml", ".glb": "model/gltf-binary", ".ogg": "audio/ogg", ".webp": "image/webp", ".wav": "audio/wav", ".mp3": "audio/mpeg" };
if (!existsSync(join(DIST, "app.js"))) throw new Error("Build the sites first: npm run build");
const shots = join(SHOTS, "door-stays-shut");
mkdirSync(shots, { recursive: true });

const results = {};
const fail = [];
const check = (name, ok, got) => {
  results[name] = ok ? "ok" : { failed: got ?? null };
  if (!ok) (fail.push(name), console.error(`door-stays-shut: failed: ${name}: ${JSON.stringify(got ?? null)}`));
};
/** What the Airlock's answer is, for an ordinary browser. */
const ORDINARY = ["empty", "never", "stopped", "late"];
const ROW = "That didn't open. Press it again to try.";
const REACHED = "That world couldn't be reached. Try again in a moment.";
const DOOR = "That door didn't open. Walk in or press it to try again.";

const browser = await pw.chromium.launch({ channel: "chrome", headless: true, args: [...SEALED(), "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
/** A fresh page, a step and a half in front of the world's first door, facing it; `answer`: what the browser says. */
const visit = async (answer, { phone = false, home = false } = {}) => {
  const ctx = await browser.newContext({ ignoreHTTPSErrors: true, ...(phone ? { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true } : { viewport: { width: 1100, height: 700 } }) });
  await ctx.addInitScript(
    ({ answer, phone, ordinary, home }) => {
      window.__nswpTrial = { gate: true };
      if (!phone) {
        const media = window.matchMedia.bind(window);
        window.matchMedia = (q) => (/pointer:\s*fine/.test(q) ? media("all") : media(q));
      }
      try {
        localStorage.setItem("nswp:fps", "0");
      } catch {
        /* a frame with no storage */
      }
      if (ordinary) {
        // Come by a client that said where home is: the menu has "Go home" only then.
        if (home && window === window.top) sessionStorage.setItem("nswp:return-airlock", "https://client.example/go/");
        return;
      }
      window.__asked = 0;
      window.nswp = {
        can: (what) => answer === "dealt" && what === "navigateReason",
        navigate: () => {
          window.__asked++;
          return new Promise((done, failed) =>
            setTimeout(() => {
              if (answer === "unreachable") failed(Object.assign(new Error("no answer"), { name: "NetworkError" }));
              else if (answer === "failed") failed(new Error("went wrong"));
              else done(false);
            }, 400),
          );
        },
      };
    },
    { answer, phone, home, ordinary: ORDINARY.includes(answer) },
  );
  await ctx.routeWebSocket(/^wss?:\/\//, (ws) => ws.close());
  const went = [];
  await ctx.route("**/*", (route) => {
    const url = new URL(route.request().url());
    if (url.protocol === "data:" || url.protocol === "blob:") return route.continue();
    if (url.origin !== WORLD) {
      if (!route.request().isNavigationRequest() || route.request().frame().parentFrame()) return route.abort();
      went.push(url.origin);
      if (answer === "empty") return fulfill(route, { status: 204, body: "" });
      if (answer === "late") return void setTimeout(() => fulfill(route, { status: 200, contentType: "text/html", body: "<title>The Airlock, late</title>" }), 13_000);
      return; // held: it never answers

    }
    const on = normalize(join(DIST, url.pathname.endsWith("/") ? `${url.pathname}index.html` : url.pathname));
    if (!on.startsWith(DIST) || !existsSync(on)) return fulfill(route, { status: 404, contentType: "text/plain", body: "not here" });
    return fulfill(route, { status: 200, contentType: TYPES[extname(on)] ?? "application/octet-stream", headers: siteRules(DIST)(url.pathname), body: readFileSync(on) });
  });
  const page = await ctx.newPage();
  // While a page it was sent to is still on its way, Chrome answers no question put to this one from outside, though it
  // runs on. So it says itself how it stands, ten times a second.
  let last = null;
  page.on("console", (m) => m.text().startsWith("@@") && (last = JSON.parse(m.text().slice(2))));
  const errors = [];
  page.on("pageerror", (e) => errors.push(String(e).slice(0, 200)));
  const ev = (fn, a) => page.evaluate(fn, a);
  const until = async (ask, ms = 15000) => { const end = Date.now() + ms; for (;;) { const got = await Promise.resolve().then(ask).catch(() => null); if (got || Date.now() > end) return got; await page.waitForTimeout(100); } };
  await page.goto(`${WORLD}/`, { timeout: 120000 });
  await until(() => ev(() => window.__nswpTest?.state?.ready === true && window.__nswpTest?.crossing?.() === "none" && window.__nswpTest.framesDrawn() > 5), 120000);
  // The first door: which way it faces is read from the thing itself, under the scene.
  await ev(() => {
    const t = window.__nswpTest;
    window.__said = [];
    t.controls.onSay((w) => window.__said.push(w));
    const d = t.doors?.()[0] ?? t.portals()[0];
    const at = d.at ?? d.position;
    let top = t.console.group;
    while (top.parent) top = top.parent;
    let near = null;
    top.updateMatrixWorld(true);
    top.traverse((o) => {
      // The outermost thing standing where the door is said to be: its group.
      if (near || !o.isGroup) return;
      const e = o.matrixWorld.elements;
      if (Math.hypot(e[12] - at[0], e[14] - at[2]) < 0.01) near = { n: [e[8], e[10]] };
    });
    const n = near.n;
    window.__door = { label: d.label, x: at[0], z: at[2], n };
    t.face((Math.atan2(n[0], n[1]) * 180) / Math.PI);
    t.teleport(at[0] + n[0] * 1.9, at[2] + n[1] * 1.9);
    setInterval(() => {
      const d = window.__door;
      const [x, z] = t.where();
      console.log(`@@${JSON.stringify({ leaving: !!t.state.leaving, crossing: t.crossing(), dimmed: document.body.classList.contains("leaving"), ahead: Math.round(((x - d.x) * d.n[0] + (z - d.z) * d.n[1]) * 100) / 100, asked: window.__asked ?? 0, said: window.__said })}`);
    }, 100);
  });
  await page.waitForTimeout(600);
  /** As it says it stands now, a moment from now. */
  const now = async () => {
    last = null;
    return until(() => last, 5000);
  };
  const leaving = async () => !!(await now())?.leaving;
  /** Into the door: W held until the page is on its way, or a finger on the doorway. */
  const into = async () => {
    if (!phone) {
      await page.keyboard.down("w");
      const on = await until(leaving, 8000);
      await page.keyboard.up("w");
      return !!on;
    }
    const at = await ev(() => {
      const d = window.__door;
      let top = window.__nswpTest.console.group;
      while (top.parent) top = top.parent;
      let cam = null;
      top.traverse((o) => { if (!cam && o.isPerspectiveCamera && o.parent && o.parent !== top) cam = o; });
      cam.updateMatrixWorld(true);
      const p = cam.position.clone().set(d.x, 1.2, d.z).project(cam);
      return [((p.x + 1) / 2) * innerWidth, ((1 - p.y) / 2) * innerHeight];
    });
    await page.touchscreen.tap(...at);
    return !!(await until(leaving, 12000));
  };
  return { ctx, page, ev, until, errors, now, leaving, into, went };
};

const seen = {};
try {
  for (const phone of [false, true]) {
    const on = phone ? "phone" : "desk";
    for (const [answer, words] of [["unreachable", REACHED], ["failed", DOOR], ["refused", DOOR], ["dealt", null]]) {
      if (phone && (answer === "refused" || answer === "failed")) continue; // the same words, told at the desk
      const v = await visit(answer, { phone });
      const n = (s) => `${on}, ${answer}: ${s}`;
      const first = await v.into();
      check(n("they go into the door and the browser is asked"), first && (await v.until(async () => (await v.now()).asked === 1, 8000)), { first, asked: (await v.now())?.asked, ahead: (await v.now())?.ahead });
      const free = await v.until(async () => !(await v.leaving()), 8000);
      await v.page.waitForTimeout(500);
      const said = (await v.now())?.said;
      check(n("let go of, the page no longer dimmed, nothing covering it"), !!free && !!(await v.until(async () => { const at = await v.now(); return !at.dimmed && at.crossing === "none"; }, 6000)), { free, crossing: (await v.now())?.crossing });
      const out = (await v.now())?.ahead;
      check(n("standing a step in front of it"), out >= 0.95, out);
      if (words) check(n(`told "${words}"`), said.filter((w) => w === words).length === 1 && !said.some((w) => w !== words && /didn't open|couldn't be reached/.test(w)), said);
      else check(n("told nothing more: the browser has said it"), !said.some((w) => /didn't open|couldn't be reached/.test(w)), said);
      await v.page.screenshot({ path: join(shots, `${on}-${answer}.png`) });
      const again = await v.into();
      check(n("the door works again"), again && !!(await v.until(async () => (await v.now()).asked === 2, 8000)), { again, asked: (await v.now())?.asked });
      check(n("no page errors"), v.errors.length === 0, v.errors);
      await v.ctx.close();
    }
  }
  for (const [answer, phone] of [["empty", false], ["never", false], ["stopped", false], ["stopped", true]]) {
    const v = await visit(answer, { phone });
    const n = (what) => `${phone ? "phone" : "desk"}, ordinary browser, ${answer}: ${what}`;
    const first = await v.into();
    check(n("they go into the door and the page is asked for"), first && !!(await v.until(() => v.went.length === 1, 8000)), { first, went: v.went });
    const cdp = await v.ctx.newCDPSession(v.page);
    if (answer === "stopped") {
      await v.page.waitForTimeout(1500);
      check(n("the cover is still closed while the page is on its way"), await v.leaving(), null);
      await cdp.send("Page.stopLoading");
    }
    const from = Date.now();
    const free = await v.until(async () => !(await v.leaving()), 20000);
    seen[n("let go of after, in ms")] = Date.now() - from;
    check(n("the cover opens again"), !!free && !!(await v.until(async () => { const at = await v.now(); return !at.dimmed && at.crossing === "none"; }, 6000)), { free, crossing: (await v.now())?.crossing });
    if (answer === "stopped") check(n("at once, not after ten seconds"), Date.now() - from < 6000, Date.now() - from);
    const out = (await v.now())?.ahead;
    check(n("standing a step in front of it"), out >= 0.95, out);
    const said = (await v.now())?.said;
    check(n(`told "${DOOR}"`), said.filter((w) => w === DOOR).length === 1, said);
    // No picture while a page is still on its way: Chrome gives none.
    if (answer !== "never") await v.page.screenshot({ path: join(shots, `${phone ? "phone" : "desk"}-${answer}.png`) });
    const again = await v.into();
    check(n("the door works again"), again && !!(await v.until(() => v.went.length === 2, 8000)), { again, went: v.went });
    check(n("no page errors"), v.errors.length === 0, v.errors);
    await cdp.send("Page.stopLoading").catch(() => {});
    await v.ctx.close();
  }
  // By a row of the menu: the same, in a row's words, where they stood; and the row works again.
  for (const [row, label] of [["Home", /^go home$/i], ["the main place", /^go to /i], ["their own client", /^(your agents|agents|change (your )?look|your look|sign in|switch profile)\b/i]]) {
    const v = await visit("empty", { home: row === "Home" });
    const n = (what) => `desk, ordinary browser, ${row}, empty: ${what}`;
    const press = () =>
      v.ev(([source]) => {
        const c = window.__nswpTest.controls;
        const it = c.view().sections.flatMap((s) => s.items).find((i) => new RegExp(source, "i").test(i.label));
        if (it) void c.run(it.id);
        return it ? `${it.id}: ${it.label}` : null;
      }, [label.source]);
    const ran = await press();
    // A template world names no main place of its own until its maker does.
    if (!ran && row === "the main place" && process.env.TPL_DIST) {
      seen[n("the row")] = "none in this world";
      await v.ctx.close();
      continue;
    }
    seen[n("the row")] = ran ?? (await v.ev(() => window.__nswpTest.controls.view().sections.flatMap((s) => s.items.map((i) => `${i.id}: ${i.label}`))));
    check(n("the row sends them"), !!ran && !!(await v.until(() => v.went.length === 1, 12000)), { ran, went: v.went });
    const free = await v.until(async () => !(await v.leaving()), 20000);
    check(n("the cover opens again"), !!free && !!(await v.until(async () => { const at = await v.now(); return !at.dimmed && at.crossing === "none"; }, 6000)), { free });
    const said = (await v.now())?.said;
    check(n(`told "${ROW}"`), said.filter((w) => w === ROW).length === 1, said);
    await press();
    check(n("the row works again"), !!(await v.until(() => v.went.length === 2, 12000)), v.went);
    check(n("no page errors"), v.errors.length === 0, v.errors);
    await v.ctx.close();
  }
  {
    // A slow Airlock: they are let go of, and its page still comes.
    const v = await visit("late");
    const n = (what) => `desk, ordinary browser, late: ${what}`;
    await v.into();
    check(n("let go of while it is still on its way"), !!(await v.until(async () => !(await v.leaving()), 12500)), { went: v.went });
    check(n("and it still comes"), !!(await v.until(async () => (await v.page.title()) === "The Airlock, late", 12000)), { at: v.page.url(), title: await v.page.title().catch(() => null) });
    await v.ctx.close();
  }
} finally {
  await browser.close();
}
console.log(JSON.stringify({ ...results, seen }, null, 2));
if (fail.length) {
  console.error(`door-stays-shut: ${fail.length} failed: ${fail.join("; ")}`);
  process.exit(1);
}
console.log(`door-stays-shut: all ${Object.keys(results).length} passed`);
