// Trying an unsigned item on the builder's own machine (docs/backlog/items-made-by-strangers.md, slice 3): two guests,
// Ada and Ben, in this checkout's Grove at this machine's own network address (what serve-local --lan serves on),
// under the Grove's own rules, with a stand-in relay. Ada tries the tin mug's model as an unsigned item of her own
// (`__nswpTrial.trying`, which the Grove passes to `createItems({ trying })`); Ben tries nothing.
//
// - Ada's Bag shows "Try: My mug", saying plainly it is seen only by her. One press holds it: its model, fetched from
//   the world's own /try/ and checked by its hash, is in her hand.
// - Ben sees her holding nothing, and fetches nothing of it.
// - The same build at 127.0.0.2, a loopback address the kit's local serving never uses (isLocalHost takes it, and
//   isTryingHost doesn't), shows no "Try" at all.
//
//   npm run build && npm run trial -- trials/item-trying.mjs
import { existsSync, readFileSync } from "node:fs";
import { extname, join, normalize } from "node:path";
import { HOST, ROOT as NSWP, siteRules } from "./lib.mjs";
const pw = await import(`${NSWP}/node_modules/playwright-core/index.mjs`);

const DIST = join(NSWP, "sites", "grove", "dist");
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".json": "application/json", ".css": "text/css", ".png": "image/png", ".svg": "image/svg+xml", ".glb": "model/gltf-binary", ".ogg": "audio/ogg", ".webp": "image/webp", ".wav": "audio/wav", ".mp3": "audio/mpeg" };
if (!existsSync(join(DIST, "app.js"))) throw new Error("Build the sites first: npm run build");
const mugWords = JSON.parse(readFileSync(join(NSWP, "sites", "items", "items.json"), "utf8")).find((i) => i.d === "tin-mug");
const MUG_FILE = join(NSWP, "sites", "items", "models", `${mugWords.model.sha256}.glb`);
const results = {};
const fail = [];
const check = (name, ok, got) => {
  results[name] = ok ? "ok" : { failed: got ?? null };
  if (!ok) (fail.push(name), console.error(`item-trying: failed: ${name}: ${JSON.stringify(got ?? null)}`));
};
const MUG = `37303:${"0".repeat(64)}:my-mug`;

