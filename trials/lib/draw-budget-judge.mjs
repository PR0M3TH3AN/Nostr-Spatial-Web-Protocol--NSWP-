// The draw budget's arithmetic, with nothing of a browser in it (trials/lib/draw-budget.mjs measures; this judges and
// prints): the budget, each facing's figures a frame and an eye, the biggest costs by draws, and the console lines and
// performance measures that fail a world. Tested in packages/core/test/draw-budget-trial.test.ts.
//
// The budget (docs/backlog/quest-performance-kit.md, item 3): at the arrival, 50 draws and 100,000 triangles for each
// eye. That is per view: a headset without multiview draws each eye on its own, so a frame's GL calls are about twice
// an eye's. The kit counts every GL draw, its own menus and hands included: a world can't hide a cost in the kit, nor
// the kit one in a world.

/** The kit's budget at the arrival, for each eye (each view drawn). */
export const BUDGET = Object.freeze({ draws: 50, tris: 100_000 });

/**
 * A shader or WebGL line in a page's console: a program three couldn't make, a GL error, the browser's WebGL word, or
 * three's own warning about either. Only errors and warnings count: a world logging the word "shader" isn't a fault.
 */
export const SHADER_LINE = /THREE\.WebGLProgram|Shader Error|GL_INVALID|WebGL: |shader/i;

/** Whether a console line, of a type ("error", "warning", "log", …), is a shader or WebGL line that fails the run. */
export function isShaderLine(text, type) {
  return (type === "error" || type === "warning") && SHADER_LINE.test(String(text));
}

/**
 * The run's exit code: 3 on any shader or WebGL line, whatever the draws (the count is of a page not drawing what it
 * means to); 2 when no facing counted a frame; otherwise 0 within the budget and 1 over it or failing.
 */
export function budgetExit({ shaderLines = [], facings = [], ok = false }) {
  if (shaderLines.length) return 3;
  if (!facings.some((f) => f.frames)) return 2;
  return ok ? 0 : 1;
}

/** The longest a merge step of `settleScenery` may hold the page, in ms, by default. */
export const STEP_MS = 16;

/**
 * What the kit draws of its own, told by name: anything under (or itself) an object named `nswp-…` (the console, the
 * menu on the arm, held hands and controllers, the said line), or one of the kit's panels and marks. A world's object
 * named the same is counted as the kit's: the label is a help to reading, never what is judged.
 */
export const KIT_NAMES = /^(nswp-.*|panels|keyboard|library|captions-in-scene|floor-marks|door-offers)$/;

/** A list's value at the quantile `q` (0.5 the median), or null for an empty list. */
export const quant = (xs, q) => {
  if (!xs.length) return null;
  const s = [...xs].sort((a, b) => a - b);
  return s[Math.min(s.length - 1, Math.floor(q * s.length))];
};

/** A frame's figure for one eye: the frame's over the views it drew (1 when the views aren't known). */
export const perEye = (n, views) => (n == null ? null : Math.round((n / Math.max(1, views || 1)) * 10) / 10);

/**
 * The costs drawn in one facing, grouped and ranked by draws a frame. `rows` are what the page counted, one for each
 * object and material drawn (`{ kit, material, mesh, id, calls, tris }`, over the whole facing); `frames` how many frames
 * drew anything in it. Objects alike are one row: the same material and the same name, digits in names taken as one
 * (`pew-3` and `pew-12` are `pew-#`), with how many objects there were. `loose` is what was drawn by no three.js object
 * of the page's (shadow maps, a pass of the renderer's own, another engine's page): one row of its own.
 */
