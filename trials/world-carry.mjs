// A world that moved hands its visitor's things to its new address (BitPortal's move to bitportal.network, part 2:
// docs/backlog/move-to-bitportal-network.md; core carry.ts; protocol/02-doors.md, "A world that moves").
//
// This checkout's Grove as built, served at both its old address (https://grove.bitblocks.network) and its new one
// (https://grove.bitportal.network), with its own built rules, and with what the build adds to a world that moved: the
// carry page and its script, under their own rules, and the script first in the world's page (core `CARRY_HTML`,
// `CARRY_CSP`, `carryScript`, `withCarryTag`, as scripts/build-sites.mjs writes them for a world with `moved`).
//
// A visitor has, at the old address: settings, a guest's save, a key of the world's own, a cache, and a picture they
// hung (the browser's database, `nswp-panels`).
//   - At a desk, and on a phone: opening the old address with a path, query and fragment lands on the new address
//     with the same path, query and fragment, through the carry's three loads; the new address then keeps the
//     settings, the save and the world's own key, and not the cache; the world comes up there, with no page errors,
//     and says once that the visitor's music and pictures stayed behind. Opening the old address again goes straight
//     on, in one load.
//   - In a frame: a page at bitportal.network showing the old address in a frame. The browser keeps the frame's store
//     apart from the old address's own, so the world comes up there, empty, and nothing is carried or marked.
//   - A client's chain: opening the new address's carry page as BitPortal's chain does carries the things and goes
//     back to the client, at the path it gave.
//
// What is set up at each address is set by a page this script serves there (not the world's), and read the same way:
// nothing is run in any page from here (no evaluate). The world's pages say on the console what they are and when
// the world is ready, from this script's init script, which is all this script reads of them.
//
// Sealed: no name resolves (host-resolver-rules), every request is routed here, and anything asked for that isn't one
// of the pages here is refused and listed. No socket is answered: relays and the room fail to connect, as offline.
// What is real: the Grove as built, its rules, the kit in it, the carry as core makes it, Chrome's storage and frame
// rules. Stand-ins: the client's page (plain, never BitPortal's shell).
//
//   npm run build && npm run trial -- trials/world-carry.mjs
import { existsSync, readFileSync } from "node:fs";
import { extname, join, normalize } from "node:path";
import { ROOT as NSWP, siteRules, fulfill } from "./lib.mjs";
const pw = await import(`${NSWP}/node_modules/playwright-core/index.mjs`);
const core = await import(`${NSWP}/packages/core/dist/index.js`);

const OLD = "https://grove.bitblocks.network";
const NEW = "https://grove.bitportal.network";
const PORTAL = "https://bitportal.network";
const DIST = join(NSWP, "sites", "grove", "dist");
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".json": "application/json", ".css": "text/css", ".png": "image/png", ".svg": "image/svg+xml", ".glb": "model/gltf-binary", ".ogg": "audio/ogg", ".webp": "image/webp", ".wav": "audio/wav", ".mp3": "audio/mpeg" };
if (!existsSync(join(DIST, "app.js"))) throw new Error("Build the sites first: npm run build");
if (typeof core.carryScript !== "function") throw new Error("Build the core first: npm run build -w @nswp/core");
setTimeout(() => {
  console.error("world-carry: over eight minutes, stopped: something waited with no end");
  process.exit(2);
}, 8 * 60 * 1000).unref();

const CARRY_JS = core.carryScript({ to: NEW, from: [OLD], chain: { grove: NEW }, home: [PORTAL] });
const PAGE = core.withCarryTag(readFileSync(join(DIST, "index.html"), "utf8"));
const STAYED = core.stayedWords(["files"]);
const results = {};
const fail = [];
const check = (name, ok, got) => {
  got = got === undefined ? null : JSON.parse(JSON.stringify(got));
  results[name] = ok ? "ok" : { failed: got ?? null };
  if (!ok) (fail.push(name), console.error(`world-carry: failed: ${name}: ${JSON.stringify(got ?? null)}`));
};
const elsewhere = new Set();

