// The title over a door is pressed for more about its world, and never goes through the door (door-title.ts,
// door-details.ts; docs/world-details.md). The owner, 2026-11: "when a user points at the logo/lable (we can call it the
// door title) it should highlight and allow them to click to open a details page about that world".
//
// In this checkout's Grove under its built rules, by a real mouse at a desk (moving the casual way, and the intense way,
// where the dot in the middle points), a real touch on a phone, and the trigger of a made-up headset (iwer's Quest 3):
//   - the title of one of its own doors lights when pointed at from near, and a press opens that world's signed
//     announcement in a panel here; nobody is taken through the door, and no relay was asked before the press;
//   - from beyond reach the title doesn't light, and a press walks (or jumps) towards the door;
//   - Close puts it away; "More about this world" in the menu opens the same; Enter there goes through the door;
//   - a hall's door that came with its announcement shows it with no relay asked, and a paid one has no Buy;
//   - a world whose announcement can't be read says so.
//
// What is real: the Grove as built, its rules, the Gallery's own signed announcement and door picture, every press.
// Stand-ins: the hall's doors (signed here with a throwaway key), the relays, the Airlock (refused and counted), the
// headset.
//
//   npm run build && npm run trial -- trials/door-title.mjs [desk|intense|phone|headset]
import { existsSync, mkdirSync, readFileSync } from "node:fs";
import { extname, join, normalize } from "node:path";
import { SEALED, HOST, ROOT as NSWP, SHOTS, siteRules, fulfill, releaseRead } from "./lib.mjs";
const pw = await import(`${NSWP}/node_modules/playwright-core/index.mjs`);
const core = await import(`${NSWP}/packages/core/dist/index.js`);

const WORLD = `https://${HOST}:4397`;
const AIRLOCK = "https://portal.bitblocks.network";
const DIST = join(NSWP, "sites", "grove", "dist");
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".json": "application/json", ".css": "text/css", ".png": "image/png", ".webp": "image/webp", ".svg": "image/svg+xml", ".glb": "model/gltf-binary", ".wasm": "application/wasm", ".woff2": "font/woff2" };
if (!existsSync(join(DIST, "app.js"))) throw new Error("Build the sites first: npm run build");
const IWER = readFileSync(join(NSWP, "node_modules", "iwer", "build", "iwer.min.js"), "utf8");
const GALLERY = JSON.parse(readFileSync(join(NSWP, "sites", "announcements", "gallery.event.json"), "utf8"));
const REACH = core.PRESS.doorReach;
// A hall of ten: the third is a paid world, announced by a key made for this run.
const KEY = crypto.getRandomValues(new Uint8Array(32));
const SELLER = core.getPublicKey(KEY);
const PAID = core.finalizeEvent(
  {
    ...core.buildWorldEvent({
      d: "paid",
      title: "The Glass House",
      url: "https://world-2.example/",
      summary: "A house of glass by the sea, with one room you pay to see.",
      description: "Made for a trial.",
      previews: [{ url: "https://world-2.example/p.webp", type: "pano", sha256: "ab".repeat(32), width: 2048, height: 1024 }],
      modes: ["immersive-vr", "inline-3d"],
      access: [`30078:${SELLER}:glass-room`],
    }),
    created_at: Math.floor(Date.now() / 1000) - 60,
  },
  KEY,
);
const door = (i) => ({ destination: { url: `https://world-${i}.example/` }, label: i === 2 ? "The Glass House" : `World ${i}`, why: "Here for the trial", ...(i === 2 ? { announcement: PAID } : {}) });
const PAGES = [{ doors: Array.from({ length: 10 }, (_, k) => door(k)), next: null }];

const results = {};
const fail = [];
const check = (name, ok, got) => {
  results[name] = ok ? "ok" : { failed: got ?? null };
  if (!ok) (fail.push(name), console.error(`door-title: failed: ${name}: ${JSON.stringify(got ?? null)}`));
};