export function rankCosts(rows, frames, { top = 10, loose = null, views = 1 } = {}) {
  const n = Math.max(1, frames || 1);
  const groups = new Map();
  for (const r of rows) {
    const mesh = String(r.mesh ?? "").replace(/\d+/g, "#");
    const key = `${r.kit ? "kit" : "world"}\u0000${r.material}\u0000${mesh}`;
    const g = groups.get(key) ?? { whose: r.kit ? "kit" : "world", material: r.material, mesh, ids: new Set(), calls: 0, tris: 0 };
    g.ids.add(r.id ?? `${key}\u0000${g.ids.size}`);
    g.calls += r.calls;
    g.tris += r.tris;
    groups.set(key, g);
  }
  const out = [...groups.values()].map((g) => ({ whose: g.whose, material: g.material, mesh: g.mesh, objects: g.ids.size, calls: g.calls, tris: g.tris }));
  if (loose && loose.calls > 0) out.push({ whose: "none", material: "-", mesh: "(no three.js object: shadow maps, the renderer's own passes, another engine)", objects: 0, calls: loose.calls, tris: loose.tris });
  return out
    .map((g) => ({ ...g, calls: Math.round((g.calls / n) * 10) / 10, tris: Math.round(g.tris / n), perEye: perEye(g.calls / n, views) }))
    .sort((a, b) => b.calls - a.calls || b.tris - a.tris || a.mesh.localeCompare(b.mesh))
    .slice(0, top);
}

/**
 * One facing's figures from what the page counted in it: `frames` each frame's `{ calls, tris }` (frames that drew
 * nothing left out), `views` the views a frame drew (a headset's eyes), `live` the WebGL programs and textures alive at
 * its end, `rows` and `loose` as `rankCosts` takes them.
 */
export function facingFigures({ label, frames = [], views = 1, live = {}, rows = [], loose = null, top = 10 }) {
  const drew = frames.filter((f) => f.calls > 0);
  const calls = quant(drew.map((f) => f.calls), 0.5);
  const tris = quant(drew.map((f) => f.tris), 0.5);
  return {
    label,
    frames: drew.length,
    views: views || 1,
    calls,
    callsMax: drew.length ? Math.max(...drew.map((f) => f.calls)) : null,
    tris,
    trisMax: drew.length ? Math.max(...drew.map((f) => f.tris)) : null,
    eye: { calls: perEye(calls, views), tris: perEye(tris, views) },
    programs: live.prog ?? null,
    textures: live.tex ?? null,
    top: rankCosts(rows, drew.length, { top, loose, views }),
  };
}

/**
 * The budget judged over the facings: each facing's middle frame, for one eye, against `draws` and `tris`. The worst
 * facing is the one with the most draws an eye (then triangles). Over in any facing fails; a facing that drew no frame
 * at all fails too (nothing was measured there).
 */
export function judgeBudget(facings, { draws = BUDGET.draws, tris = BUDGET.tris } = {}) {
  const faults = [];
  for (const f of facings) {
    if (!f.frames) faults.push(`${f.label}: no frame was drawn in the window, so nothing was measured`);
    else {
      if (f.eye.calls > draws) faults.push(`${f.label}: ${f.eye.calls} draws an eye, over the budget of ${draws}`);
      if (f.eye.tris > tris) faults.push(`${f.label}: ${fmt(f.eye.tris)} triangles an eye, over the budget of ${fmt(tris)}`);
    }
  }
  const measured = facings.filter((f) => f.frames);
  const worst = measured.length ? measured.reduce((w, f) => (f.eye.calls > w.eye.calls || (f.eye.calls === w.eye.calls && f.eye.tris > w.eye.tris) ? f : w)) : null;
  return { ok: faults.length === 0, faults, worst, budget: { draws, tris } };
}

/**
 * The console lines that fail a world by default, for `settleScenery` (three.ts, the kit's merging of still scenery):
 * a merged piece that moved after merging, and a merge step that held the page longer than `stepMs`. A rule with
 * `over` fails only where its pattern's first group, a number, is more than `over`.
 *
 *   settleScenery: "lamp-3" moved after merging; keepApart() it
 *   settleScenery: merge step 23.4 ms (cell 2,0)
 */
export const consoleRules = (stepMs = STEP_MS) => [
  { name: "a piece of merged scenery moved after merging (settleScenery)", pattern: /^settleScenery:.*moved after merging/ },
  { name: `a merge step held the page longer than ${stepMs} ms (settleScenery)`, pattern: /^settleScenery:.*\bstep\b\D*?(\d+(?:\.\d+)?)\s*ms/, over: stepMs },
];