/** What the visitor has at the old address, set by a page of this script's own there. */
const SET_UP = `<!doctype html><meta charset="utf-8"><title>set up</title><script>
localStorage.setItem("nswp:sound", JSON.stringify({ music: 0.25, voices: 0.8 }));
localStorage.setItem("nswp:save:guest:trial", JSON.stringify({ level: 7 }));
localStorage.setItem("grove:trial-own", "the world's own");
localStorage.setItem("nswp:profiles", "{}");
const open = indexedDB.open("nswp-panels", 1);
open.onupgradeneeded = () => open.result.createObjectStore("files");
open.onsuccess = () => {
  const tx = open.result.transaction("files", "readwrite");
  tx.objectStore("files").put(new Blob(["a picture"], { type: "image/png" }), "trial-picture");
  tx.oncomplete = () => console.log("trial: set " + JSON.stringify({ origin: location.origin }));
};
</script>`;
/** What an address keeps, said by a page of this script's own there. */
const LOOK = `<!doctype html><meta charset="utf-8"><title>look</title><script>
const kept = {};
for (let i = 0; i < localStorage.length; i++) kept[localStorage.key(i)] = localStorage.getItem(localStorage.key(i));
console.log("trial: kept " + JSON.stringify({ origin: location.origin, kept }));
</script>`;

/** In every page: what it is, and in the world's own page, when it is ready and whether it said what stayed behind. */
const said = `(function () {
  const say = (what, o) => console.log("trial: " + what + " " + JSON.stringify(o ?? {}));
  let top = false;
  try { top = window.top === window.self; } catch (e) {}
  say("page", { origin: location.origin, path: location.pathname, top });
  if (location.pathname.startsWith("/carry") || location.pathname.startsWith("/__")) return;
  addEventListener("error", (e) => say("error", { message: String(e.message).slice(0, 200) }));
  const text = (root) => {
    let s = root.textContent || "";
    for (const el of root.querySelectorAll("*")) if (el.shadowRoot) s += " " + text(el.shadowRoot);
    return s;
  };
  let ready = false, told = false;
  const look = setInterval(() => {
    const t = window.__nswpTest;
    if (!ready && t && t.state && t.state.ready === true) (ready = true, say("ready", { origin: location.origin, top, href: location.href }));
    if (ready && !told && document.body && text(document.body).includes(${JSON.stringify(STAYED)})) (told = true, say("stayed", { origin: location.origin }));
  }, 200);
})();`;

