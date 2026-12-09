// A world of ours at its new name, shown by the portal at its new name (BitPortal's move to bitportal.network, part 1:
// docs/backlog/move-to-bitportal-network.md; the owner, 2026-12-05: "bitportal.network is the main one going forward").
// This checkout's Grove as built, served at https://grove.bitportal.network with its own built rules, in a frame of a
// page standing in for the portal:
//   - at https://bitportal.network, https://www.bitportal.network and the old https://portal.bitblocks.network, the
//     world comes up in the frame; at a page of any other site (https://elsewhere.test) the browser refuses to frame it;
//   - at a desk, a real mouse press on the world's view, at bitportal.network, is a press in the world's own page;
//   - on an upright phone, a real tap, the same;
//   - in the made-up headset (iwer), a real press of the world's own "Enter VR" key starts a session in the frame;
//   - the built world names the new portal's two addresses as clients it believes (`trustedClients`).
//
// Presses: nothing is run inside either page by this script (no evaluate, no locator, no routed socket), as
// trials/README.md asks of a trial about presses. Each page reads what to do from this script's init script and says
// what happened on its console, which is all this script reads; a press is a mouse or a finger at a place on the
// screen. The world's page says, before anything is pressed, whether the browser already counts it as pressed: it
// must not.
//
// Sealed: no name resolves (host-resolver-rules), every request is routed here, and anything asked for that isn't one
// of the pages here is refused and listed. No socket is answered: relays and the room fail to connect, as offline.
// What is real: the Grove as built, its rules, the kit in it, Chrome's frame rules and its presses. Stand-ins: the
// portal's page (a plain page with BitPortal's frame `allow`, never BitPortal's shell), and the headset (iwer).
//
//   npm run build && npm run trial -- trials/bitportal-network-frame.mjs
import { existsSync, readFileSync } from "node:fs";
import { extname, join, normalize } from "node:path";
import { ROOT as NSWP, siteRules, fulfill } from "./lib.mjs";
const pw = await import(`${NSWP}/node_modules/playwright-core/index.mjs`);

const WORLD = "https://grove.bitportal.network";
const PORTALS = ["https://bitportal.network", "https://www.bitportal.network", "https://portal.bitblocks.network"];
const STRANGER = "https://elsewhere.test";
/** What BitPortal's shell allows the page in its frame (trials/presses-from-above.mjs, read from its index.html). */
const ALLOW = "xr-spatial-tracking *; microphone *; autoplay *; gamepad *; clipboard-write *; fullscreen 'none'";
const DIST = join(NSWP, "sites", "grove", "dist");
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".json": "application/json", ".css": "text/css", ".png": "image/png", ".svg": "image/svg+xml", ".glb": "model/gltf-binary", ".ogg": "audio/ogg", ".webp": "image/webp", ".wav": "audio/wav", ".mp3": "audio/mpeg" };
if (!existsSync(join(DIST, "app.js"))) throw new Error("Build the sites first: npm run build");
const IWER = readFileSync(join(NSWP, "node_modules", "iwer", "build", "iwer.min.js"), "utf8");
setTimeout(() => {
  console.error("bitportal-network-frame: over eight minutes, stopped: something waited with no end");
  process.exit(2);
}, 8 * 60 * 1000).unref();

const results = {};
const fail = [];
const check = (name, ok, got) => {
  results[name] = ok ? "ok" : { failed: got ?? null };
  if (!ok) (fail.push(name), console.error(`bitportal-network-frame: failed: ${name}: ${JSON.stringify(got ?? null)}`));
};
const elsewhere = new Set();

// The built world: its rules let the new portal frame it, and its page names it.
const rules = siteRules(DIST)("/")["Content-Security-Policy"] ?? "";
const framers = (rules.match(/frame-ancestors ([^;]*)/)?.[1] ?? "").trim().split(/\s+/);
check("the Grove's built rules let the portal frame it at both its names, and nobody else", ["'self'", ...PORTALS].every((p) => framers.includes(p)) && framers.length === PORTALS.length + 1, framers);
const app = readFileSync(join(DIST, "app.js"), "utf8");
check("the built world names bitportal.network and www.bitportal.network as clients it believes", app.includes('"https://bitportal.network"') && app.includes('"https://www.bitportal.network"'), null);

