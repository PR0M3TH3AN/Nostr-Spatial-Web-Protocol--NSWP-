// The kit's draw budget, measured in a page (docs/backlog/quest-performance-kit.md, item 3, piece 2): in the made-up
// headset, at the world's arrival (or a spot given), standing still and facing each of four ways, the WebGL draws
// and triangles a frame and an eye, against 50 draws and 100,000 triangles an eye. Over budget, it names the ten
// biggest costs by draws (material, mesh, how many objects, triangles), the kit's own told apart by name.
//
// It counts as trials/perf.mjs counts (trials/lib/measure.mjs, `GL_COUNT`: each WebGL context's draw calls, wrapped in
// the page before anything of its own), so every GL draw is counted, the kit's menus and hands included. To name what
// drew, it wraps three.js's `onBeforeRender` and `onAfterRender` on the prototypes of the page's own three.js for the
// window alone (every draw between them is that object's), and puts them back after. Scenes are found through the hook
// three.js announces each one on (`__THREE_DEVTOOLS__`), or from the kit's console.
//
// In a trial, before the page is opened, then once the world is ready:
//
//   import { prepareDrawBudget, measureDrawBudget } from "./lib/draw-budget.mjs";
//   await prepareDrawBudget(ctx);                      // the counters, the made-up headset, the console watched
//   ...open the page, wait for the world's ready...
//   const budget = await measureDrawBudget(page);     // enters VR if it isn't in yet; { ok, text, facings, ... }
//   check("within the draw budget at the arrival", budget.ok, budget.text);
//
// `expectDrawBudget(page, opts)` is the same, throwing with the table when over. A world maker runs it alone with
// `npm run budget` (trials/draw-budget.mjs).
import { GL_COUNT, IWER } from "./measure.mjs";
import { BUDGET, KIT_NAMES, STEP_MS, consoleFaults, consoleRules, facingFigures, formatBudget, judgeBudget, measureFaults, measureRules } from "./draw-budget-judge.mjs";

export { BUDGET, STEP_MS, consoleRules, measureRules } from "./draw-budget-judge.mjs";

// In every page and frame, after GL_COUNT: which three.js object (and material) each draw is, while a window is on.
const BUDGET_INIT = `(() => {
  if (window.__budget) return;
  const B = window.__budget = { on: false, cur: null, mat: null, by: new Map(), loose: { calls: 0, tris: 0 }, scenes: [], views: 0, patched: [], installed: false };
  // three.js announces each scene it makes on this hook (a trial's own hook, set before or after, is listened to too).
  const seen = (e) => { const d = e && e.detail; if (d && d.isScene && !B.scenes.includes(d)) B.scenes.push(d); };
  const listen = (h) => { try { h && h.addEventListener && h.addEventListener("observe", seen); } catch {} };
  let hook = window.__THREE_DEVTOOLS__;
  if (hook) listen(hook);
  else { hook = new EventTarget(); listen(hook); }
  try { Object.defineProperty(window, "__THREE_DEVTOOLS__", { configurable: true, get: () => hook, set: (h) => { hook = h; listen(h); } }); } catch {}
  const triangles = (mode, count, n) => (mode === 4 ? count / 3 : mode === 5 || mode === 6 ? Math.max(0, count - 2) : 0) * (n || 1);
  const drew = (mode, count, n) => {
    if (!B.on) return;
    const t = triangles(mode, count, n);
    if (!B.cur) { B.loose.calls++; B.loose.tris += t; return; }
    let mats = B.by.get(B.cur);
    if (!mats) B.by.set(B.cur, (mats = new Map()));
    let r = mats.get(B.mat);
    if (!r) mats.set(B.mat, (r = { calls: 0, tris: 0 }));
    r.calls++; r.tris += t;
  };
  const wrapGl = (gl) => {
    if (!gl || gl.__budget) return gl;
    gl.__budget = true;
    const wrap = (name, at) => { const o = gl[name]; if (typeof o !== "function") return; gl[name] = function (...a) { at(a); return o.apply(this, a); }; };
    wrap("drawArrays", (a) => drew(a[0], a[2], 1));
    wrap("drawElements", (a) => drew(a[0], a[1], 1));
    wrap("drawArraysInstanced", (a) => drew(a[0], a[2], a[3]));
    wrap("drawElementsInstanced", (a) => drew(a[0], a[1], a[4]));
    wrap("drawRangeElements", (a) => drew(a[0], a[3], 1));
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
  // The views a headset frame draws: its viewer pose's, as the page asks for it.
  B.patchXr = () => {
    const F = globalThis.XRFrame;
    if (!F || F.prototype.__budget) return;
    F.prototype.__budget = true;
    const o = F.prototype.getViewerPose;
    F.prototype.getViewerPose = function (...a) { const p = o.apply(this, a); if (p && p.views && p.views.length) B.views = p.views.length; return p; };
  };
  B.patchXr();
})();`;

