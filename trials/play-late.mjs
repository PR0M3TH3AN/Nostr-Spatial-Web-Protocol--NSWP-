// What runs the things that shoot and act is a file of its own (packages/sdk/src/play-late.ts), walked in the Grove as built:
//
//   late      In a Grove that offers nothing, and with nobody who has anything of the kind, it is never asked for. Then the dart
//             blaster's note is read, and it is, before anybody has pressed anything. Taken in hand while the file is held back for three seconds: it is said that it
//             takes a moment, the world is drawn on, and once in hand the first press fires one dart, and only one.
//   refused   The file is refused: the world goes on, the blaster is in hand and says so, a press asks again, and as it comes
//             that press is carried out, once.
//   headset   In a made-up Quest 3: the file comes while the world is drawn there, and no task of the page's holds up a
//             picture for it; then the blaster taken in hand fires with the first trigger.
//
// What is real: this checkout's Grove under its own content rules, the kit in it, the blaster's signed description, model and
// logic. Stand-ins: every relay (this script), the headset, and `hold`, the world's own hook, for Hold in the Bag, twice: once
// to be told it runs its maker's code, once to let it. Nothing leaves this machine, and it needs no graphics card.
//
//   node scripts/build-sites.mjs grove; npm run trial -- trials/play-late.mjs [late refused headset]
import { existsSync, mkdirSync, readdirSync, readFileSync } from "node:fs";
import { extname, join, normalize } from "node:path";
import { chromium } from "playwright-core";
import { ROOT, SEALED, SHOTS, SOFTWARE, blasterNote, fulfill, siteRules } from "./lib.mjs";

setTimeout(() => { console.error("play-late: gave up after 9 minutes"); process.exit(2); }, 9 * 60_000).unref();
const PARTS = ["late", "refused", "headset"];
const parts = process.argv.slice(2).filter((a) => PARTS.includes(a));
const DIST = join(ROOT, "sites", "grove", "dist");
if (!existsSync(join(DIST, "app.js"))) throw new Error("The Grove isn't built in this checkout: node scripts/build-sites.mjs grove");
/** The file itself, by what only it draws (the bands of light of a view that breaks up): its name is the build's. */
const LATE = readdirSync(join(DIST, "chunks")).filter((f) => f.endsWith(".js") && readFileSync(join(DIST, "chunks", f), "utf8").includes("rgba(80,240,255,0.45)")).map((f) => `/chunks/${f}`);
if (LATE.length !== 1) throw new Error(`One file runs items in play, not in the page's first script; found: ${LATE.join(", ") || "none"}`);
const NOTE = await blasterNote("play-late");
const BLASTER = `${NOTE.kind}:${NOTE.pubkey}:${NOTE.tags.find((t) => t[0] === "d")[1]}`;
const IWER = readFileSync(join(ROOT, "node_modules/iwer/build/iwer.min.js"), "utf8");
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".json": "application/json; charset=utf-8", ".webp": "image/webp", ".jpg": "image/jpeg", ".png": "image/png", ".svg": "image/svg+xml", ".ogg": "audio/ogg", ".glb": "model/gltf-binary", ".css": "text/css" };
const shots = join(SHOTS, "play-late");
mkdirSync(shots, { recursive: true });

const fail = [];
const check = (name, ok, got) => {
  console.log(`${ok ? "ok   " : "FAIL "}${name}${ok ? "" : `: ${JSON.stringify(got ?? null)}`}`);
  if (!ok) fail.push(name);
};
const said = (name, what) => console.log(`     ${name}: ${JSON.stringify(what)}`);

const browser = await chromium.launch({ channel: "chrome", headless: true, args: [...SEALED(), ...SOFTWARE, "--mute-audio", "--autoplay-policy=no-user-gesture-required"] });

