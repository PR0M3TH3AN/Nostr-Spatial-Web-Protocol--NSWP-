// What each shader program a page makes asks of the graphics chip, against what a Quest 3S has. For a trial: hand `watch` to
// `context.addInitScript(watch, { limits: LIMITS, refuse: false })` and read `window.__limits()` in the page.
/** An Adreno 740: vectors of uniforms for each of the two stages, and pictures. Three.js counts a program's pictures over both. */
export const LIMITS = { f: 224, v: 256, t: 16 };

/** Runs in the page, before anything of its own. */
export function watch({ limits, refuse }) {
  const P = WebGL2RenderingContext.prototype, sources = new WeakMap(), parts = new WeakMap(), all = [], used = new WeakSet(), lost = [];
  /** Drawn with in a picture somebody sees, since `window.__limits.fresh()`: not on the few points where a program is tried out beforehand. */
  let shown = new WeakSet(), across = Infinity;
  const rows = { 35674: 2, 35675: 3, 35676: 4 }, plain = new Set([5126, 35664, 35665, 35666, 5124, 35667, 35668, 35669, 5125, 36294, 36295, 36296, 35670, 35671, 35672, 35673]);
  /** What the chip gets of a shader once its conditions are settled. */
  const settledText = (text) => {
    const set = new Map([["GL_ES", "1"], ["GL_FRAGMENT_PRECISION_HIGH", "1"], ["__VERSION__", "300"]]), stack = [], out = [];
    const value = (e) => {
      let js = e.replace(/\bdefined\s*\(?\s*(\w+)\s*\)?/g, (_, n) => (set.has(n) ? "1" : "0"));
      for (let i = 0; i < 4; i++) js = js.replace(/\b[A-Za-z_]\w*\b/g, (n) => (set.has(n) ? "(" + (set.get(n) || "0") + ")" : "0"));
      if (!/^[\d\s.()&|!<>=+*/%-]*$/.test(js)) throw Error("A condition the trial can't read: " + e);
      return !!Function("return (" + (js.trim() || "0") + ")")();
    };
    for (const line of text.replace(/\/\*[\s\S]*?\*\//g, " ").replace(/\/\/.*$/gm, "").split("\n")) {
      const [, word, rest = ""] = /^\s*#\s*(\w+)\s*(.*)$/.exec(line) ?? [], live = stack.every((s) => s.on);
      if (word === "ifdef" || word === "ifndef" || word === "if") { const on = live && (word === "if" ? value(rest) : set.has(rest.trim()) === (word === "ifdef")); stack.push({ on, had: on || !live }); }
      else if (word === "elif" || word === "else") { const top = stack.at(-1); top.on = !top.had && (word === "else" || value(rest)); top.had ||= top.on; }
      else if (word === "endif") stack.pop();
      else if (live) { const d = word === "define" && /^(\w+)(\(.*?\))?\s*(.*)$/.exec(rest); if (d) set.set(d[1], d[2] ? "" : d[3].trim()); if (word === "undef") set.delete(rest.trim()); out.push(line); }
    }
    return out.join("\n");
  };
  /** Vectors from the corners to the pixels: `c` with one for each name, as a driver that packs nothing counts them, and `packed` by their numbers. */
  const handed = (f) => {
    const text = settledText(f), names = [];
    for (const [, type, list] of text.matchAll(/^\s*(?:(?:flat|smooth|centroid)\s+)*varying\s+(?:(?:highp|mediump|lowp)\s+)?(\w+)\s+([^;]+);/gm)) for (const n of list.split(",")) names.push([type, n.trim()]);
    for (const line of text.matchAll(/;\s*((?:flat\s+)?varying\s+[^;]+);/g)) { const [, type, list] = /varying\s+(?:(?:highp|mediump|lowp)\s+)?(\w+)\s+([\s\S]+)/.exec(line[1]); for (const n of list.split(",")) if (!names.some(([, m]) => m === n.trim())) names.push([type, n.trim()]); }
    let c = 0, numbers = 0; const used = [];
    for (const [type, name] of names) {
      const [, base, size] = /^(\w+)\s*(?:\[\s*(\w+)\s*\])?/.exec(name) ?? [], times = size ? Number(size) || Number(new RegExp("#define\\s+" + size + "\\s+(\\d+)").exec(text)?.[1]) || 1 : 1;
      // Declared and not read, it isn't handed on.
      if ((text.match(new RegExp("\\b" + base + "\\b", "g")) ?? []).length < 2) continue;
      const vectors = (/^mat(\d)/.exec(type)?.[1] ?? 1) * times, each = Number(/(\d)$/.exec(type)?.[1] ?? 1);
      c += vectors; numbers += vectors * each; used.push(name);
    }
    return { c, packed: Math.ceil(numbers / 4), handed: used };
  };
  const named = (p) => (parts.get(p) ?? []).map(([, a]) => /#define SHADER_NAME (.*)/.exec(sources.get(a) ?? "")?.[1]).find(Boolean) ?? "a program without a name";
  /** Whether a lamp in somebody's hand shines in it: its light and its beam are in what the chip gets (flashlight-shader.ts). */
  const torchIn = (text) => /\bvoid\s+fgTorchLight\s*\(/.test(settledText(text)) && /\bfgTorchLight\s*\(\s*spotLight/.test(settledText(text));
  const measure = (gl, p) => {
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) return { unlinked: true, name: named(p), log: gl.getProgramInfoLog(p) ?? "" };
    const text = Object.fromEntries((parts.get(p) ?? []).map(([k, a]) => [k, sources.get(a) ?? ""]));
    const body = Object.fromEntries(["v", "f"].map(k => [k, (text[k] ?? "").replace(/\/\/.*$/gm, "").replace(/uniform [^;{]*;/g, " ")]));
    const r = { name: /#define SHADER_NAME (.*)/.exec(text.f ?? "")?.[1] ?? "", v: 0, f: 0, t: 0, most: [], pictures: [], size: (text.f ?? "").length, own: /\bownLook\b/.test(text.f ?? ""), holes: /\bvHoleAt\b/.test(text.f ?? ""), torch: /\bfgTorchLight\b/.test(text.f ?? "") && torchIn(text.f), short: /#define FG_CHEAP_CLOSE\b/.test(text.f ?? "") && /#define FG_FINISHED\b/.test(text.f ?? "") ? /#define FG_ONE_LAMP\b/.test(text.f) && /closeShade=1\.-smoothstep/.test(text.f) : undefined, ...handed(text.f ?? ""), corners: /flat varying vec4 coatKnobs/.test(text.f ?? "") };
    r.wall = /\bfloat\s+styleId\s*=\s*mod\(surfaceKind/.test(text.f ?? "");
    if (r.holes) r.spots = 0;
    const n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS), block = n ? gl.getActiveUniforms(p, [...Array(n).keys()], gl.UNIFORM_BLOCK_INDEX) : [];
    for (let i = 0; i < n; i++) {
      // What lies in a uniform block has room of its own.
      if (block[i] >= 0) continue;
      const a = gl.getActiveUniform(p, i), base = a.name.split(/[[.]/)[0], word = new RegExp("\\b" + base + "\\b");
      if (r.holes && base === "spotLights") {
        const first = Number(/\[(\d+)\]/.exec(a.name)?.[1] ?? 0);
        r.spots = Math.max(r.spots, first + a.size);
      }
      const takes = plain.has(a.type) ? a.size : (rows[a.type] ?? 0) * a.size;
      if (!takes) { r.t += a.size; r.pictures.push(a.name); continue; }
      for (const k of ["v", "f"]) if (word.test(body[k])) { r[k] += takes; if (k === "f" && a.size > 3) r.most.push([base, takes]); }
    }
    if (r.holes) r.finished = /#define FG_FINISHED\b/.test(text.f) && r.pictures.includes("fgPlacePieces");
    r.most.sort((x, y) => y[1] - x[1]);
    r.over = Object.keys(limits).filter(k => r[k] > limits[k]);
    return r;
  };
  const wrap = (name, fn) => { const was = P[name]; P[name] = function (...a) { return fn.call(this, was, ...a); }; };
  wrap("shaderSource", function (was, a, t) { sources.set(a, t); return was.call(this, a, t); });
  wrap("attachShader", function (was, p, a) { if (!parts.has(p)) parts.set(p, []); parts.get(p).push([this.getShaderParameter(a, this.SHADER_TYPE) === this.VERTEX_SHADER ? "v" : "f", a]); return was.call(this, p, a); });
  const current = new WeakMap();
  let indexed = new WeakSet();
  wrap("drawElements", function (was, ...args) {
    const p = current.get(this);
    if (p && args[1] > 0 && across > 32) indexed.add(p);
    return was.apply(this, args);
  });
  wrap("useProgram", function (was, p) { current.set(this,p); if (p) { used.add(p); if (across > 32) shown.add(p); } return was.call(this, p); });
  wrap("viewport", function (was, x, y, w, h) { across = w; return was.call(this, x, y, w, h); });
  // One that never linked is thrown away too, and would be forgotten.
  wrap("deleteProgram", function (was, p) {
    if (p && this.isProgram(p) && !this.getProgramParameter(p, this.LINK_STATUS) && parts.has(p) && !all.find((e) => e.p === p)?.r) lost.push({ unlinked: true, name: named(p), log: this.getProgramInfoLog(p) ?? "" });
    return was.call(this, p);
  });
  wrap("linkProgram", function (was, p) {
    was.call(this, p);
    const entry = { gl: this, p }; all.push(entry);
    if (!refuse) return;
    entry.r = measure(this, p);
    // Linked again without its colour part, it fails for good, and everything drawn with it is refused.
    if (entry.r?.over.length) { for (const [k, a] of parts.get(p)) if (k === "f") this.detachShader(p, a); was.call(this, p); }
  });
  window.__limits = () => all.flatMap(e => { const r = e.r ?? (e.gl.isProgram(e.p) ? measure(e.gl, e.p) : undefined); return r && !r.unlinked ? [{ ...r, used: used.has(e.p), shown: shown.has(e.p), ...(r.holes && { drawn: indexed.has(e.p) }) }] : []; });
  // Only local tests can ask for source pairs of the linked programs.
  window.__limits.pairs = () => all.filter(({gl,p})=>gl.isProgram(p)&&gl.getProgramParameter(p,gl.LINK_STATUS))
    .map(({p})=>Object.fromEntries(parts.get(p).map(([k,shader])=>[k,sources.get(shader)])));
  window.__limits.fresh = () => { shown = new WeakSet(); indexed = new WeakSet(); };
  /** What the chip refused to put together, by name and with its reason: with one of these, what is counted above isn't all there is. */
  window.__limits.unlinked = () => [...lost, ...all.flatMap(e => { const r = !e.r && e.gl.isProgram(e.p) && !e.gl.isContextLost() ? measure(e.gl, e.p) : undefined; return r?.unlinked ? [r] : []; })];
}

/** In a trial page, hold three lit flashlights after the unlit pictures. */
export function holdLights() {
    const f = (window.__forge.it ?? window.__forge.theForge)();
    const { kit, group } = f, at = f.camera?.matrixWorld.elements ?? [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1.6, 0];
    for (const [i, who] of ["", "one", "two"].entries()) {
      if (kit.lamps.has(who).lamp) continue;
      const model = new group.constructor(), lens = new group.constructor(); lens.name = "flashlight"; model.add(lens); model.position.set(at[12] + .2 * i, at[13] - .1, at[14]); kit.scene.add(model); model.updateMatrixWorld(true);
      kit.lamps.hold(who, model); kit.lamps.set(who, { lamp: true });
    }
}
