// "Your look"'s preview through a client's menu (protocol/02-doors.md, "Pictures": a turning card): the stand-in
// client (trials/stand-in-client/main.ts, the kit's own portBelow and mountMenu, as BitPortal's shell has them) draws
// the menu over this checkout's Grove in a frame, with "Your look" in the Grove's menu by the trial's word
// (`__nswpTrial.lookEditor`). Every word the world says up is counted in the client's page as it arrives.
//
// - On another tab, nothing of the card is sent, and the world draws no preview.
// - On "Your look", its picture comes as `card:your-look`, about five a second, and the client's sheet draws it large,
//   as a thing (no letter in its place).
// - Back on another tab, and with the menu put away, it stops at once, and so does the world's drawing.
// A picture of the sheet goes to SHOTS.
//
//   npm run build && npm run trial -- trials/look-card-above.mjs
import { existsSync, mkdirSync, readFileSync } from "node:fs";
import { extname, join, normalize } from "node:path";
import { SEALED, HOST, NO_ICE, ROOT as NSWP, SHOTS, siteRules, fulfill } from "./lib.mjs";
const pw = await import(`${NSWP}/node_modules/playwright-core/index.mjs`);
const { build } = await import(`${NSWP}/node_modules/esbuild/lib/main.js`);

// Both at this machine's own address, so the Grove takes the trial's word: it offers "Your look" only on a local host.
const WORLD = `https://${HOST}:4396`;
const CLIENT = `https://${HOST}:4397`;
const DIST = join(NSWP, "sites", "grove", "dist");
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".json": "application/json", ".css": "text/css", ".png": "image/png", ".svg": "image/svg+xml", ".glb": "model/gltf-binary", ".ogg": "audio/ogg", ".webp": "image/webp", ".wav": "audio/wav", ".mp3": "audio/mpeg" };
if (!existsSync(join(DIST, "app.js"))) throw new Error("Build the sites first: npm run build");
const shots = join(SHOTS, "look-card-above");
mkdirSync(shots, { recursive: true });
const results = {};
const fail = [];
const check = (name, ok, got) => {
  results[name] = ok ? "ok" : { failed: got ?? null };
  if (!ok) (fail.push(name), console.error(`look-card-above: failed: ${name}: ${JSON.stringify(got ?? null)}`));
};

const bundle = await build({ entryPoints: [join(NSWP, "trials", "stand-in-client", "main.ts")], bundle: true, format: "esm", target: "es2022", write: false, logLevel: "warning", absWorkingDir: NSWP });
const clientJs = bundle.outputFiles[0].text;
const clientPage = `<!doctype html><meta charset="utf-8"><title>stand-in client</title>
<style>html,body{margin:0;height:100%;background:#000}iframe{border:0;width:100%;height:100%;display:block}</style>
<iframe id="view" src="${WORLD}/" allow="xr-spatial-tracking *; microphone *; autoplay *; gamepad *; clipboard-write *; fullscreen 'none'"></iframe>
<script type="module" src="/app.js"></script>`;
const rules = siteRules(DIST, { "https://portal.bitblocks.network": CLIENT });

