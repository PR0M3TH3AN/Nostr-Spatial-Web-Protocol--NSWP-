// What each draw costs on the main thread: the time from three's onBeforeRender to onAfterRender of each object
// (its program, uniforms, buffers and the draw call), summed by object over 4 s, a frame's share. A headset draws an
// object once for each eye, and each is counted, as perf.mjs's `calls` are.
//
// In a headset give it with --then, never --try: --try runs before Enter VR is pressed, so what it reads is the flat page
// (runner job 63d, 2026-12-21, was that: no controllers, and no headset frame).
//
// A frame is one of the page's own: in a headset `__perf.xrFrames` (a count), flat one of its animation frames. Up to
// 2026-12-21 this read `xrFrames.length`, which is undefined, and fell back to 72 frames a second on a page drawing
// uncapped: every figure of runner job 63d's `--try` rows is too high by the page's rate over 72.
//
// Every scene drawn is read, and what is made after the start is wrapped too (looked for each 250 ms). It says whether
// the made-up controllers were there: the session's input sources, and the world's own `xrHands` where it has one.
// `windows` is each doorway's picture window as it stood at the end: how much of its full picture shows (one that shows
// any draws itself, window-batch.ts), how far it is, and whether it is ahead of the visitor.
(async () => {
  const seen = window.__seen?.scenes ?? [];
  if (!seen.length) return { error: "no scene" };
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  // In a headset run (perf.mjs puts `__xr` there), only a session's own frames count: without one this is a flat page.
  if (window.__xr) { const x0 = window.__perf.xrFrames; await wait(500); if (window.__perf.xrFrames === x0) return { error: "no headset frames: run this with --then (after Enter VR), not --try (before it)" }; }
  const label = (o) => { const p = []; for (let x = o; x && p.length < 3; x = x.parent) p.push(x.name || x.type); const m = Array.isArray(o.material) ? o.material[0] : o.material; return p.join(" < ") + " | " + (m?.type || "") + (m?.name ? ` "${m.name}"` : ""); };
  const cost = new Map(), wrapped = new Map();
  let t0 = 0, flat = 0, counting = true;
  const wrap = () => { for (const sc of seen) sc.traverse((o) => {
    if (!(o.isMesh || o.isSprite || o.isLine || o.isPoints) || wrapped.has(o)) return;
    const b = o.onBeforeRender, a = o.onAfterRender, own = [Object.hasOwn(o, "onBeforeRender"), Object.hasOwn(o, "onAfterRender")];
    o.onBeforeRender = function (...x) { b.apply(this, x); t0 = performance.now(); };
    o.onAfterRender = function (...x) { const t = performance.now() - t0; a.apply(this, x); const k = label(this); const c = cost.get(k) ?? { ms: 0, n: 0, objects: new Set() }; c.ms += t; c.n++; c.objects.add(this); cost.set(k, c); };
    wrapped.set(o, { b, a, own });
  }); };
  const tick = () => { flat++; if (counting) requestAnimationFrame(tick); };
  wrap();
  await wait(800); wrap(); cost.clear();
  const xr0 = window.__perf.xrFrames, r0 = performance.now(); flat = 0; requestAnimationFrame(tick);
  for (let i = 0; i < 16; i++) { await wait(250); wrap(); }
  const s = (performance.now() - r0) / 1000, xr = window.__perf.xrFrames - xr0, frames = xr || flat;
  counting = false;
  for (const [o, { b, a, own }] of wrapped) { if (own[0]) o.onBeforeRender = b; else delete o.onBeforeRender; if (own[1]) o.onAfterRender = a; else delete o.onAfterRender; }
  const rows = [...cost].map(([k, c]) => ({ k, usPerFrame: +(c.ms / frames * 1000).toFixed(1), drawsPerFrame: +(c.n / frames).toFixed(2), objects: c.objects.size, usPerDraw: +(c.ms / c.n * 1000).toFixed(1) })).sort((x, y) => y.usPerFrame - x.usPerFrame);
  const sources = [...(window.__xr?.activeSession?.inputSources ?? [])].map((x) => ({ hand: x.handedness, mode: x.targetRayMode, grip: !!x.gripSpace, profile: x.profiles?.[0] }));
  const windows = [];
  for (const sc of seen) { const cam = []; sc.traverse((o) => { if (o.isPerspectiveCamera) cam.push(o); }); const c = cam[0]; sc.traverse((o) => {
    const u = o.material?.uniforms; if (o.parent?.name !== "portal" || !u?.useMask) return;
    let shown = true; for (let x = o; x; x = x.parent) shown &&= x.visible;
    const e = o.matrixWorld.elements, w = c?.matrixWorld.elements;
    const d = w ? [e[12] - w[12], e[13] - w[13], e[14] - w[14]] : null;
    const pick = {}; for (const [n, v] of Object.entries(u)) if (typeof v.value === "number") pick[n] = +v.value.toFixed(3);
    windows.push({ shown, m: d && +Math.hypot(...d).toFixed(1), ahead: d && -(d[0] * w[8] + d[1] * w[9] + d[2] * w[10]) > 0, uniforms: pick });
  }); }
  const names = new Set(); for (const sc of seen) sc.traverse((o) => { if (/held|controller|hand/i.test(o.name || "")) names.add(`${o.name}${o.visible ? "" : " (hidden)"}`); });
  return { frames, perSecond: +(frames / s).toFixed(0), counted: xr ? "headset" : "flat", scenes: seen.length,
    totalUsPerFrame: +rows.reduce((t, r) => t + r.usPerFrame, 0).toFixed(0), draws: +rows.reduce((t, r) => t + r.drawsPerFrame, 0).toFixed(1),
    sources, hands: window.__nswpTest?.xrHands?.().hands.map((h) => ({ ray: h.rayShown, grip: h.gripShown })) ?? null, heldNames: [...names].slice(0, 30), windows, rows };
})()
