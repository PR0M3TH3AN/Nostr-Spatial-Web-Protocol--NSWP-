// What every shader program of the Forge asks of the graphics chip, against what a Quest 3S has. A laptop allows about twenty
// times as much, so a program that is too large draws everywhere but on the headset, where it is refused and its walls are gone.
// After building with --quest-tour: node trials/forge-headset-limits.mjs <dist> <out> desk|headset [place …]. No server, no login.
// WATER=sky: with "Reflections in water" at "Sky only".
// REFUSE=1 makes programs over the limit fail as they do there, so the pictures show what a visitor would see.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { extname, join, resolve, sep } from "node:path";
import { chromium } from "playwright-core";
import { ROOT, GRAPHICS, SEALED, fulfill, siteRules } from "./lib.mjs";

/** The one stop with a page of its own. */
const EMPTY = "empty-room/?tour=empty-room";
/** Doors of Dev Worlds that lead to another site, or to a test's page: no scene of the tour. The rest are the tour's stops. */
const elsewhere = new Set(JSON.parse(readFileSync(join(ROOT, "sites/forge/dev-doors.json"), "utf8")).doors.map(d => d.id).filter(id => id !== "empty-room"));
/** An Adreno 740: vectors of uniforms for each of the two stages, and pictures. Three.js counts a program's pictures over both. */
const LIMITS = { f: 224, v: 256, t: 16 };
/** Names that a wall's corners may hand on: with fewer to give, a device reads those numbers in the pixels (pixel-work.ts). */
const CORNERS = Number(/export const needs = (\d+);/.exec(readFileSync(join(ROOT, "sites/forge/src/pixel-work.ts"), "utf8"))[1]);
const [distArg = join(ROOT, "sites/forge/dist"), out = join(ROOT, ".shots/headset-limits"), mode, ...only] = process.argv.slice(2);
// A headset and a computer get different programs. Left out, it once measured a computer's and was read as a headset's.
if (mode !== "desk" && mode !== "headset") throw Error("Say which programs to measure: desk or headset.");
const dist = resolve(distArg), headset = mode === "headset", origin = "https://forge.bitblocks.network", headers = siteRules(dist);
const types = { ".html": "text/html", ".js": "text/javascript", ".json": "application/json", ".css": "text/css", ".webp": "image/webp", ".png": "image/png", ".jpg": "image/jpeg", ".ogg": "audio/ogg", ".glb": "model/gltf-binary", ".svg": "image/svg+xml", ".wasm": "application/wasm" };
const QUEST = "Mozilla/5.0 (X11; Linux x86_64; Quest 3S) AppleWebKit/537.36 (KHTML, like Gecko) OculusBrowser/41.0 Chrome/146.0.0.0 VR Safari/537.36";
mkdirSync(out, { recursive: true });
/** The guard room as it opens, and with neither its evening nor its close-up walls. From each, everything is switched on that a visitor can. */
const guard = ["?tour=guard", "?tour=guard&extras=off"];
/** The other rooms whose things have fine detail. The furniture hall shows its models by themselves, without it. */
const FURNISHED = /^\?tour=(lantern|cabin)$/;
/** Its rows in Travel, and what each says when there is no more to be had from it. A headset opens with cheaper kinds of some. */
const most = { "fg-close-grain": "On", "fg-close-depth": "On", "fg-close-relief": "On", "fg-close-damage": "Real shapes", "fg-close-mirror": "Room and lamps", "fg-close-quality": "Full", "fg-things": "On",
  "fg-evening-tube": "Full", "fg-evening-spot": "Full", "fg-evening-window": "Full", "fg-evening-dust": "Full", "fg-evening-dim": "Turned down" };

