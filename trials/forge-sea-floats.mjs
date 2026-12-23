// What floats stands on the sea as it is drawn. The sea's own drawing code runs on the graphics card and says where each
// point of its sheet stands; the page is asked how high the water is there. With crests as they are, and as steep as they go.
// node --import tsx trials/forge-sea-floats.mjs      (after building Forge; DIST=<folder> for another build)
// Under a minute. Sealed: every host but Forge is refused.
import { readFileSync, existsSync } from "node:fs";
import { join, normalize, extname } from "node:path";
const root = process.cwd(), pw = await import(join(root, "node_modules/playwright-core/index.mjs"));
const DIST = process.env.DIST ?? join(root, "sites/forge/dist"), WORLD = "https://forge.bitblocks.network";
const { siteRules, SEALED } = await import(join(root, "trials/lib.mjs"));
const recipes = await import(join(root, "sites/forge/src/voxel/recipe.ts")), { studio } = await import(join(root, "sites/forge/src/voxel/studio.ts"));
const TYPES = { ".html": "text/html", ".js": "text/javascript", ".json": "application/json", ".css": "text/css", ".wasm": "application/wasm", ".webp": "image/webp", ".png": "image/png" };
setTimeout(() => { console.error("forge-sea-floats: over 2 minutes"); process.exit(2); }, 120000).unref();

// Land two metres above the sea, a wide bay in the west, and a river into it from the east.
const SEA = 2000, dig = (id, x, z, radiusMm, times) => Array.from({ length: times }, (_, i) => ({ id: id + i, op: "dig", radiusMm, pointsMm: [[x, 4000 - i * 900, z]], profile: { curve: "round", core: 60, height: 900, noise: 0, scale: 8000 } }));
const { original } = await import(join(root, "sites/forge/src/catalog.ts")), { rollingSea, waves } = await import(join(root, "sites/forge/src/environment.ts"));
const bay = [-28000, -14000, 0, 14000, 28000].flatMap((z, i) => dig(1 + i * 5, -26000, z, 16000, 5));
const river = { kind: "river", natural: true, joins: true, after: 25, radius: 1800, depth: 500, points: Array.from({ length: 21 }, (_, i) => [22000 - i * 2000, -4000, Math.max(SEA - 300, 3700 - i * 130)]) };
const world = (steep, ocean) => recipes.recipeText(recipes.normalize({ seed: 4, terrain: { heightMm: 0 }, edits: bay, studio: { ...studio(), surface: "natural", ...(ocean ? { ocean } : {}), sea: SEA, marks: [river],
  paint: { ...original, waterFX: { ...rollingSea({ still: { ...waves.Ocean, height: 600, size: 12 } }), steep } } } }));

