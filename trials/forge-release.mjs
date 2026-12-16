// Built editor, disposable signer and intercepted relays and Blossom requests. No real account or publishing.
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync, existsSync } from "node:fs";
import { extname, join } from "node:path";
import { finalizeEvent, getPublicKey, prepareForWorld, verifyEvent } from "@nswp/core";
import { SEALED, ROOT, siteRules, fulfill } from "./lib.mjs";
const { chromium } = await import(ROOT + "/node_modules/playwright-core/index.mjs");
const dist = join(ROOT, "sites/forge/dist"),
  rules = siteRules(dist);
const origin = "https://forge.bitblocks.network",
  files = "https://files.example.org",
  login = "https://bitlogin.network";
const blobs = new Map(),
  posts = new Map(),
  errors = [];
const key = crypto.getRandomValues(new Uint8Array(32)),
  pubkey = getPublicKey(key);
const browser = await chromium.launch({
  channel: "chrome",
  headless: true,
  args: [...SEALED(), "--use-angle=vulkan", "--enable-features=Vulkan", "--enable-gpu", "--ignore-gpu-blocklist"],
});
const frame = `<!doctype html><script>
const say=m=>parent.postMessage({nswp:"nswp-signer",v:1,...m},"${origin}");
addEventListener("message",async e=>{
  if(e.origin!=="${origin}" || e.data?.nswp!=="nswp-signer")return;
  const d=e.data;
  if(d.t==="file-save")d.bytes=Array.from(d.bytes);
  say({id:d.id,...await window.ask(d)});
});
say({t:"ready"});
</script>`;
// Model the public file response from both current signer surfaces.
const withoutUrl = process.argv.includes("--without-url");
const serverList = finalizeEvent(
  { kind: 10063, tags: [["server", files]], content: "", created_at: Math.floor(Date.now() / 1000) },
  key,
);
let reads = 0;
async function open(query, writer) {
  const ctx = await browser.newContext({
    ignoreHTTPSErrors: true,
    ...(writer ? {} : { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true }),
  });
  await ctx.exposeBinding("ask", ({ frame }, d) => {
    if (!writer || new URL(frame.url()).origin !== login) return { t: "refused" };
    if (d.t === "state")
      return { t: "state", unlocked: true, pubkey, name: "Test", guest: false, vr: withoutUrl ? ["files"] : [] };
    if (d.t === "file-save" && d.private === false) {
      const body = Buffer.from(d.bytes),
        hash = createHash("sha256").update(body).digest("hex");
      blobs.set("/" + hash, body);
      return {
        t: "file-saved",
        name: d.name,
        size: body.length,
        private: false,
        url: withoutUrl ? undefined : files + "/" + hash,
      };
    }
    if (d.t === "sign" && d.event.kind === 1)
      return {
        t: "signed",
        event: finalizeEvent(prepareForWorld(d.event, origin, Math.floor(Date.now() / 1000)), key),
      };
    return { t: "refused" };
  });
  await ctx.routeWebSocket(/^wss?:/, (ws) =>
    ws.onMessage((m) => {
      const [t, id, ...filters] = JSON.parse(String(m));
      if (writer && t === "EVENT" && id.kind === 1 && verifyEvent(id)) {
        posts.set(id.id, id);
        ws.send(JSON.stringify(["OK", id.id, true, ""]));
      }
      if (t !== "REQ") return;
      if (writer && withoutUrl && filters.some((f) => f.kinds?.includes(10063) && f.authors?.includes(pubkey)))
        ws.send(JSON.stringify(["EVENT", id, serverList]));
      for (const post of posts.values())
        if (
          filters.some(
            (f) =>
              f.kinds?.includes(1) && (!f.authors || f.authors.includes(pubkey)) && (!f.ids || f.ids.includes(post.id)),
          )
        )
          ws.send(JSON.stringify(["EVENT", id, post]));
      ws.send(JSON.stringify(["EOSE", id]));
    }),
  );
  await ctx.route("**/*", (route) => {
    const u = new URL(route.request().url());
    if (["blob:", "data:"].includes(u.protocol)) return route.continue();
    if (u.origin === login) return fulfill(route, { contentType: "text/html", body: frame });
    if (u.origin === files && blobs.has(u.pathname)) {
      reads++;
      return fulfill(route, {
        contentType: "application/gzip",
        headers: { "Access-Control-Allow-Origin": origin },
        body: blobs.get(u.pathname),
      });
    }
    if (u.origin !== origin) return route.abort();
    const file = join(dist, u.pathname === "/" ? "/index.html" : u.pathname);
    if (!file.startsWith(dist + "/") || !existsSync(file)) return route.abort();
    return fulfill(route, {
      headers: rules(u.pathname),
      contentType:
        {
          ".js": "text/javascript",
          ".html": "text/html",
          ".json": "application/json",
          ".svg": "image/svg+xml",
          ".ogg": "audio/ogg",
        }[extname(file)] ?? "application/octet-stream",
      body: readFileSync(file),
    });
  });
  const page = await ctx.newPage();
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => {
    if (m.text().includes("Content Security Policy")) errors.push(m.text());
  });
  await page.goto(origin + "/?" + query);
  await page.waitForFunction(() => window.__nswpTest?.state["forge-ready"], null, { timeout: 45000 });
  const section = () =>
    page.evaluate(() => window.__nswpTest.controls.view().sections.find((s) => s.id === "my-worlds"));
  const run = async (id, value, until) => {
    await page.evaluate(([id, value]) => window.__nswpTest.controls.run(id, value), [id, value]);
    for (let i = 0; i < 120; i++) {
      const s = await section();
      if (until(s)) return;
      await page.waitForTimeout(100);
    }
    throw Error(id + " failed: " + (await section()).note + " " + errors.join(" "));
  };
  return { page, ctx, run, section };
}
try {
  const writer = await open("example=woodland-dive", true);
  const root = await writer.page.evaluate(() => window.__nswpTest.state.forge.root);
  assert.equal(await writer.page.evaluate(() => window.__forge.recipe().studio.dive), 1);
  const has = (id) => (s) => s.items.some((i) => i.id === id);
  await writer.page.waitForFunction(() =>
    window.__nswpTest.controls.view().sections.some((s) => s.items.some((i) => i.id === "fg-backup")),
  );
  await writer.run("fg-share", null, has("fg-use-files"));
  await writer.run("fg-use-files", null, has("fg-upload"));
  assert.equal(blobs.size, 0);
  assert.equal(has("fg-publish")(await writer.section()), false);
  await writer.run("fg-upload", null, (s) => s.items.some((i) => i.id === "fg-upload" && i.label.includes("2/2")));
  await writer.run("fg-upload", null, has("fg-publish"));
  assert.equal(blobs.size, 2);
  assert.equal(posts.size, 0);
  await writer.run("fg-publish", null, has("fg-post"));
  const ref = (await writer.section()).items.find((i) => i.id === "fg-post").copy;
  assert.match(ref, /^nevent1/);
  assert.equal(posts.size, 1);
  await writer.ctx.close();
  const before = reads;
  const reader = await open("open=" + ref, false);
  assert.equal(reads, before);
  await reader.run("fg-link", null, (s) => s.note?.includes("Opened a new local copy"));
  assert.equal(reads, before + 2);
  assert.equal(await reader.page.evaluate(() => window.__nswpTest.state.forge.root), root);
  assert.equal(await reader.page.evaluate(() => window.__forge.recipe().studio.game.pieces.length), 8);
  assert.equal(await reader.page.evaluate(() => window.__forge.recipe().studio.ranger.actor.name), "Mira");
  await reader.ctx.close();
  assert.deepEqual(errors, []);
  console.log("Woodland Dive verified in a fresh profile", {
    root,
    compressedBytes: [...blobs.values()].map((b) => b.length),
    postBytes: Buffer.byteLength(JSON.stringify(["EVENT", [...posts.values()][0]])),
  });
} finally {
  await browser.close();
}
