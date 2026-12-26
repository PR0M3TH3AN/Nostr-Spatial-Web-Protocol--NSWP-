// One reason per group. A wait for a page to be ready is not a measurement.
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { dirname, join } from "node:path";

const alone = new Map();
function reserve(reason, names, sensitive = true) {
  for (const name of names.trim().split(/\s+/)) alone.set(name, { reason, sensitive });
}
reserve("Frame rate, drawing cost or exclusive graphics work", `
  arm-menu-still cathedral-choir-faces cathedral-look docent docent-far door-hall door-water
  draw-budget forge forge-around-you forge-beside-caves forge-empty-room forge-probes forge-quest-tests
  forge-rocks forge-sea-floats forge-strokes forge-water-joints glow-walls godot-docent godot-main-door godot-pixels
  hall-frame-times hats hats-not-found main-door main-door-placed world-details-panel menu-cost menu-row-cost others-steps
  cathedral-stands choir-draws doors-clear godot-quiet meter perf portal-water stars wormhole`);
reserve("Time to load, answer, join, show or leave", `
  airlock-doors-vr arrive-early arrive-immersive bag-timing bitrelay-silent crossing-card
  crossing-keeps-them-in docent-headset door-stays-shut godot-main-door-keys world-colours-above forge-kept-line forge-offer-time forge-taken-down held-tag
  hud-sweep late-arrival leaving-vr-notes loading-line look-card-above menu-client menu-rows
  menu-size-at-start menu-soon move-note proof-in-a-world saves-as-they-leave verify-cost
  slow-down vr-sign-in-window vr-way walk-into-door`);
reserve("Input timing, motion or sampling by the clock", `
  arm-hint bar-stays-while-joining grove-ball hands-over-menu headset-said headset-throw hits-landed mic-press phone-pad
  presses-handed-over strike-block`);
reserve("Payment window and response deadlines", "payment-first");
reserve("Headset key presses and repeat timing", "typing-in-vr");
reserve("First click and pointer lock timing", "first-click-presses");
reserve("Isolate voice and speech as a precaution", "voice talk speak-in-a-room");
reserve("Forge ground and river drawing", "forge-cave-smooth forge-draw-pond forge-one-water forge-sea-mouth forge-walk-brush");
reserve("Audio timing, rendering or synchronisation", `
  captions-follow-sound cathedral-band-level cathedral-choir cathedral-choir-levels echo-check wavlake-radio
  cathedral-choir-served cathedral-choir-slow-link cathedral-echo cathedral-in-step cathedral-jukebox
  cathedral-one-choir cathedral-room-time choir choir-heard choir-in-step choir-window-joins front-row
  jukebox music-make music-served orchestra organ played room-echo`);
reserve("Shared local sandbox or stand-in relay", `
  buy-screen-run front-room front-room-godot owner-lists owners-screen room-tip sandbox-buy
  sandbox-shares stand-in-relay-try`, false);
reserve("Starts the sessions stack on fixed ports", "sessions-real", false);
reserve("The entire Forge test folder, including ground, river and crowded map tests", "test:forge");
export { alone };

// Some revisions have separate ground, river and crowded-map entry points.
function reservation(name, text) {
  if (alone.has(name)) return alone.get(name);
  if (/^(?:forge-)?(?:crowded|ground|rivers?)(?:-|$)/.test(name))
    return { reason: "Ground, river or crowded-map measurement", sensitive: true };
  if (/--vulkan\b|\bGRAPHICS\b|--use-angle=(?:vulkan|gl)\b|--enable-gpu\b/.test(text))
    return { reason: "Exclusive use of the graphics card" };
  if (name.startsWith("forge-")) return { reason: "Forge trial" };
  return {};
}

// Never include a service, a library or a live-site probe in a local row.
const excluded = new Set(["stand-in-relay", "live", "turn-live", "lib", "front-room-lib", "buy-screen",
  "forge-arrival", "forge-comments", "forge-gpu", "forge-lasting", "forge-private", "forge-route"]);

export function trialNames(root) {
  const names = readdirSync(join(root, "trials")).filter(f => /^[\w-]+\.mjs$/.test(f))
    .map(f => f.slice(0, -4)).filter(n => !excluded.has(n)).sort();
  if (existsSync(join(root, "sites/forge/test")) && existsSync(join(root, "sites/forge/vitest.config.mjs")))
    names.push("test:forge");
  return names;
}

