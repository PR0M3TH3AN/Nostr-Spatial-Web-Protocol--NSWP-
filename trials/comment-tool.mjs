// "Comment to an agent" (packages/sdk/src/comment-tool.ts; protocol/19-spatial-comments.md), seen and pressed in this
// checkout's Gallery, as a visitor meets it:
//
//   1. At a desk (1280 x 800): the menu, Travel, its row. A pin on a plinth, a line across the floor, Undo, another
//      colour, Done, words by real keys (no key of them walks, turns, or opens anything). Send with nobody signed in:
//      the sentence stands, and the comment stays. Save for later: a pin. A press on the pin opens it, and after a
//      reload it is still there. Then the intense way: the mouse the world holds is free while the pen is out.
//   2. On a phone (390 x 844, touch): the same up to Send. The card covers no more than half the screen and never the
//      menu's button, nothing scrolls sideways, and every button is at least 44 px high.
//   3. In a client's frame: a page above that says "comment-kept". The world says so, and the pin is gone.
//      Then with the browser's store for the world full to the last letter: the card says so at once, Save for later
//      leaves the words on it, and Send takes them across.
//   4. In a made-up headset: the trigger draws in the air and on a surface, and the world hears none of it. The arch
//      still opens the menu, and gives the world its presses back. Done brings the keyboard; two letters; the board
//      with the words, before the eyes and under the hands; Send, and Save for later, by the trigger.
//
//   5. Under the strict rule for styles that BitPortal's own pages have: the card stands in front of the world, and a
//      double click on Done throws nothing away.
//   6. Straight to a session, where the sign-in address offers it: at a desk the yes is asked in a window, once, from the
//      press; the button then names who gets it, another can be chosen, and the comment goes across whole, once. The pin
//      stays until the session has it. In the made-up headset no window is ever asked for: the board names the phone, and
//      the next press finds the yes. With no computer on the list, nothing is said of one before a press.
//   7. The tool is a file of its own, which comes after the first picture (comment-row.ts): left alone, the page fetches it
//      by itself, and not before the world has drawn a while; pressed at once, the row says so and the pen comes out; the
//      file broken off once, the row says so, and the next press brings it.
//
// Real: the Gallery as built, its kit and its own content rules, Chrome, every press by mouse, finger, key or trigger.
// Made up: the client above, a sign-in address with nobody signed in (in 6 with somebody, and their computers), and the headset with its hands (iwer). Sealed: no
// name resolves, and no relay is answered or stood in for. Nothing here says that a window may open from a press: the
// trial looks at the page by script, which counts as one.
//
// Fails on any fault on the page or its console (but for what the seal itself refused) and on any dialog of the browser's.
// Pictures go to SHOTS (comment-tool-*.png), never into a commit. About two minutes.
//
//   npm run build && npm run trial -- trials/comment-tool.mjs            (one part: PART=desk, phone, strict, frame, full, headset, straight, straightVr, bare or late)
import { existsSync, mkdirSync, readFileSync } from "node:fs";
import { extname, join, normalize } from "node:path";
import { fulfill, GRAPHICS, headsetFrames, openArmMenu, releaseRead, ROOT as NSWP, SEALED, SHOTS, siteRules } from "./lib.mjs";
const pw = await import(`${NSWP}/node_modules/playwright-core/index.mjs`);
const core = await import(`${NSWP}/packages/core/dist/index.js`);

const WORLD = "https://gallery.test";
const CLIENT = "https://portal.bitblocks.network";
const SIGN_IN = "https://bitlogin.network";
const DIST = join(NSWP, "sites", "gallery", "dist");
if (!existsSync(join(DIST, "index.html"))) throw new Error("Build the sites first: npm run build");
mkdirSync(SHOTS, { recursive: true });
const HTML = "text/html; charset=utf-8";
const TYPES = { ".html": HTML, ".js": "text/javascript; charset=utf-8", ".json": "application/json", ".css": "text/css", ".png": "image/png", ".svg": "image/svg+xml", ".glb": "model/gltf-binary", ".ogg": "audio/ogg", ".mp3": "audio/mpeg", ".wasm": "application/wasm", ".webp": "image/webp", ".jpg": "image/jpeg", ".ktx2": "image/ktx2", ".hdr": "application/octet-stream", ".woff2": "font/woff2" };
const IWER = readFileSync(join(NSWP, "node_modules", "iwer", "build", "iwer.min.js"), "utf8");
const ROW = "Comment to an agent";
const SIGN_IN_FIRST = "Sign in to send this to an agent.";
const KEPT = "Waiting in BitAgents. Open it to send.";
/** The tool's file, as the build names it. */
const TOOL_FILE = /\/chunks\/comment-tool-[^/]*\.js$/;
const AMBER = "#ffbb32";
const AQUA = "#1beaff";
const PERSON = core.getPublicKey(new Uint8Array(32).fill(7));
const NO_COMPUTER = "No computers found. If you've added one, open BitPortal once.";
const session = (n, name, kind, state, lastUsed) => ({ id: String(n).padStart(32, "0"), name, kind, state, lastUsed });
/** `heard` and `lastUsed` in seconds ago. */
const COMPUTERS = [
  { name: "Desktop", heard: 5, sessions: [session(1, "Harbour builder", "claude", "working", 60), session(2, "Paint shop", "codex", "idle", 7200)] },
  { name: "Laptop", heard: 10800, sessions: [session(3, "Night shift", "claude", "idle", 86400)] },
];

const results = {};
const fail = [];
const check = (name, ok, got) => {
  results[name] = ok ? "ok" : { failed: got ?? null };
  if (!ok) fail.push(name);
  console.log(`${ok ? "ok" : "FAILED"}: ${name}${ok ? "" : ` ${JSON.stringify(got ?? null)}`}`);
};
const pictures = [];
const elsewhere = new Set();

const signerPage = (to) => `<!doctype html><meta charset="utf-8"><script>
const say = (m) => parent.postMessage({ nswp: "nswp-signer", v: 1, ...m }, ${JSON.stringify(to)});
addEventListener("message", (e) => { const d = e.data; if (!d || d.nswp !== "nswp-signer") return; if (d.t === "state") say({ t: "state", ...(d.id ? { id: d.id } : {}), unlocked: false }); });
say({ t: "ready" });
</script>`;
/**
 * A sign-in address with somebody signed in that offers comments to sessions, as NSWP-19 has it. `window.line` is what it
 * knows and what it was asked, for the trial to read and to change; `window.news()` says that something is new.
 */
const linePage = (to, computers) => `<!doctype html><meta charset="utf-8"><script>
const say = (m) => parent.postMessage({ nswp: "nswp-signer", v: 1, ...m }, ${JSON.stringify(to)});
const line = (window.line = { allowed: false, asking: null, step: "sent", answers: true, computers: ${JSON.stringify(computers)}, asked: [], had: {} });
window.news = () => say({ t: "agents-changed" });
window.yes = () => { line.allowed = true; if (line.asking) say({ t: "agents-allowed", id: line.asking }); line.asking = null; };
addEventListener("message", (e) => {
  const d = e.data;
  if (!d || d.nswp !== "nswp-signer") return;
  if (d.t === "state") return say({ t: "state", id: d.id, unlocked: true, pubkey: ${JSON.stringify(PERSON)}, agents: true });
  if (!/^agents/.test(d.t)) return void (d.id && say({ t: "refused", id: d.id }));
  line.asked.push(d);
  if (d.t === "agentsAllow") {
    if (line.allowed) return say({ t: "agents-allowed", id: d.id });
    line.asking = d.id;
    return say({ t: "asking", id: d.id });
  }
  if (!line.allowed) return say({ t: "refused", id: d.id, why: "not-allowed" });
  const now = Math.floor(Date.now() / 1000);
  if (d.t === "agents") return say({ t: "agents", id: d.id, asOf: now, count: line.computers.length, computers: line.computers.map((c) => ({ ...c, heard: now - c.heard, sessions: c.sessions.map((s) => ({ ...s, lastUsed: now - s.lastUsed })) })) });
  if (d.t === "agentsSend") {
    line.had[d.comment.id] = (line.had[d.comment.id] ?? 0) + 1;
    if (line.answers) say({ t: "agents-sent", id: d.id, comment: { id: d.comment.id, step: line.step } });
    return;
  }
  say({ t: "agents-comments", id: d.id, comments: d.ids.filter((i) => line.had[i]).map((id) => ({ id, step: line.step })) });
});
say({ t: "ready" });
</script>`;
const clientPage = `<!doctype html><meta charset="utf-8"><title>a client that takes comments</title>
<style>html,body{margin:0;height:100%;background:#000}iframe{border:0;width:100%;height:100%;display:block}</style>
<iframe id="view" allow="xr-spatial-tracking *; microphone *; autoplay *; gamepad *"></iframe>
<script>
const view = document.getElementById("view");
window.comments = [];
addEventListener("message", (e) => {
  if (e.source !== view.contentWindow || e.origin !== ${JSON.stringify(WORLD)} || !e.data || typeof e.data !== "object") return;
  const say = (word) => view.contentWindow.postMessage(word, e.origin);
  // It holds the screen, and has no menu of its own: the world draws its own.
  if (e.data.nswp === "here") say({ nswp: "screen", holds: true, filled: false });
  if (e.data.nswp === "comment" && e.data.t === "comment") {
    window.comments.push(e.data);
    say({ nswp: "comment", t: "comment-kept", id: e.data.comment.id });
  }
});
view.src = ${JSON.stringify(`${WORLD}/`)};
</script>`;

