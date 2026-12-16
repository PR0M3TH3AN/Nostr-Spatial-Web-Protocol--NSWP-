// Two isolated Chrome profiles and real local WebRTC. Only the discovery relays are stand-ins, as in room-say.mjs.
import { existsSync, readFileSync } from "node:fs";
import { extname, join, normalize } from "node:path";
import { ROOT as NSWP, siteRules, fulfill } from "./lib.mjs";
const pw = await import(`${NSWP}/node_modules/playwright-core/index.mjs`);
setTimeout(
  () => {
    console.error("forge-room: over seven minutes, stopped: something waited with no end");
    process.exit(2);
  },
  7 * 60 * 1000,
).unref();

const WORLD = "https://forge.localhost";
const DIST = join(NSWP, "sites", "forge", "dist");
const TYPES = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".json": "application/json",
  ".css": "text/css",
  ".png": "image/png",
  ".svg": "image/svg+xml",
  ".glb": "model/gltf-binary",
  ".ogg": "audio/ogg",
  ".webp": "image/webp",
  ".wasm": "application/wasm",
};
if (!existsSync(join(DIST, "app.js"))) throw new Error("Build the sites first: npm run build");

const results = {};
const fail = [];
const check = (name, ok, got) => {
  results[name] = ok ? "ok" : { failed: got ?? null };
  if (!ok) fail.push(name);
};

// The stand-in relay: one for everyone in the trial, nothing reaching anywhere. Everything it is sent is kept, to be
// read at the end for anything of the values.
const relay = [];
const seen = [];
const subs = new Set();
const matches = (f, e) =>
  (!f.kinds || f.kinds.includes(e.kind)) &&
  (!f.authors || f.authors.includes(e.pubkey)) &&
  (!f.since || e.created_at >= f.since) &&
  Object.entries(f).every(([k, v]) => !k.startsWith("#") || e.tags.some((t) => t[0] === k.slice(1) && v.includes(t[1])));

