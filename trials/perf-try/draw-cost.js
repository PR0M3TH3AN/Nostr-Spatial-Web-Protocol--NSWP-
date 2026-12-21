// What each draw costs on the main thread: the time from three's onBeforeRender to onAfterRender of each object
// (its program, uniforms, buffers and the draw call), summed by object over 4 s, a frame's share.
(async () => {
  const sc = (window.__seen?.scenes ?? []).sort((a, b) => b.children.length - a.children.length)[0];
  if (!sc) return { error: "no scene" };
  const label = (o) => { const p = []; for (let x = o; x && p.length < 3; x = x.parent) p.push(x.name || x.type); const m = Array.isArray(o.material) ? o.material[0] : o.material; return p.join(" < ") + " | " + (m?.type || "") + (m?.name ? ` "${m.name}"` : ""); };
  const cost = new Map(); let t0 = 0; const wrapped = [];
  sc.traverse((o) => {
    if (!(o.isMesh || o.isSprite || o.isLine || o.isPoints)) return;
    const b = o.onBeforeRender, a = o.onAfterRender, own = [Object.hasOwn(o, "onBeforeRender"), Object.hasOwn(o, "onAfterRender")];
    o.onBeforeRender = function (...x) { b.apply(this, x); t0 = performance.now(); };
    o.onAfterRender = function (...x) { const t = performance.now() - t0; a.apply(this, x); const k = label(this); const c = cost.get(k) ?? { ms: 0, n: 0 }; c.ms += t; c.n++; cost.set(k, c); };
    wrapped.push({ o, b, a, own });
  });
  const P = window.__perf; const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  await wait(800); cost.clear(); const f0 = P.xrFrames?.length ?? 0; const r0 = performance.now(); await wait(4000);
  const frames = (P.xrFrames?.length ?? 0) - f0 || Math.round((performance.now() - r0) / 13.9);
  for (const { o, b, a, own } of wrapped) { if (own[0]) o.onBeforeRender = b; else delete o.onBeforeRender; if (own[1]) o.onAfterRender = a; else delete o.onAfterRender; }
  const rows = [...cost].map(([k, c]) => ({ k, usPerFrame: +(c.ms / frames * 1000).toFixed(1), drawsPerFrame: +(c.n / frames).toFixed(2), usPerDraw: +(c.ms / c.n * 1000).toFixed(1) })).sort((x, y) => y.usPerFrame - x.usPerFrame);
  const total = rows.reduce((s, r) => s + r.usPerFrame, 0);
  return { frames, totalUsPerFrame: +total.toFixed(0), draws: +rows.reduce((s, r) => s + r.drawsPerFrame, 0).toFixed(1), rows };
})()
