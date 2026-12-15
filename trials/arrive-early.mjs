// Arriving in a headset at once, when the browser's word comes early (docs/backlog/arrive-immersive-at-once.md).
// A browser that carries a headset session from the page before says so with `sessiongranted`. It may say so before
// a world's modules have loaded, when no kit code is there to hear it (Worlds' perf-2040 probe of COMBATRIG,
// 2026-12-15: a grant at the page's start was lost, and the page never asked). BitBrowser also grants the arriving
// page's first ask with no press, so an arrival that says the visitor was in a headset (`#nswp`, `immersive`) is
// reason enough to ask.
//
// And once more under the kit's own worlds' policy (`script-src 'self'`): the listener as the kit's own file, early.js.
//
// Each case is a page with nothing but the kit's `arriveImmersive` (bundled here from this checkout's kit), in a
// made-up Quest 3:
//   - a grant before the kit loads, with no early listener: lost, as nothing can hear it (measured);
//   - the same, with the early listener from docs/controls-kit.md in the page's head: asked at once;
//   - an immersive arrival alone, no grant: asked at once;
//   - an immersive arrival and an early grant: asked once only;
//   - an immersive arrival the browser refuses, then a grant: asked again at the grant;
//   - neither: never asked.
//
// Sealed: no host resolves, every request answered here. Made up: the headset (iwer) and the browser's grant.
//
//   npm run trial -- trials/arrive-early.mjs
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { ROOT as NSWP, SEALED, fulfill } from "./lib.mjs";

setTimeout(() => {
  console.error("arrive-early: gave up after 3 minutes");
  process.exit(2);
}, 3 * 60_000).unref();
const pw = await import(`${NSWP}/node_modules/playwright-core/index.mjs`);

const EARLY_FILE = readFileSync(join(NSWP, "packages", "sdk", "assets", "early.js"), "utf8");
const IWER = readFileSync(join(NSWP, "node_modules", "iwer", "build", "iwer.min.js"), "utf8");
// ARRIVE_BUNDLE: a bundle made earlier (a "before"), in place of this checkout's kit.
const bundled = process.env.ARRIVE_BUNDLE ? readFileSync(process.env.ARRIVE_BUNDLE, "utf8") : execFileSync(join(NSWP, "node_modules", ".bin", "esbuild"), [join(NSWP, "packages", "sdk", "src", "arrive.ts"), "--bundle", "--format=esm", "--target=es2022", "--log-level=error"], { encoding: "utf8", maxBuffer: 8 << 20 });
// The early listener, word for word as docs/controls-kit.md gives it to worlds.
const doc = readFileSync(join(NSWP, "docs", "controls-kit.md"), "utf8");
const EARLY = /<!-- early listener -->\n *```html\n([\s\S]*?)\n *```/.exec(doc)?.[1]?.replace(/^ {4}/gm, "") ?? null;

// The headset, and each ask timed and kept. `__refuseFirst` refuses the first ask, as a browser does with no grant.
const init = (refuseFirst) => `${IWER};
window.__xr = new IWER.XRDevice(IWER.metaQuest3, { stereoEnabled: false });
window.__xr.installRuntime({ forceInstall: true });
window.__asks = [];
window.__violations = [];
document.addEventListener("securitypolicyviolation", (e) => window.__violations.push(e.violatedDirective + " " + (e.blockedURI || "inline")));
const ask = navigator.xr.requestSession.bind(navigator.xr);
let refuse = ${refuseFirst ? "true" : "false"};
navigator.xr.requestSession = (...a) => {
  const at = performance.now();
  const entry = { at, mode: a[0] };
  window.__asks.push(entry);
  if (refuse) {
    refuse = false;
    entry.refused = "SecurityError";
    return Promise.reject(new DOMException("No press, no grant", "SecurityError"));
  }
  const p = ask(...a);
  p.then((s) => { entry.given = performance.now(); }, (e) => { entry.refused = String(e && e.name); });
  return p;
};`;

const arrivalHash = () => {
  const body = Buffer.from(JSON.stringify({ v: "nswp/arrival/0.3", immersive: true })).toString("base64url");
  return `#nswp=${body}`;
};

const results = {};
const fail = [];
const check = (name, ok, got) => {
  results[name] = ok ? "ok" : { failed: got ?? null };
  if (!ok) fail.push(name);
  console.log(`${ok ? "ok" : "FAILED"}: ${name}${ok ? "" : ` ${JSON.stringify(got)}`}`);
};

