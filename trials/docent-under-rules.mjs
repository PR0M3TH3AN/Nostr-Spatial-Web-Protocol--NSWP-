// Is someone's Docent drawn, under the content rules a world is served with? Two visitors in a room in this checkout's
// Grove, served with its own built rules (sites/grove/dist/vercel.json), as Vercel serves them; Ada looks at Ben.
//
// Twice: with the rules as this checkout builds them, and with `blob:` taken out of `connect-src`, as every world was
// served until now. In Chromium, three's loader fetches a model's own pictures through `blob:` addresses, so without it
// the Docent's pictures are refused; its paint once read them unchecked, its shader failed, and its body wasn't drawn
// at all. Now: with the rules as built, the Docent is drawn in its paint; with the old rules, its pictures refused, it
// is still drawn, in its paint (`docentPlainPicture` in their place). Each time, Ada's view is taken with Ben there
// and again once he has left: where his body stood must differ, so his body was really drawn, not only compiled.
//
// What is real: the Grove as built, the kit, its Docent file, two real Chromes in one room. A stand-in: every relay is
// this script, answering from what it was given; nothing is sent anywhere else.
//
//   npm run trial -- trials/docent-under-rules.mjs
import { existsSync, mkdirSync, readFileSync } from "node:fs";
import { extname, join, normalize } from "node:path";
import { SEALED, ROOT as NSWP, HOST, SHOTS, siteRules, JOIN_ROOM, fulfill } from "./lib.mjs";
const pw = await import(`${NSWP}/node_modules/playwright-core/index.mjs`);

const WORLD = `https://${HOST}:4399`;
const DIST = join(NSWP, "sites", "grove", "dist");
if (!existsSync(join(DIST, "app.js"))) throw new Error("The Grove isn't built in this checkout. Run `npm run build` first.");
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".json": "application/json; charset=utf-8", ".webp": "image/webp", ".ogg": "audio/ogg", ".png": "image/png", ".glb": "model/gltf-binary", ".svg": "image/svg+xml", ".css": "text/css" };
const headersFor = (path, old) => {
  const h = { ...siteRules(DIST)(path) };
  for (const k of Object.keys(h)) if (old && /content-security-policy/i.test(k)) h[k] = h[k].replace(/connect-src 'self' blob: /, "connect-src 'self' ");
  return h;
};
const built = Object.values(headersFor("/", false)).find((v) => /connect-src/.test(v))?.match(/connect-src[^;]*/)?.[0];
const out = join(SHOTS, "docent-under-rules");
mkdirSync(out, { recursive: true });

const r = { connectSrcAsBuilt: built };
const bad = [];
const want = (name, got, expected) => {
  r[name] = got;
  if (JSON.stringify(got) !== JSON.stringify(expected)) bad.push(`${name}: got ${JSON.stringify(got)}, wanted ${JSON.stringify(expected)}`);
};
want("blob: in connect-src as built", /connect-src 'self' blob:/.test(built ?? ""), true);

