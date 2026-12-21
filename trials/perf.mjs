// What a world costs, measured the same way everywhere (docs/backlog/performance-whole-stack.md): the performance
// session's harness, so every number in its reports and pull requests can be run again.
//
// One built site (this checkout's own, or any build folder with its own `vercel.json`, BitPortal's say) is served
// from this script under its own content rules, every other host refused, every relay answered here with nothing
// (each REQ is ended at once) and counted. Then, for each device and each run, a fresh page:
//
//   - load: requests and bytes (as served, and as brotli would send them), by kind, each path's bytes once (the
//     browser's cache is off under a route, so a path asked for again is counted apart: `repeated`, and the bytes a
//     visitor's cache would have kept); first paint; the first frame
//     drawn (the first WebGL draw); "ready" (the world's own word, `__nswpTest.state.ready`, or BitPortal's
//     `__bitportalTest.state.ready`); settled (no request for three seconds);
//   - frames, over SECONDS turning a full circle in four steps: the gap between frames (median, 95th percentile,
//     worst), the script time inside each frame's callbacks (what the page itself spends per frame), and per frame
//     the WebGL draw calls, triangles, texture uploads, programs linked and buffers filled; the live WebGL textures,
//     buffers and programs;
//   - long tasks and long animation frames over the window, with the scripts the browser names;
//   - the main thread's busy time over the window (Chrome's own task, script, layout and style times);
//   - memory after a forced collection: the JS heap, DOM nodes, listeners; the estimated bytes of textures uploaded
//     and still alive;
//   - relays: sockets opened, REQs, CLOSEs, EVENTs published, subscriptions left open.
//
// The counters are WebGL's own (each context's draw and upload calls, counted in the page), so they read the same
// for a world on the kit, BitPortal's rooms, or another engine's page: no hook of the kit's is needed. They add a
// little to each call; every way measured here carries the same.
//
// Devices:
//   desk     1440x900, pixel ratio 1, a mouse;
//   phone    390x844, pixel ratio 3, touch, the processor slowed 4x (Chrome's own throttling, as its tools do);
//   headset  a made-up Quest 3 (iwer), stereo, in a session started by a real press of Enter VR.
// Drawn by this machine's graphics card (Iris Xe, ANGLE on GL) unless --software. Frames are not capped at the
// screen's rate unless --capped, so the gap between frames says what the work costs, not what the screen allows.
// This laptop is shared and often busy: each number is given with its spread over --runs, and the machine's load
// is printed with each run. A frame time here is this machine's, never a phone's or a Quest's: draw calls,
// triangles, uploads, bytes and counts are what carry across, and frame times compare way against way in one run.
//
//   npm run build && npm run trial -- trials/perf.mjs --site=cathedral
//   npm run trial -- trials/perf.mjs --site=grove --devices=phone,desk,headset --runs=3 --seconds=8
//   npm run trial -- trials/perf.mjs --dist=<a build folder> --path=/walk/cyberspace/ --origin=https://portal.test
//   --out=file.json keeps the whole result; --profile=N takes a CPU profile of N seconds in the window and prints
//   the functions that cost most (build with NSWP_MINIFY=0 for their names).
//   --soak=M stands still M minutes after the window, recording each minute (frames, heap, GL objects, sockets, the
//   renderer's memory, long sounds heard). rendererPeakMB is the most of the renderer's samples: one as the window ends,
//   after a collection, and one at each soak minute's end (no sample within the window, so a brief peak between
//   samples is missed).
// "Heard" counts long sounds (4 s or more: a choir's part, a song) as the page starts them, the choir builder's way
// (trials/cathedral-jukebox.mjs), with when, in seconds from the press: a number taken "while playing" shows it was.
// Sound here can start before any press, --press-nothing too: the harness's own calls into the page and its stand-in
// relays' routed sockets give the page user activation, and Chrome's --autoplay-policy=user-gesture-required doesn't
// stop that (tried on the 0.139.0 Cathedral: its choir heard from load with nothing pressed). Read "heard" before
// calling a number silent.
//   --live=<https://a.site> measures the live site, read only and sealed; --press-nothing presses nothing at all.
//   --refuse=<pattern> answers the paths it matches with 404: what a part costs, by its absence.
//   --try=<file> runs that script in the drawing frame once it has settled (an expression, awaited): a change measured
//   in the page before it is written, the same harness before and after. With --ab, each device is visited without it
//   and with it in turn, so both meet the machine as it is then (this laptop's load swings from 3 to 16).
//   trials/perf-try/ keeps the scripts tried so far, each saying what it tries.
//   --then=<file> runs that script in the drawing frame after the press, awaited, right before the window (a desk is
//   clicked in its middle first): the window read with a work playing and the next one made, say (the worlds session's,
//   measuring NSWP 1323's worst case).
//   --init=<file> adds that script to every page and frame before anything of their own, beside the harness's: to keep
//   hold of what a page makes (its three.js scenes through __THREE_DEVTOOLS__, say) for a --try script to read.
//   --after=<file> runs that script in the drawing frame once the window is measured (after a headset's press), and
//   prints what it says: to read what an --init script kept over the whole visit.
//   --settle=<s> waits at most s seconds for the page to settle (no request for three seconds; 30 by default): a world
//   that streams music for a minute and more is measured while it does, and a soak stays within the lock's 10 minutes.
// "brotli" is what brotli would send of the files served by settle (files already squeezed count as they are), worked
// out after each visit: never while a request waits, nor in the window.
import { existsSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { loadavg } from "node:os";
import { extname, join, normalize } from "node:path";
import { brotliCompress } from "node:zlib";
import { SEALED, ROOT as NSWP, siteRules, fulfill } from "./lib.mjs";
const pw = await import(`${NSWP}/node_modules/playwright-core/index.mjs`);

const flag = (name, dflt) => {
  const a = process.argv.find((x) => x === `--${name}` || x.startsWith(`--${name}=`));
  if (!a) return dflt;
  return a.includes("=") ? a.slice(a.indexOf("=") + 1) : "1";
};
const SITE = flag("site");
// --live=<https://a.site>: the live site itself, read only (GET and HEAD), sealed: Chrome resolves no other host, and
// relays are this script's stand-ins. Nothing is built or served from here.
const LIVE = flag("live") ? new URL(flag("live")).origin : null;
const DIST = LIVE ? null : flag("dist") ?? (SITE ? join(NSWP, "sites", SITE, "dist") : null);
if (!LIVE && (!DIST || !existsSync(join(DIST, "index.html")) && !existsSync(join(DIST, flag("path", "/").replace(/^\//, ""), "index.html"))))
  throw new Error(`Nothing built to serve at ${DIST}: npm run build, or --dist=<a build folder>, or --live=<a site>`);
const ORIGIN = LIVE ?? flag("origin", `https://${SITE ?? "site"}.test`);
// --press-nothing: no tap on the phone, no Enter VR in the made-up headset (which then stands by, with no session).
const PRESS_NOTHING = !!flag("press-nothing");
const PATH = flag("path", "/");
const DEVICES = flag("devices", "desk,phone,headset").split(",");
const RUNS = Number(flag("runs", 3));
const SECONDS = Number(flag("seconds", 8));
const PROFILE = Number(flag("profile", 0));
const SOAK = Number(flag("soak", 0));
const OUT = flag("out");
const TRY = flag("try") ? readFileSync(flag("try"), "utf8") : null;
const THEN = flag("then") ? readFileSync(flag("then"), "utf8") : null;
const INIT = flag("init") ? readFileSync(flag("init"), "utf8") : null;
const AFTER = flag("after") ? readFileSync(flag("after"), "utf8") : null;
const SETTLE_MOST = Number(flag("settle", 30));
const AB = !!flag("ab") && !!TRY;
// --from-load=N: the arrival, not the settled world. The CPU profile and the long tasks run from the first byte, the
// press comes as soon as the world is ready (no settling first), and N seconds after the press it all stops: each long
// task is printed with when it began and what spent it. No window, no summary; --out keeps the tracks and, beside
// it, each visit's raw .cpuprofile. It also says when the page first asked a relay, how long each answer waited to be
// read (the stand-ins answer at once, so that wait is the page's own), and what held the page meanwhile.
// --relay-ms=N: every stand-in relay answers N ms after it is asked (0 without it), and the page's own part of each wait
// is what is left over. --slow-relay=<part of its address>:<ms|silent> makes one relay slower than that, or never answer.
const FROM_LOAD = Number(flag("from-load", 0));
const RELAY_MS = Number(flag("relay-ms", 0));
const [SLOW_RELAY, SLOW_MS] = (() => { const v = flag("slow-relay", ""), at = v.lastIndexOf(":"); return at > 0 ? [v.slice(0, at), v.slice(at + 1)] : ["", ""]; })();
if (!(RELAY_MS >= 0) || (SLOW_RELAY && SLOW_MS !== "silent" && !(Number(SLOW_MS) >= 0))) throw new Error("--relay-ms=N and --slow-relay=<part of its address>:<ms|silent>");
/** How long the stand-in at this address takes to answer, or null when it never does. */
const relayTakes = (url) => (SLOW_RELAY && url.includes(SLOW_RELAY) ? (SLOW_MS === "silent" ? null : Number(SLOW_MS)) : RELAY_MS);
const REFUSE = flag("refuse") ? new RegExp(flag("refuse")) : null;
const WAYS = AB ? DEVICES.flatMap((d) => [d, `${d}+try`]) : DEVICES;
const SOFTWARE = !!flag("software");
const CAPPED = !!flag("capped");
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".mjs": "text/javascript; charset=utf-8", ".json": "application/json", ".css": "text/css", ".png": "image/png", ".jpg": "image/jpeg", ".svg": "image/svg+xml", ".glb": "model/gltf-binary", ".ogg": "audio/ogg", ".opus": "audio/ogg", ".webp": "image/webp", ".wav": "audio/wav", ".mp3": "audio/mpeg", ".m4a": "audio/mp4", ".woff2": "font/woff2", ".wasm": "application/wasm", ".txt": "text/plain", ".ktx2": "image/ktx2", ".bin": "application/octet-stream" };
const IWER = readFileSync(join(NSWP, "node_modules", "iwer", "build", "iwer.min.js"), "utf8");
// A build folder's own content rules: this checkout's sites through the kit's reader; another's (BitPortal's) from its vercel.json.
const rulesFor = (() => {
  if (LIVE) return () => ({});
  if (!existsSync(join(DIST, "vercel.json"))) return siteRules(DIST);
  const v = JSON.parse(readFileSync(join(DIST, "vercel.json"), "utf8"));
  const kept = (v.headers ?? []).map((r) => ({ fits: new RegExp(`^${r.source}$`), headers: Object.fromEntries((r.headers ?? []).filter((h) => !/^cache-control$/i.test(h.key)).map((h) => [h.key, h.value])) }));
  const rewrites = (v.rewrites ?? []).map((r) => ({ fits: new RegExp(`^${r.source}/?$`), to: r.destination }));
  const fn = (p) => Object.assign({}, ...kept.filter((r) => r.fits.test(p)).map((r) => r.headers));
  fn.rewrite = (p) => rewrites.find((r) => r.fits.test(p))?.to ?? p;
  return fn;
})();
// What brotli would send of a file, once per file. Asked for after a visit, and worked out on libuv's own threads: done
// while the request waited, a big script's answer was held for its compression (a second and more at the top quality).
const SQUEEZED = /\.(webp|png|jpe?g|gif|avif|ogg|opus|mp3|m4a|mp4|webm|weba|glb|wasm|woff2|ktx2)$/;
const brotliOf = new Map();
const brotli = (file, length) => {
  if (SQUEEZED.test(file)) return Promise.resolve(length);
  if (!brotliOf.has(file)) brotliOf.set(file, new Promise((ok) => brotliCompress(readFileSync(file), (e, out) => ok(e ? length : out.length))));
  return brotliOf.get(file);
};

// --from-load: when each socket was made, each REQ sent and each EOSE read, on the page's clock. Whatever puts its own
// WebSocket in later (Playwright's stand-in) is wrapped as well.
const RELAY_TIMES = `(() => {
  if (window.__relayTimes) return;
  const T = window.__relayTimes = [];
  let W = window.WebSocket, of = null, made = null;
  const wrapped = () => {
    if (of === W) return made;
    of = W;
    return (made = class extends W {
      constructor(...a) {
        super(...a);
        const me = (this.__times = { url: String(a[0]), at: performance.now(), asked: {}, waits: [] });
        T.push(me);
        this.addEventListener("message", (e) => {
          if (typeof e.data !== "string" || !e.data.startsWith('["EOSE"')) return;
          const id = JSON.parse(e.data)[1];
          if (me.asked[id] !== undefined) me.waits.push([me.asked[id], performance.now()]);
        });
      }
      send(d) {
        if (typeof d === "string" && d.startsWith('["REQ"')) this.__times.asked[JSON.parse(d)[1]] = performance.now();
        return super.send(d);
      }
    });
  };
  Object.defineProperty(window, "WebSocket", { configurable: true, get: wrapped, set: (v) => { W = v; } });
})();`;

// In every page and frame, before anything of the page's own: WebGL's own counts, frames, long tasks.
const INSTRUMENT = `(() => {
  if (window.__perf) return;
  const P = window.__perf = { frames: [], frameAt: [], work: [], xrWork: [], iwer: [], gl: [], firstDraw: null, ready: null, long: [], loaf: [], live: { tex: 0, buf: 0, prog: 0, texBytes: 0 }, made: { tex: 0, buf: 0, prog: 0, ctx: 0 }, uploadsBy: {}, paramStacks: new Map() };
  const now = () => performance.now();
  let f = { getParams: 0, calls: 0, tris: 0, uploads: 0, uploadBytes: 0, uploadMs: 0, uploadMax: 0, links: 0, linkMs: 0, bufBytes: 0, programs: 0, textures: 0 };
  const zero = () => ({ getParams: 0, calls: 0, tris: 0, uploads: 0, uploadBytes: 0, uploadMs: 0, uploadMax: 0, links: 0, linkMs: 0, bufBytes: 0, programs: 0, textures: 0 });
  const texSize = new WeakMap();
  const bound = new WeakMap();
  const triangles = (mode, count, n) => (mode === 4 ? count / 3 : mode === 5 || mode === 6 ? Math.max(0, count - 2) : 0) * (n || 1);
  const wrapGl = (gl) => {
    if (!gl || gl.__perf) return gl;
    gl.__perf = true;
    P.made.ctx++;
    const wrap = (name, fn) => { const o = gl[name]; if (typeof o !== "function") return; gl[name] = function (...a) { return fn.call(this, o, a); }; };
    const draw = (mode, count, n) => { f.calls++; f.tris += triangles(mode, count, n); if (P.firstDraw === null) P.firstDraw = now(); };
    wrap("drawArrays", function (o, a) { draw(a[0], a[2], 1); return o.apply(this, a); });
    wrap("drawElements", function (o, a) { draw(a[0], a[1], 1); return o.apply(this, a); });
    wrap("drawArraysInstanced", function (o, a) { draw(a[0], a[2], a[3]); return o.apply(this, a); });
    wrap("drawElementsInstanced", function (o, a) { draw(a[0], a[1], a[4]); return o.apply(this, a); });
    wrap("drawRangeElements", function (o, a) { draw(a[0], a[3], 1); return o.apply(this, a); });
    wrap("createTexture", function (o, a) { P.live.tex++; P.made.tex++; return o.apply(this, a); });
    wrap("deleteTexture", function (o, a) { if (a[0]) { P.live.tex--; P.live.texBytes -= texSize.get(a[0]) || 0; texSize.delete(a[0]); } return o.apply(this, a); });
    wrap("bindTexture", function (o, a) { bound.set(gl, a[1]); return o.apply(this, a); });
    wrap("createBuffer", function (o, a) { P.live.buf++; P.made.buf++; return o.apply(this, a); });
    wrap("deleteBuffer", function (o, a) { if (a[0]) P.live.buf--; return o.apply(this, a); });
    wrap("createProgram", function (o, a) { P.live.prog++; P.made.prog++; f.programs++; return o.apply(this, a); });
    wrap("deleteProgram", function (o, a) { if (a[0]) P.live.prog--; return o.apply(this, a); });
    wrap("linkProgram", function (o, a) { const t = now(); const r = o.apply(this, a); const d = now() - t; f.links++; f.linkMs += d; return r; });
    // Uploads: how long each held the thread, and roughly how many bytes (width x height x 4, x depth).
    const upload = (bytes) => function (o, a) {
      const t = now();
      const r = o.apply(this, a);
      const d = now() - t;
      f.uploads++; f.uploadMs += d; if (d > f.uploadMax) f.uploadMax = d;
      const b = bytes(a); f.uploadBytes += b;
      const src = a[a.length - 1];
      const key = (src && typeof src === "object" && !ArrayBuffer.isView(src) ? src.constructor.name : "data") + " " + (src?.width ?? a[3]) + "x" + (src?.height ?? a[4]);
      const u = (P.uploadsBy[key] ??= { n: 0, ms: 0 }); u.n++; u.ms += d;
      const tex = bound.get(gl);
      if (tex && b && a[1] === 0) { const was = texSize.get(tex) || 0; texSize.set(tex, b); P.live.texBytes += b - was; }
      return r;
    };
    const dims = (a) => {
      // texImage2D(target, level, internalformat, width, height, border, format, type, src) or (target, level, internalformat, format, type, source)
      if (a.length >= 8 && typeof a[3] === "number") return a[3] * a[4] * 4;
      const s = a[a.length - 1];
      const w = s?.naturalWidth || s?.videoWidth || s?.displayWidth || s?.width || 0;
      const h = s?.naturalHeight || s?.videoHeight || s?.displayHeight || s?.height || 0;
      return w * h * 4;
    };
    wrap("texImage2D", upload(dims));
    wrap("texSubImage2D", upload((a) => (a.length >= 9 && typeof a[4] === "number" ? a[4] * a[5] * 4 : dims(a))));
    wrap("texImage3D", upload((a) => (a.length >= 9 ? a[3] * a[4] * a[5] * 4 : 0)));
    wrap("texStorage2D", upload((a) => a[3] * a[4] * 4 * (a[1] > 1 ? 1.33 : 1)));
    wrap("compressedTexImage2D", upload((a) => a[a.length - 1]?.byteLength || 0));
    // getParameter waits on the graphics process: who asks, and how often.
    const CLEAR_VALUES = new Set([0x0c22, 0x0b73, 0x0b91]);
    wrap("getParameter", function (o, a) {
      f.getParams++;
      if (CLEAR_VALUES.has(a[0])) { const s = now(); try { return o.apply(this, a); } finally { iwer += now() - s; } }
      if (P.paramStacks.size < 12 || Math.random() < 0.002) {
        const st = (new Error().stack || "").split(String.fromCharCode(10)).slice(2, 7).map((l) => l.trim().replace(/^at /, "").split(location.origin + "/").join("")).join(" < ");
        P.paramStacks.set(a[0] + " " + st, (P.paramStacks.get(a[0] + " " + st) || 0) + 1);
      }
      return o.apply(this, a);
    });
    wrap("bufferData", function (o, a) { f.bufBytes += typeof a[1] === "number" ? a[1] : a[1]?.byteLength || 0; return o.apply(this, a); });
    wrap("bufferSubData", function (o, a) { f.bufBytes += a[2]?.byteLength || 0; return o.apply(this, a); });
    return gl;
  };
  for (const C of [HTMLCanvasElement, typeof OffscreenCanvas === "function" ? OffscreenCanvas : null]) {
    if (!C) continue;
    const get = C.prototype.getContext;
    C.prototype.getContext = function (kind, ...rest) {
      const ctx = get.call(this, kind, ...rest);
      return /webgl/.test(String(kind)) ? wrapGl(ctx) : ctx;
    };
  }
  // Each frame: the gap since the last, and what WebGL did in it. This callback is the first asked for, so it runs
  // first in each frame and closes the one before.
  let last = null;
  const tick = (t) => {
    if (last !== null) { P.frames.push(t - last); P.frameAt.push(t); P.gl.push(f); }
    f = zero();
    last = t;
    requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
  // The script time inside each frame's callbacks, the page's and a headset session's. A made-up headset (IWER) calls
  // the session's callbacks from inside its own window callback: only the outermost is counted in work, so the page's
  // isn't counted twice; xrWork is the time inside the session's callbacks alone (the page's own headset frame), and
  // iwer the made-up headset's reads of the clear values each frame, which a real headset never makes.
  let work = 0, xrWork = 0, iwer = 0, workAt = -1, depth = 0;
  const closeWork = () => { if (workAt >= 0) { P.work.push(work); P.xrWork.push(xrWork); P.iwer.push(iwer); } work = 0; xrWork = 0; iwer = 0; };
  const timed = (cb, xr = false) => function (t, ...rest) {
    const s = now();
    const outer = depth === 0;
    if (outer) {
      const frame = Math.round(t);
      if (frame !== workAt) { closeWork(); workAt = frame; }
    }
    depth++;
    try { return cb.call(this, t, ...rest); } finally {
      depth--;
      const d = now() - s;
      if (outer) work += d;
      if (xr) xrWork += d;
    }
  };
  const raf = window.requestAnimationFrame.bind(window);
  window.requestAnimationFrame = (cb) => raf(cb === tick ? cb : timed(cb));
  const xrRaf = globalThis.XRSession?.prototype?.requestAnimationFrame;
  P.xrFrames = 0;
  const patchXr = () => {
    const S = globalThis.XRSession;
    if (!S || S.prototype.__perf) return;
    S.prototype.__perf = true;
    const o = S.prototype.requestAnimationFrame;
    S.prototype.requestAnimationFrame = function (cb) { return o.call(this, timed(function (t, fr) { P.xrFrames++; return cb.call(this, t, fr); }, true)); };
  };
  patchXr();
  P.patchXr = patchXr;
  try {
    new PerformanceObserver((l) => { for (const e of l.getEntries()) P.long.push({ at: Math.round(e.startTime), ms: Math.round(e.duration) }); }).observe({ type: "longtask", buffered: true });
  } catch {}
  try {
    new PerformanceObserver((l) => {
      for (const e of l.getEntries()) P.loaf.push({ at: Math.round(e.startTime), ms: Math.round(e.duration), blocking: Math.round(e.blockingDuration || 0), render: Math.round((e.startTime + e.duration) - (e.renderStart || e.startTime + e.duration)), scripts: (e.scripts || []).map((s) => ({ ms: Math.round(s.duration), what: s.invoker || s.invokerType, fn: s.sourceFunctionName, at: (s.sourceURL || "").split("/").pop() + ":" + s.sourceCharPosition })) });
    }).observe({ type: "long-animation-frame", buffered: true });
  } catch {}
  const readyAt = setInterval(() => {
    if (P.ready === null && (window.__nswpTest?.state?.ready === true || window.__bitportalTest?.state?.ready === true)) { P.ready = now(); clearInterval(readyAt); }
  }, 50);
})();`;

const r1 = (n) => (n == null || Number.isNaN(n) ? null : Math.round(n * 10) / 10);
const quant = (xs, q) => {
  if (!xs.length) return null;
  const s = [...xs].sort((a, b) => a - b);
  return s[Math.min(s.length - 1, Math.floor(q * s.length))];
};
const sum = (xs) => xs.reduce((a, b) => a + b, 0);
const load = () => r1(loadavg()[0]);

const ARGS = [
  ...(SOFTWARE ? ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"] : ["--use-angle=gl", "--enable-gpu"]),
  "--ignore-gpu-blocklist",
  "--enable-precise-memory-info",
  "--js-flags=--expose-gc",
  ...(CAPPED ? [] : ["--disable-frame-rate-limit", "--disable-gpu-vsync"]),
];
const DEVICE = {
  desk: { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 },
  phone: { viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true },
  headset: { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 },
};

const browser = await pw.chromium.launch({ channel: "chrome", headless: true, args: [...SEALED(...(LIVE ? [new URL(LIVE).hostname] : []), "127.0.0.1", "localhost"), ...ARGS] });
const gpu = await (async () => {
  const p = await browser.newPage();
  const r = await p.evaluate(() => { const c = document.createElement("canvas").getContext("webgl2"); const e = c?.getExtension("WEBGL_debug_renderer_info"); return e ? c.getParameter(e.UNMASKED_RENDERER_WEBGL) : "none"; }).catch(() => "unknown");
  await p.close();
  return r;
})();
// The machine's own record of the browser's processes: the renderers' and the graphics process's resident memory, MB.
const browserCdp = await browser.newBrowserCDPSession().catch(() => null);
const rss = (pid) => { try { return Number(/VmRSS:\s+(\d+)/.exec(readFileSync(`/proc/${pid}/status`, "utf8"))?.[1] ?? 0) / 1024; } catch { return 0; } };
const processes = async () => {
  const info = await browserCdp?.send("SystemInfo.getProcessInfo").catch(() => null);
  const out = { rendererMB: 0, gpuMB: 0 };
  for (const p of info?.processInfo ?? []) {
    if (p.type === "renderer") out.rendererMB += rss(p.id);
    else if (/gpu/i.test(p.type)) out.gpuMB += rss(p.id);
  }
  return { rendererMB: r1(out.rendererMB), gpuMB: r1(out.gpuMB) };
};
console.log(`perf: ${DIST} at ${ORIGIN}${PATH}, drawn by ${gpu}, frames ${CAPPED ? "capped" : "uncapped"}`);

/** One visit: a fresh context and page, measured as the top says. */
async function visit(device, tryScript = TRY) {
  const ctx = await browser.newContext({ ignoreHTTPSErrors: true, ...DEVICE[device] });
  await ctx.addInitScript(INSTRUMENT);
  if (INIT) await ctx.addInitScript(INIT);
  // Heard (the choir builder's way, trials/cathedral-jukebox.mjs): when each long sound (4 s or more: a part, a song,
  // not a cue) is to begin, by the wall clock, so a memory number "while playing" can show it was.
  await ctx.addInitScript(() => {
    const start = AudioBufferSourceNode.prototype.start;
    window.__heard = [];
    AudioBufferSourceNode.prototype.start = function (when, ...rest) {
      try {
        const b = this.buffer;
        if (b && b.duration >= 4) window.__heard.push(Date.now() + Math.max(0, (when ?? 0) - this.context.currentTime) * 1000);
      } catch {
        /* measured or not, it plays */
      }
      return start.call(this, when, ...rest);
    };
  });
  if (device === "headset") await ctx.addInitScript(`${IWER}; window.__xr = new IWER.XRDevice(IWER.metaQuest3, { stereoEnabled: true }); window.__xr.installRuntime({ forceInstall: true }); window.__perf?.patchXr?.();`);
  if (FROM_LOAD) await ctx.addInitScript(RELAY_TIMES);
  const relays = { shapes: {}, opened: 0, live: new Set(), reqs: 0, closes: 0, events: 0, subs: new Set(), byKind: {} };
  let sock = 0;
  await ctx.routeWebSocket(/^wss?:\/\//, (ws) => {
    const me = ++sock;
    relays.opened++;
    relays.live.add(me);
    ws.onClose(() => { relays.live.delete(me); for (const k of [...relays.subs]) if (k.startsWith(`${me}|`)) relays.subs.delete(k); });
    ws.onMessage((raw) => {
      let m;
      try { m = JSON.parse(String(raw)); } catch { return; }
      if (m[0] === "EVENT") { relays.events++; return ws.send(JSON.stringify(["OK", m[1]?.id, true, ""])); }
      if (m[0] === "CLOSE") { relays.closes++; return void relays.subs.delete(`${me}|${m[1]}`); }
      if (m[0] !== "REQ") return;
      relays.reqs++;
      relays.subs.add(`${me}|${m[1]}`);
      for (const fl of m.slice(2)) {
        const k = (fl.kinds ?? ["any"]).join("+");
        relays.byKind[k] = (relays.byKind[k] ?? 0) + 1;
        // Its shape: what it names and how many of each, and to which relay.
        const shape = `${k} ${Object.entries(fl).filter(([n]) => n !== "kinds").map(([n, v]) => (Array.isArray(v) ? `${n}x${v.length}` : `${n}=${v}`)).join(" ")}`;
        const sh = (relays.shapes[shape] ??= { reqs: 0, relays: new Set(), values: new Set() });
        sh.reqs++;
        sh.relays.add(ws.url().replace(/^wss?:\/\//, "").replace(/\/$/, ""));
        for (const v of [...(fl["#d"] ?? []), ...(fl.ids ?? [])]) sh.values.add(v);
      }
      const takes = relayTakes(ws.url()), end = () => { if (relays.live.has(me)) ws.send(JSON.stringify(["EOSE", m[1]])); };
      if (takes === 0) end();
      else if (takes !== null) setTimeout(end, takes);
    });
  });
  const net = { requests: 0, bytes: 0, brotli: 0, byKind: {}, refused: new Set(), lastAt: Date.now(), list: [], repeats: { n: 0, bytes: 0, paths: {} }, squeezes: [] };
  const t0 = Date.now();
  // A route turns the browser's HTTP cache off (Playwright), so a file asked for again (by a second document, say) comes
  // whole here, where a visitor's browser would revalidate it for a few bytes. Each path's bytes count once; a request
  // for a path already served is counted apart, with the bytes a cache would have kept (BitPortal's session found the
  // shell's and the room's shared chunks counted twice, 2026-12-08).
  const seenPaths = new Set();
  const tally = (url, kind, bytes, br, extra = {}) => {
    net.requests++;
    net.lastAt = Date.now();
    const key = url.pathname + url.search;
    if (seenPaths.has(key)) {
      net.repeats.n++;
      net.repeats.bytes += bytes;
      net.repeats.paths[key] = (net.repeats.paths[key] ?? 1) + 1;
      return;
    }
    seenPaths.add(key);
    net.bytes += bytes;
    const k = (net.byKind[kind] ??= { n: 0, bytes: 0, brotli: 0 });
    k.n++; k.bytes += bytes;
    // A file's brotli size is asked for after the visit (br: the file's path), a live site's as it came (br: a number).
    if (typeof br === "number") { net.brotli += br; k.brotli += br; } else net.squeezes.push({ kind, file: br, bytes });
    net.list.push({ at: Date.now() - t0, path: url.pathname, bytes, ...extra });
  };
  await ctx.route("**/*", (route) => {
    const url = new URL(route.request().url());
    if (url.protocol === "data:" || url.protocol === "blob:") return route.continue();
    if (url.origin !== ORIGIN) {
      net.refused.add(url.origin);
      return route.abort();
    }
    if (LIVE) {
      // Read only: anything but GET and HEAD is refused, and counted.
      const method = route.request().method();
      if (method !== "GET" && method !== "HEAD") { net.refused.add(`${method} ${url.pathname}`); return route.abort(); }
      if (method === "HEAD") { net.heads = (net.heads ?? 0) + 1; return route.continue(); }
      return route.fetch().then(async (resp) => {
        const body = await resp.body();
        tally(url, extname(url.pathname).slice(1) || "html", body.length, 0, { encoding: resp.headers()["content-encoding"] ?? null });
        return fulfill(route, { response: resp, body });
      }, () => route.abort());
    }
    // --refuse=<pattern>: what a part costs, by its absence (the paths it matches answered 404).
    if (REFUSE && REFUSE.test(url.pathname)) { net.refusedPaths = (net.refusedPaths ?? 0) + 1; return fulfill(route, { status: 404, contentType: "text/plain", body: "refused by --refuse" }); }
    const path = rulesFor.rewrite ? rulesFor.rewrite(url.pathname) : url.pathname;
    const on = normalize(join(DIST, path.endsWith("/") ? `${path}index.html` : path));
    if (!on.startsWith(DIST) || !existsSync(on)) return fulfill(route, { status: 404, contentType: "text/plain", body: "not here" });
    // A HEAD (the kit's check for a newer build) carries no body: counted as a request, not as bytes.
    if (route.request().method() === "HEAD") {
      net.heads = (net.heads ?? 0) + 1;
      return fulfill(route, { status: 200, contentType: TYPES[extname(on)] ?? "application/octet-stream", headers: { ...rulesFor(url.pathname), etag: `"${statSync(on).mtimeMs}"` }, body: "" });
    }
    const body = readFileSync(on);
    tally(url, extname(on).slice(1) || "html", body.length, on);
    return fulfill(route, { status: 200, contentType: TYPES[extname(on)] ?? "application/octet-stream", headers: rulesFor(url.pathname), body });
  });
  const page = await ctx.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(String(e).slice(0, 200)));
  const cdp = await ctx.newCDPSession(page);
  await cdp.send("Performance.enable");
  // --cpu=N slows the processor N times on every device (the phone is slowed 4x without it): a Quest's arrival read on
  // a laptop, whose tasks are otherwise too short to count as long.
  const slow = Number(flag("cpu", 0)) || (device === "phone" ? 4 : 0);
  if (slow > 1) await cdp.send("Emulation.setCPUThrottlingRate", { rate: slow });
  const until = async (ask, ms) => { const end = Date.now() + ms; for (;;) { const got = await Promise.resolve().then(ask).catch(() => null); if (got || Date.now() > end) return got; await page.waitForTimeout(100); } };
  // The frame that draws: the one whose page made a WebGL context (a world framed in BitPortal's shell, say).
  const drawing = async () => {
    for (const fr of page.frames()) if (await fr.evaluate(() => (window.__perf?.made.ctx ?? 0) > 0 && !!(window.__nswpTest || window.__bitportalTest)).catch(() => false)) return fr;
    for (const fr of page.frames()) if (await fr.evaluate(() => (window.__perf?.made.ctx ?? 0) > 0).catch(() => false)) return fr;
    return page.mainFrame();
  };
  let profileAt = null;
  if (FROM_LOAD) {
    await cdp.send("Profiler.enable");
    await cdp.send("Profiler.setSamplingInterval", { interval: 500 });
    await cdp.send("Profiler.start");
    profileAt = Date.now();
  }
  await page.goto(`${ORIGIN}${PATH}`, { timeout: 180000, waitUntil: "commit" });
  // Ready: the world's own word where it gives one; a page with no test hook (a live site may have none) is taken as
  // ready ten seconds after its first frame.
  const readyOk = await until(async () => { const fr = await drawing(); return fr.evaluate(() => window.__perf?.ready != null || (window.__perf?.firstDraw != null && !window.__nswpTest && performance.now() - window.__perf.firstDraw > 10000 && ((window.__perf.ready = window.__perf.firstDraw), true))); }, 180000);
  let fr = await drawing();
  // Settled: no request for three seconds, --settle seconds at most.
  const settledOk = FROM_LOAD ? false : !!(await until(() => Date.now() - net.lastAt > 3000, SETTLE_MOST * 1000));
  const loadOf = await fr.evaluate(() => {
    const nav = performance.getEntriesByType("navigation")[0];
    const fcp = performance.getEntriesByName("first-contentful-paint")[0]?.startTime ?? null;
    return { fcp, firstDraw: window.__perf.firstDraw, ready: window.__perf.ready, dcl: nav?.domContentLoadedEventEnd ?? null, settled: performance.now() };
  });
  // --try=<file>: a script run in the drawing frame once it has settled, to measure a change before it is written.
  if (tryScript) {
    const said = await fr.evaluate(tryScript).catch((e) => errors.push(`--try: ${String(e).slice(0, 200)}`));
    if (said !== undefined) errors.length || console.log(`  --try said: ${JSON.stringify(said)}`);
  }
  const squeezedBySettle = net.squeezes.length;
  const loaded = { heads: net.heads ?? 0, requests: net.requests, distinct: net.requests - net.repeats.n, repeated: net.repeats.n, repeatedBytes: net.repeats.bytes, repeatedPaths: Object.entries(net.repeats.paths).sort((a, b) => b[1] - a[1]).slice(0, 12), bytes: net.bytes, brotli: net.brotli, byKind: JSON.parse(JSON.stringify(net.byKind)), biggest: [...net.list].sort((a, b) => b.bytes - a.bytes).slice(0, 12), lastAt: net.list.at(-1)?.at ?? null };
  if (PRESS_NOTHING) {
    // Nothing pressed: the page as it stands for someone who has only arrived.
  } else if (device === "headset") {
    // Enter VR's box read in one call in the page, from the HUD's open shadow root. At a slowed processor (--cpu) a
    // locator's short waits time out on the busy page and read a shown key as missing (2026-12-16: the key was shown
    // from the first look, nothing hid it, and the bar was never rebuilt).
    const enterBox = () =>
      page.evaluate(() => {
        const s = document.querySelector("nswp-hud")?.shadowRoot;
        const b = s && [...s.querySelectorAll("button")].find((x) => /^Enter VR/.test(x.getAttribute("aria-label") || x.textContent || "") && x.getClientRects().length);
        if (!b) return null;
        const r = b.getBoundingClientRect();
        return { x: r.x, y: r.y, width: r.width, height: r.height };
      }, undefined).catch(() => null);
    let b = null;
    for (const end = Date.now() + (slow > 1 ? 45000 : 15000); !b && Date.now() < end; ) {
      b = await enterBox();
      if (!b) await page.waitForTimeout(500);
    }
    if (b) await page.mouse.click(b.x + b.width / 2, b.y + b.height / 2);
    else {
      const shown = await page.locator("nswp-hud").getByRole("button").evaluateAll((bs) => bs.map((x) => `${(x.getAttribute("aria-label") || x.textContent || "").trim().slice(0, 30)}${x.getClientRects().length ? "" : " (hidden)"}`)).catch((e) => [String(e).slice(0, 80)]);
      errors.push(`headset: no Enter VR button in nswp-hud to press; its buttons: ${JSON.stringify(shown.slice(0, 30))}`);
    }
    const pressedAt = await fr.evaluate(() => performance.now()).catch(() => null);
    // In session: the made-up headset's own word (its frames are not counted under iwer: XRSession's own
    // requestAnimationFrame is not the one the page calls), else the world's, else frames counted.
    const inSession = await until(async () => (await page.evaluate(() => !!window.__xr?.activeSession).catch(() => false)) || fr.evaluate(() => window.__nswpTest?.state?.xr === "presenting" || window.__perf.xrFrames > 30), 30000);
    if (!inSession) errors.push("headset: no XR session 30 s after the press: this run measured a flat page");
    if (FROM_LOAD) { const t = await arrival(device, fr, cdp, profileAt, pressedAt, errors); await ctx.close(); return t; }
    await page.waitForTimeout(2000);
  } else if (device === "phone") await page.touchscreen.tap(195, 420).catch(() => {});
  if (FROM_LOAD) { const t = await arrival(device, fr, cdp, profileAt, await fr.evaluate(() => performance.now()).catch(() => null), errors); await ctx.close(); return t; }
  const pressAt = Date.now();
  // --then=<file>: after the press, awaited, right before the window. A desk is clicked in its middle first.
  if (THEN) {
    if (device === "desk") await page.mouse.click(720, 450).catch(() => {});
    const said = await fr.evaluate(THEN).catch((e) => errors.push(`--then: ${String(e).slice(0, 200)}`));
    if (said !== undefined) console.log(`  --then said: ${JSON.stringify(said)}`);
  }
  // Long sounds begun in any frame of the page, as seconds from the press (negative: before it).
  const heardNow = async () => {
    const all = [];
    for (const f of page.frames()) all.push(...(await f.evaluate(() => window.__heard ?? []).catch(() => [])));
    return all.sort((a, b) => a - b).map((t) => r1((t - pressAt) / 1000));
  };
  const heardBefore = (await heardNow()).length;
  // The window: SECONDS, a quarter facing each way. Counters cleared at its start.
  await fr.evaluate(() => { const P = window.__perf; P.frames = []; P.frameAt = []; P.work = []; P.xrWork = []; P.iwer = []; P.gl = []; P.long = []; P.loaf = []; P.xr0 = P.xrFrames; P.uploadsBy = {}; P.paramStacks = new Map(); });
  const busy0 = Object.fromEntries((await cdp.send("Performance.getMetrics")).metrics.map((m) => [m.name, m.value]));
  const wall0 = Date.now();
  let profile = null;
  let profiledAt = null;
  if (PROFILE) {
    await cdp.send("Profiler.enable");
    await cdp.send("Profiler.setSamplingInterval", { interval: 200 });
    await cdp.send("Profiler.start");
    profiledAt = Date.now();
  }
  const facing = await fr.evaluate(() => typeof window.__nswpTest?.face === "function");
  for (let q = 0; q < 4; q++) {
    if (facing && device !== "headset") await fr.evaluate((d) => window.__nswpTest.face(d), q * 90).catch(() => {});
    if (device === "headset") await page.evaluate((d) => { const xr = window.__xr; if (xr?.quaternion?.set) { const a = (d * Math.PI) / 180; xr.quaternion.set(0, Math.sin(a / 2), 0, Math.cos(a / 2)); } }, q * 90).catch(() => {});
    await page.waitForTimeout((SECONDS * 1000) / 4);
  }
  let raw = null;
  if (PROFILE) {
    profile = (await cdp.send("Profiler.stop")).profile;
    // With --out, the whole profile and each frame's time on the page's clock, to tell what ran in the slow frames.
    if (OUT) raw = { profile, profiledAt, ...(await fr.evaluate(() => ({ origin: performance.timeOrigin, frameAt: window.__perf.frameAt, frames: window.__perf.frames, work: window.__perf.work })).catch(() => ({}))) };
  }
  const wall = (Date.now() - wall0) / 1000;
  // --after=<file>: a script run in the drawing frame once the window is measured (after a headset's press), printed.
  if (AFTER) {
    const said = await fr.evaluate(AFTER).catch((e) => `--after: ${String(e).slice(0, 200)}`);
    if (said !== undefined) console.log(`  --after said: ${JSON.stringify(said)}`);
  }
  const busy1 = Object.fromEntries((await cdp.send("Performance.getMetrics")).metrics.map((m) => [m.name, m.value]));
  const win = await fr.evaluate(() => {
    const P = window.__perf;
    // The scene, where a kit world's hook reaches it: how many objects, meshes, skinned meshes, and how many have their
    // matrices worked out again every frame.
    let census = null;
    try {
      let top = window.__nswpTest?.console?.group;
      while (top?.parent) top = top.parent;
      if (top) {
        census = { objects: 0, visible: 0, meshes: 0, skinned: 0, autoMatrix: 0, autoWorld: 0, lights: 0 };
        top.traverse((o) => {
          census.objects++;
          if (o.visible) census.visible++;
          if (o.isMesh) census.meshes++;
          if (o.isSkinnedMesh) census.skinned++;
          if (o.isLight) census.lights++;
          if (o.matrixAutoUpdate) census.autoMatrix++;
          if (o.matrixWorldAutoUpdate !== false) census.autoWorld++;
        });
        // Where they are: each subtree of more than 100, two levels down, by its name or kind.
        const size = (o) => { let n = 0; o.traverse(() => n++); return n; };
        const label = (o) => o.name || o.type;
        census.where = [];
        for (const c of top.children) {
          const n = size(c);
          if (n < 100) continue;
          const kids = {};
          for (const k of c.children) { const m = size(k); if (m >= 20) { const key = label(k); const e = (kids[key] ??= { n: 0, objects: 0, hidden: 0 }); e.n++; e.objects += m; if (!k.visible) e.hidden += m; } }
          census.where.push({ at: label(c), objects: n, under: kids });
        }
        // Bones under something not drawn: worked out every frame for nothing.
        let hiddenBones = 0;
        top.traverse((o) => { if (o.isBone) { let p = o, shown = true; while (p) { if (!p.visible) { shown = false; break; } p = p.parent; } if (!shown) hiddenBones++; } });
        census.bones = 0; top.traverse((o) => { if (o.isBone) census.bones++; });
        census.hiddenBones = hiddenBones;
      }
    } catch {}
    return { census, paramStacks: [...P.paramStacks.entries()].sort((a, b) => b[1] - a[1]).slice(0, 6), frames: P.frames, work: P.work, xrWork: P.xrWork, iwer: P.iwer, gl: P.gl, long: P.long, loaf: P.loaf, live: P.live, made: P.made, uploadsBy: P.uploadsBy, xr: P.xrFrames - (P.xr0 ?? 0), drawn: window.__nswpTest?.drawn?.() ?? null };
  });
  // Memory after a collection.
  await cdp.send("HeapProfiler.collectGarbage").catch(() => {});
  const heap = await cdp.send("Runtime.getHeapUsage").catch(() => null);
  const m = Object.fromEntries((await cdp.send("Performance.getMetrics")).metrics.map((x) => [x.name, x.value]));
  const proc = await processes();
  const soak = [];
  if (SOAK) {
    for (let minute = 1; minute <= SOAK; minute++) {
      await fr.evaluate(() => { const P = window.__perf; P.frames = []; P.frameAt = []; P.work = []; P.xrWork = []; P.iwer = []; P.gl = []; P.long = []; });
      const sock0 = relays.opened, req0 = relays.reqs, rq0 = net.requests;
      await page.waitForTimeout(60000);
      const w = await fr.evaluate(() => { const P = window.__perf; return { frames: P.frames, work: P.work, long: P.long.length, live: P.live, made: P.made }; });
      await cdp.send("HeapProfiler.collectGarbage").catch(() => {});
      const h = await cdp.send("Runtime.getHeapUsage").catch(() => null);
      const mm = Object.fromEntries((await cdp.send("Performance.getMetrics")).metrics.map((x) => [x.name, x.value]));
      const heardSoFar = await heardNow();
      soak.push({ minute, load: load(), ...(await processes()), heard: heardSoFar.length, lastHeard: heardSoFar.at(-1) ?? null, p50: r1(quant(w.frames, 0.5)), p95: r1(quant(w.frames, 0.95)), workP50: r1(quant(w.work, 0.5)), longTasks: w.long, heapMB: r1((h?.usedSize ?? 0) / 1e6), nodes: mm.Nodes, listeners: mm.JSEventListeners, tex: w.live.tex, texMB: r1(w.live.texBytes / 1e6), buffers: w.live.buf, programs: w.live.prog, texMade: w.made.tex, sockets: relays.opened - sock0, reqs: relays.reqs - req0, requests: net.requests - rq0 });
      console.log(`  soak ${device} minute ${minute}: ${JSON.stringify(soak.at(-1))}`);
    }
  }
  const heardEnd = await heardNow().catch(() => []);
  await ctx.close();
  // What brotli would have sent of what came by settle, worked out now that nothing is measured.
  for (const q of net.squeezes.slice(0, squeezedBySettle)) {
    const n = await brotli(q.file, q.bytes);
    loaded.brotli += n;
    loaded.byKind[q.kind].brotli += n;
  }
  const per = (k) => win.gl.map((g) => g[k]);
  const busy = (k) => r1(((busy1[k] ?? 0) - (busy0[k] ?? 0)) * 1000 / wall);
  const top = profile ? topFunctions(profile, 15) : null;
  return {
    device,
    load: load(),
    ready: !!readyOk,
    errors,
    loadMs: { fcp: r1(loadOf.fcp), firstDraw: r1(loadOf.firstDraw), ready: r1(loadOf.ready), settled: r1(loadOf.settled), settleCapped: !settledOk },
    loaded,
    refused: [...net.refused],
    frames: {
      n: win.frames.length,
      perSecond: r1(win.frames.length / wall),
      p50: r1(quant(win.frames, 0.5)),
      p95: r1(quant(win.frames, 0.95)),
      worst: r1(Math.max(0, ...win.frames)),
      xrFrames: win.xr,
      workP50: r1(quant(win.work, 0.5)),
      workP95: r1(quant(win.work, 0.95)),
      // In a headset: the page's own frame (inside the session's callbacks), and the made-up headset's clear-value reads.
      xrWorkP50: r1(quant(win.xrWork.filter((x) => x > 0), 0.5)),
      xrWorkP95: r1(quant(win.xrWork.filter((x) => x > 0), 0.95)),
      iwerP50: r1(quant(win.iwer, 0.5)),
    },
    gl: {
      getParamsP50: quant(per("getParams"), 0.5),
      getParamStacks: win.paramStacks,
      callsP50: quant(per("calls").filter((c) => c > 0), 0.5),
      callsMax: Math.max(0, ...per("calls")),
      trisP50: quant(per("tris").filter((c) => c > 0), 0.5),
      trisMax: Math.max(0, ...per("tris")),
      uploads: sum(per("uploads")),
      uploadMB: r1(sum(per("uploadBytes")) / 1e6),
      uploadMs: r1(sum(per("uploadMs"))),
      uploadMax: r1(Math.max(0, ...per("uploadMax"))),
      links: sum(per("links")),
      linkMs: r1(sum(per("linkMs"))),
      bufMB: r1(sum(per("bufBytes")) / 1e6),
      live: win.live,
      liveTexMB: r1(win.live.texBytes / 1e6),
      made: win.made,
      kit: win.drawn,
      uploadsBy: Object.fromEntries(Object.entries(win.uploadsBy).sort((a, b) => b[1].n - a[1].n).slice(0, 8).map(([k, v]) => [k, { n: v.n, ms: r1(v.ms) }])),
    },
    longTasks: { n: win.long.length, ms: sum(win.long.map((l) => l.ms)), worst: Math.max(0, ...win.long.map((l) => l.ms)) },
    loaf: win.loaf.slice().sort((a, b) => b.ms - a.ms).slice(0, 5),
    // Chrome's own: milliseconds of each second the main thread spent.
    mainThreadMsPerS: { task: busy("TaskDuration"), script: busy("ScriptDuration"), layout: busy("LayoutDuration"), style: busy("RecalcStyleDuration") },
    scene: win.census,
    memory: { ...proc, heapMB: r1((heap?.usedSize ?? 0) / 1e6), nodes: m.Nodes, listeners: m.JSEventListeners, documents: m.Documents, frames: m.Frames },
    relays: { opened: relays.opened, open: relays.live.size, reqs: relays.reqs, closes: relays.closes, events: relays.events, subsOpen: relays.subs.size, byKind: relays.byKind, shapes: Object.fromEntries(Object.entries(relays.shapes).sort((a, b) => b[1].reqs - a[1].reqs).slice(0, 12).map(([k, v]) => [k, { reqs: v.reqs, relays: v.relays.size, distinct: v.values.size }])) },
    soak,
    heard: { beforePress: heardBefore, all: heardEnd.length, first: heardEnd[0] ?? null, last: heardEnd.at(-1) ?? null },
    profile: top,
    ...(raw ? { raw } : {}),
  };
}

/**
 * --from-load: FROM_LOAD seconds after the press, the arrival's long tasks from the first byte, each with the functions
 * that spent it (by self time, and by time inside them), read from a profile started before the page was asked for.
 */
async function arrival(device, fr, cdp, profileAt, pressedAt, errors) {
  await new Promise((ok) => setTimeout(ok, FROM_LOAD * 1000));
  const profile = (await cdp.send("Profiler.stop")).profile;
  const page = await fr.evaluate(() => ({ origin: performance.timeOrigin, now: performance.now(), long: window.__perf.long, loaf: window.__perf.loaf, xr: window.__perf.xrFrames, ready: window.__perf.ready, firstDraw: window.__perf.firstDraw }));
  // Each sample's time on the page's clock: the profile began at profileAt (wall), the page's clock at its timeOrigin.
  const byId = new Map(profile.nodes.map((x) => [x.id, x]));
  const parent = new Map();
  for (const x of profile.nodes) for (const c of x.children ?? []) parent.set(c, x.id);
  const name = (cf) => `${cf.functionName || "(anon)"} ${cf.url.split("/").pop()}:${cf.lineNumber + 1}`;
  const samples = [];
  let ts = profile.startTime;
  for (let i = 0; i < profile.samples.length; i++) {
    ts += profile.timeDeltas[i] ?? 0;
    samples.push({ at: profileAt - page.origin + (ts - profile.startTime) / 1000, id: profile.samples[i], us: profile.timeDeltas[i + 1] ?? 0 });
  }
  const spent = (from, to, n) => {
    const self = new Map(), inside = new Map();
    let total = 0;
    for (const s of samples) {
      if (s.at < from || s.at >= to) continue;
      total += s.us;
      const k = name(byId.get(s.id).callFrame);
      self.set(k, (self.get(k) ?? 0) + s.us);
      const seen = new Set();
      for (let id = s.id; id != null; id = parent.get(id)) {
        const cf = byId.get(id).callFrame;
        if (!cf.url) continue;
        const key = name(cf);
        if (seen.has(key)) continue;
        seen.add(key);
        inside.set(key, (inside.get(key) ?? 0) + s.us);
      }
    }
    const top = (m) => [...m.entries()].sort((a, b) => b[1] - a[1]).slice(0, n).map(([fn, us]) => ({ fn, ms: r1(us / 1000) }));
    return { ms: r1(total / 1000), self: top(self), inside: top(inside) };
  };
  const long = page.long.map((l) => ({ ...l, spent: spent(l.at, l.at + l.ms, 6) }));
  // Every frame's sockets (a shell's and its world's), on the drawing frame's clock.
  const socks = (await Promise.all(fr.page().frames().map((x) => x.evaluate(() => ({ origin: performance.timeOrigin, list: (window.__relayTimes ?? []).map((t) => ({ url: t.url, at: t.at, asked: Object.values(t.asked), waits: t.waits })) })).catch(() => null))))
    .filter(Boolean).flatMap((x) => { const d = x.origin - page.origin; return x.list.map((t) => ({ url: t.url, at: t.at + d, asked: t.asked.map((v) => v + d), waits: t.waits.map(([a, b]) => [a + d, b + d]) })); });
  // The page's own part of each wait: without the time its stand-in took to answer.
  const own = (t) => t.waits.map(([a, b]) => [a + (relayTakes(t.url) ?? 0), b]);
  const waits = socks.flatMap(own), asked = socks.flatMap((t) => t.asked), worst = [...waits].sort((a, b) => b[1] - b[0] - (a[1] - a[0]))[0];
  const first = (l) => (l.length ? Math.min(...l) : null), whole = (v) => (v == null ? null : Math.round(v));
  const relayTimes = {
    sockets: socks.length, openedAt: whole(first(socks.map((t) => t.at))), askedAt: whole(first(asked)), lastAskedAt: whole(asked.length ? Math.max(...asked) : null), relayMs: RELAY_MS, slowRelay: SLOW_RELAY ? `${SLOW_RELAY}:${SLOW_MS}` : null, readAt: whole(first(waits.map((w) => w[1]))), asked: asked.length, read: waits.length,
    waitMs: waits.length ? { median: whole(quant(waits.map(([a, b]) => b - a), 0.5)), worst: whole(worst[1] - worst[0]) } : null,
    beforeOpening: socks.length ? spent(0, first(socks.map((t) => t.at)), 12) : null, duringWorstWait: worst ? { from: whole(worst[0]), to: whole(worst[1]), ...spent(worst[0], worst[1], 12) } : null,
    list: socks.map((t) => ({ url: t.url, at: whole(t.at), asked: t.asked.map(whole), waits: t.waits.map(([a, b]) => [whole(a), whole(b - a)]) })),
  };
  const track = {
    device, load: load(), pressedAt: pressedAt == null ? null : Math.round(pressedAt), readyAt: page.ready == null ? null : Math.round(page.ready), firstDrawAt: page.firstDraw == null ? null : Math.round(page.firstDraw), endAt: Math.round(page.now), xrFrames: page.xr,
    long, longMs: sum(long.map((l) => l.ms)), loaf: page.loaf.slice().sort((a, b) => b.ms - a.ms).slice(0, 12),
    whole: spent(0, page.now, 25), relayTimes, errors,
  };
  track.raw = profile;
  return track;
}

/** The functions a CPU profile spent most time in, by self time. */
function topFunctions(profile, n) {
  const self = new Map();
  const dt = profile.timeDeltas;
  const byId = new Map(profile.nodes.map((x) => [x.id, x]));
  const t = new Map();
  for (let i = 0; i < profile.samples.length; i++) t.set(profile.samples[i], (t.get(profile.samples[i]) ?? 0) + (dt[i] ?? 0));
  for (const [id, us] of t) {
    const node = byId.get(id);
    const cf = node.callFrame;
    const key = `${cf.functionName || "(anon)"} ${cf.url.split("/").pop()}:${cf.lineNumber + 1}:${cf.columnNumber + 1}`;
    self.set(key, (self.get(key) ?? 0) + us);
  }
  const total = sum([...self.values()]);
  return [...self.entries()].sort((a, b) => b[1] - a[1]).slice(0, n).map(([k, us]) => ({ fn: k, ms: r1(us / 1000), share: r1((100 * us) / total) }));
}

const results = { live: LIVE, pressNothing: PRESS_NOTHING, dist: DIST, origin: ORIGIN, path: PATH, gpu, capped: CAPPED, seconds: SECONDS, runs: [] };
const watchdog = setTimeout(() => { console.error("perf: over the time allowed, stopped"); process.exit(2); }, (RUNS * WAYS.length * (SECONDS + 120 + SOAK * 65) + 120) * 1000);
watchdog.unref();
try {
  // A visit first that counts for nothing: Chrome's first page pays its own start (the graphics process, shader caches).
  if (!flag("no-warmup")) { const w = await visit("desk").catch((e) => ({ error: String(e) })); console.log(`warm-up visit done${w.error ? ` (${w.error})` : ""}`); }
  for (let run = 1; run <= RUNS; run++)
    for (const device of WAYS) {
      // --ab: each device without the --try script and with it, one after the other, so both meet the same machine.
      const r = await visit(device.replace(/\+try$/, ""), AB ? (device.endsWith("+try") ? TRY : null) : TRY);
      r.device = device;
      r.run = run;
      if (!FROM_LOAD && r.raw) {
        writeFileSync(`${OUT.replace(/\.json$/, "")}-${device}-${run}.frames-profile.json`, JSON.stringify(r.raw));
        delete r.raw;
      }
      if (FROM_LOAD) {
        if (OUT) writeFileSync(`${OUT.replace(/\.json$/, "")}-${device}-${run}.cpuprofile`, JSON.stringify(r.raw));
        delete r.raw;
        results.runs.push(r);
        console.log(`${device} run ${run} (load ${r.load}): ready at ${r.readyAt} ms, first draw ${r.firstDrawAt}, pressed ${r.pressedAt}, to ${r.endAt}; ${r.long.length} long tasks, ${r.longMs} ms; ${r.xrFrames} XR frames${r.errors.length ? `, ERRORS ${r.errors.length}` : ""}`);
        const t = r.relayTimes, by = (x) => (x ? `${x.ms} ms: ${x.inside.slice(0, 6).map((f) => `${f.fn} ${f.ms}`).join(" | ")}` : "-");
        console.log(`  relays: ${t.sockets} sockets, first opened at ${t.openedAt}, first asked ${t.askedAt}, last asked ${t.lastAskedAt}, first answer read ${t.readAt}; ${t.read} of ${t.asked} read, waited for the page ${t.waitMs ? `${t.waitMs.median} ms (worst ${t.waitMs.worst})` : "-"}\n    before opening: ${by(t.beforeOpening)}\n    in the worst wait: ${by(t.duringWorstWait)}`);
        for (const l of r.long) console.log(`  at ${String(l.at).padStart(6)} ms  ${String(l.ms).padStart(5)} ms   ${l.spent.inside.slice(0, 4).map((f) => `${f.fn} ${f.ms}`).join(" | ")}\n${" ".repeat(28)}self: ${l.spent.self.slice(0, 4).map((f) => `${f.fn} ${f.ms}`).join(" | ")}`);
        continue;
      }
      results.runs.push(r);
      console.log(`${device} run ${run} (load ${r.load}): ready ${r.loadMs.ready} ms${r.loadMs.settleCapped ? ` (settle capped at ${SETTLE_MOST} s)` : ""}, ${r.loaded.distinct} req ${r1(r.loaded.bytes / 1e6)} MB (br ${r1(r.loaded.brotli / 1e6)})${r.loaded.repeated ? ` + ${r.loaded.repeated} repeated (${r1(r.loaded.repeatedBytes / 1e6)} MB a cache would keep)` : ""}, frame p50 ${r.frames.p50} p95 ${r.frames.p95} ms, work p50 ${r.frames.workP50} ms${r.frames.xrWorkP50 ? ` (the page's headset frame ${r.frames.xrWorkP50}, p95 ${r.frames.xrWorkP95}; the made-up headset's reads ${r.frames.iwerP50})` : ""}, calls ${r.gl.callsP50}/${r.gl.callsMax}, tris ${r.gl.trisP50}, tex ${r.gl.live.tex} (${r.gl.liveTexMB} MB), progs ${r.gl.live.prog}, heap ${r.memory.heapMB} MB, renderer ${r.memory.rendererMB} MB, gpu ${r.memory.gpuMB} MB, main ${r.mainThreadMsPerS.task} ms/s, heard ${r.heard.all}, sockets ${r.relays.opened} reqs ${r.relays.reqs}${r.errors.length ? `, ERRORS ${r.errors.length}` : ""}`);
      if (r.profile) for (const p of r.profile) console.log(`    ${String(p.ms).padStart(8)} ms ${String(p.share).padStart(5)}%  ${p.fn}`);
    }
} finally {
  await browser.close();
}

if (FROM_LOAD) {
  if (OUT) writeFileSync(OUT, JSON.stringify(results, null, 1));
  process.exit(0);
}
// Each device across runs: the middle and the spread.
const spread = (xs) => { const v = xs.filter((x) => x != null); if (!v.length) return null; const s = [...v].sort((a, b) => a - b); return { mid: s[Math.floor(s.length / 2)], min: s[0], max: s.at(-1) }; };
results.summary = Object.fromEntries(WAYS.map((d) => {
  const rs = results.runs.filter((r) => r.device === d);
  const of = (f) => spread(rs.map(f));
  return [d, {
    readyMs: of((r) => r.loadMs.ready), firstDrawMs: of((r) => r.loadMs.firstDraw), fcpMs: of((r) => r.loadMs.fcp),
    requests: of((r) => r.loaded.requests), repeated: of((r) => r.loaded.repeated), MB: of((r) => r1(r.loaded.bytes / 1e6)), brotliMB: of((r) => r1(r.loaded.brotli / 1e6)),
    frameP50: of((r) => r.frames.p50), frameP95: of((r) => r.frames.p95), workP50: of((r) => r.frames.workP50), workP95: of((r) => r.frames.workP95), xrWorkP50: of((r) => r.frames.xrWorkP50), xrWorkP95: of((r) => r.frames.xrWorkP95), iwerP50: of((r) => r.frames.iwerP50),
    calls: of((r) => r.gl.callsP50), callsMax: of((r) => r.gl.callsMax), tris: of((r) => r.gl.trisP50),
    textures: of((r) => r.gl.live.tex), texMB: of((r) => r.gl.liveTexMB), programs: of((r) => r.gl.live.prog), buffers: of((r) => r.gl.live.buf),
    uploadsInWindow: of((r) => r.gl.uploads), linksInWindow: of((r) => r.gl.links),
    longTasks: of((r) => r.longTasks.n), mainMsPerS: of((r) => r.mainThreadMsPerS.task), scriptMsPerS: of((r) => r.mainThreadMsPerS.script),
    heapMB: of((r) => r.memory.heapMB), rendererMB: of((r) => r.memory.rendererMB), // The most of the renderer's samples: the window's end and each soak minute's (none within the window).
    rendererPeakMB: of((r) => Math.max(r.memory.rendererMB, ...r.soak.map((m) => m.rendererMB))), heard: of((r) => r.heard.all), gpuMB: of((r) => r.memory.gpuMB), nodes: of((r) => r.memory.nodes), listeners: of((r) => r.memory.listeners),
    sockets: of((r) => r.relays.opened), reqs: of((r) => r.relays.reqs), subsOpen: of((r) => r.relays.subsOpen),
    machineLoad: of((r) => r.load), errors: rs.reduce((a, r) => a + r.errors.length, 0),
  }];
}));
if (OUT) writeFileSync(OUT, JSON.stringify(results, null, 1));
console.log("\nsummary (middle [min..max] over runs)");
const fmt = (s) => (s ? (s.min === s.max ? `${s.mid}` : `${s.mid} [${s.min}..${s.max}]`) : "-");
for (const [d, s] of Object.entries(results.summary)) {
  console.log(`\n${d}`);
  for (const [k, v] of Object.entries(s)) console.log(`  ${k.padEnd(16)} ${typeof v === "number" ? v : fmt(v)}`);
}