/** The Grove. `file.gate`: what a request for the late file waits for; it resolves to true to let it through, to false to refuse it. */
async function visit(file, headset = false) {
  const ctx = await browser.newContext({ ignoreHTTPSErrors: true, serviceWorkers: "block", viewport: { width: 1100, height: 700 } });
  if (headset) await ctx.addInitScript(`${IWER}; window.__xr = new IWER.XRDevice(IWER.metaQuest3, { stereoEnabled: false }); window.__xr.installRuntime({ forceInstall: true });`);
  await ctx.addInitScript(() => {
    // The Grove offers the dart blaster to whoever comes, so that it reads its note at once: here it offers nothing.
    window.__nswpTrial = { gate: true, itemsOffered: [] };
    window.__drawn = 0;
    const count = () => { window.__drawn++; requestAnimationFrame(count); };
    requestAnimationFrame(count);
  });
  await ctx.routeWebSocket(/^wss?:\/\//, (ws) => ws.onMessage((raw) => {
    let m;
    try { m = JSON.parse(String(raw)); } catch { return; }
    if (m[0] === "EVENT") return ws.send(JSON.stringify(["OK", m[1].id, true, ""]));
    if (m[0] !== "REQ") return;
    if (m.slice(2).some((f) => f.kinds?.includes(NOTE.kind) && f.authors?.includes(NOTE.pubkey))) ws.send(JSON.stringify(["EVENT", m[1], NOTE]));
    ws.send(JSON.stringify(["EOSE", m[1]]));
  }));
  file.asks = [];
  await ctx.route("**/*", async (route) => {
    const at = new URL(route.request().url());
    if (["data:", "blob:"].includes(at.protocol)) return route.continue();
    if (!["https://grove.localhost", "https://grove.bitblocks.network"].includes(at.origin)) return route.abort();
    if (at.pathname === LATE[0]) {
      file.asks.push(at.search);
      if (!(await file.gate)) return route.abort();
    }
    const on = normalize(join(DIST, at.pathname.endsWith("/") ? `${at.pathname}index.html` : at.pathname));
    if (!on.startsWith(DIST) || !existsSync(on)) return fulfill(route, { status: 404, contentType: "text/plain", body: "not here" });
    return fulfill(route, { status: 200, contentType: TYPES[extname(on)] ?? "application/octet-stream", headers: { ...siteRules(DIST)(at.pathname), "access-control-allow-origin": "*" }, body: readFileSync(on) });
  });
  const page = await ctx.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(String(e).slice(0, 300)));
  page.on("console", (m) => { if (/\[nswp\] items in play|part of the world stopped|Content Security/.test(m.text())) errors.push(m.text().slice(0, 300)); });
  const ev = (fn, arg) => page.evaluate(fn, arg);
  const until = async (ask, ms = 20000, every = 100) => { const end = Date.now() + ms; for (;;) { const got = await Promise.resolve().then(ask).catch(() => null); if (got || Date.now() > end) return got; await page.waitForTimeout(every); } };
  const v = {
    page, errors, ev, until,
    play: () => ev(() => window.__nswpTest.play()),
    drawn: () => ev(() => window.__drawn),
    reads: (words, ms) => until(async () => (await page.getByText(words).count()) > 0, ms, 50),
    /** Hold in the Bag, once: answered later, in `window.__held`. */
    hold: () => ev((c) => { window.__held = null; void window.__nswpTest.hold(c).then((is) => (window.__held = is)); }, BLASTER),
    held: (ms) => until(() => ev(() => window.__held), ms, 50),
    fire: () => page.locator("nswp-hud").getByRole("button", { name: "Fire", exact: true }),
    done: async (name) => { check(`${name}: no page errors`, errors.length === 0, errors); await ctx.close(); },
  };
  await page.goto("https://grove.localhost/", { waitUntil: "load", timeout: 120000 });
  check("the Grove opens", !!(await until(() => ev(() => window.__nswpTest?.state?.ready === true), 120000)), errors);
  return v;
}
const gate = () => { let open; const file = { gate: new Promise((ok) => (open = ok)) }; return { file, open: () => open(true) }; };
const part = async (name, walk) => { if (!parts.length || parts.includes(name)) try { await walk(); } catch (e) { check(`${name}: walked to its end`, false, String(e.message).split("\n")[0]); } };
const sent = async (v) => (await v.play()).sent;
/** One press, and what was sent out by a second after the first of it. */
const firstPress = async (v, press) => {
  const was = await sent(v);
  await press();
  await v.until(async () => (await sent(v)) > was, 5000, 50);
  await v.page.waitForTimeout(1200);
  return (await sent(v)) - was;
};