const browser = await pw.chromium.launch({ channel: "chrome", headless: true, args: ["--use-angle=gl", "--enable-gpu", "--ignore-gpu-blocklist"] });
try {
  for (const [where, origin] of [["at this machine's network address", `https://${HOST}:4396`], ["at 127.0.0.2, which the kit's local serving never uses", "https://127.0.0.2:4396"]]) {
    const trying = [{ d: "my-mug", title: "My mug", model: { url: `${origin}/try/${mugWords.model.sha256}.glb`, sha256: mugWords.model.sha256 }, size: mugWords.size, behaviors: ["holdable"], fits: ["hand-right", "hand-left", "place"] }];
    const relay = [];
    const subs = new Set();
    const matches = (f, e) => (!f.kinds || f.kinds.includes(e.kind)) && (!f.authors || f.authors.includes(e.pubkey)) && (!f.since || e.created_at >= f.since) && Object.entries(f).every(([k, v]) => !k.startsWith("#") || e.tags.some((t) => t[0] === k.slice(1) && v.includes(t[1])));
    const fetchedTry = [];
    const elsewhere = new Set();
    const rules = siteRules(DIST);
    const visitor = async (name, tries) => {
      const ctx = await browser.newContext({ ignoreHTTPSErrors: true, viewport: { width: 1000, height: 700 } });
      await ctx.routeWebSocket(/^wss?:\/\//, (ws) =>
        ws.onMessage((raw) => {
          let m;
          try { m = JSON.parse(String(raw)); } catch { return; }
          if (m[0] === "EVENT") {
            const e = m[1];
            if (!(e.kind >= 20000 && e.kind < 30000)) relay.push(e);
            ws.send(JSON.stringify(["OK", e.id, true, ""]));
            for (const s of subs) if (s.filters.some((f) => matches(f, e))) try { s.ws.send(JSON.stringify(["EVENT", s.id, e])); } catch {}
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
        // The Grove's frame for the visitor's own signer (BitLogin's, by default) is refused here, as in menu-client.mjs.
        if (url.origin === "https://bitlogin.network") return route.abort();
        // The room's own connection helper (its ICE servers), which two visitors joining a room reach: not the item's.
        if (url.hostname.endsWith(".workers.dev")) return route.abort();
        if (url.origin !== origin) return elsewhere.add(url.origin), route.abort();
        if (url.pathname.startsWith("/try/")) {
          fetchedTry.push(`${name}:${url.pathname}`);
          return route.fulfill({ status: 200, contentType: TYPES[".glb"], headers: rules("/items/x.glb"), body: readFileSync(MUG_FILE) });
        }
        const on = normalize(join(DIST, url.pathname.endsWith("/") ? `${url.pathname}index.html` : url.pathname));
        if (!on.startsWith(DIST) || !existsSync(on)) return route.fulfill({ status: 404, contentType: "text/plain", body: "not here" });
        return route.fulfill({ status: 200, contentType: TYPES[extname(on)] ?? "application/octet-stream", headers: rules(url.pathname), body: readFileSync(on) });
      });
      await ctx.addInitScript((t) => (window.__nswpTrial = t ? { trying: t } : {}), tries ? trying : null);
      const page = await ctx.newPage();
      const errors = [];
      page.on("pageerror", (e) => errors.push(`${name}: ${String(e).slice(0, 200)}`));
      page.on("console", (m) => { if (m.type() === "error" && /shader|THREE\.WebGLProgram|Content Security Policy|Refused/i.test(m.text())) errors.push(`${name}: ${m.text().slice(0, 300)}`); });
      await page.goto(`${origin}/`, { timeout: 60000 });
      for (let i = 0; i < 200; i++) {
        if (await page.evaluate(() => window.__nswpTest?.crossing?.() === "none" && !!window.__nswpTest?.controls).catch(() => false)) break;
        await page.waitForTimeout(300);
      }
      await page.waitForTimeout(800);
      const ev = (fn, arg) => page.evaluate(fn, arg);
      return { name, page, errors, ev, ctx };
    };
    const ada = await visitor("Ada", true);
    const bagRows = () => ada.ev(() => (window.__nswpTest.controls.view().sections.find((s) => s.id === "bag")?.items ?? []).map((i) => ({ id: i.id, label: i.label })));
    const tries = (await bagRows()).filter((r) => r.id.startsWith("bag-try-"));
    if (where.startsWith("at 127.0.0.2")) {
      check(`${where}: Ada's Bag shows no "Try": the kit takes her unsigned item only where its own local serving is`, tries.length === 0, tries);
      check(`${where}: nothing of it was fetched`, fetchedTry.length === 0, fetchedTry);
      check(`${where}: no page errors`, ada.errors.length === 0, ada.errors);
      await ada.ctx.close();
      continue;
    }
    const ben = await visitor("Ben", false);
    check(`${where}: Ada's Bag shows "Try: My mug", saying it is seen only by her`, tries.length === 1 && tries[0].label === "Try: My mug. Not published: seen only by you, on this machine.", tries);
    await ada.ev(() => window.__nswpTest.controls.run("room-join"));
    await ada.page.waitForTimeout(2000);
    await ben.ev(() => window.__nswpTest.controls.run("room-join"));
    for (let i = 0; i < 60 && (await ben.ev(() => window.__nswpTest.roomInfo()?.length ?? 0)) < 1; i++) await ben.page.waitForTimeout(500);
    check(`${where}: Ada and Ben are in the room together`, (await ben.ev(() => window.__nswpTest.roomInfo()?.length ?? 0)) === 1);
    await ada.ev(() => window.__nswpTest.controls.run("bag-try-my-mug"));
    let onView = null;
    for (let i = 0; i < 40 && !onView; i++) {
      await ada.page.waitForTimeout(250);
      onView = await ada.ev(() => window.__nswpTest.heldOnView());
    }
    check(`${where}: one press holds it: its model, fetched from the world's own /try/ and checked by its hash, is in Ada's hand`, !!onView && fetchedTry.some((f) => f.startsWith("Ada:")), { onView, fetchedTry });
    await ben.page.waitForTimeout(3000);
    const seen = await ben.ev(() => window.__nswpTest.roomInfo().map((p) => ({ holding: p.holding, heldDrawn: p.heldDrawn })));
    check(`${where}: Ben sees Ada holding nothing`, seen.length === 1 && seen[0].holding === null && seen[0].heldDrawn === false, seen);
    check(`${where}: Ben fetched nothing of it`, !fetchedTry.some((f) => f.startsWith("Ben:")), fetchedTry);
    // A signed thing she holds next is said as ever: the room works, and only the tried item is kept back.
    const back = await ada.ev(() => window.__nswpTest.controls.view().sections.find((s) => s.id === "bag")?.items.map((i) => i.id) ?? []);
    results[`${where}: Ada's Bag after the press`] = back;
    check(`${where}: no page errors, no shader errors, nothing refused by the content rules`, ada.errors.length + ben.errors.length === 0, [...ada.errors, ...ben.errors]);
    check(`${where}: nothing was fetched from anywhere else`, elsewhere.size === 0, [...elsewhere]);
    await ada.ctx.close();
    await ben.ctx.close();
  }
} finally {
  await browser.close();
}
console.log(JSON.stringify(results, null, 1));
if (fail.length) {
  console.error(`item-trying: ${fail.length} failed: ${fail.join("; ")}`);
  process.exit(1);
}
console.log("item-trying: all passed");
