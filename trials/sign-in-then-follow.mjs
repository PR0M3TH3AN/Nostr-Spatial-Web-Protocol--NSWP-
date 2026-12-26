// A press made signed out is done by itself once the visitor has signed in (docs/backlog/sign-in-where-it-is-asked.md;
// `signInFirst` with a wish, packages/sdk/src/ui/sign-in-here.ts). Five visitors, each in a browser of their own, in
// this checkout's Gallery as built. Ada is in the room by name. What should hold:
//   A. Ben, signed out, picks Ada in People, and Follow is there. One real press of it opens one sign-in window; what
//      following needs his say for is named to the sign-in address before that window's page runs; nothing is followed yet.
//   B. He signs in and allows it: Ada is followed with no other press and no other window, in the list he had, with
//      nobody lost from it; the line says "Signed in. You follow Ada." and still says so six seconds later; and
//      Ada's card is there again, with Unfollow, once the room is joined as him.
//   C. Signing out and in again follows nobody.
//   D. Cara presses the same, signs in, and says no to that part there: she isn't asked again, nothing is signed or
//      sent, and the line says so.
//   E. Dan presses the same and closes the window without a yes, at once; Eve after two seconds. Signing in later, for
//      something else, follows nobody.
// What is real: the Gallery as built, its rules, a real Chrome, its WebRTC, and the mouse's press on Follow. Made up:
// the relay (this script), and the sign-in address: its hidden signer, which signs with throwaway keys what the kit
// asks, and its window, where nothing is asked. The names are made up. Sealed: no name resolves but those served here.
// A page whose sockets are answered here counts as pressed (trials/lib.mjs), so that a browser may refuse a window
// that comes without a press isn't tried here: only one is ever opened, by the press.
//
//   npm run build && npm run trial -- trials/sign-in-then-follow.mjs
import { existsSync, readFileSync } from "node:fs";
import { extname, join, normalize } from "node:path";
import { ROOT as NSWP, SEALED, siteRules, fulfill } from "./lib.mjs";
const pw = await import(`${NSWP}/node_modules/playwright-core/index.mjs`);
const { generateSecretKey, getPublicKey, finalizeEvent } = await import(`${NSWP}/node_modules/nostr-tools/lib/esm/pure.js`);
const { buildRoomPass, followForWorld, followsIn, newestFollows } = await import(`${NSWP}/packages/core/dist/index.js`);

setTimeout(() => {
  console.error("sign-in-then-follow: over seven minutes, stopped: something waited with no end");
  process.exit(2);
}, 7 * 60 * 1000).unref();

const WORLD = "https://gallery.localhost";
const SIGN_IN = "https://bitlogin.network";
const DIST = join(NSWP, "sites", "gallery", "dist");
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".json": "application/json", ".css": "text/css", ".png": "image/png", ".svg": "image/svg+xml", ".glb": "model/gltf-binary", ".ogg": "audio/ogg", ".webp": "image/webp", ".wasm": "application/wasm" };
if (!existsSync(join(DIST, "app.js"))) throw new Error("Build the sites first: npm run build");

const results = {};
const fail = [];
const check = (name, ok, got) => {
  // As it was at this check: what was heard goes on being written to.
  results[name] = ok ? "ok" : { failed: structuredClone(got ?? null) };
  if (!ok) fail.push(name);
};
const now = () => Math.floor(Date.now() / 1000);

// The stand-in relay: one for everyone in the trial, nothing reaching anywhere.
const relay = [];
const subs = new Set();
const matches = (f, e) => (!f.kinds || f.kinds.includes(e.kind)) && (!f.authors || f.authors.includes(e.pubkey)) && (!f.since || e.created_at >= f.since) && Object.entries(f).every(([k, v]) => !k.startsWith("#") || e.tags.some((t) => t[0] === k.slice(1) && v.includes(t[1])));

const keys = { Ada: generateSecretKey(), Ben: generateSecretKey(), Cara: generateSecretKey(), Dan: generateSecretKey(), Eve: generateSecretKey() };
const ADA = getPublicKey(keys.Ada);
// Somebody the others follow already: a list that must not be lost.
const FRIEND = getPublicKey(generateSecretKey());
for (const name of ["Ben", "Cara", "Dan", "Eve"]) relay.push(finalizeEvent({ kind: 3, content: "", tags: [["p", FRIEND]], created_at: now() - 1000 }, keys[name]));
const followsOf = (name) => followsIn(newestFollows(relay.filter((e) => e.kind === 3), getPublicKey(keys[name])));