await part("late", async () => {
  const { file, open } = gate();
  const v = await visit(file);
  await v.page.waitForTimeout(4000);
  check("late: with nothing of the kind about, it is never asked for", file.asks.length === 0, file.asks);
  await v.hold();
  const told = await v.held(20000);
  check("late: the first Hold is told it runs its maker's code", told?.ok === false, told);
  check("late: and the file is asked for already, before anything of it was in hand", file.asks.length === 1, file.asks);
  const drawnWas = await v.drawn();
  await v.hold();
  const t0 = Date.now();
  check("late: it is said that it takes a moment", !!(await v.reads("isn't ready yet", 2800)), null);
  await v.page.waitForTimeout(Math.max(0, 3000 - (Date.now() - t0)));
  check("late: not in hand while the file is held back, so no press on it can be lost", (await v.ev(() => window.__held)) === null && !(await v.fire().count()), await v.ev(() => window.__held));
  check("late: the world is drawn on meanwhile", (await v.drawn()) - drawnWas >= 5, (await v.drawn()) - drawnWas);
  await v.page.screenshot({ path: join(shots, "late-1-waiting.png") });
  open();
  const got = await v.held(10000);
  check("late: then it is in hand", got?.ok === true, got);
  check("late: with its Fire on the bar", !!(await v.until(() => v.fire().isVisible(), 5000)), await v.play());
  await v.page.screenshot({ path: join(shots, "late-2-in-hand.png") });
  const first = await firstPress(v, () => v.fire().click());
  check("late: the first press fires one dart, and only one", first === 1, first);
  check("late: asked for once in all", file.asks.length === 1, file.asks);
  await v.done("late");
});

await part("refused", async () => {
  const file = { gate: false };
  const v = await visit(file);
  await v.hold();
  await v.held(20000);
  const drawnWas = await v.drawn();
  await v.hold();
  const got = await v.held(10000);
  check("refused: the blaster is in hand all the same", got?.ok === true, got);
  check("refused: and says that what it does didn't load", !!(await v.reads("didn't load", 5000)), null);
  await v.page.screenshot({ path: join(shots, "refused-1-said.png") });
  await v.page.waitForTimeout(1500);
  check("refused: the world goes on", (await v.drawn()) - drawnWas >= 5, (await v.drawn()) - drawnWas);
  check("refused: its Fire is offered, and nothing was sent", !!(await v.until(() => v.fire().isVisible(), 5000)) && (await sent(v)) === 0, await v.play());
  // From here on it may come: the press asks for it, under an address of its own, and is carried out once it is here.
  const asksWas = file.asks.length;
  file.gate = true;
  const first = await firstPress(v, () => v.fire().click());
  check("refused: a press asks again", file.asks.length > asksWas && /again=/.test(file.asks.at(-1)), file.asks);
  check("refused: and is carried out as it comes, once", first === 1, first);
  await v.done("refused");
});