const browser = await pw.chromium.launch({
  channel: "chrome",
  headless: true,
  args: [
    "--host-resolver-rules=MAP * ~NOTFOUND",
    "--disable-features=WebRtcHideLocalIpsWithMdns",
    "--use-angle=swiftshader",
    "--enable-unsafe-swiftshader",
    "--autoplay-policy=no-user-gesture-required",
  ],
});
const visitor = async (name) => {
  const ctx = await browser.newContext({ ignoreHTTPSErrors: true, viewport: { width: 1100, height: 700 } });
  await ctx.addInitScript(() => {
    window.__nswpTrial = { gate: true };
  });
  await ctx.routeWebSocket(/^wss?:\/\//, (ws) =>
    ws.onMessage((raw) => {
      let m;
      try {
        m = JSON.parse(String(raw));
      } catch {
        return;
      }
      if (m[0] === "EVENT") {
        const e = m[1];
        seen.push(JSON.stringify(e));
        if (!(e.kind >= 20000 && e.kind < 30000)) relay.push(e);
        ws.send(JSON.stringify(["OK", e.id, true, ""]));
        for (const s of subs)
          if (s.filters.some((f) => matches(f, e)))
            try {
              s.ws.send(JSON.stringify(["EVENT", s.id, e]));
            } catch {}
      } else if (m[0] === "REQ") {
        const filters = m.slice(2);
        for (const e of relay) if (filters.some((f) => matches(f, e))) ws.send(JSON.stringify(["EVENT", m[1], e]));
        ws.send(JSON.stringify(["EOSE", m[1]]));
        subs.add({ ws, id: m[1], filters });
      } else if (m[0] === "CLOSE") for (const s of subs) if (s.ws === ws && s.id === m[1]) subs.delete(s);
    }),
  );
  await ctx.route("**/*", (route) => {
    const url = new URL(route.request().url());
    if (url.protocol === "data:" || url.protocol === "blob:") return route.continue();
    if (url.origin !== WORLD) return route.abort();
    const on = normalize(join(DIST, url.pathname.endsWith("/") ? `${url.pathname}index.html` : url.pathname));
    if (!on.startsWith(DIST) || !existsSync(on))
      return fulfill(route, { status: 404, contentType: "text/plain", body: "not here" });
    return fulfill(route, {
      status: 200,
      contentType: TYPES[extname(on)] ?? "application/octet-stream",
      headers: siteRules(DIST)(url.pathname),
      body: readFileSync(on),
    });
  });
  const page = await ctx.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(`${name}: ${String(e).slice(0, 200)}`));
  const ev = (fn, arg) => page.evaluate(fn, arg);
  await page.goto(`${WORLD}/`, { timeout: 120000 });
  for (let i = 0; i < 200 && !(await ev(() => window.__nswpTest?.state?.ready === true).catch(() => false)); i++)
    await page.waitForTimeout(300);
  const room = () => ev(() => window.__nswpTest?.state?.room ?? null).catch(() => null);
  const state = () => ev(() => window.__nswpTest.state.forge);
  const act = (id) => ev((x) => window.__nswpTest.controls.run(x), id);
  const has = (id) =>
    ev(
      (x) =>
        window.__nswpTest.controls
          .view()
          .sections.flatMap((s) => s.items)
          .some((i) => i.id === x),
      id,
    );
  return { name, ctx, page, errors, ev, room, state, act, has };
};
const until = async (ask, ms = 20000) => {
  const end = Date.now() + ms;
  for (;;) {
    const got = await Promise.resolve()
      .then(ask)
      .catch(() => null);
    if (got || Date.now() > end) return got;
    await new Promise((r) => setTimeout(r, 200));
  }
};
const others = (r) => (r?.members ?? []).filter((k) => k !== r?.self);
try {
  const a = await visitor("Host"),
    b = await visitor("Builder");
  const need = async (name, test) => {
    const ok = await until(test, 25000);
    check(name, !!ok, null);
    if (!ok) {
      for (const v of [a, b])
        console.error(
          v.name,
          v.errors,
          (await v.state())?.team,
          await v.ev(() => window.__nswpTest.controls.view().sections.find((s) => s.id === "forge")),
        );
      throw Error(name);
    }
    console.log(name);
  };
  await need("Peers in the same room", async () => others(await a.room()).length && others(await b.room()).length);
  for (const v of [a, b]) {
    await need("Forge ready · " + v.name, async () => (await v.state())?.ready);
    await v.act("fg-tab-team");
    await need("Overview · " + v.name, async () => (await v.state()).overview);
  }
  await a.act("team-host");
  await need("Offer received", () => b.has("team-join-0"));
  await b.act("team-join-0");
  await need("Host asked to approve", () => a.has("team-allow-0"));
  await need("No edit access yet", async () => (await b.state()).team === "Waiting for approval");
  await a.act("team-allow-0");
  await need("Approved", async () => (await b.state()).team.includes("Revision 0"));
  const same = async (n) => {
    const x = await a.state(),
      y = await b.state();
    return x.team.includes("Revision " + n) && y.team.includes("Revision " + n) && x.ready && y.ready && x.root === y.root;
  };
  await b.act("fg-tab-terrain");
  await a.act("fg-tab-terrain");
  await b.act("fg-natural");
  await need("Guest paint confirmed with the same hash", () => same(1));
  await a.act("forge-add");
  await a.page.mouse.click(535, 350);
  await need("Host terrain on both clients", async () => (await same(2)) && (await b.state()).strokes === 1);
  await a.act("forge-undo");
  await need("Host selective undo on both clients", async () => (await same(3)) && (await b.state()).strokes === 0);
  await b.act("fg-tab-build");
  await b.act("fg-build-room");
  await b.page.mouse.move(453, 243);
  await b.page.mouse.down();
  await b.page.mouse.move(597, 360, { steps: 5 });
  await b.page.mouse.up();
  await need("Builder room on both clients", async () => (await same(4)) && (await a.state()).blocks === 1);
  const late = await visitor("Late editor");
  await need("Late editor loaded", async () => (await late.state())?.ready);
  await late.act("fg-tab-team");
  await need("Late editor in Overview", async () => (await late.state()).overview);
  await need("New arrival sees the host", () => late.has("team-join-0"));
  await late.act("team-join-0");
  await a.act("fg-tab-team");
  await need("Second permission request", () => a.has("team-allow-0"));
  await a.act("team-allow-0");
  await need("Late replay reconstructs all four revisions", async () => (await late.state()).root === (await a.state()).root);
  await late.act("fg-tab-lighting");
  await late.act("fg-sun");
  await need(
    "Three editors agree after relighting",
    async () => (await same(5)) && (await late.state()).root === (await a.state()).root,
  );
  await b.act("fg-tab-terrain");
  await b.act("forge-add");
  await late.act("fg-tab-terrain");
  await late.act("forge-add");
  await Promise.all([b.page.mouse.click(405, 350), late.page.mouse.click(695, 350)]);
  await need(
    "Disjoint simultaneous strokes survive",
    async () => (await same(7)) && (await late.state()).root === (await a.state()).root && (await a.state()).strokes === 2,
  );
  await b.act("forge-undo");
  await need(
    "Builder undoes only their own hill",
    async () => (await same(8)) && (await late.state()).root === (await a.state()).root && (await a.state()).strokes === 1,
  );
  await late.act("fg-tab-nature");
  await late.act("fg-wind");
  await late.act("fg-wind-power");
  await need("Wind settings converge on all three clients", async () =>
    (await same(9)) && (await late.state()).root === (await a.state()).root &&
    await b.ev(() => window.__forge.wind().strength === 15));
  await a.act("team-remove-0");
  await need("Access revoked", async () => !(await b.state()).team);
  await a.act("team-leave");
  await need(
    "Host ends session without losing the last revision",
    async () => !(await late.state()).team && (await late.state()).root === (await a.state()).root,
  );
  check("Late editor has no page errors", !late.errors.length, late.errors);
  check("No edits at relay", !seen.some((s) => s.includes("forge:")), null);
  check("No page errors", !a.errors.length && !b.errors.length, [...a.errors, ...b.errors]);
} finally {
  await browser.close();
}
console.log(results);
if (fail.length) process.exitCode = 1;