/** The sign-in address's hidden signer. Who is signed in, and what they let this world do, is the trial's to say. */
const signerPage = `<!doctype html><meta charset="utf-8"><title>stand-in signer</title><script>
const WORLD = ${JSON.stringify(WORLD)};
let who = null;
const say = (m) => parent.postMessage({ nswp: "nswp-signer", v: 1, ...m }, WORLD);
const state = (id) => say({ t: "state", ...(id ? { id } : {}), unlocked: !!who, ...(who ? { pubkey: who.pubkey, name: who.name, remembered: true, ...(who.more.length ? { more: who.more } : {}) } : {}) });
window.__signIn = (w) => { who = w; state(); };
addEventListener("message", async (e) => {
  const d = e.data;
  if (e.origin !== WORLD || !d || d.nswp !== "nswp-signer") return;
  window.__heard(d.t, d.more ?? null, Date.now());
  if (d.t === "state") return state(d.id);
  if (d.t === "have") return say({ t: "none", id: d.id });
  if (d.t === "pass" && who) return say({ t: "signed", id: d.id, event: JSON.parse(await window.__pass(d.session)) });
  if (d.t === "follow") {
    const event = who && who.more.includes("follows") ? await window.__follow(JSON.stringify(d)) : "";
    return event ? say({ t: "signed", id: d.id, event: JSON.parse(event) }) : say({ t: "refused", id: d.id });
  }
});
window.__first().then((w) => { who = w; say({ t: "ready" }); });
</script>`;