const browser = await pw.chromium.launch({ channel: "chrome", headless: true, args: [...SEALED(), "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
const elsewhere = new Set();
/** One page: the early listener or not, a grant in the head (before the kit's module) or later, an arrival or not. */
async function visit({ early = false, grant = null, arrival = false, refuseFirst = false, strict = false }) {
  const ctx = await browser.newContext({ ignoreHTTPSErrors: true, viewport: { width: 800, height: 500 } });
  await ctx.addInitScript(init(refuseFirst));
  await ctx.route("**/*", (route) => {
    const url = new URL(route.request().url());
    if (url.origin !== "https://early.test") {
      elsewhere.add(url.origin);
      return route.abort();
    }
    const js = (body) => fulfill(route, { status: 200, contentType: "text/javascript; charset=utf-8", body });
    if (url.pathname === "/arrive.js") return js(bundled);
    if (url.pathname === "/early.js") return js(EARLY_FILE);
    // Under a policy that runs no script written in the page, each script is a file.
    const GRANT = `window.__grantedAt = performance.now(); navigator.xr.dispatchEvent(new Event("sessiongranted"));`;
    if (url.pathname === "/grant.js") return js(GRANT);
    if (url.pathname === "/boot.js") return js(`import { arriveImmersive, arrivalTimes } from "/arrive.js"; arriveImmersive({ title: "Early" }); window.__times = arrivalTimes;`);
    const script = (file, inline, module = false) => (strict ? `<script${module ? ' type="module"' : ""} src="${file}"></script>` : `<script${module ? ' type="module"' : ""}>${inline}</script>`);
    const head = [
      early ? (strict ? `<script src="./early.js"></script>` : (EARLY ?? "")) : "",
      // The browser's word before the kit's module has loaded: in the head, after any early listener, before the module.
      grant === "head" ? script("/grant.js", GRANT) : "",
    ].join("\n");
    const headers = strict ? { "content-security-policy": "default-src 'self'; script-src 'self'" } : {};
    return fulfill(route, { status: 200, contentType: "text/html; charset=utf-8", headers, body: `<!doctype html><html><head><meta charset="utf-8">${head}<title>Early</title></head><body>${script("/boot.js", `import { arriveImmersive, arrivalTimes } from "/arrive.js"; arriveImmersive({ title: "Early" }); window.__times = arrivalTimes;`, true)}` });
  });
  const page = await ctx.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(String(e).slice(0, 200)));
  await page.goto(`https://early.test/${arrival ? arrivalHash() : ""}`, { timeout: 30_000 });
  await page.waitForFunction(() => typeof window.__times === "function", null, { timeout: 15_000 });
  if (grant === "later") {
    await page.waitForTimeout(300);
    await page.evaluate(() => {
      window.__grantedAt = performance.now();
      navigator.xr.dispatchEvent(new Event("sessiongranted"));
    });
  }
  // Long enough for an ask to come; one that hasn't by now never would.
  await page.waitForTimeout(1500);
  const got = await page.evaluate(() => ({ violations: window.__violations, asks: window.__asks.map(({ at, refused, given }) => ({ at: Math.round(at), refused: refused ?? null, given: given !== undefined })), times: window.__times(), grantedAt: window.__grantedAt === undefined ? null : Math.round(window.__grantedAt) }));
  await ctx.close();
  return { ...got, errors };
}

try {
  if (!EARLY) check("docs/controls-kit.md gives the early listener (<!-- early listener --> then an html block)", false, null);

  const lost = await visit({ grant: "head" });
  results[`a grant before the kit loads, with no early listener: ${lost.asks.length ? "asked" : "lost"} (measured: nothing is there to hear it)`] = "measured";
  console.log(`measured: a grant before the kit loads, no early listener: ${JSON.stringify(lost.asks)}`);

  const heard = await visit({ early: true, grant: "head" });
  check("a grant before the kit loads, with the early listener: asked at once, once, and given", heard.asks.length === 1 && heard.asks[0].given && heard.times.asked !== null && heard.times.asked - heard.times.called < 50, heard);

  const alone = await visit({ arrival: true });
  check("an immersive arrival alone, no grant: asked at once, once, and given", alone.asks.length === 1 && alone.asks[0].given && alone.times.asked !== null && alone.times.asked - alone.times.called < 50, alone);

  const both = await visit({ early: true, grant: "head", arrival: true });
  check("an immersive arrival and an early grant: asked once only, and given", both.asks.length === 1 && both.asks[0].given, both);

  const again = await visit({ arrival: true, refuseFirst: true, grant: "later" });
  const second = again.asks[1];
  check("an immersive arrival refused, then a grant: asked again at the grant, and given", again.asks.length === 2 && again.asks[0].refused === "SecurityError" && second?.given && second.at - again.grantedAt < 50, again);

  const strict = await visit({ early: true, grant: "head", strict: true });
  check("the kit's own early.js, first under script-src 'self' (as the kit's worlds serve it): asked at once, once, and given, nothing refused", strict.asks.length === 1 && strict.asks[0].given && strict.violations.length === 0, strict);

  const neither = await visit({});
  check("neither a grant nor an immersive arrival: never asked", neither.asks.length === 0 && neither.times.asked === null, neither);

  const thrown = [lost, heard, alone, both, again, strict, neither].flatMap((v) => v.errors);
  check("nothing thrown", thrown.length === 0, thrown);
} finally {
  await browser.close();
}
const passed = Object.values(results).filter((r) => r === "ok").length;
const judged = Object.values(results).filter((r) => r !== "measured").length;
console.log(`arrive-early: ${passed} of ${judged} passed${elsewhere.size ? `; asked of elsewhere and refused: ${[...elsewhere].sort().join(", ")}` : ""}`);
process.exit(fail.length ? 1 : 0);
