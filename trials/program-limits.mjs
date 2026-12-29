// What each shader program a page makes asks of the graphics chip, against what a Quest 3S has. For a trial: hand `watch` to
// `context.addInitScript(watch, { limits: LIMITS, refuse: false })` and read `window.__limits()` in the page.
/** An Adreno 740: vectors of uniforms for each of the two stages, and pictures. Three.js counts a program's pictures over both. */
export const LIMITS = { f: 224, v: 256, t: 16 };

/** Runs in the page, before anything of its own. */
export function watch({ limits, refuse }) {
  const P = WebGL2RenderingContext.prototype, sources = new WeakMap(), parts = new WeakMap(), all = [], used = new WeakSet();
  const rows = { 35674: 2, 35675: 3, 35676: 4 }, plain = new Set([5126, 35664, 35665, 35666, 5124, 35667, 35668, 35669, 5125, 36294, 36295, 36296, 35670, 35671, 35672, 35673]);
  const measure = (gl, p) => {
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) return undefined;
    const text = Object.fromEntries((parts.get(p) ?? []).map(([k, a]) => [k, sources.get(a) ?? ""]));
    const body = Object.fromEntries(["v", "f"].map(k => [k, (text[k] ?? "").replace(/\/\/.*$/gm, "").replace(/uniform [^;{]*;/g, " ")]));
    const r = { name: /#define SHADER_NAME (.*)/.exec(text.f ?? "")?.[1] ?? "", v: 0, f: 0, t: 0, most: [], pictures: [], size: (text.f ?? "").length, own: /\bownLook\b/.test(text.f ?? "") };
    const n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS), block = n ? gl.getActiveUniforms(p, [...Array(n).keys()], gl.UNIFORM_BLOCK_INDEX) : [];
    for (let i = 0; i < n; i++) {
      // What lies in a uniform block has room of its own.
      if (block[i] >= 0) continue;
      const a = gl.getActiveUniform(p, i), base = a.name.split(/[[.]/)[0], word = new RegExp("\\b" + base + "\\b");
      const takes = plain.has(a.type) ? a.size : (rows[a.type] ?? 0) * a.size;
      if (!takes) { r.t += a.size; r.pictures.push(a.name); continue; }
      for (const k of ["v", "f"]) if (word.test(body[k])) { r[k] += takes; if (k === "f" && a.size > 3) r.most.push([base, takes]); }
    }
    r.most.sort((x, y) => y[1] - x[1]);
    r.over = Object.keys(limits).filter(k => r[k] > limits[k]);
    return r;
  };
  const wrap = (name, fn) => { const was = P[name]; P[name] = function (...a) { return fn.call(this, was, ...a); }; };
  wrap("shaderSource", function (was, a, t) { sources.set(a, t); return was.call(this, a, t); });
  wrap("attachShader", function (was, p, a) { if (!parts.has(p)) parts.set(p, []); parts.get(p).push([this.getShaderParameter(a, this.SHADER_TYPE) === this.VERTEX_SHADER ? "v" : "f", a]); return was.call(this, p, a); });
  wrap("useProgram", function (was, p) { if (p) used.add(p); return was.call(this, p); });
  wrap("linkProgram", function (was, p) {
    was.call(this, p);
    const entry = { gl: this, p }; all.push(entry);
    if (!refuse) return;
    entry.r = measure(this, p);
    // Linked again without its colour part, it fails for good, and everything drawn with it is refused.
    if (entry.r?.over.length) { for (const [k, a] of parts.get(p)) if (k === "f") this.detachShader(p, a); was.call(this, p); }
  });
  window.__limits = () => all.flatMap(e => { const r = e.r ?? (e.gl.isProgram(e.p) ? measure(e.gl, e.p) : undefined); return r ? [{ ...r, used: used.has(e.p) }] : []; });
}
