// Does a second visit to a world in pieces ask its server for any piece again? And is a damaged copy in the browser's cache
// noticed? And are the world's shaders made before its first picture, not in it? A real local server, since a trial that answers for the network itself switches the browser's cache off.
// node --import tsx trials/forge-second-visit.mjs      (after building Forge; DIST=<folder> for another build)
import { createServer } from "node:http";
import { readFileSync, existsSync } from "node:fs";
import { join, extname, normalize, resolve } from "node:path";
import { chromium } from "playwright-core";
import { ROOT, SEALED, GRAPHICS, siteRules } from "./lib.mjs";

const dist = resolve(process.env.DIST ?? join(ROOT, "sites/forge/dist")), map = "stress640";
setTimeout(() => { console.error("forge-second-visit: over 4 minutes"); process.exit(2); }, 240000).unref();
const types = { ".html": "text/html", ".js": "text/javascript", ".json": "application/json", ".png": "image/png", ".wasm": "application/wasm", ".webp": "image/webp", ".glb": "model/gltf-binary", ".ogg": "audio/ogg", ".svg": "image/svg+xml" };
let bad = 0, asked = [], most = 0, open = 0, spoil = "";
const check = (name, ok, got = "") => { console.log(ok ? "ok  " : "FAIL", name, got); if (!ok) bad++; };
const piece = /^\/[a-z0-9-]+\/[0-9a-f]{64}$/;
const server = createServer(async (req, res) => {
  const { pathname } = new URL(req.url, "http://localhost"), file = normalize(join(dist, pathname.endsWith("/") ? pathname + "index.html" : pathname));
  if (!file.startsWith(dist + "/") || !existsSync(file)) return res.writeHead(404).end();
  const rules = { ...siteRules(dist)(pathname) };
  // Served without a certificate.
  for (const k of Object.keys(rules)) if (/^content-security-policy$/i.test(k)) rules[k] = rules[k].replace("upgrade-insecure-requests", "");
  let body = readFileSync(file);
  if (piece.test(pathname)) {
    asked.push(pathname);
    most = Math.max(most, ++open);
    await new Promise((r) => setTimeout(r, 60));
    open--;
    if (pathname === spoil) { spoil = ""; body = Buffer.from(body); body[body.length >> 1] ^= 1; }
  }
  res.writeHead(200, { ...rules, "content-type": types[extname(file)] ?? "application/octet-stream", "content-length": body.length });
  res.end(body);
});
await new Promise((r) => server.listen(0, "127.0.0.1", r));
const origin = "http://127.0.0.1:" + server.address().port;
const browser = await chromium.launch({ channel: "chrome", headless: true, args: [...SEALED("127.0.0.1"), ...GRAPHICS, "--mute-audio"] });
try {
  const visit = async (ctx) => {
    asked = []; most = 0;
    const page = await ctx.newPage(), errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    // Which shaders are made, and which of them after the world asked whether its own are done.
    await page.addInitScript(() => {
      const gl = WebGL2RenderingContext.prototype, { linkProgram, fenceSync } = gl, at = (window.__shaders = { before: 0, after: 0 });
      gl.linkProgram = function (p) { at[at.asked ? "after" : "before"]++; return linkProgram.call(this, p); };
      gl.fenceSync = function (...a) { at.asked = true; return fenceSync.apply(this, a); };
    });
    await page.goto(origin + "/?example=" + map);
    await page.waitForFunction(() => window.__nswpTest?.state["forge-ready"], null, { timeout: 90000 });
    await page.waitForTimeout(1500);
    const { root, shaders } = await page.evaluate(() => ({ root: window.__nswpTest.state.forge.root, shaders: window.__shaders }));
    await page.close();
    return { root, shaders, asked: [...asked], most, errors };
  };
  const first = await browser.newContext(), one = await visit(first), two = await visit(first);
  check("the first visit asks for each piece once", one.asked.length > 4 && new Set(one.asked).size === one.asked.length, one.asked.length + " asked, " + one.most + " at a time");
  check("up to four at a time", one.most > 2 && one.most <= 4, one.most);
  // Left to the picture: the shadows' own four, and things of the kit and the editor.
  check("the world's shaders are made before its first picture", one.shaders.asked && one.shaders.before > 30 && one.shaders.after <= 10, JSON.stringify(one.shaders));
  check("the second visit asks for none", !two.asked.length, two.asked.length + " asked");
  check("and shows the same world", one.root === two.root && !!one.root);
  // The first answer is damaged on its way: noticed, and asked for once more.
  const other = await browser.newContext();
  spoil = one.asked[2];
  const third = await visit(other), again = third.asked.filter((p) => p === one.asked[2]).length;
  check("a damaged piece is asked for once more, and the world opens", again === 2 && third.root === one.root, again + " times");
  check("no page errors", ![...one.errors, ...two.errors, ...third.errors].length, [...one.errors, ...two.errors, ...third.errors].join(" | "));
} finally {
  await browser.close();
  server.close();
}
console.log(bad ? `forge-second-visit: ${bad} FAILED` : "forge-second-visit: all checks passed");
process.exit(bad ? 1 : 0);