/** What runs in each page before its own scripts: in the world's frame only, it says what happens on its console. */
const said = (headset) => `(function () {
  if (location.origin !== ${JSON.stringify(WORLD)}) return;
  ${headset ? `${IWER}\n;window.__xr = new IWER.XRDevice(IWER.metaQuest3, { stereoEnabled: false }); window.__xr.installRuntime({ forceInstall: true });` : ""}
  const say = (what, o) => console.log("trial: " + what + " " + JSON.stringify(o ?? {}));
  addEventListener("error", (e) => say("error", { message: String(e.message).slice(0, 200) }));
  // Said once the press is whole: a browser counts a touch as a press only as the finger is lifted.
  const pressed = (e) => say("pressed", { kind: e.type, active: navigator.userActivation ? navigator.userActivation.isActive : null });
  addEventListener("pointerup", pressed, true);
  let ready = false, key = false, xr = "";
  const look = setInterval(() => {
    const t = window.__nswpTest;
    if (!ready && t && t.state && t.state.ready === true && t.crossing && t.crossing() === "none") {
      ready = true;
      say("ready", { pressedBefore: navigator.userActivation ? navigator.userActivation.hasBeenActive : null });
    }
    if (ready && ${headset} && !key) {
      // The world's own "Enter VR" key on its bar, where it is on the screen (the frame fills the page above).
      const hud = document.querySelector("nswp-hud");
      const root = hud && hud.shadowRoot;
      const b = root && [...root.querySelectorAll("button")].find((x) => /Enter VR/.test(x.getAttribute("aria-label") || x.textContent || "") && x.getBoundingClientRect().width > 0);
      if (b) {
        key = true;
        const r = b.getBoundingClientRect();
        say("vr-key", { x: r.x + r.width / 2, y: r.y + r.height / 2 });
      }
    }
    const now = t && t.state ? String(t.state.xr || "") : "";
    if (now !== xr) (xr = now, say("xr", { state: now }));
  }, 200);
})();`;

