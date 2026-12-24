// The You tab (packages/sdk/src/ui/identity.ts), as a visitor sees it: a guest, signed in, and signed out, at a desk, on
// a phone and in a made-up Quest 3 (iwer). For each: a picture of the open tab (under SHOTS/you-tab, never committed)
// and its rows as the menu holds them (docs/backlog/you-menu-overhaul.md: "this login and "you" menu needs an
// overhaul"). And the design, checked in each:
//
//   card     who you are, first: "Guest", your name, or "Not signed in";
//   next     one clear next step: "Sign in with your phone" as the main button for a guest or someone signed out, with
//            "Other ways to sign in" (and for a guest "Keep this guest as your account") under it; signed in, "Sign
//            out" and "Switch account", and no main button;
//   icons    no two rows share an icon;
//   host     no row names the sign-in address: it is said once, in the tab's note;
//   drawn    every row is drawn: in the flat menu, and on the headset's sheet;
//   on screen  at a desk and on a phone, every row in sight without scrolling.
//
// And the three tabs after it, Wallet, Files and BitAgents (packages/sdk/src/ui/app-tabs.ts): a picture of each, that they
// stand side by side in that order, each with its line and its one button, and signed out the way to sign in. The view
// "bitbrowser" is the headset with a browser that shows windows over the world (`nswp.can("windows")`): there one press on
// each tab opens its page, and nobody leaves VR. What is opened is written down, never opened.
//
// What is real: this checkout's build of the Gallery (sites/gallery/dist: `node scripts/build-sites.mjs gallery`), its
// own menu in the browser and in the headset, real presses. What is a stand-in: BitLogin's hidden signer, answering as
// a guest, as an account ("Ada", a made-up key: nothing is signed) or signed out; and the visitor's client, a page
// that frames the world (served on the world's own host, at /__client/: a frame of another host isn't drawn in a
// headless headset's pictures) and says it shows BitLogin's panel over it (NSWP-02, "A client that keeps
// the screen"), as BitPortal's shell does: so the rows that open that panel (Account, Purchases) are shown. Nothing is fetched from elsewhere;
// relays are answered "nothing".
//
//   npm run trial -- trials/you-tab.mjs [desk|phone|headset|bitbrowser] [guest|signed|out]
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { extname, join, normalize } from "node:path";
import { SEALED, ROOT as NSWP, SHOTS, siteRules, fulfill } from "./lib.mjs";
const pw = await import(`${NSWP}/node_modules/playwright-core/index.mjs`);

const SITE = "https://gallery.test";
const SIGN_IN = "https://bitlogin.network";
const CLIENT = `${SITE}/__client/`;
/** The visitor's client, stood in: the world in a frame filling the screen, and its answer that it keeps the screen and shows BitLogin's panel. */
const clientPage = `<!doctype html><meta charset="utf-8"><style>html,body{margin:0;height:100%;background:#000}iframe{border:0;width:100%;height:100%;display:block}</style>
<iframe src="${SITE}/" allow="xr-spatial-tracking; fullscreen; clipboard-write; autoplay"></iframe><script>
addEventListener("message", (e) => {
  if (e.origin !== ${JSON.stringify(SITE)} || !e.data || typeof e.data !== "object") return;
  if (e.data.nswp === "here" || (e.data.nswp === "screen" && !("holds" in e.data))) e.source.postMessage({ nswp: "screen", holds: true, filled: false, signIn: ${JSON.stringify(SIGN_IN)} }, ${JSON.stringify(SITE)});
});
</script>`;
const DIST = join(NSWP, "sites", "gallery", "dist");
const OUT = join(SHOTS, "you-tab");
const IWER = readFileSync(join(NSWP, "node_modules", "iwer", "build", "iwer.min.js"), "utf8");
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".webp": "image/webp", ".png": "image/png", ".jpg": "image/jpeg", ".glb": "model/gltf-binary", ".wasm": "application/wasm", ".svg": "image/svg+xml", ".webm": "audio/webm", ".mp3": "audio/mpeg", ".ogg": "audio/ogg", ".woff2": "font/woff2", ".ktx2": "image/ktx2" };
const STATES = {
  guest: { unlocked: true, pubkey: "1".repeat(64), guest: true },
  signed: { unlocked: true, pubkey: "2".repeat(64), guest: false, name: "Ada" },
  out: { unlocked: false },
};
/** BitLogin's hidden signer, stood in, answering as one of `STATES`. */
const signerPage = (now) => `<!doctype html><meta charset="utf-8"><script>
const say = (m) => parent.postMessage({ nswp: "nswp-signer", v: 1, ...m }, ${JSON.stringify(SITE)});
const now = ${JSON.stringify(now)};
addEventListener("message", (e) => {
  const d = e.data;
  if (e.origin !== ${JSON.stringify(SITE)} || !d || d.nswp !== "nswp-signer") return;
  if (d.t === "state") say({ t: "state", ...(d.id ? { id: d.id } : {}), ...now });
});
say({ t: "ready" });
say({ t: "state", ...now });
</script>`;