const browser = await pw.chromium.launch({ channel: "chrome", headless: true, args: [...SEALED(), "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
const visitor = async (name, { signedIn = false } = {}) => {
  const ctx = await browser.newContext({ ignoreHTTPSErrors: true, viewport: { width: 1280, height: 800 } });
  await ctx.addInitScript(() => {
    window.__nswpTrial = { gate: true };
  });
  /** What the sign-in address was asked, and the windows opened, in the order they came. */
  const heard = [];
  /** When each was, by the clock of the page it came to: what is told to this script from two pages may come in either order. */
  const when = {};
  await ctx.exposeFunction("__heard", (t, more, at) => {
    const what = more ? `${t}:${more.join(",")}` : t;
    heard.push(what);
    when[what] ??= at;
  });
  await ctx.exposeFunction("__windowRuns", (at) => void (when["window runs"] ??= at));
  await ctx.exposeFunction("__first", () => (signedIn ? { pubkey: getPublicKey(keys[name]), name, more: [] } : null));
  await ctx.exposeFunction("__pass", (session) => JSON.stringify(finalizeEvent(buildRoomPass({ session, origin: WORLD, name, createdAt: now() }), keys[name])));
  await ctx.exposeFunction("__follow", (asked) => {
    const { list, add, remove } = JSON.parse(asked);
    const t = followForWorld({ list, ...(add ? { add } : { remove }), pubkey: getPublicKey(keys[name]), now: now() });
    return t ? JSON.stringify(finalizeEvent(t, keys[name])) : "";
  });
  await ctx.routeWebSocket(/^wss?:\/\//, (ws) => ws.onMessage((raw) => {
    let m;
    try { m = JSON.parse(String(raw)); } catch { return; }
    if (m[0] === "EVENT") { const e = m[1]; if (!(e.kind >= 20000 && e.kind < 30000)) relay.push(e); ws.send(JSON.stringify(["OK", e.id, true, ""])); for (const s of subs) if (s.filters.some((f) => matches(f, e))) try { s.ws.send(JSON.stringify(["EVENT", s.id, e])); } catch {} }
    else if (m[0] === "REQ") { const filters = m.slice(2); for (const e of relay) if (filters.some((f) => matches(f, e))) ws.send(JSON.stringify(["EVENT", m[1], e])); ws.send(JSON.stringify(["EOSE", m[1]])); subs.add({ ws, id: m[1], filters }); }
    else if (m[0] === "CLOSE") for (const s of subs) if (s.ws === ws && s.id === m[1]) subs.delete(s);
  }));
  await ctx.route("**/*", (route) => {
    const url = new URL(route.request().url());
    if (url.protocol === "data:" || url.protocol === "blob:") return route.continue();
    if (url.origin === SIGN_IN && url.pathname === "/signer/") return fulfill(route, { status: 200, contentType: "text/html; charset=utf-8", body: signerPage });
    if (url.origin === SIGN_IN && url.pathname === "/connect/") {
      heard.push("window");
      return fulfill(route, { status: 200, contentType: "text/html; charset=utf-8", body: "<!doctype html><title>stand-in sign-in window</title><script>window.__windowRuns(Date.now())</script><p>Nothing is asked here." });
    }
    if (url.origin !== WORLD) return route.abort();
    const on = normalize(join(DIST, url.pathname.endsWith("/") ? `${url.pathname}index.html` : url.pathname));
    if (!on.startsWith(DIST) || !existsSync(on)) return fulfill(route, { status: 404, contentType: "text/plain", body: "not here" });
    return fulfill(route, { status: 200, contentType: TYPES[extname(on)] ?? "application/octet-stream", headers: siteRules(DIST)(url.pathname), body: readFileSync(on) });
  });
  const page = await ctx.newPage();
  const errors = [];
  const popups = [];
  const said = [];
  page.on("pageerror", (e) => errors.push(`${name}: ${String(e).slice(0, 200)}`));
  page.on("popup", (p) => popups.push(p));
  await page.exposeFunction("__said", (t) => void said.push(t));
  const ev = (fn, arg) => page.evaluate(fn, arg);
  await page.goto(`${WORLD}/`, { timeout: 120000 });
  for (let i = 0; i < 200 && !(await ev(() => window.__nswpTest?.state?.ready === true).catch(() => false)); i++) await page.waitForTimeout(300);
  await ev(() => window.__nswpTest.controls.onSay((t) => window.__said(t)));
  const signIn = (more) => page.frames().find((f) => f.url().startsWith(SIGN_IN)).evaluate((w) => window.__signIn(w), more ? { pubkey: getPublicKey(keys[name]), name, more } : null);
  const room = () => ev(() => window.__nswpTest?.state?.room ?? null).catch(() => null);
  const row = (id) => ev((x) => window.__nswpTest.controls.view().sections.flatMap((s) => s.items).find((i) => i.id === x)?.label ?? null, id);
  return { name, ctx, page, errors, popups, said, heard, when, ev, signIn, room, row };
};
const until = async (ask, ms = 20000) => {
  const end = Date.now() + ms;
  for (;;) {
    const got = await Promise.resolve().then(ask).catch(() => null);
    if (got || Date.now() > end) return got;
    await new Promise((r) => setTimeout(r, 200));
  }
};
/** In the room: by its own arrival, or by Join. */
const joined = async (v) => {
  if (!(await until(async () => (await v.room())?.self ?? null, 15000))) await v.ev(() => window.__nswpTest.controls.run("room-join")).catch(() => null);
  return until(async () => (await v.room())?.self ?? null, 60000);
};
/** Ada picked in People, then Follow pressed with the mouse where the menu draws it. */
const pressFollow = async (v, ada, settles = 500) => {
  await until(async () => (await v.room())?.members?.includes(ada), 60000);
  // Her name comes with her pass, a moment after she does: she is picked again until the menu has her by it.
  const label = await until(async () => {
    await v.ev((id) => {
      const { controls, hud } = window.__nswpTest;
      hud.setOpen(true, "people");
      const on = controls.view().sections.find((s) => s.id === "people");
      if (!on.card || !on.items.some((i) => i.id === "person-follow")) controls.run(id);
    }, `person-${ada.slice(0, 12)}`);
    await v.page.waitForTimeout(400);
    return v.row("person-follow");
  }, 30000);
  const at = label && (await v.ev(async (words) => {
    const b = [...document.querySelector("nswp-hud").shadowRoot.querySelectorAll("button")].find((x) => x.textContent.includes(words));
    if (!b) return null;
    b.scrollIntoView({ block: "center" });
    await new Promise((r) => setTimeout(r, 400));
    const r = b.getBoundingClientRect();
    return [r.left + r.width / 2, r.top + r.height / 2];
  }, label));
  v.heard.length = 0;
  v.said.length = 0;
  if (at) await v.page.mouse.click(at[0], at[1]);
  await until(() => v.popups.length > 0, 8000);
  if (settles) await v.page.waitForTimeout(500);
  return { label, at };
};
/** Page errors of those who come one after another. */
const others = [];
const closeWindows = async (v) => {
  for (const p of v.popups) await p.close().catch(() => {});
  await v.page.bringToFront();
};

try {
  const ada = await visitor("Ada", { signedIn: true });
  const session = await joined(ada);
  check("Ada, signed in, is in the room", !!session, await ada.room());

  const ben = await visitor("Ben");
  await joined(ben);
  const pressed = await pressFollow(ben, session);
  check("A: signed out, Ben has Follow beside Ada, by name", pressed.label === "Follow Ada" && !!pressed.at, pressed);
  check("A: one press opens one sign-in window", ben.popups.length === 1 && ben.heard.filter((t) => t === "window").length === 1, { popups: ben.popups.length, heard: ben.heard });
  await until(() => ben.when["window runs"], 5000);
  check("A: following was named to the sign-in address before its window ran", ben.when["want:follows"] <= ben.when["window runs"], { heard: ben.heard, when: ben.when });
  check("A: nobody is followed before he has signed in", !ben.heard.includes("follow") && followsOf("Ben").join() === FRIEND, { heard: ben.heard, follows: followsOf("Ben") });

  await closeWindows(ben);
  await ben.signIn(["follows"]);
  const followed = await until(() => followsOf("Ben").includes(ADA), 20000);
  check("B: signed in, he follows Ada with no other press, and nobody is lost from his list", !!followed && [FRIEND, ADA].every((k) => followsOf("Ben").includes(k)) && followsOf("Ben").length === 2, followsOf("Ben"));
  const line = (v, words) => until(() => v.said.at(-1)?.startsWith(words), 8000);
  await line(ben, "Signed in. You follow Ada.");
  await ben.page.waitForTimeout(6000);
  check("B: the line says so, and nothing covers it", ben.said.at(-1) === "Signed in. You follow Ada. Anyone can see who you follow.", ben.said);
  check("B: no second window, and it was asked for once", ben.popups.length === 1 && ben.heard.filter((t) => t === "follow").length === 1, { popups: ben.popups.length, heard: ben.heard });
  check("B: the row says he follows her", (await until(async () => (await ben.row("person-follow")) === "Unfollow Ada", 15000)) === true, { row: await ben.row("person-follow"), room: await ben.room() });

  await ben.signIn(null);
  await ben.page.waitForTimeout(1500);
  ben.heard.length = 0;
  await ben.signIn(["follows"]);
  await ben.page.waitForTimeout(3000);
  check("C: signed out and in again, nothing is followed", !ben.heard.includes("follow"), ben.heard);

  const cara = await visitor("Cara");
  await joined(cara);
  await pressFollow(cara, session);
  await closeWindows(cara);
  await cara.signIn([]);
  await line(cara, "Signed in. This place");
  await cara.page.waitForTimeout(3000);
  check("D: a no to that part, said as she signed in, is a no: nothing asked again, signed or sent", cara.popups.length === 1 && !cara.heard.includes("follow") && followsOf("Cara").join() === FRIEND, { popups: cara.popups.length, heard: cara.heard, follows: followsOf("Cara") });
  check("D: and the line says so", cara.said.at(-1) === "Signed in. This place may not change who you follow, so nothing was changed. Follow asks you again.", cara.said);

  // One closes the window as it opens, before the world's first look at it (every 0.4 s, packages/sdk/src/window-gone.ts),
  // one after two seconds. Waited for on the world's own clock: a slow machine is late with its looks too.
  for (const [name, after, words] of [["Dan", 0, "at once"], ["Eve", 2000, "after two seconds"]]) {
    const v = await visitor(name);
    await joined(v);
    const worldWaits = (ms) => v.ev((n) => new Promise((done) => setTimeout(done, n)), ms);
    await pressFollow(v, session, after);
    check(`E: ${name}'s press opened the window`, v.popups.length === 1, v.popups.length);
    if (after) await worldWaits(after);
    await closeWindows(v);
    // It is seen gone within a second and a half of opening, and the signer has three more to say that they are signed in.
    await worldWaits(1500);
    await worldWaits(3500);
    await v.signIn(["follows"]);
    await v.page.waitForTimeout(6000);
    check(`E: the window closed ${words} without a yes, signing in later follows nobody`, !v.heard.includes("follow") && followsOf(name).join() === FRIEND, { heard: v.heard, follows: followsOf(name), said: v.said });
    others.push(...v.errors);
  }
  const errors = [...ada.errors, ...ben.errors, ...cara.errors, ...others];
  check("no page errors", errors.length === 0, errors);
} finally {
  await browser.close();
}
console.log(JSON.stringify(results, null, 1));
if (fail.length) {
  console.error(`sign-in-then-follow: ${fail.length} failed: ${fail.join("; ")}`);
  process.exit(1);
}
console.log(`sign-in-then-follow: ${Object.keys(results).length} checks, all as expected`);