/** The made-up Quest 3 a trial measures in: both eyes drawn, each on its own (no multiview). */
const HEADSET = `${IWER}; window.__xr = new IWER.XRDevice(IWER.metaQuest3, { stereoEnabled: true }); window.__xr.installRuntime({ forceInstall: true }); window.__perf?.patchXr?.(); window.__budget?.patchXr?.();`;

const lines = new WeakMap();

/**
 * Before the page is opened: the counters in every page and frame of `ctx` (GL_COUNT and which object drew), the made-up
 * headset (`headset: false` for a trial that installs its own), and every console line kept, for the lines that fail
 * a world (`consoleRules`).
 */
export async function prepareDrawBudget(ctx, { headset = true } = {}) {
  await ctx.addInitScript(GL_COUNT);
  await ctx.addInitScript(BUDGET_INIT);
  if (headset) await ctx.addInitScript(HEADSET);
  if (!lines.has(ctx)) {
    const kept = [];
    lines.set(ctx, kept);
    ctx.on("console", (m) => kept.push(m.text()));
  }
  return ctx;
}

/** The frame that draws: the one whose page made a WebGL context (a world framed in BitPortal's shell, say). */
export async function drawingFrame(page) {
  for (const fr of page.frames()) if (await fr.evaluate(() => (window.__perf?.made.ctx ?? 0) > 0 && !!(window.__nswpTest || window.__bitportalTest)).catch(() => false)) return fr;
  for (const fr of page.frames()) if (await fr.evaluate(() => (window.__perf?.made.ctx ?? 0) > 0).catch(() => false)) return fr;
  return page.mainFrame();
}

const until = async (page, ask, ms) => {
  const end = Date.now() + ms;
  for (;;) {
    const got = await Promise.resolve().then(ask).catch(() => null);
    if (got || Date.now() > end) return got;
    await page.waitForTimeout(100);
  }
};

/** Whether the made-up headset is in a session, in any frame, or the world says it is presenting. */
export const inHeadset = async (page, fr) => {
  for (const f of page.frames()) if (await f.evaluate(() => !!window.__xr?.activeSession).catch(() => false)) return true;
  return !!(await fr.evaluate(() => window.__nswpTest?.state?.xr === "presenting").catch(() => false));
};

/**
 * Into the made-up headset as a visitor goes: a real mouse press on Enter VR in the kit's bar (the menu brought up for
 * it where the bar doesn't show it), then waiting for the session. True once in.
 */
export async function enterHeadset(page, fr = null) {
  fr ??= await drawingFrame(page);
  if (await inHeadset(page, fr)) return true;
  const enter = () => page.locator("nswp-hud").getByRole("button", { name: /Enter VR/ }).first();
  let box = await enter().boundingBox({ timeout: 8000 }).catch(() => null);
  if (!box) {
    await fr.evaluate(() => window.__nswpTest?.hud?.setOpen?.(true)).catch(() => {});
    box = await enter().boundingBox({ timeout: 8000 }).catch(() => null);
  }
  if (box) await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
  return !!(await until(page, () => inHeadset(page, fr), 30000));
}

/** Turn the made-up headset's head `deg` to the left of where the visitor stands facing (every frame that has one). */
const turnHead = async (page, deg) => {
  let turned = false;
  for (const f of page.frames())
    turned =
      (await f
        .evaluate((d) => {
          const xr = window.__xr;
          if (!xr?.quaternion?.set) return false;
          const a = (d * Math.PI) / 180;
          xr.quaternion.set(0, Math.sin(a / 2), 0, Math.cos(a / 2));
          return true;
        }, deg)
        .catch(() => false)) || turned;
  return turned;
};