// Drawn with this machine's graphics card, as a visitor's page is (menu-client.mjs says why): drawn without one, the
// world renders a frame or two a second, and the preview with it. `--software` draws that way, and says the rate.
const SOFTWARE = process.argv.includes("--software");
const browser = await pw.chromium.launch({ channel: "chrome", headless: true, args: [...SEALED(HOST), ...(SOFTWARE ? ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] : ["--use-angle=gl", "--enable-gpu", "--ignore-gpu-blocklist"])] });
{
  const probe = await browser.newPage();
  results["what drew the pages"] = await probe.evaluate(() => {
    const gl = document.createElement("canvas").getContext("webgl2");
    const info = gl?.getExtension("WEBGL_debug_renderer_info");
    return gl ? String(gl.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER)) : "no WebGL at all";
  }).catch(() => "not known");
  await probe.close();
}
try {
  for (const phone of [false, true]) {
    const where = phone ? "on a phone" : "at a desk";
    const ctx = await browser.newContext({ ignoreHTTPSErrors: true, ...(phone ? { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true } : { viewport: { width: 1100, height: 760 } }) });
    // Its room asks nowhere for TURN servers: the ICE host would be "fetched from anywhere else" (NO_ICE, lib.mjs).
    await ctx.addInitScript(NO_ICE);
    const elsewhere = new Set();
    await ctx.route("**/*", (route) => {
      const url = new URL(route.request().url());
      if (url.protocol === "data:" || url.protocol === "blob:") return route.continue();
      if (url.origin === CLIENT) return fulfill(route, { status: 200, contentType: url.pathname === "/app.js" ? TYPES[".js"] : TYPES[".html"], body: url.pathname === "/app.js" ? clientJs : clientPage });
      // The Grove's frame for the visitor's own signer (BitLogin's, by default) is refused here, as in menu-client.mjs.
      if (url.origin === "https://bitlogin.network") return route.abort();
      if (url.origin !== WORLD) return elsewhere.add(url.origin), route.abort();
      const on = normalize(join(DIST, url.pathname.endsWith("/") ? `${url.pathname}index.html` : url.pathname));
      if (!on.startsWith(DIST) || !existsSync(on)) return fulfill(route, { status: 404, contentType: "text/plain", body: "not here" });
      return fulfill(route, { status: 200, contentType: TYPES[extname(on)] ?? "application/octet-stream", headers: rules(url.pathname), body: readFileSync(on) });
    });
    await ctx.routeWebSocket(/^wss?:\/\//, (ws) =>
      ws.onMessage((m) => {
        let msg;
        try { msg = JSON.parse(String(m)); } catch { return; }
        if (msg[0] === "REQ") ws.send(JSON.stringify(["EOSE", msg[1]]));
      }),
    );
    // In the world's page: "Your look" by the trial's word. In the client's: every card picture counted as it arrives.
    await ctx.addInitScript(([world, client]) => {
      // Kept beside NO_ICE's word (iceFrom), set before: replaced, the room would ask the ICE host after all.
      if (location.origin === world) window.__nswpTrial = Object.assign(window.__nswpTrial ?? {}, { lookEditor: true });
      if (location.origin === client) {
        window.__cards = [];
        window.__tabs = [];
        addEventListener("message", (e) => {
          const d = e.data;
          if (e.origin === world && d?.nswp === "menu" && d.id === "card:your-look" && d.picture) window.__cards.push({ at: performance.now(), w: d.picture.width, h: d.picture.height });
        });
      }
    }, [WORLD, CLIENT]);
    const page = await ctx.newPage();
    const errors = [];
    page.on("pageerror", (e) => errors.push(String(e).slice(0, 200)));
    page.on("console", (m) => { if (m.type() === "error" && /shader|THREE\.WebGLProgram|Content Security Policy|Refused/i.test(m.text())) errors.push(m.text().slice(0, 300)); });
    await page.goto(`${CLIENT}/`, { timeout: 60000 });
    const frame = () => page.frames().find((f) => f.url().startsWith(WORLD));
    const described = async () => page.evaluate(() => !!window.__client?.below?.world?.sections.some((s) => s.id === "your-look" && s.card?.turning === true)).catch(() => false);
    for (let i = 0; i < 200 && !(await described()); i++) await page.waitForTimeout(300);
    check(`${where}: the world describes "Your look" with a turning card, and no picture inside it`, await described(), await page.evaluate(() => window.__client?.below?.world?.sections.map((s) => [s.id, s.card ?? null])).catch(() => null));
    const cards = () => page.evaluate(() => window.__cards.length);
    const drawnInWorld = () => frame().evaluate(() => window.__nswpTest.lookEditor().preview.drawn).catch(() => -1);
    const open = (tab) => page.evaluate((t) => (t ? window.__client.menu.setOpen(true, t) : window.__client.menu.setOpen(false)), tab);

    // On another tab: nothing.
    await open("travel");
    await page.waitForTimeout(1500);
    check(`${where}: with the menu up on Travel, no picture of the card is sent, and the world draws no preview`, (await cards()) === 0 && (await drawnInWorld()) === 0, { cards: await cards(), drawn: await drawnInWorld() });

    // On "Your look": about five a second, each a bitmap of at most 256 a side.
    await open("your-look");
    await page.waitForTimeout(800);
    const startAt = await cards();
    const t0 = Date.now();
    await page.waitForTimeout(3000);
    const perSecond = ((await cards()) - startAt) / ((Date.now() - t0) / 1000);
    results[`${where}: card pictures a second on "Your look"`] = Number(perSecond.toFixed(2));
    // At most five a second, whatever draws the pages; at least three where the graphics card draws them.
    check(`${where}: on "Your look" the card's picture comes about five times a second (${SOFTWARE ? "at most 6, drawn without the card" : "3 to 6"})`, perSecond <= 6.2 && (SOFTWARE || perSecond >= 3), perSecond);
    const sizes = await page.evaluate(() => window.__cards.slice(-3).map((c) => [c.w, c.h]));
    results[`${where}: the last pictures' sizes`] = sizes;
    check(`${where}: each picture is a bitmap of at most 256 a side`, sizes.length > 0 && sizes.every(([w, h]) => w > 0 && h > 0 && w <= 256 && h <= 256), sizes);
    // The client's sheet draws it large, as a thing: a canvas with something in it where the letter was.
    const sheet = await page.evaluate(() => {
      const root = window.__client.menu.element.shadowRoot ?? window.__client.menu.element;
      const card = root.querySelector(".person.thing");
      const canvas = card?.querySelector(".face canvas");
      if (!canvas) return { thing: !!card, letter: card?.querySelector(".face")?.textContent ?? null, painted: 0 };
      const d = canvas.getContext("2d").getImageData(0, 0, canvas.width, canvas.height).data;
      let painted = 0;
      for (let i = 3; i < d.length; i += 4) if (d[i] > 0) painted++;
      return { thing: true, letter: card.querySelector(".face").textContent, painted, of: canvas.width * canvas.height };
    });
    results[`${where}: the card in the client's sheet`] = sheet;
    check(`${where}: the client's sheet draws the card as a thing, the Docent painted where the letter "Y" was`, sheet.thing && !sheet.letter && sheet.painted > 500, sheet);
    await page.screenshot({ path: join(shots, `your-look-${phone ? "phone" : "desk"}.png`) });
    const drewThen = await drawnInWorld();
    check(`${where}: the world drew its preview while "Your look" was shown`, drewThen > 5, drewThen);

    // Another tab: it stops (one already on its way may still come).
    await open("travel");
    await page.waitForTimeout(400);
    let before = await cards();
    let drew = await drawnInWorld();
    await page.waitForTimeout(1500);
    check(`${where}: back on Travel, it stops at once, and the world stops drawing`, (await cards()) - before <= 1 && (await drawnInWorld()) - drew <= 1, { more: (await cards()) - before, drawnMore: (await drawnInWorld()) - drew });

    // "Your look" again, then the menu put away: it stops.
    await open("your-look");
    await page.waitForTimeout(1000);
    const again = await cards();
    check(`${where}: on "Your look" again, it starts again`, again > before + 2, { before, again });
    await open(null);
    await page.waitForTimeout(400);
    before = await cards();
    drew = await drawnInWorld();
    await page.waitForTimeout(1500);
    check(`${where}: with the menu put away, nothing more is sent or drawn`, (await cards()) - before <= 1 && (await drawnInWorld()) - drew <= 1, { more: (await cards()) - before, drawnMore: (await drawnInWorld()) - drew });

    check(`${where}: no page errors, no shader errors, nothing refused by the content rules`, errors.length === 0, errors);
    check(`${where}: nothing was fetched from anywhere else`, elsewhere.size === 0, [...elsewhere]);
    await ctx.close();
  }
} finally {
  await browser.close();
}
console.log(JSON.stringify(results, null, 1));
if (fail.length) {
  console.error(`look-card-above: ${fail.length} failed: ${fail.join("; ")}`);
  process.exit(1);
}
console.log("look-card-above: all passed");