/**
 * Looked at from inside the page, before any script of it runs: every word drawn on a canvas is remembered with its
 * place, so that a button in the headset is found as a visitor finds it, by its words, on whatever board it is drawn.
 */
const EYES = () => {
  const drawn = new WeakMap();
  const { fillText, clearRect } = CanvasRenderingContext2D.prototype;
  CanvasRenderingContext2D.prototype.fillText = function (text, x, y, ...more) {
    const m = this.getTransform();
    const list = drawn.get(this.canvas) ?? [];
    list.push({ text: String(text), x: m.a * x + m.c * y + m.e, y: m.b * x + m.d * y + m.f, high: (parseFloat(/([\d.]+)px/.exec(this.font)?.[1]) || 0) * Math.hypot(m.b, m.d), side: this.textAlign, wide: this.measureText(String(text)).width * Math.hypot(m.a, m.c) });
    if (list.length > 600) list.splice(0, 300);
    drawn.set(this.canvas, list);
    return fillText.call(this, text, x, y, ...more);
  };
  CanvasRenderingContext2D.prototype.clearRect = function (...a) {
    if (a[0] <= 0 && a[1] <= 0) drawn.delete(this.canvas);
    return clearRect.apply(this, a);
  };
  const scene = () => {
    let top = window.__nswpTest.console.group;
    while (top.parent) top = top.parent;
    return top;
  };
  const camera = () => {
    const top = scene();
    let cam = null;
    top.traverse((o) => {
      if (!cam && o.isPerspectiveCamera && o.parent && o.parent !== top) cam = o;
    });
    return cam;
  };
  const shown = (o) => {
    for (let p = o; p; p = p.parent) if (!p.visible) return false;
    return true;
  };
  window.__eyes = {
    scene,
    camera,
    shown,
    /** The words on a board named so, or on any that is up: their middle in the room, and how large they look, in degrees. */
    find(words, board) {
      let found = null;
      const eyes = camera().getWorldPosition(camera().position.clone());
      scene().traverse((o) => {
        const on = !found && o.isMesh && drawn.get(o.material?.map?.image);
        if (!on || !shown(o) || (board && o.name !== board && o.parent?.name !== board)) return;
        const at = on.find((d) => d.text.toLowerCase() === words.toLowerCase());
        if (!at) return;
        const { width, height } = o.material.map.image;
        const size = o.geometry.parameters;
        const x = at.side === "center" ? at.x : at.x + at.wide / 2;
        const place = eyes.clone().set((x / width - 0.5) * size.width, (0.5 - at.y / height) * size.height, 0);
        const up = place.clone().setY(place.y + (at.high / height) * size.height);
        o.localToWorld(place);
        o.localToWorld(up);
        found = { at: place.toArray(), degrees: (up.distanceTo(place) / place.distanceTo(eyes)) * (180 / Math.PI) };
      });
      return found;
    },
    /** Every word on a board that is up. */
    words(board) {
      const all = [];
      scene().traverse((o) => {
        const on = o.isMesh && drawn.get(o.material?.map?.image);
        if (on && shown(o) && (o.name === board || o.parent?.name === board)) all.push(...on.map((d) => d.text));
      });
      return all;
    },
    /** Where a place in the world is on the page, in its pixels, or null behind them. */
    pixel(at) {
      const cam = camera();
      cam.updateWorldMatrix(true, false);
      const p = cam.position.clone().set(...at).project(cam);
      return p.z < 1 ? [((p.x + 1) / 2) * innerWidth, ((1 - p.y) / 2) * innerHeight] : null;
    },
    /** The comments this browser keeps for this world, and what the tool has in the scene. */
    comments() {
      const kept = JSON.parse(localStorage.getItem(`nswp:comments:v1:${location.pathname}`) ?? "[]");
      const mesh = scene().getObjectByName("nswp-comments");
      return { kept, drawn: !!mesh && shown(mesh) };
    },
    /** The head of a kept comment's pin (comment-ink.ts, `commentPinHead`). */
    pin(i = 0) {
      const c = this.comments().kept[i];
      if (!c) return null;
      const far = Math.hypot(...c.view.positionMm.map((v, k) => v - c.anchorMm[k])) / 1000;
      const high = Math.min(3, Math.max(0.09, far * 0.05));
      return [c.anchorMm[0] / 1000, c.anchorMm[1] / 1000 + high * 0.8, c.anchorMm[2] / 1000];
    },
    /** Where they stand and which way they are turned. */
    stands() {
      const rig = camera().parent;
      return [rig.position.x, rig.position.z, rig.rotation.y].map((n) => Math.round(n * 1000) / 1000);
    },
  };
};

const browser = await pw.chromium.launch({ channel: "chrome", headless: true, args: [...SEALED(), ...GRAPHICS] });
const timer = setTimeout(() => {
  console.error("comment-tool: out of time");
  process.exit(2);
}, 6 * 60_000);
timer.unref();
/** Pictures are looked at here, away from the world and its rules. */
const lens = await (await browser.newContext()).newPage();

/** The world's own rules, with the strict one for styles that BitPortal's pages have: no <style> element, no style="". */
const strictRules = (path) => Object.fromEntries(Object.entries(siteRules(DIST)(path)).map(([k, v]) => [k, /^content-security-policy$/i.test(k) ? v.replace(/style-src[^;]*/, "style-src 'self'") : v]));