// In the drawing frame: three.js's render hooks wrapped, on every three.js the page's scenes are made of.
const INSTALL = () => {
  const B = window.__budget;
  if (!B) return { error: "no counters in this page" };
  if (B.installed) return { roots: B.scenes.length, objects: 0, materials: 0 };
  const roots = [...B.scenes];
  let top = window.__nswpTest?.console?.group;
  while (top?.parent) top = top.parent;
  if (top && !roots.includes(top)) roots.push(top);
  for (const s of window.__sweepScenes ?? []) if (!roots.includes(s)) roots.push(s);
  // The furthest prototype that has its own onBeforeRender: three.js's Object3D (or Material) itself.
  const base = (o) => {
    let p = Object.getPrototypeOf(o);
    let b = null;
    while (p && p !== Object.prototype) {
      if (Object.prototype.hasOwnProperty.call(p, "onBeforeRender")) b = p;
      p = Object.getPrototypeOf(p);
    }
    return b;
  };
  const objects = new Set();
  const materials = new Set();
  for (const r of roots) {
    const b = base(r);
    if (b) objects.add(b);
    let found = null;
    try {
      r.traverse((o) => {
        if (!found && o.material) found = Array.isArray(o.material) ? o.material[0] : o.material;
      });
    } catch {}
    const m = found && base(found);
    if (m) materials.add(m);
  }
  for (const p of objects) {
    const before = p.onBeforeRender;
    const after = p.onAfterRender;
    p.onBeforeRender = function (renderer, scene, camera, geometry, material) {
      if (B.on && !this.isScene) {
        B.cur = this;
        B.mat = material;
      }
      return before.apply(this, arguments);
    };
    p.onAfterRender = function () {
      if (!this.isScene) B.cur = null;
      return after.apply(this, arguments);
    };
    B.patched.push([p, "onBeforeRender", before], [p, "onAfterRender", after]);
  }
  // A world's object with an onBeforeRender of its own is still named, by its material's.
  for (const p of materials) {
    const before = p.onBeforeRender;
    p.onBeforeRender = function (renderer, scene, camera, geometry, object) {
      if (B.on) {
        B.cur = object;
        B.mat = this;
      }
      return before.apply(this, arguments);
    };
    B.patched.push([p, "onBeforeRender", before]);
  }
  B.installed = true;
  return { roots: roots.length, objects: objects.size, materials: materials.size };
};

const UNINSTALL = () => {
  const B = window.__budget;
  if (!B) return;
  B.on = false;
  B.cur = null;
  for (const [p, key, was] of B.patched.reverse()) p[key] = was;
  B.patched = [];
  B.installed = false;
};

const START = () => {
  const P = window.__perf;
  const B = window.__budget;
  P.gl = [];
  B.by = new Map();
  B.loose = { calls: 0, tris: 0 };
  B.views = 0;
  B.cur = null;
  B.on = true;
};

const READ = (kitSource) => {
  const P = window.__perf;
  const B = window.__budget;
  B.on = false;
  B.cur = null;
  const kit = new RegExp(kitSource);
  const rows = [];
  for (const [o, mats] of B.by) {
    let isKit = false;
    const named = [];
    for (let p = o; p; p = p.parent) {
      if (!p.name) continue;
      if (kit.test(p.name)) isKit = true;
      named.push(p.name);
    }
    const mesh = [o.name || o.type || "?", ...(o.name ? named.slice(1) : named).slice(0, 2)].join(" < ");
    for (const [m, r] of mats) rows.push({ kit: isKit, material: m ? `${m.type || "Material"}${m.name ? ` "${m.name}"` : ""}` : "(none)", mesh, id: o.id ?? o.uuid, calls: r.calls, tris: r.tris });
  }
  const kitViews = window.__nswpTest?.drawn?.()?.views ?? null;
  return {
    frames: P.gl.map((g) => ({ calls: g.calls, tris: g.tris })),
    rows,
    loose: { ...B.loose },
    views: B.views || null,
    kitViews,
    live: { prog: P.live.prog, tex: P.live.tex },
  };
};

/** Every performance measure (and mark that carries a duration in its detail) in each frame of the page. */
const measuresOf = async (page) => {
  const all = [];
  for (const f of page.frames())
    all.push(
      ...(await f
        .evaluate(() => [
          ...performance.getEntriesByType("measure").map((e) => ({ name: e.name, duration: e.duration })),
          ...performance
            .getEntriesByType("mark")
            .map((e) => ({ name: e.name, duration: Number(e.detail?.ms ?? e.detail?.duration) }))
            .filter((e) => Number.isFinite(e.duration)),
        ])
        .catch(() => [])),
    );
  return all;
};

const FACINGS = ["ahead", "left", "behind", "right"];

/**
 * The budget measured: `page` is a world's page, opened in a context `prepareDrawBudget` readied, its world ready.
 *
 *   at       "arrival" (the default: where the world put the visitor), or `{ x, z, yaw }` (`__nswpTest.teleport` and
 *            `face`: yaw in degrees to the left of -Z), or `[x, z, yaw]`
 *   then     a script run in the drawing frame once there, awaited, before the settle (to stand somewhere a world's own
 *            way, or open something)
 *   draws    the budget's draws an eye (50); tris its triangles an eye (100,000)
 *   seconds  how long each of the four facings is counted (3), after `settle` seconds standing still (0.7)
 *   stepMs   the longest a settleScenery merge step may take (16): the default console and measure rules
 *   consoleRules, measureRules   the lines and measures that fail the world (`consoleRules(stepMs)`,
 *            `measureRules(stepMs)` by default; `[]` for none)
 *   headset  true (the default): measured in the made-up headset, entered by a press if it isn't in a session yet;
 *            false measures the page as it is, turning by `__nswpTest.face`
 *   top      how many of the biggest costs are named (10); costs: true names them even when within
 *
 * Returns `{ ok, faults, facings, verdict, where, hooked, thenSaid, text }`: `text` is the table `npm run budget` prints.
 */