const args = process.argv.slice(2);
const views = args.filter((a) => ["desk", "phone", "headset", "bitbrowser"].includes(a));
const states = args.filter((a) => a in STATES);
if (!existsSync(join(DIST, "index.html"))) {
  console.error("you-tab: build the Gallery first: node scripts/build-sites.mjs gallery");
  process.exit(2);
}
mkdirSync(OUT, { recursive: true });
const report = [];
const faults = [];
const browser = await pw.chromium.launch({ channel: "chrome", headless: true, args: [...SEALED(), "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
try {
  for (const view of views.length ? views : ["desk", "phone", "headset", "bitbrowser"]) {
    const headset = view === "headset" || view === "bitbrowser";
    for (const state of states.length ? states : view === "bitbrowser" ? ["signed"] : Object.keys(STATES)) {
      const name = `${view}-${state}`;
      const ctx = await browser.newContext({ ignoreHTTPSErrors: true, ...(view === "phone" ? { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 } : headset ? { viewport: { width: 2200, height: 1400 } } : { viewport: { width: 1100, height: 700 } }) });
      const row = { view, state };
      try {
        // Every window the world would open, written down and not opened.
        await ctx.addInitScript((shows) => { window.__opened = []; window.open = (address) => (window.__opened.push(String(address)), null); if (shows) window.nswp = { can: (name) => name === "windows" }; }, view === "bitbrowser");
        if (headset) await ctx.addInitScript(`${IWER}; window.__xr = new IWER.XRDevice(IWER.metaQuest3, { stereoEnabled: false }); window.__xr.installRuntime({ forceInstall: true });`);
        await ctx.routeWebSocket(/^wss?:\/\//, (ws) => ws.onMessage((m) => { let msg; try { msg = JSON.parse(String(m)); } catch { return; } if (msg[0] === "REQ") ws.send(JSON.stringify(["EOSE", msg[1]])); }));
        await ctx.route("**/*", (route) => {
          const url = new URL(route.request().url());
          if (url.protocol === "data:" || url.protocol === "blob:") return route.continue();
          if (url.href === CLIENT) return fulfill(route, { status: 200, contentType: "text/html; charset=utf-8", body: clientPage });
          if (url.origin === SIGN_IN && url.pathname === "/signer/") return fulfill(route, { status: 200, contentType: "text/html; charset=utf-8", body: signerPage(STATES[state]) });
          if (url.origin !== SITE) return route.abort();
          const on = normalize(join(DIST, url.pathname.endsWith("/") ? `${url.pathname}index.html` : url.pathname));
          if (!on.startsWith(DIST) || !existsSync(on)) return fulfill(route, { status: 404, contentType: "text/plain", body: "not here" });
          return fulfill(route, { status: 200, contentType: TYPES[extname(on)] ?? "application/octet-stream", headers: siteRules(DIST)(url.pathname), body: readFileSync(on) });
        });
        const page = await ctx.newPage();
        const errors = [];
        page.on("pageerror", (e) => errors.push(String(e).slice(0, 200)));
        const world = () => page.frames().find((f) => f !== page.mainFrame() && f.url().startsWith(SITE));
        const ev = (fn, a) => world().evaluate(fn, a);
        const until = async (ask, ms) => { const end = Date.now() + ms; for (;;) { const got = await Promise.resolve().then(ask).catch(() => null); if (got || Date.now() > end) return got; await page.waitForTimeout(150); } };
        const youRows = () => ev(() => window.__nswpTest.controls.view().sections.find((s) => s.id === "you")?.items.map((i) => ({ kind: i.kind, label: i.label, icon: i.icon, tone: i.tone, detail: i.detail ?? "" })) ?? []);
        await page.goto(CLIENT, { timeout: 60000 });
        await until(() => world() && ev(() => window.__nswpTest?.state?.ready === true), 90000);
        // The signer's answer read: a guest's or an account's rows, or a signed-out visitor's.
        await until(async () => (await youRows()).length > 0, 15000);
        await page.waitForTimeout(1500);
        if (!headset) {
          await ev(() => window.__nswpTest.hud.setOpen(true, "you"));
          await page.waitForTimeout(900);
          // Every row on screen without scrolling: how far the rows run past their box, in pixels.
          row.over = await ev(() => { const r = document.querySelector("nswp-hud")?.shadowRoot?.querySelector("section.sheet .rows"); return r ? r.scrollHeight - r.clientHeight : null; });
          row.drawn = await ev(() => [...(document.querySelector("nswp-hud")?.shadowRoot?.querySelectorAll("section.sheet .rows > *") ?? [])].filter((e) => e.getClientRects().length).map((e) => { const r = e.getBoundingClientRect(); return { text: e.textContent.trim().replace(/\s+/g, " ").slice(0, 120), w: Math.round(r.width) }; }));
        } else {
          await ev(() => window.__nswpTest.hud.setOpen(true, "look"));
          const enter = world().locator("nswp-hud").getByRole("button", { name: /Enter VR/ }).first();
          const box = await until(() => enter.boundingBox(), 15000);
          if (box) await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
          if (!(await until(() => ev(() => window.__nswpTest.state.xr === "presenting"), 30000))) throw new Error("no headset session");
          await page.waitForTimeout(800);
          await ev(() => { for (const side of ["left", "right"]) { const c = window.__xr.controllers[side]; c.position.set(side === "left" ? -0.25 : 0.25, 0.9, -0.2); c.quaternion.set(0, 0, 0, 1); } });
          await page.waitForTimeout(500);
          await ev(() => window.__nswpTest.console.setOpen(true));
          await page.waitForTimeout(900);
          await ev(() => window.__nswpTest.console.pressLabelled("You"));
          await page.waitForTimeout(1500);
          row.drawn = (await ev(() => window.__nswpTest.console.describe())).buttons;
        }
        row.rows = await youRows();
        row.card = await ev(() => window.__nswpTest.controls.view().sections.find((s) => s.id === "you")?.card?.title ?? null);
        const labels = row.rows.map((r) => r.label);
        const want = { guest: { card: "Guest", rows: ["Sign in with your phone", "Other ways to sign in", "Keep this guest as your account", "Account", "Purchases"], primary: "Sign in with your phone" }, signed: { card: "Ada", rows: ["Sign out", "Switch account", "Account", "Purchases"], primary: null }, out: { card: "Not signed in", rows: ["Sign in with your phone", "Other ways to sign in"], primary: "Sign in with your phone" } }[state];
        const wrong = [];
        if (row.card !== want.card) wrong.push(`card "${row.card}", not "${want.card}"`);
        for (const w of want.rows) if (!labels.includes(w)) wrong.push(`no "${w}"`);
        const primaries = row.rows.filter((r) => r.tone === "primary").map((r) => r.label);
        if (want.primary ? primaries.length !== 1 || primaries[0] !== want.primary : primaries.length) wrong.push(`main button: ${primaries.join(", ") || "none"}`);
        const icons = row.rows.map((r) => r.icon).filter(Boolean);
        if (new Set(icons).size !== icons.length) wrong.push(`icons shared: ${icons.join(" ")}`);
        if (labels.some((l) => /bitlogin\.network/.test(l))) wrong.push("a row names the sign-in address");
        const drawnText = (row.drawn ?? []).map((d) => (typeof d === "string" ? d : d.text)).join(" | ");
        for (const l of labels) if (!drawnText.includes(l)) wrong.push(`"${l}" not drawn`);
        if (row.over !== undefined && (row.over === null || row.over > 1)) wrong.push(`rows run ${row.over}px past their box: not all on screen`);
        row.checks = wrong.length ? wrong : "ok";
        if (wrong.length) faults.push(`${name}: ${wrong.join("; ")}`);
        row.picture = join(OUT, `${name}.png`);
        // In the headset, the menu where it floats before the eyes, cut from a large view so its words can be read.
        await page.screenshot({ path: row.picture, ...(headset ? { clip: { x: 760, y: 680, width: 680, height: 440 } } : {}) });
        // Their money, their files and their agents, one tab after another.
        const inOrder = (await ev(() => window.__nswpTest.controls.view().sections.map((s) => s.id))).join(" ");
        const appFaults = inOrder.includes("bl-wallet bl-files agents") ? [] : [`not side by side: ${inOrder}`];
        row.apps = {};
        for (const [label, id, button] of [["Wallet", "bl-wallet", "Open your wallet"], ["Files", "bl-files", "Open your files"], ["BitAgents", "agents", "Open BitAgents"]]) {
          await ev(() => void (window.__opened.length = 0));
          if (!headset) await ev((id) => window.__nswpTest.hud.setOpen(true, id), id);
          else if (!(await ev((label) => window.__nswpTest.console.pressLabelled(label), label))) appFaults.push(`${label} can't be pressed`);
          await page.waitForTimeout(1200);
          const tab = await ev((id) => { const s = window.__nswpTest.controls.view().sections.find((x) => x.id === id); return s ? { note: s.note, rows: s.items.map((i) => i.label) } : null; }, id);
          const opened = await ev(() => [...window.__opened]);
          const picture = join(OUT, `${name}-${label.toLowerCase()}.png`);
          await page.screenshot({ path: picture, ...(headset ? { clip: { x: 760, y: 680, width: 680, height: 440 } } : {}) });
          row.apps[label] = { ...tab, opened, picture };
          const signIn = (tab?.rows ?? []).some((r) => /^(Sign in|Secure this account)/i.test(r));
          if (!tab?.note) appFaults.push(`${label} says nothing`);
          if ((tab?.rows ?? []).includes(button) !== (state !== "out" || id === "agents")) appFaults.push(`${label}: rows ${tab?.rows.join(", ")}`);
          if (signIn !== (state !== "signed")) appFaults.push(`${label}: ${signIn ? "asks someone signed in to sign in" : "no way to sign in"}`);
          if (opened.length !== (view === "bitbrowser" ? 1 : 0)) appFaults.push(`${label}: the tab opened ${opened.length} windows`);
        }
        if (view === "bitbrowser" && !(await ev(() => window.__nswpTest.state.xr === "presenting"))) appFaults.push("a tab left VR");
        if (appFaults.length) faults.push(`${name}: ${appFaults.join("; ")}`);
        if (errors.length) faults.push(`${name}: page errors: ${errors.join(" | ")}`);
      } catch (e) {
        row.error = String(e?.message ?? e).slice(0, 300);
        faults.push(`${name}: ${row.error}`);
      } finally {
        await ctx.close().catch(() => null);
      }
      report.push(row);
      console.log(`you-tab: ${name}: ${row.error ?? `${row.rows?.length ?? 0} rows, ${Array.isArray(row.checks) ? row.checks.join("; ") : row.checks}`}, picture ${row.picture ?? "none"}`);
    }
  }
} finally {
  await browser.close();
}
writeFileSync(join(OUT, "report.json"), JSON.stringify(report, null, 1));
console.log(JSON.stringify(report, null, 1));
if (faults.length) {
  console.error(`you-tab: ${faults.length} faults:\n- ${faults.join("\n- ")}`);
  process.exit(1);
}
console.log(`you-tab: ${report.length} views pictured`);
