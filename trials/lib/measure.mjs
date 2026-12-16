// What the trials that measure a world share (trials/perf.mjs, trials/draw-budget.mjs): moved here from perf.mjs as
// they were, so both count the same way. WebGL's own counts made in the page (`GL_COUNT`), the made-up headset's
// script (`IWER`), the file types and content rules a build folder is served with, and the flags' reader.
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { ROOT as NSWP, siteRules } from "../lib.mjs";

/** A flag's value: `--name=value`, `--name` alone is "1", absent is `dflt`. */
export const flag = (name, dflt) => {
  const a = process.argv.find((x) => x === `--${name}` || x.startsWith(`--${name}=`));
  if (!a) return dflt;
  return a.includes("=") ? a.slice(a.indexOf("=") + 1) : "1";
};
/** The types a built site is served with, by extension. */
export const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".mjs": "text/javascript; charset=utf-8", ".json": "application/json", ".css": "text/css", ".png": "image/png", ".jpg": "image/jpeg", ".svg": "image/svg+xml", ".glb": "model/gltf-binary", ".ogg": "audio/ogg", ".opus": "audio/ogg", ".webp": "image/webp", ".wav": "audio/wav", ".mp3": "audio/mpeg", ".m4a": "audio/mp4", ".woff2": "font/woff2", ".wasm": "application/wasm", ".txt": "text/plain", ".ktx2": "image/ktx2", ".bin": "application/octet-stream" };
/** The made-up headset (iwer), as a script for a page: `${IWER}; window.__xr = new IWER.XRDevice(...)`. */
export const IWER = readFileSync(join(NSWP, "node_modules", "iwer", "build", "iwer.min.js"), "utf8");
/**
 * A build folder's own content rules, for each path (`rules(url.pathname)`): this checkout's sites through the kit's reader;
 * another's (BitPortal's) from its vercel.json, with its rewrites (`rules.rewrite(path)`). None for a live site.
 */
export const contentRules = (dist, live) => {
  if (live) return () => ({});
  if (!existsSync(join(dist, "vercel.json"))) return siteRules(dist);
  const v = JSON.parse(readFileSync(join(dist, "vercel.json"), "utf8"));
  const kept = (v.headers ?? []).map((r) => ({ fits: new RegExp(`^${r.source}$`), headers: Object.fromEntries((r.headers ?? []).filter((h) => !/^cache-control$/i.test(h.key)).map((h) => [h.key, h.value])) }));
  const rewrites = (v.rewrites ?? []).map((r) => ({ fits: new RegExp(`^${r.source}/?$`), to: r.destination }));
  const fn = (p) => Object.assign({}, ...kept.filter((r) => r.fits.test(p)).map((r) => r.headers));
  fn.rewrite = (p) => rewrites.find((r) => r.fits.test(p))?.to ?? p;
  return fn;
};

// In every page and frame, before anything of the page's own: WebGL's own counts, frames, long tasks.
export const GL_COUNT = `(() => {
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