const browser = await pw.chromium.launch({ channel: "chrome", headless: true, args: [...SEALED(), "--enable-gpu", "--use-angle=vulkan", "--ignore-gpu-blocklist", "--mute-audio"] });
let bad = 0;
const check = (n, ok, got) => { console.log(ok ? "ok  " : "FAIL", n, got === undefined ? "" : JSON.stringify(got).slice(0, 500)); if (!ok) bad++; };
try {
  const ctx = await browser.newContext({ viewport: { width: 900, height: 600 }, serviceWorkers: "block" });
  await ctx.routeWebSocket(/^wss?:\/\//, (ws) => ws.close());
  await ctx.route("**/*", (route) => {
    const url = new URL(route.request().url());
    if (["data:", "blob:"].includes(url.protocol)) return route.continue();
    if (url.origin !== WORLD) return route.abort();
    const mine = /^\/sea-(\d+)-(\w+)\.json$/.exec(url.pathname);
    if (mine) return route.fulfill({ status: 200, contentType: "application/json", body: world(Number(mine[1]), mine[2] === "endless") });
    const on = normalize(join(DIST, url.pathname.endsWith("/") ? url.pathname + "index.html" : url.pathname));
    if (!on.startsWith(DIST) || !existsSync(on)) return route.fulfill({ status: 404, body: "not here" });
    let body = readFileSync(on);
    // The page's own engine, for this trial only.
    if (url.pathname === "/app.js") { const js = body.toString(), out = js.replace(/groundHere:\(\)=>([\w$]+)\?\./, "it:()=>$1,$&"); if (out === js) throw Error("the engine was not found in app.js"); body = out; }
    return route.fulfill({ status: 200, contentType: TYPES[extname(on)] ?? "application/octet-stream", headers: siteRules(DIST)(url.pathname), body });
  });
  const page = await ctx.newPage(), errors = [];
  page.on("pageerror", (e) => errors.push(String(e).slice(0, 200)));
  for (const [steep, kind] of [[50, "endless"], [100, "endless"], [100, "ends"]]) {
    await page.goto(WORLD + `/?recipe=/sea-${steep}-${kind}.json`);
    await page.waitForFunction(() => window.__nswpTest?.state?.["forge-ready"] === true, null, { timeout: 60000 }); await page.waitForTimeout(800);
    const got = await page.evaluate(() => {
      const w = window.__forge.it().blockout.water, m = w.rollingMesh.material, u = m.uniforms, g = w.grid;
      const gl = new OffscreenCanvas(4, 4).getContext("webgl2"), shader = (type, text) => { const s = gl.createShader(type); gl.shaderSource(s, text); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(s)); return s; };
      const p = gl.createProgram();
      gl.attachShader(p, shader(gl.VERTEX_SHADER, `#version 300 es\n#define varying out\n#define texture2D texture\nprecision highp float;uniform mat4 modelMatrix,viewMatrix,projectionMatrix;uniform vec3 cameraPosition;in vec3 position;\n${m.vertexShader}`));
      gl.attachShader(p, shader(gl.FRAGMENT_SHADER, "#version 300 es\nprecision highp float;out vec4 c;void main(){c=vec4(1.);}"));
      gl.transformFeedbackVaryings(p, ["p", "slope"], gl.INTERLEAVED_ATTRIBS); gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(p)); gl.useProgram(p);
      const at = (n) => gl.getUniformLocation(p, n), one = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
      for (const n of ["modelMatrix", "viewMatrix", "projectionMatrix"]) gl.uniformMatrix4fv(at(n), false, one);
      ["shoreFar", "seaReach"].forEach((n, i) => {
        const { data, width, height } = u[n].value.image; gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, gl.createTexture()); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, width, height, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(data.buffer, data.byteOffset, width * height * 4));
        for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
        gl.uniform1i(at(n), i);
      });
      const points = g.geometry.getAttribute("position").array.slice(0, 49 * 49 * 3), many = points.length / 3;
      gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, points, gl.STATIC_DRAW); const slot = gl.getAttribLocation(p, "position"); gl.enableVertexAttribArray(slot); gl.vertexAttribPointer(slot, 3, gl.FLOAT, false, 0, 0);
      const out = gl.createBuffer(); gl.bindBufferBase(gl.TRANSFORM_FEEDBACK_BUFFER, 0, out); gl.bufferData(gl.TRANSFORM_FEEDBACK_BUFFER, many * 20, gl.STREAM_READ);
      const seen = { points: 0, moved: 0, off: 0, folded: 0, slope: 0, high: 0 }, offs = [];
      for (const [x, z] of [[-20, 10], [-27, -5], [-14, 6], [-10, -4]]) for (let t = 0; t < 6; t++) {
        w.roll(1790000003 + t * 1.37); g.center(x, z);
        gl.uniform4fv(at("swells"), u.swells.value.flatMap((v) => v.toArray())); gl.uniform4fv(at("surf"), u.surf.value.toArray()); gl.uniform4fv(at("crest"), u.crest.value.toArray()); if (u.pull) gl.uniform1fv(at("pull"), u.pull.value);
        gl.uniform3fv(at("levels"), g.levels.flatMap((v) => v.toArray())); gl.uniform2f(at("viewer"), x, z);
        gl.uniform1f(at("waterSpan"), u.waterSpan.value); gl.uniform1f(at("still"), u.still.value); gl.uniform1f(at("edge"), u.edge.value); gl.uniform1f(at("reachTurn"), u.reachTurn.value); gl.uniform1i(at("ocean"), u.ocean.value ? 1 : 0); gl.uniform1i(at("parted"), u.parted.value ? 1 : 0);
        gl.enable(gl.RASTERIZER_DISCARD); gl.beginTransformFeedback(gl.POINTS); gl.drawArrays(gl.POINTS, 0, many); gl.endTransformFeedback();
        const to = new Float32Array(many * 5); gl.getBufferSubData(gl.TRANSFORM_FEEDBACK_BUFFER, 0, to);
        for (let j = 9; j < 39; j++) for (let i = 9; i < 39; i++) {
          const k = i + 49 * j, a = to.subarray(k * 5, k * 5 + 5), rest = [g.levels[0].x + points[k * 3] * .5, g.levels[0].y + points[k * 3 + 2] * .5], b = to.subarray(k * 5 + 5), c = to.subarray((k + 49) * 5);
          // In a sea that ends, nothing past its border.
          if (!u.ocean.value && Math.max(Math.abs(rest[0]), Math.abs(rest[1])) > 31) continue;
          if ((b[0] - a[0]) * (c[2] - a[2]) - (b[2] - a[2]) * (c[0] - a[0]) <= 0) seen.folded++;
          const reach = w.coast.reach.at(a[0], a[2], u.waterSpan.value), level = w.surfaceLevel(a[0] * 1000, a[2] * 1000) / 1000;
          if (level === -Infinity || reach.share < .999 || reach.waves < .999) continue;
          const off = Math.abs(level - a[1]); offs.push(off); seen.points++; seen.moved = Math.max(seen.moved, Math.hypot(a[0] - rest[0], a[2] - rest[1])); seen.high = Math.max(seen.high, a[1] - u.still.value); seen.slope = Math.max(seen.slope, Math.hypot(a[3], a[4]));
        }
      }
      offs.sort((a, b) => a - b); seen.off = offs.at(-1); seen.often = offs[Math.floor(offs.length * .99)];
      return seen;
    });
    const name = `steep ${steep}, a sea that ${kind === "ends" ? "ends with the map" : "goes on"}: `;
    check(name + (steep > 50 ? "the water is gathered under its crests" : "nothing moves sideways"), steep > 50 ? got.moved > .3 : got.moved < .001, got);
    check(name + "the page knows the height of every point drawn, to two or three centimetres", got.points > 5000 && got.often < .02 && got.off < .03, [got.points, +got.often.toFixed(4), +got.off.toFixed(4)]);
    check(name + "the sheet never folds over itself", !got.folded, got.folded);
  }
  check("no page errors", !errors.length, errors);
} finally { await browser.close(); }
console.log(bad ? "bad " + bad : "all good");
process.exit(bad ? 1 : 0);
