// What pointing at another row of the headset's menu costs (packages/sdk/src/console-sheet.ts, `aim`): a wrist menu and the
// floating one, ten rows down and ten back, the page's main thread slowed to a quarter as a headset's stands to a desk's.
// For each row: `drawn`, the time until `aim` comes back, and `sent`, the time for the next frame with the changed
// pictures going to the graphics chip, waited for (`readPixels`), over a frame with nothing changed. The menu is up in
// a page of its own with a real renderer. It judges nothing unless told to: `--most=4` fails where the two together are
// over that many milliseconds a row, at the middle row.
//
//   npm run trial -- trials/menu-row-cost.mjs            alone on the machine: it is a measure of time
//   ... --slow=4   how many times slower (4), --rounds=5   how many sweeps (5), --most=<ms>
import { ROOT as NSWP, SEALED } from "./lib.mjs";
const pw = await import(`${NSWP}/node_modules/playwright-core/index.mjs`);
const { build } = await import(`${NSWP}/node_modules/esbuild/lib/main.js`);
const arg = (name, or) => Number(process.argv.find((a) => a.startsWith(`--${name}=`))?.split("=")[1] ?? or);
const [slow, rounds, most] = [arg("slow", 4), arg("rounds", 5), arg("most", 0)];
const KIT = `${NSWP}/packages/sdk/src`;
const js = (
  await build({
    stdin: { contents: `export * as THREE from "three"; export { createSheetMenu } from "${KIT}/console-sheet.ts"; export { createControls } from "${KIT}/ui/model.ts";`, loader: "ts", resolveDir: NSWP },
    bundle: true, format: "iife", globalName: "__menu", target: "es2022", write: false, logLevel: "warning",
  })
).outputFiles[0].text;

const inPage = async ({ mount, rounds }) => {
  const { THREE, createSheetMenu, createControls } = window.__menu;
  const controls = createControls({ title: "A world" });
  for (let i = 0; i < 12; i++) controls.add({ id: `row${i}`, section: "room", label: `Something to do, number ${i + 1}`, icon: "music", value: () => "as it is", act() {} });
  const renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.setSize(1200, 1200);
  document.body.append(renderer.domElement);
  const gl = renderer.getContext();
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(70, 1, 0.05, 20);
  camera.position.z = 1.1;
  const menu = createSheetMenu(controls, { motion: () => true, shown: () => true });
  scene.add(menu.root);
  menu.section = "room";
  menu.paint(mount);
  menu.root.updateMatrixWorld(true);
  const one = new Uint8Array(4);
  const frame = () => {
    const t = performance.now();
    renderer.render(scene, camera);
    gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, one);
    return performance.now() - t;
  };
  const rest = (ms = 40) => new Promise((done) => setTimeout(done, ms));
  const rows = menu.boards()[0].boxes.map((b) => b.id).filter((id) => /row\d+$/.test(id)).slice(0, 10);
  let uploads = 0;
  const tex = gl.texSubImage2D.bind(gl);
  const tex0 = gl.texImage2D.bind(gl);
  const count = (a) => { const c = a.at(-1); if (c?.width && c?.getContext) uploads += c.width * c.height * 4; };
  gl.texSubImage2D = (...a) => (count(a), tex(...a));
  gl.texImage2D = (...a) => (count(a), tex0(...a));
  for (const id of rows) menu.aim(id), frame(), await rest(10);
  const [drawn, sent, still] = [[], [], []];
  uploads = 0;
  for (let r = 0; r < rounds; r++)
    for (const id of r % 2 ? [...rows].reverse() : rows) {
      menu.aim(null);
      frame();
      await rest();
      still.push(frame());
      const before = uploads;
      const t = performance.now();
      menu.aim(id);
      drawn.push(performance.now() - t);
      sent.push(frame());
      window.__bytes = uploads - before;
      await rest();
    }
  const mid = (a) => [...a].sort((x, y) => x - y)[Math.floor(a.length / 2)];
  const high = (a) => [...a].sort((x, y) => x - y)[Math.floor(a.length * 0.9)];
  const canvas = menu.surface.material.map.image;
  const info = gl.getExtension("WEBGL_debug_renderer_info");
  return { mount, rows: rows.length, canvas: `${canvas.width}x${canvas.height}`, card: info ? gl.getParameter(info.UNMASKED_RENDERER_WEBGL) : "", MBaRow: window.__bytes / 1e6, still: mid(still), drawn: mid(drawn), drawnHigh: high(drawn), sent: mid(sent), sentHigh: high(sent), aRow: mid(drawn.map((d, i) => d + sent[i] - still[i])) };
};

const browser = await pw.chromium.launch({ channel: "chrome", headless: true, args: [...SEALED(), "--use-angle=gl", "--ignore-gpu-blocklist"] });
let failed = 0;
try {
  for (const mount of ["wrist", "floating"]) {
    const page = await browser.newPage({ viewport: { width: 1200, height: 1200 } });
    page.on("pageerror", (e) => (failed++, console.log("FAIL a fault in the page:", e.message)));
    await page.setContent("<!doctype html><title>menu</title>");
    await page.addScriptTag({ content: js });
    const cdp = await page.context().newCDPSession(page);
    await cdp.send("Emulation.setCPUThrottlingRate", { rate: slow });
    const r = await Promise.race([page.evaluate(inPage, { mount, rounds }), new Promise((_d, no) => setTimeout(() => no(new Error("over 50 seconds")), 50_000))]);
    console.log(Object.entries(r).map(([k, v]) => `${k} ${typeof v === "number" ? Math.round(v * 100) / 100 : v}`).join(", "));
    if (r.rows < 10) (failed++, console.log(`FAIL only ${r.rows} rows were pointed at`));
    if (most && r.aRow > most) (failed++, console.log(`FAIL ${mount}: ${r.aRow.toFixed(2)} ms a row, over ${most}`));
    await page.close();
  }
} finally {
  await browser.close();
}
process.exit(failed ? 1 : 0);