// Look for clocks, measured intervals, frame rates and the kit's measuring tools.
// Ignore polling deadlines, and dates manufactured for the Forge's saved worlds.
export function measures(text) {
  const code = text.replace(/^\s*\/\/.*$/gm, "")
    .replace(/const end = performance\.now\(\) \+ ms;|performance\.now\(\) [<>] end/g, "")
    .replace(/Date\.now\(\)\s*-\s*[\w.]+\s*[<>]/g, "")
    .replace(/Date\.now\(\)\s*-\s*[\d_]+/g, "");
  return /performance\.(?:now|measure|mark)\s*\(|hrtime\b|console\.time\(|\b(?:drawRate|MOTION_FPS|frameMs|msPerFrame|framesPerSecond|p95|measureDrawBudget|nswpPixelsCost|rms|loudness|meter=\d+)\b|\bfps\s*[:=]\s*(?!\s*(?:window|true|false)\b)[(\w+]|frames a second here|EXT_disjoint_timer_query|setCPUThrottlingRate|Performance\.getMetrics|Date\.now\(\)\s*-\s*\w+(?![\w]|\s*<)/i.test(code);
}

// Include imported trial helpers and the TS pages bundled by the trial. A relative
// .js import can be the TypeScript source beside it. Keep the walk inside trials/.
function sources(root, name, cache) {
  const files = new Map();
  function visit(file) {
    if (files.has(file) || !file.startsWith("trials/") || !existsSync(join(root, file))) return;
    if (!cache.has(file)) cache.set(file, readFileSync(join(root, file), "utf8"));
    const text = cache.get(file);
    files.set(file, text);
    for (const [, ref] of text.matchAll(/["'`]((?:\.\.?\/|trials\/)[\w./-]+\.[cm]?[jt]s)["'`]/g)) {
      const path = ref.startsWith(".") ? join(dirname(file), ref) : join(ref);
      visit(path);
      visit(path.replace(/\.js$/, ".ts"));
    }
    for (const [, ref] of text.matchAll(/(?:from\s*|import\s*\(?\s*)["'](\.\.?\/[\w/-]+)["']/g)) {
      for (const suffix of [".ts", ".js", ".mjs", "/index.ts"]) visit(join(dirname(file), ref + suffix));
    }
    for (const [, page] of text.matchAll(/["'`]trials["'`]\s*,\s*((?:["'`][\w./-]+["'`]\s*,\s*)*["'`][\w./-]+\.[jt]s["'`])/g))
      visit(join("trials", ...page.split(/\s*,\s*/).map(x => x.slice(1, -1))));
  }
  visit(`trials/${name}.mjs`);
  // These device pages have a separate bundling step before they are served.
  if (name === "quest-hands") visit("trials/quest-hands/main.ts");
  if (name === "echo-check") for (const page of ["top", "world", "talk"]) visit(`trials/echo-check/${page}.ts`);
  return files;
}

export function catalogue(root) {
  const cache = new Map();
  return trialNames(root).map(name => {
    const files = sources(root, name, cache);
    const text = [...files].filter(([file]) => file !== "trials/lib.mjs").map(([, src]) => src).join("\n");
    const sites = new Set([...text.matchAll(/\bsites(?:\/|["'`]\s*,\s*["'`])([\w-]+)/g)].map(m => m[1]));
    // Names in a list of worlds, or a page picked at runtime. A dynamic
    // site path must also cover worlds other than the ones named literally.
    const dynamic = /\bsites(?:\/\$|["'`]\s*,\s*(?![\s"'`]))|sites\.json/.test(text);
    const { reason, sensitive } = reservation(name, text);
    const timed = [...files].some(([file, src]) => file !== "trials/lib.mjs" && measures(src));
    return { name, reason, sensitive: sensitive || timed, timed, files, text, sites, dynamic };
  });
}

export function affected(entries, changed) {
  const picked = new Set();
  for (const file of changed) {
    if (file.startsWith("sites/forge/test/")) {
      for (const e of entries) if (e.name === "test:forge") picked.add(e);
      continue;
    }
    if (/^(docs\/|CHANGELOG\.md$)|\.test\.ts$/.test(file)) continue;
    let hits = [];
    if (file.startsWith("trials/")) {
      const leaf = file.split("/").pop();
      hits = entries.filter(e => e.files.has(file) || e.text.includes(leaf) || e.text.includes(file.slice(7)));
    } else if (/^sites\/(?!shared\/|items\/|previews\/|announcements\/)[\w-]+\//.test(file)) {
      const site = file.split("/")[1];
      hits = entries.filter(e => e.dynamic || e.sites.has(site) || e.text.includes(site) || (site === "forge" && e.name === "test:forge"));
    }
    // Shared kit/build inputs, removed paths and unrecognised readers: err on the wide side.
    if (!hits.length) return entries;
    for (const entry of hits) picked.add(entry);
  }
  return entries.filter(e => picked.has(e));
}