// Where Ben's body stands in Ada's view (900 by 600, he three metres ahead): below his head, his chest to his knees.
const BODY_BOX = { x: 390, y: 290, w: 120, h: 170 };
/** How many pixels in `box` differ between two pictures of the same view, read in a blank page of their own. */
const changedIn = async (a, b, box) => {
  const scratch = await browser.newPage();
  try {
    return await scratch.evaluate(
      async ([pa, pb, box]) => {
        const read = async (b64) => {
          const bitmap = await createImageBitmap(await (await fetch(`data:image/png;base64,${b64}`)).blob());
          const c = new OffscreenCanvas(bitmap.width, bitmap.height);
          const g = c.getContext("2d");
          g.drawImage(bitmap, 0, 0);
          return g.getImageData(box.x, box.y, box.w, box.h).data;
        };
        const [da, db] = [await read(pa), await read(pb)];
        let n = 0;
        for (let i = 0; i < da.length; i += 4) if (Math.abs(da[i] - db[i]) + Math.abs(da[i + 1] - db[i + 1]) + Math.abs(da[i + 2] - db[i + 2]) > 60) n++;
        return n;
      },
      [a.toString("base64"), b.toString("base64"), box],
    );
  } finally {
    await scratch.close();
  }
};
const browser = await pw.chromium.launch({ channel: "chrome", headless: true, args: [...SEALED(HOST), "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
const round = async (label, old) => {
  const kept = [];
  const subs = new Set();
  const matches = (f, e) => (!f.kinds || f.kinds.includes(e.kind)) && (!f.authors || f.authors.includes(e.pubkey)) && (!f.since || e.created_at >= f.since) && Object.entries(f).every(([k, v]) => !k.startsWith("#") || e.tags.some((t) => t[0] === k.slice(1) && v.includes(t[1])));
  const visitor = async (name) => {
    const c = await browser.newContext({ ignoreHTTPSErrors: true, viewport: { width: 900, height: 600 } });
    await c.routeWebSocket(/^wss?:\/\//, (ws) =>
      ws.onMessage((raw) => {
        let m;
        try { m = JSON.parse(String(raw)); } catch { return; }
        if (m[0] === "EVENT") {
          const e = m[1];
          if (!(e.kind >= 20000 && e.kind < 30000)) kept.push(e);
          ws.send(JSON.stringify(["OK", e.id, true, ""]));
          for (const s of subs) if (s.filters.some((f) => matches(f, e))) try { s.ws.send(JSON.stringify(["EVENT", s.id, e])); } catch {}
        } else if (m[0] === "REQ") {
          const filters = m.slice(2);
          for (const e of kept) if (filters.some((f) => matches(f, e))) ws.send(JSON.stringify(["EVENT", m[1], e]));
          ws.send(JSON.stringify(["EOSE", m[1]]));
          subs.add({ ws, id: m[1], filters });
        } else if (m[0] === "CLOSE") for (const s of subs) if (s.ws === ws && s.id === m[1]) subs.delete(s);
      }),
    );
    await c.route("**/*", (route) => {
      const url = new URL(route.request().url());
      if (url.protocol === "data:" || url.protocol === "blob:") return route.continue();
      if (url.origin !== WORLD) return route.abort();
      const path = url.pathname.endsWith("/") ? `${url.pathname}index.html` : url.pathname;
      const on = normalize(join(DIST, path));
      if (!on.startsWith(DIST) || !existsSync(on)) return fulfill(route, { status: 404, contentType: "text/plain", body: "not here" });
      return fulfill(route, { status: 200, contentType: TYPES[extname(on)] ?? "application/octet-stream", headers: headersFor(url.pathname, old), body: readFileSync(on) });
    });
    const page = await c.newPage();
    const said = [];
    page.on("console", (m) => said.push(m.text().slice(0, 200)));
    page.on("pageerror", (e) => said.push(`pageerror: ${String(e).slice(0, 200)}`));
    await page.goto(`${WORLD}/`, { timeout: 120000 });
    for (let i = 0; i < 300; i++) {
      if (await page.evaluate(() => window.__nswpTest?.crossing?.() === "none" && window.__nswpTest?.state?.ready === true).catch(() => false)) break;
      await page.waitForTimeout(300);
    }
    await page.evaluate(JOIN_ROOM);
    return { name, page, said, ctx: c, ev: (fn, arg) => page.evaluate(fn, arg) };
  };
  const ada = await visitor("Ada");
  const ben = await visitor("Ben");
  for (let i = 0; i < 200; i++) {
    if ((await ada.ev(() => window.__nswpTest.roomInfo()).catch(() => [])).length === 1) break;
    await ada.page.waitForTimeout(300);
  }
  // Ben three metres ahead of Ada, facing her.
  const [ax, az] = await ada.ev(() => window.__nswpTest.where());
  await ben.ev(([x, z]) => (window.__nswpTest.teleport(x, z), window.__nswpTest.face(180)), [ax, az - 3]);
  await ada.ev(() => window.__nswpTest.face(0, -6));
  await ada.page.waitForTimeout(5000);
  const withBen = await ada.page.screenshot({ path: join(out, `${label}.png`) });
  // Then Ben leaves, and the same view is taken again: where his body stood, it should differ. A Docent whose body
  // isn't drawn leaves only its name above it, outside this box.
  await ben.ctx.close();
  for (let i = 0; i < 100; i++) {
    if ((await ada.ev(() => window.__nswpTest.roomInfo()).catch(() => [1])).length === 0) break;
    await ada.page.waitForTimeout(300);
  }
  await ada.page.waitForTimeout(1500);
  const withoutBen = await ada.page.screenshot({ path: join(out, `${label}-ben-gone.png`) });
  const bodyPixels = await changedIn(withBen, withoutBen, BODY_BOX);
  const look = await ada.ev(() => window.__nswpTest.lookInfo?.());
  const shaderErrors = ada.said.filter((t) => /Shader Error|program not valid/.test(t)).length;
  r[`${label} errors`] = [...new Set(ada.said.filter((t) => /Shader Error/.test(t)).map((t) => t.replace(/\s+/g, " ").slice(0, 200)))];
  const refused = ada.said.filter((t) => /Couldn't load texture/.test(t)).length;
  await ada.ctx.close();
  return { shaderErrors, picturesRefused: refused, look, bodyPixels };
};
try {
  const asBuilt = await round("rules-as-built", false);
  const old = await round("rules-before-blob", true);
  r.asBuilt = { shaderErrors: asBuilt.shaderErrors, picturesRefused: asBuilt.picturesRefused };
  r.before = { shaderErrors: old.shaderErrors, picturesRefused: old.picturesRefused };
  r.lookAsBuilt = asBuilt.look;
  r.bodyPixels = { asBuilt: asBuilt.bodyPixels, before: old.bodyPixels, of: BODY_BOX.w * BODY_BOX.h };
  // At least a tenth of the box: his body there, drawn, seen from another visitor's view.
  want("as built: Ben's body drawn where he stands, seen by Ada", asBuilt.bodyPixels > (BODY_BOX.w * BODY_BOX.h) / 10, true);
  want("the old rules: Ben's body still drawn where he stands", old.bodyPixels > (BODY_BOX.w * BODY_BOX.h) / 10, true);
  want("as built: the Docent's pictures had, and no shader fails", [asBuilt.picturesRefused, asBuilt.shaderErrors], [0, 0]);
  want("the old rules: its pictures refused (as live), and still no shader fails", [old.picturesRefused > 0, old.shaderErrors], [true, 0]);
} finally {
  await browser.close();
}
console.log(JSON.stringify(r, null, 1));
if (bad.length) {
  console.error(`\nFAILED:\n- ${bad.join("\n- ")}`);
  process.exit(1);
}
console.log("\nPASSED: someone's Docent is drawn in its paint, seen from another visitor's view, under the rules as built and under the old ones.");