const browser = await pw.chromium.launch({ channel: "chrome", headless: true, args: ["--host-resolver-rules=MAP * ~NOTFOUND", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
const serve = (route) => {
  const url = new URL(route.request().url());
  if (url.protocol === "data:" || url.protocol === "blob:") return route.continue();
  if (url.pathname === "/__set-up" && url.origin === OLD) return fulfill(route, { status: 200, contentType: "text/html; charset=utf-8", body: SET_UP });
  if (url.pathname === "/__look" && (url.origin === OLD || url.origin === NEW)) return fulfill(route, { status: 200, contentType: "text/html; charset=utf-8", body: LOOK });
  if (url.origin === PORTAL) {
    if (url.pathname === "/framing") return fulfill(route, { status: 200, contentType: "text/html; charset=utf-8", body: `<!doctype html><meta charset="utf-8"><title>the client, a stand-in</title><style>html,body{margin:0;height:100%}iframe{border:0;width:100%;height:100%;display:block}</style><iframe src="${OLD}/"></iframe>` });
    return fulfill(route, { status: 200, contentType: "text/html; charset=utf-8", body: `<!doctype html><meta charset="utf-8"><title>the client, a stand-in</title>` });
  }
  if (url.origin !== OLD && url.origin !== NEW) return (elsewhere.add(url.origin), route.abort());
  const rules = siteRules(DIST);
  if (url.pathname === "/carry/" || url.pathname === "/carry/index.html")
    return fulfill(route, { status: 200, contentType: TYPES[".html"], headers: { "X-Content-Type-Options": "nosniff", "Referrer-Policy": "no-referrer", "Content-Security-Policy": core.CARRY_CSP }, body: core.CARRY_HTML });
  if (url.pathname === "/carry/carry.js")
    return fulfill(route, { status: 200, contentType: TYPES[".js"], headers: { "X-Content-Type-Options": "nosniff", "Referrer-Policy": "no-referrer", "Content-Security-Policy": core.CARRY_CSP }, body: CARRY_JS });
  if (url.pathname === "/" || url.pathname === "/index.html") return fulfill(route, { status: 200, contentType: TYPES[".html"], headers: rules("/"), body: PAGE });
  const on = normalize(join(DIST, url.pathname.endsWith("/") ? `${url.pathname}index.html` : url.pathname));
  if (!on.startsWith(DIST) || !existsSync(on)) return fulfill(route, { status: 404, contentType: "text/plain", body: "not here" });
  return fulfill(route, { status: 200, contentType: TYPES[extname(on)] ?? "application/octet-stream", headers: rules(url.pathname), body: readFileSync(on) });
};

/** A visitor's browser: its pages, what they say, and the addresses its top page went to. */
const visitor = async ({ phone = false } = {}) => {
  const ctx = await browser.newContext({ ignoreHTTPSErrors: true, viewport: phone ? { width: 390, height: 844 } : { width: 1100, height: 700 }, ...(phone ? { isMobile: true, hasTouch: true } : {}) });
  await ctx.addInitScript(said);
  await ctx.route("**/*", serve);
  const page = await ctx.newPage();
  const lines = [];
  const went = [];
  const waiting = new Set();
  page.on("console", (m) => {
    const text = m.text();
    lines.push(text);
    for (const w of [...waiting]) w(text);
  });
  // Each page the top loads, as it is asked for: not the carry's taking its address off the bar, which loads nothing.
  page.on("request", (r) => r.isNavigationRequest() && r.frame() === page.mainFrame() && went.push(r.url()));
  // Every address the top page has been at, its fragment included.
  const at = [];
  page.on("framenavigated", (f) => f === page.mainFrame() && at.push(f.url()));
  /** The first line saying `what` (its JSON) after line `from`, or null after `ms`. */
  const line = (what, ms, from = 0) =>
    new Promise((ok) => {
      const seen = lines.slice(from).find((l) => l.startsWith(`trial: ${what} `));
      if (seen) return ok(seen);
      const end = setTimeout(() => (waiting.delete(w), ok(null)), ms);
      const w = (l) => {
        if (l.startsWith(`trial: ${what} `)) (clearTimeout(end), waiting.delete(w), ok(l));
      };
      waiting.add(w);
    });
  const json = (l) => (l ? JSON.parse(l.slice(l.indexOf("{"))) : null);
  /** What `origin` keeps at the top, read by this script's own page there. */
  const kept = async (origin) => {
    const from = lines.length;
    await page.goto(`${origin}/__look`, { timeout: 60000 });
    return json(await line("kept", 10000, from))?.kept ?? null;
  };
  const setUp = async () => {
    const from = lines.length;
    await page.goto(`${OLD}/__set-up`, { timeout: 60000 });
    return !!(await line("set", 10000, from));
  };
  return { ctx, page, lines, went, at, line, json, kept, setUp };
};
const path = (u) => {
  const x = new URL(u);
  return x.origin + x.pathname;
};

try {
  for (const phone of [false, true]) {
    const where = phone ? "on a phone" : "at a desk";
    const v = await visitor({ phone });
    check(`${where}, the visitor's things are set up at the old address`, await v.setUp(), null);
    v.went.length = 0;
    const from = v.lines.length;
    await v.page.goto(`${OLD}/?trial=carry#here`, { timeout: 120000 });
    const ready = v.json(await v.line("ready", 150000, from));
    check(`${where}, opening the old address lands on the new one, with its query and fragment, and the world comes up there`, !!ready && ready.top && ready.origin === NEW && new URL(ready.href).search === "?trial=carry" && v.at.includes(`${NEW}/?trial=carry#here`), { ready, at: v.at });
    check(`${where}, through the carry's three loads, each replacing the one before`, JSON.stringify(v.went.map(path)) === JSON.stringify([`${OLD}/`, `${NEW}/carry/`, `${OLD}/carry/`, `${NEW}/carry/`, `${NEW}/`]), v.went);
    const stayed = await v.line("stayed", 20000, from);
    check(`${where}, the world says once that the visitor's music and pictures stayed behind`, !!stayed, null);
    const errors = v.lines.slice(from).filter((l) => l.startsWith("trial: error "));
    check(`${where}, no page errors in the world`, errors.length === 0, errors);
    const now = await v.kept(NEW);
    check(
      `${where}, the new address keeps the visitor's settings, their save and the world's own key, and not the cache`,
      !!now && now["nswp:sound"] === JSON.stringify({ music: 0.25, voices: 0.8 }) && now["nswp:save:guest:trial"] === JSON.stringify({ level: 7 }) && now["grove:trial-own"] === "the world's own" && now["nswp:profiles"] === undefined,
      now,
    );
    const carried = now?.[core.CARRIED_KEY] ? JSON.parse(now[core.CARRIED_KEY]) : null;
    check(`${where}, the new address names what stayed behind, and has said it`, !!carried && carried.from === OLD && JSON.stringify(carried.left) === '["files"]' && carried.told === true, carried);
    const was = await v.kept(OLD);
    check(`${where}, the old address keeps its own things, marked handed over`, !!was && was["nswp:sound"] !== undefined && was[core.CARRIED_TO_KEY] === NEW, was);
    v.went.length = 0;
    const before = v.lines.length;
    await v.page.goto(`${OLD}/?again=1`, { timeout: 120000 });
    const again = v.json(await v.line("ready", 150000, before));
    check(`${where}, opening the old address again goes straight on, in one load`, !!again && JSON.stringify(v.went.map(path)) === JSON.stringify([`${OLD}/`, `${NEW}/`]), v.went);
    await v.ctx.close();
  }
  {
    const v = await visitor();
    check("in a frame: the visitor's things are set up at the old address", await v.setUp(), null);
    const from = v.lines.length;
    await v.page.goto(`${PORTAL}/framing`, { timeout: 120000 });
    const ready = v.json(await v.line("ready", 150000, from));
    const carryPages = v.lines.slice(from).filter((l) => l.startsWith("trial: page ") && l.includes('"/carry/"'));
    check("in a frame at bitportal.network, the old address stays where it is and the world comes up, with no carry", !!ready && ready.origin === OLD && ready.top === false && carryPages.length === 0, { ready, carryPages });
    const was = await v.kept(OLD);
    check("in a frame, the old address at the top is not marked handed over", !!was && was["nswp:sound"] !== undefined && was[core.CARRIED_TO_KEY] === undefined, was);
    const now = await v.kept(NEW);
    check("in a frame, nothing reached the new address", !!now && now["nswp:sound"] === undefined, now);
    await v.ctx.close();
  }
  {
    const v = await visitor();
    check("a client's chain: the visitor's things are set up at the old address", await v.setUp(), null);
    v.went.length = 0;
    const from = v.lines.length;
    await v.page.goto(`${NEW}/carry/#start=1&back=${encodeURIComponent("/after?chain=done")}`, { timeout: 120000 });
    const back = await new Promise((ok) => {
      const at = () => v.went.find((u) => u.startsWith(`${PORTAL}/after`)) ?? null;
      if (at()) return ok(at());
      const end = setTimeout(() => (clearInterval(look), ok(null)), 60000);
      const look = setInterval(() => at() && (clearTimeout(end), clearInterval(look), ok(at())), 100);
    });
    check("a client's chain carries the world and goes back to the client, at the path it gave", back === `${PORTAL}/after?chain=done` && JSON.stringify(v.went.map(path)) === JSON.stringify([`${NEW}/carry/`, `${OLD}/carry/`, `${NEW}/carry/`, `${PORTAL}/after`]), { back, went: v.went, said: v.lines.slice(from).length });
    const now = await v.kept(NEW);
    check("after the chain, the new address keeps the visitor's settings", !!now && now["nswp:sound"] === JSON.stringify({ music: 0.25, voices: 0.8 }), now);
    await v.ctx.close();
  }
} finally {
  await browser.close();
}
// BitLogin at each address's own: bitlogin.network for the old one, and login.bitportal.network for the new one, under
// bitportal.network (the kit's one-site login since 2026-12-10, packages/sdk/src/signer-site.ts `signerForPage`).
const EXPECTED = new Set(["https://bitlogin.network", "https://login.bitportal.network", "https://bitblocks-ice.bitunlock.workers.dev"]);
check("nothing was asked for but the pages here, the world's sign-in address at each of its addresses and its ICE service, and all refused", [...elsewhere].every((o) => EXPECTED.has(o)), [...elsewhere]);
console.log(JSON.stringify({ ...results, askedForElsewhere: [...elsewhere] }, null, 1));
if (fail.length) {
  console.error(`world-carry: ${fail.length} failed: ${fail.join("; ")}`);
  process.exit(1);
}
console.log(`world-carry: ${Object.keys(results).length} checks, every one as expected`);