/** The performance measures that fail a world by default: one named `settleScenery…` longer than `stepMs`. */
export const measureRules = (stepMs = STEP_MS) => [{ name: `a settleScenery measure longer than ${stepMs} ms`, pattern: /^settleScenery/, over: stepMs }];

/** Which of `lines` (the page's console, as text) break which of `rules`: one fault for each line that does. */
export function consoleFaults(lines, rules) {
  const faults = [];
  for (const line of lines)
    for (const rule of rules) {
      const m = rule.pattern.exec(line);
      if (!m) continue;
      if (rule.over != null && !(Number(m[1]) > rule.over)) continue;
      faults.push(`${rule.name}: ${line.slice(0, 200)}`);
    }
  return faults;
}

/** Which of the page's performance `measures` (`{ name, duration }`) break which of `rules`. */
export function measureFaults(measures, rules) {
  const faults = [];
  for (const m of measures)
    for (const rule of rules) if (rule.pattern.test(m.name) && !(rule.over != null && !(m.duration > rule.over))) faults.push(`${rule.name}: "${m.name}" ${Math.round(m.duration * 10) / 10} ms`);
  return faults;
}

const fmt = (n) => (n == null ? "-" : Math.round(n).toLocaleString("en-GB"));
const pad = (s, n) => String(s).padStart(n);
const padEnd = (s, n) => (String(s).length > n ? `${String(s).slice(0, n - 1)}…` : String(s).padEnd(n));

/**
 * The result as a world maker reads it: a row for each facing (a frame, and an eye), the worst, the verdict, and where
 * over (or always, with `costs: true`) the biggest costs by draws in the worst facing.
 */
export function formatBudget({ where, facings, verdict, faults = [], costs = false }) {
  const views = facings.find((f) => f.frames)?.views ?? 1;
  const out = [];
  out.push(`draw budget: ${where}`);
  out.push(`budget an eye: ${fmt(verdict.budget.draws)} draws, ${fmt(verdict.budget.tris)} triangles; a frame drew ${views} view${views === 1 ? "" : "s"}, so an eye is a frame's figure over ${views}`);
  out.push("");
  out.push(`${padEnd("facing", 8)}${pad("frames", 7)}${pad("draws/frame (max)", 20)}${pad("tris/frame (max)", 22)}${pad("draws/eye", 11)}${pad("tris/eye", 10)}${pad("programs", 10)}${pad("textures", 10)}`);
  for (const f of facings)
    out.push(
      `${padEnd(f.label, 8)}${pad(f.frames, 7)}${pad(`${fmt(f.calls)} (${fmt(f.callsMax)})`, 20)}${pad(`${fmt(f.tris)} (${fmt(f.trisMax)})`, 22)}${pad(f.eye.calls ?? "-", 11)}${pad(fmt(f.eye.tris), 10)}${pad(f.programs ?? "-", 10)}${pad(f.textures ?? "-", 10)}`,
    );
  const w = verdict.worst;
  out.push("");
  if (w) out.push(`worst: ${w.label}, ${w.eye.calls} draws and ${fmt(w.eye.tris)} triangles an eye (${fmt(w.calls)} and ${fmt(w.tris)} a frame)`);
  const all = [...verdict.faults, ...faults];
  out.push(all.length ? `FAILED:\n${all.map((f) => `  - ${f}`).join("\n")}` : "within the budget");
  if (w && (costs || !verdict.ok)) {
    out.push("");
    out.push(`the ${w.top.length} biggest costs by draws, facing ${w.label} (a frame; "kit" is the kit's own drawing, told by name):`);
    out.push(`${pad("draws", 7)}${pad("/eye", 7)}${pad("objects", 9)}${pad("triangles", 11)}  ${padEnd("whose", 6)}${padEnd("material", 34)}mesh (< its parents)`);
    for (const r of w.top) out.push(`${pad(r.calls, 7)}${pad(r.perEye, 7)}${pad(r.objects || "-", 9)}${pad(fmt(r.tris), 11)}  ${padEnd(r.whose, 6)}${padEnd(r.material, 34)}${r.mesh}`);
  }
  return out.join("\n");
}