/** Runs in the page, before anything of its own. */
function watch({ limits, refuse }) {
  const P = WebGL2RenderingContext.prototype, sources = new WeakMap(), parts = new WeakMap(), all = [], used = new WeakSet();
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
  const measure = (gl, p) => {
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) return undefined;
    const text = Object.fromEntries((parts.get(p) ?? []).map(([k, a]) => [k, sources.get(a) ?? ""]));
    const body = Object.fromEntries(["v", "f"].map(k => [k, (text[k] ?? "").replace(/\/\/.*$/gm, "").replace(/uniform [^;{]*;/g, " ")]));
    const r = { name: /#define SHADER_NAME (.*)/.exec(text.f ?? "")?.[1] ?? "", v: 0, f: 0, t: 0, most: [], size: (text.f ?? "").length, own: /\bownLook\b/.test(text.f ?? ""), short: /#define FG_CHEAP_CLOSE\b/.test(text.f ?? "") && /#define FG_FINISHED\b/.test(text.f ?? "") ? /#define FG_ONE_LAMP\b/.test(text.f) && /closeShade=1\.-smoothstep/.test(text.f) : undefined, ...handed(text.f ?? ""), corners: /flat varying vec4 coatKnobs/.test(text.f ?? "") };
    const n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS), block = n ? gl.getActiveUniforms(p, [...Array(n).keys()], gl.UNIFORM_BLOCK_INDEX) : [];
    for (let i = 0; i < n; i++) {
      // What lies in a uniform block has room of its own.
      if (block[i] >= 0) continue;
      const a = gl.getActiveUniform(p, i), base = a.name.split(/[[.]/)[0], word = new RegExp("\\b" + base + "\\b");
      const takes = plain.has(a.type) ? a.size : (rows[a.type] ?? 0) * a.size;
      if (!takes) { r.t += a.size; continue; }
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

const browser = await chromium.launch({ channel: "chrome", headless: true, args: [...SEALED(), ...GRAPHICS, "--mute-audio"] });
const seen = [];
let failed = 0;
async function context(worn = headset) {
  // Named as a Quest's own browser is: a place may open with less there.
  const ctx = await browser.newContext({ viewport: { width: 1000, height: 700 }, serviceWorkers: "block", ...(worn && { userAgent: QUEST }) });
  if (worn) await ctx.addInitScript(readFileSync(join(ROOT, "node_modules/iwer/build/iwer.min.js"), "utf8") + "; window.__xr=new IWER.XRDevice(IWER.metaQuest3,{stereoEnabled:true}); window.__xr.installRuntime({forceInstall:true});");
  // The most a headset can have: "Reflections in water" switched on.
  await ctx.addInitScript(on => { if (window === top) for (const key of ["forge.waterReflections", "forge.waterReflectionsVR"]) localStorage.setItem(key, on); }, process.env.WATER === "sky" ? "0" : "1");
  await ctx.addInitScript(watch, { limits: LIMITS, refuse: !!process.env.REFUSE });
  await ctx.route("**/*", route => {
    const url = new URL(route.request().url());
    if (["blob:", "data:"].includes(url.protocol)) return route.continue();
    const path = url.pathname, file = resolve(dist, "." + path + (path.endsWith("/") ? "index.html" : ""));
    if (url.origin !== origin || !file.startsWith(dist + sep) || !existsSync(file)) return route.abort();
    let body = readFileSync(file);
    // The engine itself, for the one place below that no menu makes yet.
    if (path === "/app.js") { const js = body.toString("utf8"); body = js.replace(/groundHere:\(\)=>([\w$]+)\?\./, "it:()=>$1,$&"); if (body === js) throw Error("the engine wasn't found in app.js"); }
    return fulfill(route, { headers: headers(path), contentType: types[extname(file)] ?? "application/octet-stream", body });
  });
  return ctx;
}
/** Every stop, from the tour's own list. */
async function tour() {
  const ctx = await context();
  try {
    const page = await ctx.newPage();
    await page.goto(origin + "/?tour=worlds", { waitUntil: "load" });
    await page.waitForFunction(() => window.__nswpTest?.state["forge-ready"], undefined, { timeout: 90000 });
    const ids = (await page.evaluate(() => { const t = window.__nswpTest; return t.controls.view().sections.flatMap(s => s.items).flatMap(i => /^dev-door-(.+)$/.exec(i.id)?.[1] ?? []); })).filter(id => !elsewhere.has(id));
    if (ids.length < 20) throw Error("The tour's list has only " + ids.length + " stops.");
    return ids;
  } finally { await ctx.close(); }
}
/** Until no new program has come for five seconds: parts of a place arrive late. */
async function settled(page) {
  for (let same = 0, last = -1, t = 0; same < 5 && t < 45; t++) { await page.waitForTimeout(1000); const n = await page.evaluate(() => window.__limits().length); same = n === last ? same + 1 : 0; last = n; }
}
async function open(place) {
  // The empty room is a page of its own, without the kit, and draws nothing until a headset is on.
  const plain = place === EMPTY, ctx = await context(headset || plain);
  try {
    const page = await ctx.newPage(), name = place.replace(/\W+/g, "-") || "front";
    await page.goto(origin + "/" + place, { waitUntil: "load" });
    if (plain) {
      await page.getByRole("button", { name: "Enter VR" }).click();
      await page.waitForFunction(() => window.__room?.now.phase === "over", undefined, { timeout: 60000 });
      // The layers its test lays over each other, too.
      await page.evaluate(() => window.__room.layersOn(4));
    }
    await page.waitForFunction(plain => plain ? window.__limits().length > 0 : window.__nswpTest?.state["forge-ready"], plain, { timeout: 90000 });
    // A stop this build doesn't have leaves the empty Forge standing, and that fits any headset.
    const asked = plain ? null : new URLSearchParams(place.split("?")[1] ?? "").get("tour"), said = await page.evaluate(() => ({ stop: window.__nswpTest?.state["forge-tour"], error: window.__nswpTest?.state["forge-error"] }));
    if (said.error || (asked && said.stop !== asked)) throw Error("It did not open" + (said.error ? ": " + said.error : ". The tour's places are only in a build with --quest-tour."));
    if (headset && !plain) { await page.evaluate(() => window.__nswpTest.controls.run("vr")); await page.waitForFunction(() => window.__nswpTest.state.xr === "presenting", undefined, { timeout: 60000 }).catch(() => { throw Error("It did not go into the headset."); }); }
    await settled(page);
    if (!guard.includes(place)) {
      await judge(page, place, name);
      // Its things with their fine detail too, also where this browser had it switched off.
      if (!FURNISHED.test(place)) return;
      const has = await page.evaluate(() => { const { fine } = window.__forge.it().blockout.coatings; if (!fine) return false; fine.things = true; return true; });
      if (!has) throw Error("Its things have no fine detail to judge.");
      await page.waitForFunction(() => { const { shade } = window.__forge.it().blockout.coatings; return shade.programs.shown.paint && shade.programs.settled; }, undefined, { timeout: 60000 }).catch(() => { throw Error("Its things never got their fine detail."); });
      await settled(page);
      return await judge(page, place + ", fine detail on things", name + "-things");
    }
    const row = id => page.evaluate(id => { const i = window.__nswpTest.controls.view().sections.flatMap(s => s.items).find(i => i.id === id); return i && { on: typeof i.on === "function" ? i.on() : !!i.on, label: typeof i.label === "function" ? i.label() : i.label }; }, id);
    const press = async id => { if (!await page.evaluate(id => window.__nswpTest.controls.run(id), id)) throw Error("The room's menu has no " + id + "."); };
    const opens = place === guard[0];
    for (const id of ["fg-close", "fg-evening"]) if ((await row(id))?.on !== opens) throw Error(id + " is " + (opens ? "off" : "on") + " as the room opens.");
    const kinds = opens ? (await Promise.all(["fg-close-quality", "fg-close-distance", "fg-close-mirror", "fg-evening-tube", "fg-evening-spot", "fg-evening-window", "fg-evening-dust"].map(row))).map(r => r.label) : [];
    if (opens) console.log("      opens with", kinds.join(", "));
    if (opens && !kinds.includes("Wall shading · " + (headset ? "Cheaper" : "Full"))) throw Error("The room doesn't open with the kind meant for this device.");
    if (opens && !kinds.includes("Wet floor and glaze · Off")) throw Error("The wet floor is on as the room opens.");
    const things = (await row("fg-things"))?.label;
    if (things !== "Fine detail on things · On") throw Error("Fine detail on things opens as: " + things);
    // Judged here as well: a program can be gone again once more is switched on.
    await judge(page, place, name + "-as-it-opens");
    // Everything a visitor can add to its walls, at once: that is where the programs are largest. By the menu's own rows, as a visitor does it.
    if (!opens) for (const id of ["fg-close", "fg-evening"]) await press(id);
    // The fine layer comes from a file, or is made there: while it says so, another press would only switch it off again.
    const came = Date.now();
    await page.waitForFunction(() => { const i = window.__nswpTest.controls.view().sections.flatMap(s => s.items).find(i => i.id === "fg-close-grain"), said = typeof i?.label === "function" ? i.label() : i?.label; return !/ · Coming$/.test(said ?? ""); }, undefined, { timeout: 60000 }).catch(() => { throw Error("The fine layer hadn't come after a minute."); });
    if (!opens) console.log("      the fine layer was there " + ((Date.now() - came) / 1000).toFixed(1) + " s after Close-up detail was pressed");
    for (const [id, full] of Object.entries(most)) for (let i = 0; !(await row(id))?.label.endsWith(" · " + full); i++) {
      if (i > 4) throw Error(id + " never says " + full + "."); await press(id);
      // Made beside the picture: another press meanwhile would only switch it off again.
      await page.waitForFunction(id => { const i = window.__nswpTest.controls.view().sections.flatMap(s => s.items).find(i => i.id === id), said = typeof i?.label === "function" ? i.label() : i?.label; return !/ · Coming$/.test(said ?? ""); }, id, { timeout: 60000 });
    }
    await settled(page);
    await judge(page, place + ", everything on", name);
    // And with all that, patterns of their own (world format 47): on one face of a room and on a whole piece. No menu makes them yet.
    const given = await page.evaluate(() => {
      const f = window.__forge.it(), s = structuredClone(f.recipe().studio), room = s.blocks.findIndex(b => b.type === "room" && !b.sketch), look = { pattern: "brick", joint: 0xcfc6b8 };
      if (room < 0) return "The guard quarters have no room to put a pattern on.";
      const on = ["+X", "-X", "+Z", "-Z"].find(w => !s.blocks[room].gone?.includes(w));
      s.blocks[room].skins = [...(s.blocks[room].skins ?? []).filter(k => k.on !== on), { on, side: "in", finish: "gray", ...look }, { on, side: "out", finish: "gray", ...look }];
      s.blocks.forEach((b, i) => { if (i !== room) { delete b.cladding; b.look = look; } });
      f.blockout.apply(s);
    });
    if (given) throw Error(given);
    await settled(page);
    await judge(page, place + ", everything on, and brick", name + "-and-brick", true);
  } catch (e) { failed++; console.log("FAIL " + place, String(e.message).split("\n")[0]); } finally { await ctx.close(); }
}
async function judge(page, place, name, own = false) {
  const list = await page.evaluate(() => window.__limits()), over = list.filter(r => r.over.length), most = k => Math.max(0, ...list.map(r => r[k]));
  if (process.env.SHOTS !== "0") await page.screenshot({ path: join(out, name + ".png") });
  seen.push({ place, list });
  // Under the finished light, a headset's walls have a short way for the one lamp that counts (surface-close.ts). Lost once without a word.
  const short = list.filter(r => r.short !== undefined), long = short.filter(r => !r.short).length;
  if (short.length) console.log("      the short way for one lamp:", short.length - long, "of", short.length, "programs");
  // Without its extras the guard room has no closest layer until it is pressed, so nothing to go the short way for.
  if (short.length && long === short.length && place !== "?tour=guard&extras=off") { failed++; console.log("        no wall has it"); }
  if (own) { const drawn = list.filter(r => r.own && r.used); if (!drawn.length) throw Error("No wall was drawn with a pattern of its own."); console.log("      with patterns of their own:", drawn.map(r => r.f + " fragment, " + r.v + " vertex, " + r.t + " pictures").join("; ")); }
  console.log((over.length ? "OVER " : "ok   ") + (place || "front page").padEnd(38), list.length, "programs; most:", most("f"), "of 224 fragment,", most("v"), "of 256 vertex,", most("t"), "of 16 pictures;", Math.max(0, ...list.filter(r => r.corners).map(r => r.c)), "of", CORNERS, "from a wall's corners");
  for (const r of list) if (r.corners && r.c > CORNERS) { failed++; console.log("        corners hand on", r.c, r.handed.join(" ")); }
  for (const r of over) { failed++; console.log("       ", r.over.join(" "), r.f, r.v, r.t, r.used ? "drawn" : "not drawn", r.name, r.most.slice(0, 6).map(x => x.join(" ")).join(", ")); }
}
try {
  const stops = only.length ? [] : await tour();
  const places = only.length ? only.map(p => p === "front" ? "" : p) : ["", ...stops.map(id => id === "empty-room" ? EMPTY : "?tour=" + id), guard[1]], todo = [...places];
  await Promise.all(Array.from({ length: Math.min(3, places.length) }, async () => { while (todo.length) await open(todo.shift()); }));
} finally { await browser.close(); }
writeFileSync(join(out, "programs.json"), JSON.stringify(seen, null, 1));
console.log(failed ? failed + " over the limit or not opened" : "every program fits a Quest 3S, as a " + (headset ? "headset" : "computer") + " gets them");
process.exitCode = failed ? 1 : 0;