export async function measureDrawBudget(page, opts = {}) {
  const { at = "arrival", then = null, draws = BUDGET.draws, tris = BUDGET.tris, seconds = 3, settle = 0.7, stepMs = STEP_MS, headset = true, top = 10, costs = false } = opts;
  const cRules = opts.consoleRules ?? consoleRules(stepMs);
  const mRules = opts.measureRules ?? measureRules(stepMs);
  const faults = [];
  const ctx = page.context();
  if (!lines.has(ctx)) {
    // Not readied: the lines from here on are kept, and nothing before.
    const kept = [];
    lines.set(ctx, kept);
    page.on("console", (m) => kept.push(m.text()));
  }
  const fr = await drawingFrame(page);
  if (!(await fr.evaluate(() => !!window.__perf && !!window.__budget).catch(() => false))) {
    const text = "draw budget: the counters aren't in this page: call prepareDrawBudget(context) before the page is opened";
    return { ok: false, faults: [text], facings: [], verdict: null, where: page.url(), text };
  }
  let xr = false;
  if (headset) {
    xr = await enterHeadset(page, fr);
    if (!xr) faults.push("the made-up headset could not be entered (no Enter VR pressed, or no session began in 30 s): measured as the page stands");
  }
  await fr.evaluate(() => window.__budget?.patchXr?.()).catch(() => {});
  const spot = Array.isArray(at) ? { x: at[0], z: at[1], yaw: at[2] } : at && typeof at === "object" ? at : null;
  if (spot) {
    const stood = await fr
      .evaluate(({ x, z, yaw }) => {
        const t = window.__nswpTest;
        if (typeof t?.teleport !== "function") return false;
        t.teleport(x, z);
        if (yaw != null && typeof t.face === "function") t.face(yaw, 0);
        return true;
      }, spot)
      .catch(() => false);
    if (!stood) faults.push(`could not stand at ${spot.x}, ${spot.z}: this page has no __nswpTest.teleport`);
  }
  let thenSaid;
  if (then) thenSaid = await fr.evaluate(then).catch((e) => void faults.push(`the "then" script failed: ${String(e).slice(0, 200)}`));
  const hooked = await fr.evaluate(INSTALL).catch((e) => ({ error: String(e).slice(0, 200) }));
  const facings = [];
  try {
    for (let q = 0; q < 4; q++) {
      if (xr) await turnHead(page, q * 90);
      else await fr.evaluate(([yaw, d]) => window.__nswpTest?.face?.(yaw + d, 0), [spot?.yaw ?? 0, q * 90]).catch(() => {});
      await page.waitForTimeout(settle * 1000);
      await fr.evaluate(START);
      await page.waitForTimeout(seconds * 1000);
      const got = await fr.evaluate(READ, KIT_NAMES.source);
      const views = got.views ?? got.kitViews ?? 1;
      facings.push({ ...facingFigures({ label: FACINGS[q], frames: got.frames, views, live: got.live, rows: got.rows, loose: got.loose, top }), viewsFrom: got.views ? "the headset's viewer pose" : got.kitViews ? "the kit's drawn()" : "not known: taken as 1" });
    }
  } finally {
    await fr.evaluate(UNINSTALL).catch(() => {});
    if (xr) await turnHead(page, 0);
  }
  const verdict = judgeBudget(facings, { draws, tris });
  faults.push(...consoleFaults(lines.get(ctx) ?? [], cRules), ...measureFaults(await measuresOf(page), mRules));
  const place = spot ? `standing at x ${spot.x}, z ${spot.z}${spot.yaw != null ? `, facing ${spot.yaw}°` : ""}` : "at the arrival";
  const where = `${fr.url()} ${xr ? "in a made-up Quest 3 (iwer, both eyes, no multiview)" : "as the page stands (not in a headset)"}, ${place}, ${seconds} s each way after ${settle} s still`;
  const notes = [];
  if (hooked?.error || !hooked?.roots) notes.push(`no three.js scene was found in the drawing frame (${hooked?.error ?? "none announced"}): every draw is under "no three.js object"`);
  let text = formatBudget({ where, facings, verdict, faults, costs });
  if (notes.length) text += `\nnote: ${notes.join("; ")}`;
  return { ok: verdict.ok && faults.length === 0, faults: [...verdict.faults, ...faults], facings, verdict, where, hooked, thenSaid, text };
}

/** `measureDrawBudget`, throwing with its table when the world is over the budget or a fault is found. */
export async function expectDrawBudget(page, opts = {}) {
  const r = await measureDrawBudget(page, opts);
  if (!r.ok) throw new Error(r.text);
  return r;
}