async function visit(name, { framed = false, headset = false, phone = false, strict = false, line = null, breaks = 0 } = {}) {
  const ctx = await browser.newContext({ ignoreHTTPSErrors: true, ...(phone ? { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 } : { viewport: { width: 1280, height: 800 } }) });
  // Casual, as a visitor who has answered the question once; what a part sets later stays.
  await ctx.addInitScript(() => {
    try {
      if (localStorage.getItem("nswp:fps") === null) localStorage.setItem("nswp:fps", "0");
      localStorage.setItem("nswp:mouse-noted", "1");
    } catch {
      /* a page that keeps nothing */
    }
  });
  await ctx.addInitScript(EYES);
  if (headset) await ctx.addInitScript(`${IWER}; window.__xr = new IWER.XRDevice(IWER.metaQuest3, { stereoEnabled: false }); window.__xr.installRuntime({ forceInstall: true }); const ask = navigator.xr.requestSession.bind(navigator.xr); navigator.xr.requestSession = async (...a) => (window.__session = await ask(...a));`);
  /** Each time the tool's own file was asked for: its address, and whether the world was there yet. `breaks`: so many of them come to nothing. */
  const fetched = [];
  await ctx.route("**/*", (route) => {
    const url = new URL(route.request().url());
    if (url.origin === WORLD && TOOL_FILE.test(url.pathname)) {
      fetched.push({ again: url.search, at: Date.now() });
      if (fetched.length <= breaks) return route.abort();
    }
    if (url.protocol === "data:" || url.protocol === "blob:") return route.continue();
    if (url.origin === SIGN_IN && url.pathname === "/signer/") return fulfill(route, { status: 200, contentType: HTML, body: line ? linePage(WORLD, line) : signerPage(WORLD) });
    if (line && url.origin === SIGN_IN && url.pathname === "/connect/") return fulfill(route, { status: 200, contentType: HTML, body: "<!doctype html><title>the sign-in address asks</title>May this world send your comments to your agents?" });
    if (framed && url.origin === CLIENT && url.pathname === "/") return fulfill(route, { status: 200, contentType: HTML, body: clientPage });
    if (url.origin !== WORLD) {
      elsewhere.add(url.origin);
      return route.abort();
    }
    if (url.pathname === "/favicon.ico") return fulfill(route, { status: 204 });
    const on = normalize(join(DIST, url.pathname.endsWith("/") ? `${url.pathname}index.html` : url.pathname));
    if (!on.startsWith(DIST) || !existsSync(on)) return fulfill(route, { status: 404, contentType: "text/plain", body: "not here" });
    return fulfill(route, { status: 200, contentType: TYPES[extname(on)] ?? "application/octet-stream", headers: strict ? strictRules(url.pathname) : siteRules(DIST)(url.pathname), body: readFileSync(on) });
  });
  const page = await ctx.newPage();
  const errors = [];
  const dialogs = [];
  page.on("pageerror", (e) => errors.push(String(e).slice(0, 240)));
  page.on("console", (m) => {
    if (m.type() !== "error") return;
    const [said, from] = [m.text(), m.location().url];
    // What the seal itself refused: a file or a socket of somebody else's.
    if (/^WebSocket connection to 'wss?:/.test(said)) return;
    if (/^Failed to load resource: net::ERR_/.test(said) && !from.startsWith(WORLD)) return;
    // What this trial broke off itself.
    if (breaks && /^Failed to load resource: net::ERR_/.test(said) && TOOL_FILE.test(new URL(from).pathname)) return;
    errors.push(`${said.slice(0, 240)} (${from})`);
  });
  page.on("dialog", (d) => {
    dialogs.push(`${d.type()}: ${d.message().slice(0, 120)}`);
    void d.dismiss().catch(() => undefined);
  });
  const until = async (ask, ms = 8000) => {
    const end = Date.now() + ms;
    for (;;) {
      const got = await Promise.resolve().then(ask).catch(() => null);
      if (got || Date.now() > end) return got;
      await page.waitForTimeout(80);
    }
  };
  const world = () => (framed ? page.frames().find((f) => f.url().startsWith(WORLD)) : page.mainFrame());
  const ev = (fn, arg) => world().evaluate(fn, arg);
  const ready = async () => {
    const up = await until(() => ev(() => window.__nswpTest?.state?.ready === true && window.__nswpTest.crossing?.() === "none"), 60000);
    if (!up) throw new Error(`${name}: the Gallery didn't start: ${JSON.stringify(errors)}`);
    await page.waitForTimeout(600);
  };
  await page.goto(framed ? `${CLIENT}/` : `${WORLD}/`, { timeout: 60000 });
  await ready();

  const shot = async (what) => {
    const path = join(SHOTS, `comment-tool-${what}.png`);
    pictures.push(path);
    return page.screenshot({ path });
  };
  /** How much of a colour there is in a picture round a point, from 0 to 1: `reach` pixels of the page each way. */
  const colourAt = async (picture, [x, y], hex, reach) =>
    lens.evaluate(
      async ({ data, x, y, hex, reach, across }) => {
        const bitmap = await createImageBitmap(await (await fetch(`data:image/png;base64,${data}`)).blob());
        const k = bitmap.width / across;
        const canvas = Object.assign(document.createElement("canvas"), { width: bitmap.width, height: bitmap.height });
        const g = canvas.getContext("2d");
        g.drawImage(bitmap, 0, 0);
        const size = Math.max(1, Math.round(reach * 2 * k));
        const { data: px } = g.getImageData(Math.round((x - reach) * k), Math.round((y - reach) * k), size, size);
        const want = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
        let near = 0;
        for (let i = 0; i < px.length; i += 4) if (Math.hypot(px[i] - want[0], px[i + 1] - want[1], px[i + 2] - want[2]) < 60) near++;
        return near / (px.length / 4);
      },
      { data: picture.toString("base64"), x, y, hex, reach, across: page.viewportSize().width },
    );

  // ---- Presses, as a hand makes them.
  const cdp = phone ? await ctx.newCDPSession(page) : null;
  const touch = (type, x, y) => cdp.send("Input.dispatchTouchEvent", { type, touchPoints: type === "touchEnd" ? [] : [{ x, y, id: 1 }] });
  const tap = async ([x, y]) => {
    if (phone) await page.touchscreen.tap(x, y);
    else await page.mouse.click(x, y);
    await page.waitForTimeout(150);
  };
  const drag = async (from, to, steps = 14) => {
    const at = (i) => [from[0] + ((to[0] - from[0]) * i) / steps, from[1] + ((to[1] - from[1]) * i) / steps];
    if (phone) await touch("touchStart", ...from);
    else await page.mouse.move(...from), await page.mouse.down();
    for (let i = 1; i <= steps; i++) {
      if (phone) await touch("touchMove", ...at(i));
      else await page.mouse.move(...at(i));
      await page.waitForTimeout(25);
    }
    if (phone) await touch("touchEnd");
    else await page.mouse.up();
    await page.waitForTimeout(150);
  };
  /** Press what a visitor finds by its words: waited for, brought into view, then a press in its middle. */
  const pressOn = async (what, says) => {
    const seen = await until(async () => {
      for (const one of await what.all()) if (await one.isVisible()) return one;
      return null;
    });
    if (!seen) throw new Error(`${name}: nothing to press for ${says}`);
    // The menu draws its rows again as the room comes up: found again then, as an eye would.
    const b = await until(async () => {
      for (const one of await what.all())
        if (await one.isVisible()) {
          await one.scrollIntoViewIfNeeded({ timeout: 1000 });
          return one.boundingBox();
        }
      return null;
    });
    if (!b) throw new Error(`${name}: ${says} never stood still`);
    await tap([b.x + b.width / 2, b.y + b.height / 2]);
  };
  const hud = () => world().locator("nswp-hud");
  const card = () => world().locator("[data-nswp-comment] section");
  // By how its words begin: a button may have a second line under its name.
  const button = (label) => card().getByRole("button", { name: typeof label === "string" ? new RegExp(`^${label}`) : label }).first();
  const pressCard = (label) => pressOn(button(label), `"${label}" on the card`);
  const cardUp = () => card().isVisible().catch(() => false);
  const title = async () => ((await cardUp()) ? card().locator("h2").innerText() : "");
  const note = async () => ((await cardUp()) ? (await card().locator("p").textContent()) ?? "" : "");
  const travelTab = () => pressOn(hud().getByRole("tab", { name: /Travel/ }), "the Travel tab");
  const openMenu = async () => {
    await pressOn(hud().getByRole("button", { name: "Menu", exact: true }), "the menu's button");
    await travelTab();
  };
  const pickRow = () => pressOn(hud().getByRole("button", { name: ROW }), `"${ROW}"`);
  const menuOpen = () => ev(() => window.__nswpTest.hud.open);
  const comments = () => ev(() => window.__eyes.comments());
  const pixel = (at) => ev((p) => window.__eyes.pixel(p), at);
  const stands = () => ev(() => window.__eyes.stands());
  /** Nothing went wrong on the page, all through. */
  const clean = () => {
    check(`${name}: nothing went wrong on the page or its console`, errors.length === 0, errors);
    check(`${name}: no dialog of the browser's`, dialogs.length === 0, dialogs);
  };
  /** What the made-up sign-in address knows and was asked. */
  const signer = (fn, arg) => page.frames().find((f) => f.url().startsWith(`${SIGN_IN}/signer/`)).evaluate(fn, arg);
  const asks = async (t) => (await signer(() => window.line.asked)).filter((a) => a.t === t);
  return { name, fetched, signer, asks, ctx, page, ev, until, ready, shot, colourAt, tap, drag, hud, card, button, pressCard, cardUp, title, note, openMenu, travelTab, pickRow, menuOpen, comments, pixel, stands, clean, world };
}
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

/** Steps 1 and 2 share this much: from the menu to a comment refused for want of a sign-in, still there. */
async function flatVisit(v, device, words) {
  const n = (s) => `${device}: ${s}`;
  // Turned to the first plinth on the side the kit's main door doesn't stand on, and down a little: what is pressed
  // here stands clear above the card. The two sides of the Gallery are alike.
  const side = (await v.ev(() => window.__nswpTest.state.mainDoor?.x ?? -1)) > 0 ? -1 : 1;
  const face = () => v.ev(([side, phone]) => window.__nswpTest.face(side * (phone ? -34 : -20), phone ? -24 : -20), [side, device === "phone"]);
  const over = ([x, y, z]) => [side * x, y, z];
  await face();
  await v.page.waitForTimeout(300);
  await v.openMenu();
  const from = await v.stands();
  if (device === "desk") await v.shot("desk-menu");
  await v.pickRow();
  check(n("the row closes the menu, and the card is up"), !!(await v.until(async () => !(await v.menuOpen()) && (await v.title()).startsWith("Point at a spot"))), { open: await v.menuOpen(), title: await v.title() });
  // Towards the middle of the plinth, 0.54 m wide: what is met is its front.
  await v.tap(await v.pixel(over([3.2, 0.46, 0.5])));
  const pin = (await v.comments()).kept[0];
  const off = pin ? Math.hypot(pin.anchorMm[0] / 1000 - side * 3.2, pin.anchorMm[2] / 1000 - 0.5) : null;
  check(n("a press on the plinth is a pin on it"), pin?.marks.length === 1 && pin.marks[0].mode === "surface" && pin.marks[0].pointsMm.length === 1 && off < 0.5 && pin.anchorMm[1] > 100, { marks: pin?.marks, off });
  const [a, b] = device === "phone" ? [[1.9, 0, 1], [2.8, 0, 2]] : [[-0.4, 0, 0.5], [1.4, 0, 0.3]];
  for (const at of [a, b]) at[0] *= side;
  await v.drag(await v.pixel(a), await v.pixel(b));
  const line = (await v.comments()).kept[0]?.marks[1];
  check(n("a press held and moved is a line along the floor"), line?.mode === "surface" && line.pointsMm.length > 6 && line.pointsMm.every((p) => Math.abs(p[1]) < 30) && (await v.comments()).kept[0].marks.length === 2, line);
  const drew = await v.shot(`${device}-drawing`);
  const middle = await v.pixel([(a[0] + b[0]) / 2, 0, (a[2] + b[2]) / 2]);
  check(n("the line is seen where it was drawn"), (await v.colourAt(drew, middle, AMBER, 14)) > 0.01, { middle, share: await v.colourAt(drew, middle, AMBER, 14) });
  check(n("neither press reached the world: they stand where they stood, and no menu came up"), same(await v.stands(), from) && !(await v.menuOpen()), { from, now: await v.stands() });
  await v.pressCard("Undo");
  check(n("Undo takes the line and leaves the pin"), !!(await v.until(async () => (await v.comments()).kept[0]?.marks.length === 1)), await v.comments());
  await v.pressCard("Aqua");
  check(n("another colour: the comment has it"), !!(await v.until(async () => (await v.comments()).kept[0]?.color === AQUA)), (await v.comments()).kept[0]?.color);

  // How the card stands on the screen, in both of its views.
  const stand = async (view) => {
    // The lines said look a few times a second at what they must keep clear of.
    await v.page.waitForTimeout(500);
    const got = await v.ev(() => {
      const section = document.querySelector("[data-nswp-comment]").shadowRoot.querySelector("section");
      const box = (e) => {
        const r = e.getBoundingClientRect();
        return { left: r.left, top: r.top, right: r.right, bottom: r.bottom, width: r.width, height: r.height };
      };
      const root = document.querySelector("nswp-hud").shadowRoot;
      const menus = [...root.querySelectorAll('button[aria-label="Menu"]')].map(box).filter((r) => r.width && r.height);
      const buttons = [...section.querySelectorAll("button")].map((b) => ({ says: b.getAttribute("aria-label") ?? b.textContent, ...box(b), cut: b.scrollWidth > b.clientWidth + 1 }));
      const said = [...root.querySelectorAll(".say")].map(box).filter((r) => r.width && r.height);
      return { card: box(section), menus, said, buttons, wide: document.scrollingElement.scrollWidth, high: innerHeight, across: innerWidth };
    });
    const c = got.card;
    const under = got.menus.filter((m) => m.left < c.right && m.right > c.left && m.top < c.bottom && m.bottom > c.top);
    check(n(`${view}: the card covers no more than half the screen, all of it on it`), c.height <= got.high / 2 && c.left >= 0 && c.right <= got.across && c.bottom <= got.high && c.top >= 0, c);
    check(n(`${view}: the menu's button is there, and the card isn't over it`), got.menus.length > 0 && !under.length, { menus: got.menus, card: c });
    const lies = got.said.filter((m) => m.left < c.right && m.right > c.left && m.top < c.bottom && m.bottom > c.top);
    check(n(`${view}: no line said for a moment lies over the card`), !lies.length, { lies, card: c });
    check(n(`${view}: nothing scrolls sideways`), got.wide <= got.across, { wide: got.wide, across: got.across });
    const low = got.buttons.filter((b) => b.height < 44 || b.cut || b.left < c.left || b.right > c.right);
    check(n(`${view}: every button is at least 44 px high, with its words whole`), got.buttons.length >= 4 && !low.length, low);
  };
  await stand("drawing");
  await v.pressCard("Done");
  check(n("Done: the card asks for the words"), (await v.title()) === "Your comment", await v.title());
  check(n("a pin alone can't be sent yet, and the card says why"), (await v.button("Send to an agent").isDisabled()) && /words/.test(await v.note()), await v.note());
  const box = v.card().locator("textarea");
  if (device === "phone") {
    const b = await box.boundingBox();
    await v.tap([b.x + b.width / 2, b.y + b.height / 2]);
  }
  check(n("the box is ready to write in"), !!(await v.until(() => box.evaluate((e) => e.getRootNode().activeElement === e), 3000)), null);
  await v.page.keyboard.type(words, { delay: 35 });
  // A key held, as one that walks is.
  await v.page.keyboard.down("w");
  await v.page.waitForTimeout(500);
  await v.page.keyboard.up("w");
  await v.page.keyboard.press("Backspace");
  const wrote = await box.inputValue();
  check(n("the words are in the box, and no key of them walked, turned or opened anything"), wrote.startsWith(words) && same(await v.stands(), from) && !(await v.menuOpen()), { wrote, from, now: await v.stands(), open: await v.menuOpen() });
  await stand("the words");
  await v.pressCard("Send to an agent");
  check(n("Send with nobody signed in: the sender's own sentence"), !!(await v.until(async () => (await v.note()) === SIGN_IN_FIRST)), await v.note());
  await v.page.waitForTimeout(2500);
  const after = await v.comments();
  check(n("the sentence stands, and the comment stays with its words"), (await v.note()) === SIGN_IN_FIRST && after.kept.length === 1 && after.kept[0].text === wrote, { note: await v.note(), kept: after.kept });
  check(n("Send is there to be pressed again"), await v.button("Send to an agent").isEnabled(), null);
  if (device !== "phone") {
    const h = await v.card().locator("h2").boundingBox();
    await v.page.mouse.move(h.x + 2, h.y + h.height / 2);
    await v.page.mouse.down();
    await v.page.mouse.move(h.x + h.width - 2, h.y + h.height / 2 + 4, { steps: 6 });
    await v.page.mouse.up();
    const marked = await box.evaluate((e) => String((e.getRootNode().getSelection?.() ?? getSelection()) || ""));
    check(n("a drag over the card's heading marks none of its words"), !marked, marked);
    await box.selectText();
    const own = await box.evaluate((e) => e.value.slice(e.selectionStart, e.selectionEnd));
    check(n("and the words in the box can still be marked"), own === wrote, own);
  }
  // Its tallest: the words, and a line of its own.
  await stand("the words refused");
  await v.shot(`${device}-card`);
  if (device === "phone") {
    await v.page.setViewportSize({ width: 375, height: 667 });
    await stand("the words on a small phone");
    await v.shot("phone-small");
  }
  return { wrote, from, face };
}

/** Into the made-up headset, and its hands. */
async function inHeadset(v) {
  const { page, ev, until } = v;
  // Into the headset by a real press.
  await ev(() => window.__nswpTest.hud.setOpen(true, "look"));
  const enter = v.hud().getByRole("button", { name: /Enter VR/ }).first();
  await until(() => enter.isVisible());
  const vr = await enter.boundingBox();
  await page.mouse.click(vr.x + vr.width / 2, vr.y + vr.height / 2);
  check(`${v.name}: a real press starts a session`, !!(await until(() => ev(() => window.__nswpTest.state.xr === "presenting"), 30000)), null);
  await page.waitForTimeout(800);
  // What of the triggers is left for the world: counted by a listener that comes after all of the kit's.
  await ev(() => {
    window.__heard = 0;
    for (const by of ["selectstart", "select"]) window.__session.addEventListener(by, () => window.__heard++);
  });
  const heard = () => ev(() => window.__heard);
  const menu = () => ev(() => window.__nswpTest.console.describe());

  /** A controller at a place from the eyes (right, up, ahead), pointed at a place in the room. */
  const aim = (target, from = [0.15, -0.25, 0], side = "right") =>
    page.evaluate(
      ({ target, from, side }) => {
        const cam = window.__eyes.camera();
        const rig = cam.parent;
        rig.updateMatrixWorld(true);
        const eyes = cam.getWorldPosition(cam.position.clone());
        const a = rig.worldToLocal(eyes.clone().set(eyes.x + from[0], eyes.y + from[1], eyes.z - from[2]));
        const d = rig.worldToLocal(eyes.clone().set(...target)).sub(a).normalize();
        const w = 1 - d.z;
        const n = Math.hypot(d.y, -d.x, 0, w) || 1;
        const c = window.__xr.controllers[side];
        c.position.set(a.x, a.y, a.z);
        c.quaternion.set(d.y / n, -d.x / n, 0, w / n);
      },
      { target, from, side },
    );
  const pull = async () => {
    await headsetFrames(page);
    await page.evaluate(() => window.__xr.controllers.right.updateButtonValue("trigger", 1));
    await headsetFrames(page);
  };
  const press = async (target) => {
    await aim(target);
    await pull();
    await releaseRead(page);
    await page.waitForTimeout(200);
  };
  /** The trigger held along these places, a few steps between each two. */
  const draw = async (places, from) => {
    await aim(places[0], from);
    await pull();
    for (let k = 1; k < places.length; k++)
      for (let i = 1; i <= 8; i++) {
        await aim(places[k].map((n, j) => places[k - 1][j] + ((n - places[k - 1][j]) * i) / 8), from);
        await headsetFrames(page, 2);
      }
    await releaseRead(page);
    await page.waitForTimeout(200);
  };
  const find = (words, board) => ev(([w, b]) => window.__eyes.find(w, b), [words, board]);
  const pressWords = async (words, board) => {
    const at = await until(() => find(words, board), 5000);
    if (!at) throw new Error(`${v.name}: "${words}" isn't on ${board}: ${JSON.stringify(await ev((b) => window.__eyes.words(b), board))}`);
    await press(at.at);
  };
  const BOARD = "nswp-comment-board";
  const look = (down) => ev((d) => window.__xr.quaternion.set(-Math.sin((d * Math.PI) / 360), 0, 0, Math.cos((d * Math.PI) / 360)), down);
  /** Both hands down at the sides, the palm no longer up: the arch goes. */
  const handsDown = async () => {
    await ev(() => {
      for (const [side, x] of [["left", -0.25], ["right", 0.25]]) {
        const c = window.__xr.controllers[side];
        c.position.set(x, 0.9, -0.2);
        c.quaternion.set(0, 0, 0, 1);
      }
    });
    await page.waitForTimeout(700);
  };
  const boardUp = () => ev((b) => { const g = window.__eyes.scene().getObjectByName(b); return !!g && window.__eyes.shown(g); }, BOARD);
  return { heard, menu, aim, pull, press, draw, find, pressWords, BOARD, look, handsDown, boardUp };
}

const parts = {
  async desk() {
    const v = await visit("desk");
    const { wrote, from, face } = await flatVisit(v, "desk", "Was 3 steps wide, made 2. See the edge, m and E.");
    await v.pressCard("Save for later");
    check("desk: Save for later: the card goes, and the comment is a pin", !!(await v.until(async () => !(await v.cardUp()) && (await v.comments()).drawn)), await v.comments());
    await v.page.mouse.move(20, 400);
    await v.page.waitForTimeout(300);
    const seen = async (what) => {
      const at = await v.pixel(await v.ev(() => window.__eyes.pin()));
      const share = await v.colourAt(await v.shot(what), at, AQUA, 5);
      check(`desk: ${what === "desk-pin" ? "the pin is seen in the world" : "after a reload the pin is seen again"}, in its colour`, share > 0.2, { at, share });
      return at;
    };
    const opens = async (at, when) => {
      await v.tap(at);
      check(`desk: ${when}: a press on the pin opens it, with its words, and nobody walks`, (await v.title()) === "Your comment" && (await v.card().locator("textarea").inputValue()) === wrote && same(await v.stands(), from), { title: await v.title(), now: await v.stands(), from });
    };
    await opens(await seen("desk-pin"), "saved");
    await v.pressCard("Save for later");
    // A visitor comes back turned as they were, and the kit hangs its welcome, and stands its main door, by that.
    await v.ev(() => window.__nswpTest.face(0, 0));
    await v.page.waitForTimeout(1500);
    await v.page.reload({ timeout: 60000 });
    await v.ready();
    await face();
    await v.page.waitForTimeout(400);
    from.splice(0, from.length, ...(await v.stands()));
    // The pins come with the tool's file, as soon as the world draws.
    await v.until(async () => (await v.comments()).drawn, 20000);
    await opens(await seen("desk-reloaded"), "after a reload");
    await v.pressCard("Throw away");
    check("desk: Throw away: no pin and nothing kept", !!(await v.until(async () => { const c = await v.comments(); return !c.kept.length && !c.drawn; })), await v.comments());

    // The intense way: the world holds the mouse, and gives it up for the pen.
    await v.ev(() => localStorage.setItem("nswp:fps", "1"));
    await v.page.reload({ timeout: 60000 });
    await v.ready();
    const holds = () => v.ev(() => document.pointerLockElement !== null);
    await v.page.mouse.click(400, 300);
    check("desk, intense: (a press on the view takes the mouse, as ever)", !!(await v.until(holds)), await v.ev(() => window.__nswpTest.fps.enabled));
    await v.page.keyboard.press("Backquote");
    await v.until(async () => (await v.menuOpen()) && !(await holds()));
    await v.travelTab();
    await v.pickRow();
    await v.page.waitForTimeout(900);
    const turned = await v.stands();
    await v.page.mouse.move(300, 300);
    await v.page.mouse.move(700, 330, { steps: 8 });
    check("desk, intense: with the pen out the mouse is free, and moving it turns nobody", !(await holds()) && (await v.cardUp()) && same(await v.stands(), turned), { holds: await holds(), turned, now: await v.stands() });
    await v.tap([700, 330]);
    check("desk, intense: a press is a pin, and the mouse stays free", (await v.comments()).kept.length === 1 && !(await holds()), await v.comments());
    await v.pressCard("Throw away");
    await v.page.waitForTimeout(700); // the second half of a double press ends nothing
    await v.page.mouse.click(400, 300);
    check("desk, intense: thrown away, the next press on the view takes the mouse again", !!(await v.until(holds)), null);
    v.clean();
    await v.ctx.close();
  },

  async phone() {
    const v = await visit("phone", { phone: true });
    await flatVisit(v, "phone", "Wade east, 3 steps.");
    v.clean();
    await v.ctx.close();
  },

  async strict() {
    const v = await visit("strict", { strict: true });
    await v.until(() => v.hud().getByRole("button", { name: "Menu", exact: true }).first().isVisible(), 15000);
    await v.ev(() => window.__nswpTest.face(0, -20));
    await v.openMenu();
    await v.pickRow();
    await v.until(v.cardUp);
    await v.page.waitForTimeout(300);
    const stands = () => v.ev(() => {
      const host = document.querySelector("[data-nswp-comment]"), r = host.shadowRoot.querySelector("section").getBoundingClientRect();
      return { position: getComputedStyle(host).position, front: document.elementFromPoint(r.x + r.width / 2, r.y + 12) === host, bottom: r.bottom, high: innerHeight };
    });
    const at = await stands();
    check("strict: where a page may add no style of its own, the card still stands in front of the world, in view", at.position === "fixed" && at.front && at.bottom <= at.high, at);
    await v.drag(await v.pixel([-0.6, 0, 0.5]), await v.pixel([0.7, 0, 0.5]));
    const b = await v.button("Done").boundingBox();
    await v.page.mouse.dblclick(b.x + b.width / 2, b.y + b.height / 2);
    await v.page.waitForTimeout(300);
    check("strict: a double click on Done asks for the words, and throws nothing away", (await v.title()) === "Your comment" && (await v.comments()).kept.length === 1, { title: await v.title(), kept: (await v.comments()).kept.length });
    await v.shot("strict-words");
    await v.page.waitForTimeout(600);
    await v.pressCard("Throw away");
    check("strict: a press on Throw away a moment later does", !!(await v.until(async () => !(await v.cardUp()) && !(await v.comments()).kept.length)), await v.comments());
    await v.ctx.close();
  },

  async frame() {
    const v = await visit("frame", { framed: true });
    await v.until(() => v.hud().getByRole("button", { name: "Menu", exact: true }).first().isVisible(), 15000);
    await v.ev(() => window.__nswpTest.face(0, -20));
    await v.openMenu();
    await v.pickRow();
    await v.until(v.cardUp);
    await v.drag(await v.pixel([-0.6, 0, 0.5]), await v.pixel([0.7, 0, 0.5]));
    await v.pressCard("Done");
    await v.page.keyboard.type("A step here.", { delay: 30 });
    const kept = await v.until(async () => (await v.comments()).kept.find((c) => c.text === "A step here."));
    await v.pressCard("Send to an agent");
    check("frame: the page above is given the comment, whole, by its strict reader", !!(await v.until(async () => {
      const [first] = await v.page.evaluate(() => window.comments);
      const read = first && core.readCommentWord(first, WORLD);
      return read && kept && read.text === "A step here." && read.id === kept.id && read.site === WORLD && read.marks[0].pointsMm.length > 4;
    })), { given: await v.page.evaluate(() => window.comments), kept });
    check(`frame: the world says "${KEPT}"`, !!(await v.until(() => v.hud().getByText(KEPT).first().isVisible(), 4000)), null);
    await v.shot("frame-said");
    check("frame: the card and the pin are gone, and nothing is kept", !!(await v.until(async () => { const c = await v.comments(); return !(await v.cardUp()) && !c.kept.length && !c.drawn; })), await v.comments());
    check("frame: it was given once", (await v.page.evaluate(() => window.comments.length)) === 1, null);
    v.clean();
    await v.ctx.close();
  },

  async full() {
    const v = await visit("full", { framed: true });
    await v.until(() => v.hud().getByRole("button", { name: "Menu", exact: true }).first().isVisible(), 15000);
    await v.ev(() => window.__nswpTest.face(0, -20));
    await v.openMenu();
    // To the last letter, as a site that kept too much leaves it.
    await v.ev(() => {
      for (let n = 2 ** 20; n >= 1; n = Math.floor(n / 2))
        try {
          for (let i = 0; i < 40; i++) localStorage.setItem(`full:${n}:${i}`, "x".repeat(n));
        } catch {
          /* no room for one of this size: the next is half of it */
        }
    });
    await v.pickRow();
    await v.until(v.cardUp);
    check("a full store: the card says so before anything is drawn or written", /store is full/.test(await v.note()), await v.note());
    await v.drag(await v.pixel([-0.6, 0, 0.5]), await v.pixel([0.7, 0, 0.5]));
    await v.pressCard("Done");
    await v.page.keyboard.type("A step here.", { delay: 30 });
    await v.page.waitForTimeout(700);
    await v.pressCard("Save for later");
    await v.page.waitForTimeout(300);
    const words = () => v.card().locator("textarea").inputValue();
    check("a full store: Save for later leaves the words on the sheet and says why", (await v.cardUp()) && (await words()) === "A step here." && /^Not saved: this browser's store is full/.test(await v.note()), { up: await v.cardUp(), note: await v.note(), kept: (await v.comments()).kept });
    await v.shot("full");
    await v.pressCard("Send to an agent");
    check("a full store: Send takes it across without saving", !!(await v.until(async () => {
      const [first] = await v.page.evaluate(() => window.comments);
      return first && core.readCommentWord(first, WORLD)?.text === "A step here.";
    })), await v.page.evaluate(() => window.comments));
    check("a full store: sent, the card is gone and the world says so", !!(await v.until(async () => !(await v.cardUp()) && (await v.hud().getByText(KEPT).first().isVisible()), 4000)), await v.note());
    v.clean();
    await v.ctx.close();
  },

  async headset() {
    const v = await visit("headset", { headset: true });
    const { page, ev, until } = v;
    const { heard, menu, aim, pull, press, draw, find, pressWords, BOARD, look, handsDown, boardUp } = await inHeadset(v);

    // ---- Out by the menu on the arm, as a visitor takes it.
    const open = await openArmMenu(page);
    check("headset: the menu opens on the forearm", open.open === true, open);
    const inMenu = (label) => ev((l) => window.__nswpTest.console.sheet.whereIs(l), label);
    const travel = await until(() => inMenu("Travel"), 4000);
    if (travel) await press(travel);
    let row = await until(() => inMenu(ROW), 1500);
    // Further down the list: the stick, with the ray on the menu, as anyone scrolls it.
    for (let i = 0; i < 10 && !row && travel; i++) {
      await ev(() => window.__xr.controllers.right.updateAxes("thumbstick", 0, 1));
      await page.waitForTimeout(250);
      await ev(() => window.__xr.controllers.right.updateAxes("thumbstick", 0, 0));
      await page.waitForTimeout(250);
      row = await inMenu(ROW);
    }
    check("headset: the row is in Travel", !!row, await menu());
    await v.shot("headset-menu");
    if (row) await press(row);
    check("headset: pressed, the menu goes and the board is up", !!(await until(async () => !(await menu()).open && (await boardUp()))), await menu());
    await handsDown();
    await look(30);
    await page.waitForTimeout(300);
    await v.shot("headset-drawing");
    const from = await v.stands();
    await ev(() => (window.__heard = 0));

    // ---- On the floor, and in the air.
    await draw([[-0.5, 0, 2.6], [0.5, 0, 2.6]]);
    const first = (await v.comments()).kept[0];
    check("headset: the trigger held draws along the floor", first?.marks[0].mode === "surface" && first.marks[0].pointsMm.length > 4 && first.marks[0].pointsMm.every((p) => Math.abs(p[1]) < 30), first?.marks);
    await pressWords("Pen: on things", BOARD);
    check("headset: the board changes the pen to the air", !!(await until(() => find("Pen: in the air", BOARD), 3000)), await ev((b) => window.__eyes.words(b), BOARD));
    // The hand itself moved: along with it, whatever is beyond.
    await aim([0, 1.5, 0], [-0.1, -0.05, 0.35]);
    await pull();
    for (let i = 1; i <= 10; i++) {
      await aim([0, 1.5, 0], [-0.1 + i * 0.02, -0.05 + Math.sin(i / 2) * 0.03, 0.35]);
      await headsetFrames(page, 2);
    }
    await releaseRead(page);
    const second = (await v.comments()).kept[0]?.marks[1];
    const nearHand = second?.pointsMm.every((p) => Math.abs(p[2] / 1000 - (5 - 0.35)) < 0.2 && p[1] > 1200);
    check("headset: in the air it draws from the hand's own tip", second?.mode === "tip" && second.pointsMm.length > 4 && nearHand, second);
    check("headset: the world heard none of it, and nobody was moved", (await heard()) === 0 && same(await v.stands(), from), { heard: await heard(), from, now: await v.stands() });
    await v.shot("headset-drawn");

    // ---- The menu, from its arch, with the pen out.
    const again = await openArmMenu(page);
    check("headset: the arch opens the menu with the pen out", again.open === true, again);
    check("headset: with the menu up the board steps aside", again.open === true && !(await boardUp()), null);
    const before = await heard();
    if (again.open) {
      const tab = await until(() => inMenu("Travel"), 3000);
      if (tab) await press(tab);
      check("headset: the menu gives the world its presses back", (await heard()) > before, { before, now: await heard() });
      const close = (await inMenu("Close")) ?? (await inMenu("Menu"));
      if (close) await press(close);
    }
    check("headset: the menu put away, the pen goes on with what it drew", !!(await until(async () => !(await menu()).open && (await boardUp()))) && (await v.comments()).kept[0]?.marks.length === 2, { menu: await menu(), board: await boardUp() });
    await handsDown();
    await look(30);

    // ---- The words.
    await pressWords("Done", BOARD);
    check("headset: Done brings the keyboard, and the board steps aside", !!(await until(() => find("What should the agent know?", "keyboard"), 4000)) && !(await boardUp()), await ev(() => window.__eyes.words("keyboard")));
    // What was drawn in the air is nearer than the keyboard, and its end stands before it.
    const end = (await v.comments()).kept[0].marks[1].pointsMm.at(-1).map((n) => n / 1000);
    const share = await v.colourAt(await v.shot("headset-keyboard"), await v.pixel(end), AMBER, 6);
    check("headset: no line of theirs lies over the keyboard", share < 0.05, { share });
    await ev(() => (window.__heard = 0));
    for (const key of ["h", "i", "done"]) await pressWords(key, "keyboard");
    check("headset: two letters and Done: the words are on the board", !!(await until(() => find("Hi", BOARD), 4000)) && (await until(async () => (await v.comments()).kept[0]?.text === "Hi", 2000)), { words: await ev((b) => window.__eyes.words(b), BOARD), kept: (await v.comments()).kept[0]?.text });
    await handsDown();
    await page.waitForTimeout(400);
    const stand = await ev((name) => {
      const group = window.__eyes.scene().getObjectByName(name);
      const cam = window.__eyes.camera();
      const eyes = cam.getWorldPosition(cam.position.clone());
      const at = group.getWorldPosition(eyes.clone());
      const to = eyes.clone().sub(at);
      const far = to.length();
      const face = group.getWorldDirection(eyes.clone());
      const corners = [[-0.5, 0.5], [0.5, 0.5], [0.5, -0.5], [-0.5, -0.5]].map(([x, y]) => window.__eyes.pixel(group.children[0].localToWorld(eyes.clone().set(x, y, 0)).toArray()));
      let most = -Infinity;
      let hands = 0;
      cam.parent.traverse((o) => {
        if (!o.isMesh || !window.__eyes.shown(o) || o.renderOrder < 40) return;
        hands++;
        most = Math.max(most, o.renderOrder);
      });
      return { far, turned: (Math.acos(Math.min(1, face.dot(to.normalize()))) * 180) / Math.PI, corners, order: group.children[0].renderOrder, hands, most, wide: innerWidth, high: innerHeight };
    }, BOARD);
    const whole = stand.corners.every((c) => c && c[0] >= 0 && c[0] <= stand.wide && c[1] >= 0 && c[1] <= stand.high);
    check("headset: the board stands before them, turned to the eyes, and whole in view with the head a little down", stand.far > 0.45 && stand.far < 0.95 && stand.turned < 35 && whole, stand);
    const letters = await find("Send to an agent", BOARD);
    check("headset: its letters are large enough to read (1 degree or more)", letters?.degrees >= 1, letters);
    check("headset: the hands are drawn after the board", stand.hands > 0 && stand.most > stand.order, stand);
    // One hand over the board, the other pointing at Send: what is pointed at is lit, and the hand is before the board.
    await aim(letters.at, [0.12, -0.12, 0.3]);
    await aim([letters.at[0] - 0.12, letters.at[1], letters.at[2]], [-0.1, -0.2, 0.42], "left");
    await page.waitForTimeout(500);
    await v.shot("headset-board");
    await handsDown();
    await pressWords("Send to an agent", BOARD);
    check("headset: Send with nobody signed in: the sender's own sentence on the board, and the comment stays", !!(await until(() => find(SIGN_IN_FIRST, BOARD), 6000)) && (await v.comments()).kept.length === 1, await ev((b) => window.__eyes.words(b), BOARD));
    await pressWords("Save for later", BOARD);
    check("headset: Save for later: the board goes, and the pin stays", !!(await until(async () => !(await boardUp()) && (await v.comments()).drawn)), await v.comments());
    check("headset: the world heard none of these presses", (await heard()) === 0 && same(await v.stands(), from), { heard: await heard(), now: await v.stands() });
    await handsDown();
    await v.shot("headset-pin");
    // Put away, the trigger is the world's again: pointed at the floor, away from the pin.
    await press([-1.2, 0, 3.4]);
    check("headset: put away, the trigger is the world's again", (await heard()) > 0, await heard());
    v.clean();
    await v.ctx.close();
  },
  // ---- Straight to a session of theirs.
  async straight() {
    const v = await visit("straight", { line: COMPUTERS });
    const has = (label) => v.until(() => v.button(label).isVisible(), 5000);
    const says = async () => (await v.card().innerText()).replace(/\s+/g, " ");
    await v.until(() => v.hud().getByRole("button", { name: "Menu", exact: true }).first().isVisible(), 15000);
    await v.ev(() => window.__nswpTest.face(0, -20));
    check("straight: nothing is asked of the sign-in address before the tool is out", !(await v.signer(() => window.line.asked.length)), await v.signer(() => window.line.asked));
    const comment = async (words) => {
      await v.openMenu();
      await v.pickRow();
      await v.until(v.cardUp);
      await v.drag(await v.pixel([-0.6, 0, 0.5]), await v.pixel([0.7, 0, 0.5]));
      await v.pressCard("Done");
      await v.page.keyboard.type(words, { delay: 30 });
      await v.page.waitForTimeout(600);
    };
    await comment("A step here.");
    check("straight: before their yes the card says that it is asked once, and no window has opened", /BitLogin asks you once/.test(await says()) && v.ctx.pages().length === 1 && !(await v.asks("agentsAllow")).length, { says: await says(), pages: v.ctx.pages().length });
    await v.shot("straight-ask");
    await v.page.waitForTimeout(500);
    await v.pressCard(/^Send to an agent/);
    const opened = await v.until(() => v.ctx.pages()[1], 5000);
    check("straight: the press asks, in a window of the sign-in address's own", !!opened && opened.url().startsWith(`${SIGN_IN}/connect/`) && (await v.asks("agentsAllow")).length === 1 && !(await v.asks("agentsSend")).length, { url: opened?.url(), asked: await v.signer(() => window.line.asked) });
    await v.signer(() => window.yes());
    await opened?.close().catch(() => undefined);
    await v.page.bringToFront();
    check("straight: with their yes the button names the session used last, and nothing went by itself", !!(await has(/^Send to: Harbour builder/)) && !(await v.asks("agentsSend")).length, await says());
    await v.shot("straight-ready");
    await v.page.waitForTimeout(500);
    await v.pressCard(/^Another agent/);
    const listed = await v.until(async () => ((await v.title()) === "Who gets it?" ? says() : null));
    check("straight: the others are there, each with its computer and what it does", !!listed && /Paint shop Desktop · idle/.test(listed) && /Night shift Laptop · last heard 3 hours ago/.test(listed), listed);
    await v.shot("straight-who");
    await v.page.waitForTimeout(500);
    await v.pressCard(/^Paint shop/);
    check("straight: the one chosen stands on the button", !!(await has(/^Send to: Paint shop/)), await says());
    const kept = (await v.comments()).kept[0];
    // The first press isn't answered: the comment stays, and pressing again sends the same one.
    await v.signer(() => (window.line.answers = false));
    await v.page.waitForTimeout(500);
    await v.pressCard(/^Send to: Paint shop/);
    check("straight: no answer isn't read as not sent", !!(await v.until(async () => /never arrives twice/.test(await v.note()), 30000)), await v.note());
    await v.signer(() => (window.line.answers = true));
    await v.page.waitForTimeout(500);
    await v.pressCard(/^Send to: Paint shop/);
    const sent = await v.until(async () => ((await v.asks("agentsSend")).length === 2 ? v.asks("agentsSend") : null));
    const read = sent && core.readSpatialComment(sent[1].comment);
    check("straight: the comment goes to that session, whole, and a second press sends the same one", !!read && sent.every((a) => a.to === COMPUTERS[0].sessions[1].id && a.comment.id === kept.id) && read.text === "A step here." && read.site === WORLD && read.marks[0].pointsMm.length > 4, sent);
    check("straight: the world says that it is on its way, and the card is gone", !!(await v.until(async () => !(await v.cardUp()) && (await v.hud().getByText("On its way to Paint shop.").first().isVisible()), 4000)), null);
    check("straight: its pin stays until the session has it", (await v.comments()).drawn && (await v.comments()).kept.length === 1, await v.comments());
    await v.signer(() => ((window.line.step = "given"), window.news()));
    check("straight: given, the world says so and the pin goes", !!(await v.until(async () => (await v.hud().getByText("Sent to Paint shop.").first().isVisible()) && !(await v.comments()).kept.length, 5000)), await v.comments());
    // A session that is gone: nothing went, and the comment is still theirs to send.
    await v.signer(() => (window.line.step = "gone"));
    await comment("And a rail.");
    await v.pressCard(/^Send to: /);
    check("straight: a session that is gone is said to be, and the card stays with the words", !!(await v.until(async () => (await v.note()) === "That session is gone. Choose another.", 5000)) && (await v.comments()).kept.length === 1, { note: await v.note() });
    v.clean();
    await v.ctx.close();
  },

  async straightVr() {
    const v = await visit("straightVr", { headset: true, line: COMPUTERS });
    const { page, until } = v;
    // Made on the page, and opened again by its pin in the headset.
    await until(() => v.hud().getByRole("button", { name: "Menu", exact: true }).first().isVisible(), 15000);
    await v.ev(() => window.__nswpTest.face(0, -20));
    await v.openMenu();
    await v.pickRow();
    await until(v.cardUp);
    await v.drag(await v.pixel([-0.6, 0, 0.5]), await v.pixel([0.7, 0, 0.5]));
    await v.pressCard("Done");
    await page.keyboard.type("Taller here.", { delay: 30 });
    await page.waitForTimeout(600);
    await v.pressCard("Save for later");
    await until(async () => !(await v.cardUp()));
    const { press, find, pressWords, BOARD, look, handsDown, boardUp } = await inHeadset(v);
    const board = () => v.ev((b) => window.__eyes.words(b), BOARD);
    await handsDown();
    await look(25);
    await press(await v.ev(() => window.__eyes.pin()));
    check("straightVr: the trigger on the pin opens its words", !!(await until(boardUp, 4000)) && !!(await until(() => find("Send to an agent", BOARD), 4000)), await board());
    await handsDown();
    await page.waitForTimeout(500);
    await pressWords("Send to an agent", BOARD);
    const told = await until(async () => { const all = (await board()).join(" "); return /on your phone/.test(all) && /Sites you allowed/.test(all) ? all : null; }, 6000);
    check("straightVr: the board names the phone", !!told, await board());
    check("straightVr: no question that needs a window was sent, no window opened, and they are still in VR", !(await v.asks("agentsAllow")).length && v.ctx.pages().length === 1 && (await v.ev(() => window.__nswpTest.state.xr === "presenting")), { asked: (await v.signer(() => window.line.asked)).map((a) => a.t), pages: v.ctx.pages().length });
    await handsDown();
    await page.waitForTimeout(300);
    await v.shot("straight-vr-phone");
    // Allowed on the phone: the next press finds it, and sends nothing yet, since they haven't read to whom.
    await v.signer(() => void (window.line.allowed = true));
    await pressWords("Send to an agent", BOARD);
    check("straightVr: allowed there, the next press names who gets it and sends nothing", !!(await until(() => find("Send to: Harbour builder", BOARD), 6000)) && !(await v.asks("agentsSend")).length, await board());
    await handsDown();
    await page.waitForTimeout(500);
    await v.shot("straight-vr-ready");
    await v.signer(() => void (window.line.step = "given"));
    await pressWords("Send to: Harbour builder", BOARD);
    const sent = await until(async () => { const all = await v.asks("agentsSend"); return all.length ? all : null; }, 5000);
    check("straightVr: the press on the name sends it there, once, and the pin goes", sent?.length === 1 && sent[0].to === COMPUTERS[0].sessions[0].id && sent[0].comment.text === "Taller here." && !!(await until(async () => !(await v.comments()).kept.length, 4000)), { sent, kept: (await v.comments()).kept.length });
    v.clean();
    await v.ctx.close();
  },

  async bare() {
    const v = await visit("bare", { line: [] });
    await v.signer(() => void (window.line.allowed = true));
    await v.until(() => v.hud().getByRole("button", { name: "Menu", exact: true }).first().isVisible(), 15000);
    await v.ev(() => window.__nswpTest.face(0, -20));
    await v.openMenu();
    await v.pickRow();
    await v.until(v.cardUp);
    await v.drag(await v.pixel([-0.6, 0, 0.5]), await v.pixel([0.7, 0, 0.5]));
    await v.pressCard("Done");
    await v.page.keyboard.type("A step here.", { delay: 30 });
    await v.until(async () => (await v.asks("agents")).length > 0);
    await v.page.waitForTimeout(800);
    check("bare: no computer on the list, and nothing is said of one before a press", !(await v.card().innerText()).includes("No computers"), await v.card().innerText());
    await v.pressCard(/^Send to an agent/);
    check("bare: a press to send says so, and what to do", !!(await v.until(async () => (await v.note()) === NO_COMPUTER, 5000)), await v.note());
    await v.shot("straight-no-computer");
    check("bare: nothing went, and the comment is still there", !(await v.asks("agentsSend")).length && (await v.comments()).kept.length === 1, await v.comments());
    v.clean();
    await v.ctx.close();
  },

  async late() {
    const told = (v) => v.ev(() => { window.__said = []; window.__nswpTest.controls.onSay((t) => window.__said.push(String(t))); });
    const said = (v) => v.ev(() => window.__said);
    // Left alone.
    const alone = await visit("late, left alone");
    const [there, before] = [Date.now(), alone.fetched.length];
    check("late: the world is there before the tool's file is asked for", before === 0, alone.fetched);
    await alone.until(() => alone.fetched.length > 0, 30000);
    check("late: left alone, it is fetched by itself, once", alone.fetched.length === 1 && !alone.fetched[0].again, alone.fetched);
    console.log(`late: asked for ${(alone.fetched[0]?.at ?? 0) - there} ms after the world was there`);
    await alone.page.waitForTimeout(1000);
    await alone.openMenu();
    await alone.pickRow();
    check("late: by the first press it is there, and the card is up", !!(await alone.until(alone.cardUp, 3000)) && alone.fetched.length === 1, alone.fetched);
    alone.clean();
    await alone.ctx.close();
    // Broken off once: whoever asked first, the page or the press, the press after brings it.
    const v = await visit("late, broken off", { breaks: 1 });
    await told(v);
    await v.openMenu();
    if (!v.fetched.length) {
      await v.pickRow();
      check("late: pressed and it didn't come: the row says so", !!(await v.until(async () => (await said(v)).some((s) => /didn't load/.test(s)), 8000)), await said(v));
      check("late: and the menu is still there to press it again", await v.menuOpen(), await v.menuOpen());
    }
    if (!(await v.menuOpen())) await v.openMenu();
    await v.pickRow();
    check("late: the next press brings it, from a new address, and the card is up", !!(await v.until(v.cardUp, 8000)) && v.fetched.at(-1).again === "?again=2", { fetched: v.fetched, said: await said(v) });
    v.clean();
    await v.ctx.close();
  },
};

try {
  for (const [name, part] of Object.entries(parts)) {
    if (process.env.PART && process.env.PART !== name) continue;
    // One part that stops says so, and the others are still tried.
    await part().catch((e) => check(`${name}: ran to its end`, false, String(e?.stack ?? e).slice(0, 700)));
  }
} finally {
  await browser.close();
}
console.log(`\ncomment-tool: ${Object.keys(results).length - fail.length} of ${Object.keys(results).length} passed${elsewhere.size ? `; asked of elsewhere and refused: ${[...elsewhere].join(", ")}` : ""}`);
if (fail.length) console.log(`failed:\n- ${fail.join("\n- ")}`);
console.log(`pictures:\n${pictures.join("\n")}`);
process.exit(fail.length || !Object.keys(results).length ? 1 : 0);