await part("headset", async () => {
  const { file, open } = gate();
  const v = await visit(file, true);
  await v.ev(() => window.__nswpTest.controls.run("vr"));
  check("headset: in the made-up headset", !!(await v.until(() => v.ev(() => window.__nswpTest.state.xr === "presenting"), 30000)), null);
  await v.page.waitForTimeout(3000);
  // Its note is read, so the file is on its way; nothing else is happening when it comes.
  await v.hold();
  await v.held(20000);
  await v.page.waitForTimeout(4000);
  check("headset: asked for before anything of it was in hand", file.asks.length === 1, file.asks);
  // The page's own tasks that aren't a picture (a file that comes is read, run and set up in those), and its pictures. `coming`:
  // those in the half second from the first word of the late file in the browser's own record. The rest is said, not judged: other things run too.
  const NAME = LATE[0].split("/").at(-1);
  const ms = (us) => Math.round(us / 100) / 10;
  const longest = (list) => ms(Math.max(0, ...list.map((t) => t.dur)));
  const record = async (during) => {
    await browser.startTracing(v.page, { categories: ["toplevel", "v8", "disabled-by-default-devtools.timeline", "devtools.timeline"] });
    await v.page.waitForTimeout(300);
    await during();
    await v.page.waitForTimeout(2500);
    const events = JSON.parse(String(await browser.stopTracing())).traceEvents;
    const main = new Set(events.filter((e) => e.name === "thread_name" && e.args.name === "CrRendererMain").map((e) => `${e.pid}:${e.tid}`));
    const mine = events.filter((e) => main.has(`${e.pid}:${e.tid}`));
    const whole = mine.filter((e) => e.ph === "X");
    const pictures = whole.filter((e) => e.name === "FireAnimationFrame");
    const run = whole.filter((e) => /^(ThreadControllerImpl::)?RunTask$/.test(e.name));
    const others = run.filter((t) => !pictures.some((p) => p.pid === t.pid && p.ts >= t.ts && p.ts < t.ts + t.dur));
    // What a task did, by the browser's own names for it: half a millisecond or more each, the outer ones first.
    const what = (e) => [e.name, ms(e.dur), e.args?.data?.functionName, e.args?.data?.url && `${String(e.args.data.url).split("/").at(-1)}:${e.args.data.lineNumber ?? ""}:${e.args.data.columnNumber ?? ""}`].filter((x) => x || x === 0).join(" ");
    const did = (t) => ({ ms: ms(t.dur), did: whole.filter((e) => e !== t && e.pid === t.pid && e.tid === t.tid && e.dur >= 500 && e.ts >= t.ts && e.ts + e.dur <= t.ts + t.dur && !/RunTask/.test(e.name)).sort((a, b) => a.ts - b.ts || b.dur - a.dur).slice(0, 24).map(what) });
    const top = (list, least) => list.filter((t) => t.dur >= least * 1000).sort((a, b) => b.dur - a.dur).slice(0, 4).map(did);
    const says = mine.filter((e) => JSON.stringify(e.args ?? {}).includes(NAME)).map((e) => e.ts);
    // From its answer on: it was asked for before this record began.
    const from = says.length ? Math.min(...says) - 1000 : null;
    const near = (t) => from !== null && t.ts + t.dur >= from && t.ts <= from + 500_000;
    const [tasks, drawn] = [others.filter(near), pictures.filter(near)];
    return {
      all: { counted: others.length, longestMs: longest(others), pictures: pictures.length, longestPictureMs: longest(pictures) },
      long: top(others, 5),
      coming: from === null ? null : { counted: tasks.length, longestMs: longest(tasks), pictures: drawn.length, longestPictureMs: longest(drawn) },
      itsLongest: top(tasks, 1),
    };
  };
  const quiet = await record(async () => {});
  const comes = await record(async () => open());
  said("headset: with nothing coming, the longest task that isn't a picture", quiet.all);
  for (const one of quiet.long) said("headset: with nothing coming, a task of 5 ms or more", one);
  said("headset: three seconds with the file coming in them", comes.all);
  for (const one of comes.long) said("headset: in those, a task of 5 ms or more", one);
  said("headset: the half second in which it comes", comes.coming);
  for (const one of comes.itsLongest) said("headset: in that half second, a task of 1 ms or more", one);
  // A record in which the file isn't seen, or no picture is, has measured nothing.
  check("headset: the file is seen to come, once, with pictures drawn about it", quiet.coming === null && comes.coming?.counted > 0 && comes.coming?.pictures > 1, { quiet: quiet.coming, comes: comes.coming });
  check("headset: as it comes, nothing takes 6 ms, the pictures aside", comes.coming?.longestMs < 6, comes.coming);
  check("headset: and no picture takes 10 ms more than the longest without it", comes.coming?.longestPictureMs < quiet.all.longestPictureMs + 10, { quiet: quiet.all, comes: comes.coming });
  await v.hold();
  const got = await v.held(10000);
  check("headset: taken in hand", got?.ok === true, got);
  check("headset: its script runs", !!(await v.until(async () => (await v.play()).script === "running", 10000)), await v.play());
  await v.ev(() => { const c = window.__xr.controllers; c.left.position.set(-0.3, 0.9, 0.05); c.right.position.set(0.15, 1.3, -0.4); c.right.quaternion.set(0, 0, 0, 1); });
  await v.page.waitForTimeout(1500);
  const side = await v.ev(() => window.__nswpTest.heldSide?.() ?? "right");
  const first = await firstPress(v, async () => {
    await v.ev((s) => window.__xr.controllers[s].updateButtonValue("trigger", 1), side);
    await v.page.waitForTimeout(400);
    await v.ev((s) => window.__xr.controllers[s].updateButtonValue("trigger", 0), side);
  });
  check("headset: the first trigger fires one dart, and only one", first === 1, { first, side });
  await v.done("headset");
});

await browser.close();
console.log(fail.length ? `\nFAILED (${fail.length}): ${fail.join("; ")}` : "\nPASSED: what runs things that act comes when it is needed, and nothing is lost meanwhile.");
process.exit(fail.length ? 1 : 0);
