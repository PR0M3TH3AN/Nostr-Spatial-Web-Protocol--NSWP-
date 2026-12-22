// A world opened with BitRelay connected but never answering (docs/backlog/bitrelay-default-relay.md): it must be
// playing as soon as it is where BitRelay answers, and the room it joins must never ask BitRelay for anything. With the
// menu and the chat opened too, no question may be larger, nor more of them open at once, than BitRelay takes.
//
// The Grove from this checkout's own build (`node scripts/build-sites.mjs grove`), opened as a guest, by turns with
// BitRelay answering and with it silent, each in a profile of its own so nothing is remembered. What is a stand-in:
// every relay (each says it has nothing, 80 ms after it is asked). Nothing leaves this machine: every other request
// is refused and no WebSocket reaches anything. ROUNDS (3) is how many times each is opened.
import { SEALED, ROOT as NSWP, HOST, fulfill } from "./lib.mjs";
const pw = await import(`${NSWP}/node_modules/playwright-core/index.mjs`);
const { existsSync, readFileSync } = await import("node:fs");
const { extname, join, normalize } = await import("node:path");

const BITRELAY = "wss://relay.bitblocks.network";
const ROUNDS = Number(process.env.ROUNDS ?? 3);
const dist = join(NSWP, "sites", "grove", "dist");
if (!existsSync(join(dist, "index.html"))) throw new Error(`${dist} isn't built: node scripts/build-sites.mjs grove`);
const origin = `https://${HOST}:4395`;
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".json": "application/json; charset=utf-8", ".webp": "image/webp", ".ogg": "audio/ogg", ".txt": "text/plain; charset=utf-8", ".png": "image/png", ".glb": "model/gltf-binary", ".svg": "image/svg+xml" };
const rules = existsSync(join(dist, "vercel.json")) ? (JSON.parse(readFileSync(join(dist, "vercel.json"), "utf8")).headers ?? []).map((rule) => ({ fits: new RegExp(`^${rule.source}$`), headers: Object.fromEntries(rule.headers.filter((h) => !/strict-transport|cache-control/i.test(h.key)).map((h) => [h.key, h.value])) })) : [];
const browser = await pw.chromium.launch({ channel: "chrome", headless: true, args: [...SEALED(HOST), "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
const errors = [];

async function open(silent) {
  const ctx = await browser.newContext({ ignoreHTTPSErrors: true, viewport: { width: 960, height: 600 } });
  await ctx.addInitScript(() => { window.__nswpTrial = { gate: true }; });
  await ctx.route("**/*", async (route) => {
    const url = new URL(route.request().url());
    if (url.protocol === "data:" || url.protocol === "blob:") return route.continue();
    if (url.origin !== origin) return route.abort();
    const on = normalize(join(dist, url.pathname.endsWith("/") ? `${url.pathname}index.html` : url.pathname));
    if (!on.startsWith(dist) || !existsSync(on)) return fulfill(route, { status: 404, contentType: "text/plain", body: "not here" });
    return fulfill(route, { status: 200, contentType: TYPES[extname(on)] ?? "application/octet-stream", headers: Object.assign({}, ...rules.filter((r) => r.fits.test(url.pathname)).map((r) => r.headers)), body: readFileSync(on) });
  });
  /** The kinds each relay was asked for or sent; and the largest questions, and the most open at once on a connection. */
  const kinds = {};
  const most = { open: 0, filters: 0, values: 0, connections: 0 };
  const sockets = {};
  await ctx.routeWebSocket(/^wss?:\/\//, (ws) => {
    const relay = ws.url().replace(/\/$/, "");
    const seen = (kinds[relay] ??= new Set());
    const subs = new Set();
    sockets[relay] = (sockets[relay] ?? 0) + 1;
    most.connections = Math.max(most.connections, sockets[relay]);
    ws.onMessage((text) => {
      const [type, a, ...rest] = JSON.parse(String(text));
      if (type === "REQ") for (const f of rest) for (const k of f.kinds ?? ["any"]) seen.add(k);
      if (type === "EVENT") seen.add(a.kind);
      if (type === "CLOSE") subs.delete(a);
      if (type === "REQ") {
        subs.add(a);
        const values = {};
        for (const f of rest) for (const [k, v] of Object.entries(f)) if (k.startsWith("#")) values[k] = (values[k] ?? 0) + v.length;
        most.open = Math.max(most.open, subs.size);
        most.filters = Math.max(most.filters, rest.length);
        most.values = Math.max(most.values, 0, ...Object.values(values));
      }
      if (silent && relay === BITRELAY) return;
      setTimeout(() => { try { ws.send(JSON.stringify(type === "EVENT" ? ["OK", a.id, true, ""] : ["EOSE", a])); } catch { /* gone */ } }, 80);
    });
  });
  const page = await ctx.newPage();
  page.on("pageerror", (e) => errors.push(String(e).slice(0, 200)));
  const from = performance.now();
  await page.goto(`${origin}/`, { timeout: 120000 });
  const ready = await page.waitForFunction(() => window.__nswpTest?.state?.ready === true, null, { timeout: 120000, polling: 50 }).then(() => Math.round(performance.now() - from), () => null);
  if (ready !== null) await page.evaluate(() => window.__nswpTest.controls.run("desk-casual"));
  await page.waitForTimeout(3000);
  // The menu opened on each of its tabs in turn, then the chat, which puts the menu away: what a visitor can have asked.
  const ids = ready === null ? [] : await page.evaluate(async () => {
    const t = window.__nswpTest;
    const wait = (ms) => new Promise((done) => setTimeout(done, ms));
    t.hud.setOpen(true);
    await wait(300);
    const ids = [...document.querySelector("nswp-hud").shadowRoot.querySelectorAll('[role="tab"][data-tab]')].map((b) => b.dataset.tab);
    for (const id of ids) { t.hud.setOpen(true, id); await wait(400); }
    t.hud.setOpen(false);
    for (let i = 0; i < 40 && !t.controls.view().chat.ready; i++) await wait(250);
    document.activeElement?.blur();
    return ids;
  });
  if (ready !== null) await page.keyboard.press("Enter");
  await page.waitForTimeout(400);
  const chat = await page.evaluate(() => document.querySelector("nswp-hud")?.shadowRoot?.querySelector(".chat")?.getAttribute("data-state") === "open");
  const tabs = { ids, chat };
  await page.waitForTimeout(3000);
  await ctx.close();
  return { ready, most, tabs, kinds: Object.fromEntries(Object.entries(kinds).map(([k, v]) => [k, [...v]])) };
}

const runs = { answers: [], silent: [] };
for (let i = 0; i < ROUNDS; i++) for (const how of i % 2 ? ["silent", "answers"] : ["answers", "silent"]) runs[how].push(await open(how === "silent"));
await browser.close();

const live = (k) => k >= 20000 && k < 30000;
const all = [...runs.answers, ...runs.silent];
const middle = (list) => list.map((x) => x.ready).sort((a, b) => a - b)[Math.floor(list.length / 2)];
const [answers, silent] = [middle(runs.answers), middle(runs.silent)];
const checks = [
  ["the world was ready every time", all.every((x) => x.ready !== null)],
  ["BitRelay was asked for records", all.every((x) => (x.kinds[BITRELAY] ?? []).some((k) => !live(k)))],
  ["and never for anything live", all.every((x) => !(x.kinds[BITRELAY] ?? []).some(live))],
  ["the room did ask other relays for its live kinds", all.every((x) => Object.entries(x.kinds).filter(([r, k]) => r !== BITRELAY && k.some(live)).length >= 3)],
  ["no slower to open with BitRelay silent (a second at most, or a quarter)", silent - answers <= Math.max(1000, answers / 4)],
  ["the menu was opened on its tabs, and the chat after", all.every((x) => x.tabs.ids.length >= 3 && x.tabs.chat)],
  ["within what BitRelay takes: 20 questions open on a connection, 8 filters and 100 values of a tag in one", all.every((x) => x.most.open <= 20 && x.most.filters <= 8 && x.most.values <= 100)],
  ["no page errors", errors.length === 0],
];
console.log(JSON.stringify({ readyMs: { answers: runs.answers.map((x) => x.ready), silent: runs.silent.map((x) => x.ready) }, kinds: runs.silent[0].kinds, most: all.map((x) => x.most), tabs: all[0].tabs, errors }, null, 1));
for (const [name, ok] of checks) console.log(`${ok ? "✓" : "✗"} ${name}`);
const failed = checks.filter(([, ok]) => !ok).length;
console.log(failed ? `${failed} failed` : `all ${checks.length} passed`);
process.exit(failed ? 1 : 0);