const devices = process.argv.slice(2).filter((a) => ["desk", "intense", "phone", "headset"].includes(a));
const browser = await pw.chromium.launch({ channel: "chrome", headless: true, args: [...SEALED(HOST), "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist", "--autoplay-policy=no-user-gesture-required"] });
mkdirSync(SHOTS, { recursive: true });
try {
  /** `answers`: whether the relays have the Gallery's announcement. */
  const open = async (device, answers = true) => {
    const phone = device === "phone";
    const ctx = await browser.newContext({ ignoreHTTPSErrors: true, viewport: phone ? { width: 390, height: 844 } : { width: 1100, height: 700 }, ...(phone ? { hasTouch: true, isMobile: true } : {}) });
    await ctx.addInitScript((intense) => {
      window.__nswpTrial = { gate: true };
      try {
        localStorage.setItem("nswp:fps", intense ? "1" : "0");
      } catch {
        /* a frame of the kit's own that keeps nothing */
      }
    }, device === "intense");
    if (!phone) await ctx.addInitScript(() => {
      const media = window.matchMedia.bind(window);
      window.matchMedia = (q) => (/pointer:\s*fine/.test(q) ? media("all") : media(q));
    });
    if (device === "headset") await ctx.addInitScript(`${IWER}; window.__xr = new IWER.XRDevice(IWER.metaQuest3, { stereoEnabled: false }); window.__xr.installRuntime({ forceInstall: true });`);
    const asked = { airlock: 0, about: 0 };
    await ctx.routeWebSocket(/^wss?:\/\//, (ws) => {
      ws.onMessage((m) => {
        let msg;
        try { msg = JSON.parse(String(m)); } catch { return; }
        if (msg[0] !== "REQ") return;
        const [, sub, ...filters] = msg;
        if (filters.some((f) => f.kinds?.includes(37300) && f["#d"]?.includes("nswp-reference-world-a"))) {
          asked.about++;
          if (answers) ws.send(JSON.stringify(["EVENT", sub, GALLERY]));
        }
        ws.send(JSON.stringify(["EOSE", sub]));
      });
    });
    await ctx.route("**/*", (route) => {
      const url = new URL(route.request().url());
      if (url.protocol === "data:" || url.protocol === "blob:") return route.continue();
      if (url.origin === AIRLOCK) {
        if (route.request().isNavigationRequest()) asked.airlock++;
        return route.abort();
      }
      // The Gallery's own door picture, where this checkout holds its file.
      const picture = url.origin === "https://gallery.bitblocks.network" && url.pathname.startsWith("/previews/");
      if (url.origin !== WORLD && !picture) return route.abort();
      const from = picture ? join(NSWP, "sites", "gallery", "dist") : DIST;
      const on = normalize(join(from, url.pathname.endsWith("/") ? `${url.pathname}index.html` : url.pathname));
      if (!on.startsWith(from) || !existsSync(on)) return fulfill(route, { status: 404, contentType: "text/plain", body: "not here" });
      return fulfill(route, { status: 200, contentType: TYPES[extname(on)] ?? "application/octet-stream", headers: { ...siteRules(DIST)(url.pathname), ...(picture ? { "access-control-allow-origin": "*" } : {}) }, body: readFileSync(on) });
    });
    const page = await ctx.newPage();
    const errors = [];
    page.on("pageerror", (e) => errors.push(String(e).slice(0, 200)));
    page.on("console", (m) => m.type() === "error" && (m.text().includes("[nswp]") || /^(TypeError|ReferenceError|RangeError):/.test(m.text())) && errors.push(m.text().slice(0, 300)));
    const until = async (ask, ms = 15000) => { const end = Date.now() + ms; for (;;) { const got = await Promise.resolve().then(ask).catch(() => null); if (got || Date.now() > end) return got; await page.waitForTimeout(120); } };
    const ev = (fn, a) => page.evaluate(fn, a);
    await page.goto(`${WORLD}/`, { timeout: 120000 });
    await until(() => ev(() => window.__nswpTest?.state?.ready === true && window.__nswpTest?.crossing?.() === "none"), 120000);
    if (device === "headset") {
      await ev(() => window.__nswpTest.hud.setOpen(true, "look"));
      const enter = page.locator("nswp-hud").getByRole("button", { name: /Enter VR/ }).first();
      await until(() => enter.isVisible(), 10000);
      const box = await enter.boundingBox();
      if (box) await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
      await until(() => ev(() => window.__nswpTest.state.xr === "presenting"), 30000);
    }
    if (device === "intense") await page.mouse.move(550, 350);
    return { ctx, page, ev, until, errors, asked };
  };

  const title = async (ev, label) => (await ev(() => window.__nswpTest.titles())).find((x) => x?.label === label) ?? null;
  /** Stand `away` metres in front of a door (on the side of `from`), looking at its title. */
  const standBefore = async (ev, page, label, away, from = [0, 0]) => {
    for (let t = 0; t < 40 && (await ev(() => window.__nswpTest.path().length)) > 0; t++) await page.waitForTimeout(150);
    const [dx, y, dz] = (await title(ev, label)).at;
    const long = Math.hypot(from[0] - dx, from[1] - dz) || 1;
    const spot = [dx + ((from[0] - dx) / long) * away, dz + ((from[1] - dz) / long) * away];
    await ev(([x, z]) => window.__nswpTest.teleport(x, z), spot);
    const yaw = (Math.atan2(-(dx - spot[0]), -(dz - spot[1])) * 180) / Math.PI;
    // On a flat screen they look half-way up to it, so that the door stays in view as well.
    const pitch = (Math.atan2(y - 1.6, away) * 180) / Math.PI / 2;
    for (let t = 0; t < 8; t++) {
      await ev(([a, b]) => window.__nswpTest.face(a, b), [yaw, pitch]);
      await page.waitForTimeout(400);
      if (Math.abs((((await ev(() => window.__nswpTest.heading())) - yaw + 540) % 360) - 180) < 0.5) break;
    }
    const w = await ev(() => window.__nswpTest.where());
    return { foot: [dx, dz], far: Math.hypot(dx - w[0], dz - w[1]) };
  };
  const farFrom = async (ev, foot) => {
    const w = await ev(() => window.__nswpTest.where());
    return Math.hypot(foot[0] - w[0], foot[1] - w[1]);
  };
  const details = (ev) => ev(() => window.__nswpTest.details());
  const lines = (d, id) => (d?.boxes ?? []).filter((b) => b.id === id).flatMap((b) => b.lines).join(" ");

  for (const device of devices.length ? devices : ["desk", "intense", "phone", "headset"]) {
    const n = (s) => `${device}: ${s}`;
    const { ctx, page, ev, until, errors, asked } = await open(device);
    /** Point at a place in the world: the mouse on it, or the right hand's ray through it. A finger only presses. */
    const point = async (what) => {
      if (device === "desk") await page.mouse.move(what.screen[0], what.screen[1]);
      else if (device === "intense") {
        // The dot in the middle, put on it by turning.
        const w = await ev(() => window.__nswpTest.where());
        const [x, y, z] = [what.at[0] - w[0], what.at[1] - 1.6, what.at[2] - w[1]];
        await ev(([a, b]) => window.__nswpTest.face(a, b), [(Math.atan2(-x, -z) * 180) / Math.PI, (Math.atan2(y, Math.hypot(x, z)) * 180) / Math.PI]);
      }
      else if (device === "headset") {
        const [w, yaw] = [await ev(() => window.__nswpTest.where()), await ev(() => window.__nswpTest.heading())];
        await ev(([at, w, yaw]) => {
          // Into the headset's own room: turned by the way they face, from under their head.
          const a = (-yaw * Math.PI) / 180;
          const [x, z] = [at[0] - w[0], at[2] - w[1]];
          const hand = [0.05, 1.25, -0.25];
          const d = [x * Math.cos(a) + z * Math.sin(a) - hand[0], at[1] - hand[1], -x * Math.sin(a) + z * Math.cos(a) - hand[2]];
          const y = Math.atan2(-d[0], -d[2]) / 2;
          const p = Math.atan2(d[1], Math.hypot(d[0], d[2])) / 2;
          const c = window.__xr.controllers.right;
          c.position.set(...hand);
          c.quaternion.set(Math.sin(p) * Math.cos(y), Math.sin(y) * Math.cos(p), -Math.sin(p) * Math.sin(y), Math.cos(p) * Math.cos(y));
        }, [what.at, w, yaw]);
      }
      await page.waitForTimeout(500);
    };
    const press = async (what) => {
      await point(what);
      if (device === "phone") await page.touchscreen.tap(what.screen[0], what.screen[1]);
      else if (device === "desk") await page.mouse.click(what.screen[0], what.screen[1], { delay: 50 });
      else if (device === "intense") {
        // The mouse stands still: a move of it turns the view.
        await page.mouse.down();
        await page.waitForTimeout(50);
        await page.mouse.up();
      }
      else {
        await ev(() => window.__xr.controllers.right.updateButtonValue("trigger", 1));
        await page.waitForTimeout(250);
        await releaseRead(page, "right");
      }
      await page.waitForTimeout(400);
    };
    const pressButton = async (id) => press(await ev((i) => window.__nswpTest.detailsButton(i), id));
    const shot = (name) => page.screenshot({ path: join(SHOTS, `door-title-${device}-${name}.png`) });
    try {
      const arrived = await ev(() => window.__nswpTest.where());
      const all = (await ev(() => window.__nswpTest.titles())).filter(Boolean).map((x) => x.label);
      const LABEL = all.find((l) => /gallery/i.test(l));
      check(n("the Grove has a door to the Gallery, with a title"), !!LABEL, all);
      if (!LABEL) continue;
      // ---- From beyond reach.
      let at = await standBefore(ev, page, LABEL, 5.5);
      let t = await title(ev, LABEL);
      await point(t);
      check(n(`a title further off than ${REACH} m doesn't light`), at.far > REACH + 1 && !(await title(ev, LABEL)).lit, at);
      await press(await title(ev, LABEL));
      if (device === "intense") check(n("pressed from there, nothing happens: they walk up to it themselves"), !(await details(ev)) && asked.airlock === 0, await details(ev));
      else {
        await until(async () => (await farFrom(ev, at.foot)) < at.far - 0.5, 5000);
        // To the end of the walk, wherever it ends.
        for (let k = 0; k < 60 && (await ev(() => window.__nswpTest?.path().length ?? 0)) > 0; k++) await page.waitForTimeout(150);
        await page.waitForTimeout(600);
        const nearer = asked.airlock ? 0 : await farFrom(ev, at.foot);
        check(n("pressed from there, it opens nothing and goes nowhere: they come nearer the door, and stop short of it"), !(await details(ev)) && asked.airlock === 0 && nearer < at.far - 0.5 && nearer > 2, { from: at.far, to: nearer, open: await details(ev) });
      }
      // ---- From within reach.
      at = await standBefore(ev, page, LABEL, 2.3);
      check(n("nothing was asked about its world before the press"), asked.about === 0, asked);
      t = await title(ev, LABEL);
      if (device !== "phone") {
        await point(t);
        const lit = await until(async () => (await title(ev, LABEL)).lit, 3000);
        await page.waitForTimeout(500);
        await shot("lit");
        check(n("near enough, it lights when it is pointed at, and no other title does"), !!lit && (await ev(() => window.__nswpTest.titles())).filter((x) => x?.lit).length === 1, await title(ev, LABEL));
      }
      await press(await title(ev, LABEL));
      const first = await until(() => details(ev), 5000);
      check(n("a press on it opens a panel about its world"), !!first, first);
      const read = await until(async () => { const d = await details(ev); return d && !d.standing && d; }, 8000);
      check(n("it shows the world's own signed announcement, and what it costs"), !!read && read.title === "The Gallery" && /describes itself/.test(read.whose) && lines(read, "cost") === "Free", read ?? (await details(ev)));
      const up = await until(async () => { const s = (await details(ev))?.shots?.[0]; return s && s !== "loading" && s; }, 10000);
      check(n("its door's picture is up"), up === "ready", up);
      check(n("nobody was taken through the door"), asked.airlock === 0 && (await farFrom(ev, at.foot)) > 1.8, { asked, far: await farFrom(ev, at.foot) });
      await page.waitForTimeout(400);
      await shot("open");
      await pressButton("close");
      check(n("Close puts it away, and does nothing else"), !!(await until(async () => !(await details(ev)), 3000)) && asked.airlock === 0, { open: await details(ev), asked });
      // ---- The menu's row, then Enter: the door's own way.
      await ev(() => window.__nswpTest.controls.run?.("door-back"));
      const row = await ev((label) => {
        const c = window.__nswpTest.controls;
        const travel = () => c.view().sections.find((s) => s.id === "travel");
        const it = travel()?.items.find((i) => i.label === label || i.label.startsWith(label));
        if (!it) return { rows: travel()?.items.map((i) => i.label) };
        c.run(it.id);
        return { ran: it.id };
      }, LABEL);
      await page.waitForTimeout(300);
      const more = await ev(() => window.__nswpTest.controls.view().sections.find((s) => s.id === "travel")?.items.map((i) => [i.id, i.label]));
      check(n('"More about this world" stands under "Travel here" in the menu'), !!more?.some(([id, l]) => id === "door-about" && l === "More about this world"), { row, more });
      const before = asked.about;
      await ev(() => window.__nswpTest.controls.run("door-about"));
      check(n("choosing the door in the menu and pressing the row take nobody anywhere"), asked.airlock === 0, asked);
      const again = await until(async () => { const d = await details(ev); return d && !d.standing && d; }, 5000);
      check(n("it opens the same, with nothing asked again so soon"), again?.title === "The Gallery" && asked.about === before, { again: again?.title, before, now: asked.about });
      // ---- A hall's paid door, which came with its announcement.
      // Stood where they arrived, clear of the Grove's own doors; the panel is put away first.
      await pressButton("close");
      await ev(([x, z]) => window.__nswpTest.teleport(x, z), arrived);
      await ev(() => window.__nswpTest.face(0, 0));
      await page.waitForTimeout(400);
      await ev((o) => window.__nswpTest.standHall(o), { at: arrived, heading: 0, pages: PAGES });
      await until(async () => (await title(ev, "The Glass House")) !== null, 15000);
      const mid = await ev(() => { const s = window.__nswpTest.hall().standing; return [s.reduce((a, g) => a + g.at[0], 0) / s.length, s[2].at[2]]; });
      await standBefore(ev, page, "The Glass House", 2, mid);
      await press(await title(ev, "The Glass House"));
      const paid = await until(async () => { const d = await details(ev); return d?.title === "The Glass House" && d; }, 5000);
      check(n("a hall's door shows the announcement it came with, at once, and says its site hasn't vouched for it"), !!paid && !paid.standing && /not verified/.test(paid.whose), paid ?? (await details(ev)));
      check(n("a paid world says that part of it is paid, and offers no Buy"), lines(paid, "cost") === "Walking in is free. Part of this world is paid." && !paid?.boxes.some((b) => b.id === "buy"), paid);
      await page.waitForTimeout(500);
      await shot("hall-paid");
      const through = asked.airlock;
      await pressButton("enter");
      check(n("Enter there goes through that door"), !!(await until(() => asked.airlock > through, 8000)), { through, asked });
      check(n("no page errors"), errors.length === 0, errors);
    } catch (e) {
      // Taken away meanwhile, or never answered: said with what was asked for by then, and the other ways go on.
      check(n("the page stays, to the end"), false, { error: String(e).slice(0, 200), asked });
    } finally {
      await ctx.close();
    }
  }
  // ---- No relay has it: said, at a desk (the panel is the same everywhere).
  if (!devices.length || devices.includes("desk")) {
    const { ctx, page, ev, until, errors } = await open("desk", false);
    try {
      const LABEL = (await ev(() => window.__nswpTest.titles())).find((x) => x && /gallery/i.test(x.label)).label;
      await standBefore(ev, page, LABEL, 2.3);
      const t = await title(ev, LABEL);
      await page.mouse.move(t.screen[0], t.screen[1]);
      await page.waitForTimeout(400);
      await page.mouse.click(t.screen[0], t.screen[1], { delay: 50 });
      const said = await until(async () => { const d = await details(ev); return d?.standing && !/^Reading/.test(d.standing) && d; }, 12000);
      check("desk: where no relay has it, it says that it couldn't be read, and Enter still stands", !!said && /couldn't be read/.test(said.standing) && said.boxes.some((b) => b.id === "enter") && !lines(said, "cost"), said ?? (await details(ev)));
      await page.screenshot({ path: join(SHOTS, "door-title-desk-unread.png") });
      check("desk: no page errors there either", errors.length === 0, errors);
    } finally {
      await ctx.close();
    }
  }
} finally {
  await browser.close();
}
console.log(JSON.stringify(results, null, 1));
if (fail.length) {
  console.error(`\ndoor-title: ${fail.length} failed`);
  process.exit(1);
}
console.log(`\ndoor-title: all passed`);