const browser = await pw.chromium.launch({ channel: "chrome", headless: true, args: ["--host-resolver-rules=MAP * ~NOTFOUND", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
/** A page at `above` with the Grove in a frame filling it. Returns the page and a way to wait for a line it says. */
const visit = async (above, { phone = false, headset = false } = {}) => {
  const ctx = await browser.newContext({ ignoreHTTPSErrors: true, viewport: phone ? { width: 390, height: 844 } : { width: 1100, height: 700 }, ...(phone ? { isMobile: true, hasTouch: true } : {}) });
  await ctx.addInitScript(said(headset));
  await ctx.route("**/*", (route) => {
    const url = new URL(route.request().url());
    if (url.protocol === "data:" || url.protocol === "blob:") return route.continue();
    if (url.origin === above && url.pathname === "/")
      return fulfill(route, { status: 200, contentType: "text/html; charset=utf-8", body: `<!doctype html><meta charset="utf-8"><title>the portal, a stand-in</title><style>html,body{margin:0;height:100%}iframe{border:0;width:100%;height:100%;display:block}</style><iframe src="${WORLD}/" allow="${ALLOW}"></iframe>` });
    if (url.origin !== WORLD) return (elsewhere.add(url.origin), route.abort());
    const on = normalize(join(DIST, url.pathname.endsWith("/") ? `${url.pathname}index.html` : url.pathname));
    if (!on.startsWith(DIST) || !existsSync(on)) return fulfill(route, { status: 404, contentType: "text/plain", body: "not here" });
    return fulfill(route, { status: 200, contentType: TYPES[extname(on)] ?? "application/octet-stream", headers: siteRules(DIST)(url.pathname), body: readFileSync(on) });
  });
  const page = await ctx.newPage();
  const lines = [];
  const waiting = new Set();
  page.on("console", (m) => {
    const text = m.text();
    lines.push(text);
    for (const w of [...waiting]) w(text);
  });
  /** The first line saying `what` (its JSON), or null after `ms`. */
  const line = (what, ms) =>
    new Promise((ok) => {
      const seen = lines.find((l) => l.startsWith(`trial: ${what} `));
      if (seen) return ok(seen);
      const end = setTimeout(() => (waiting.delete(w), ok(null)), ms);
      const w = (l) => {
        if (l.startsWith(`trial: ${what} `)) (clearTimeout(end), waiting.delete(w), ok(l));
      };
      waiting.add(w);
    });
  const json = (l) => (l ? JSON.parse(l.slice(l.indexOf("{"))) : null);
  await page.goto(`${above}/`, { timeout: 120000 });
  return { ctx, page, line, json, lines };
};

try {
  // ---- Framed at each of the portal's names, at a desk; a real press on the world at bitportal.network.
  for (const above of PORTALS) {
    const v = await visit(above);
    const ready = v.json(await v.line("ready", 150000));
    check(`at ${above}, the world comes up in the frame, not pressed before anything is pressed`, !!ready && ready.pressedBefore === false, ready);
    if (above === PORTALS[0] && ready) {
      await v.page.mouse.click(550, 380);
      const pressed = v.json(await v.line("pressed", 10000));
      check("at a desk, a real mouse press on the world's view is a press in the world's own page", !!pressed && pressed.active === true, pressed);
    }
    const errors = v.lines.filter((l) => l.startsWith("trial: error "));
    check(`at ${above}, no page errors in the world`, errors.length === 0, errors);
    await v.ctx.close();
  }
  // ---- Any other site: the browser refuses to frame it.
  {
    const v = await visit(STRANGER);
    // Refused, the frame holds the browser's own error page: read from the frame's address, never from inside a page.
    const refused = await new Promise((ok) => {
      const at = () => v.page.frames().find((f) => f.url().startsWith("chrome-error:"))?.url() ?? null;
      if (at()) return ok(at());
      const end = setTimeout(() => (clearInterval(look), ok(null)), 60000);
      const look = setInterval(() => at() && (clearTimeout(end), clearInterval(look), ok(at())), 200);
    });
    const ready = await v.line("ready", 1);
    check(`at ${STRANGER}, the browser refuses to frame the world`, !!refused && !ready, { refused, ready });
    await v.ctx.close();
  }
  // ---- An upright phone at bitportal.network: a real tap.
  {
    const v = await visit(PORTALS[0], { phone: true });
    const ready = v.json(await v.line("ready", 150000));
    check("on a phone at bitportal.network, the world comes up in the frame, not pressed before anything is pressed", !!ready && ready.pressedBefore === false, ready);
    if (ready) {
      await v.page.touchscreen.tap(195, 470);
      const pressed = v.json(await v.line("pressed", 10000));
      check("on a phone, a real tap on the world's view is a press in the world's own page", !!pressed && pressed.active === true, pressed);
    }
    await v.ctx.close();
  }
  // ---- The made-up headset at bitportal.network: a real press of the world's own Enter VR key starts a session.
  {
    const v = await visit(PORTALS[0], { headset: true });
    const ready = v.json(await v.line("ready", 150000));
    check("in the made-up headset at bitportal.network, the world comes up in the frame, not pressed before anything is pressed", !!ready && ready.pressedBefore === false, ready);
    const key = v.json(await v.line("vr-key", 30000));
    if (key) await v.page.mouse.click(key.x, key.y);
    const presenting = await new Promise((ok) => {
      const at = () => v.lines.find((l) => l.startsWith("trial: xr ") && l.includes('"presenting"'));
      if (at()) return ok(at());
      const end = setTimeout(() => ok(null), 30000);
      v.page.on("console", () => at() && (clearTimeout(end), ok(at())));
    });
    check("in the made-up headset, a real press of the world's own Enter VR key starts a session in the frame", !!key && !!presenting, { key, presenting, xr: v.lines.filter((l) => l.startsWith("trial: xr ")) });
    await v.ctx.close();
  }
} finally {
  await browser.close();
}
// Asked for as every world asks for them, and refused here: its visitors' sign-in address (sites.json `signer`, the
// frame it signs in) and its room's ICE service.
const EXPECTED = new Set(["https://bitlogin.network", "https://bitblocks-ice.bitunlock.workers.dev"]);
check("nothing was asked for but the pages here, the world's sign-in address and its ICE service, and all refused", [...elsewhere].every((o) => EXPECTED.has(o)), [...elsewhere]);
console.log(JSON.stringify({ ...results, askedForElsewhere: [...elsewhere] }, null, 1));
if (fail.length) {
  console.error(`bitportal-network-frame: ${fail.length} failed: ${fail.join("; ")}`);
  process.exit(1);
}
console.log(`bitportal-network-frame: ${Object.keys(results).length} checks, every one as expected`);
