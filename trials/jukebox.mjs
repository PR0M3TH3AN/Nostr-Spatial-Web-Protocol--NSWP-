// A jukebox for everyone in a room (NSWP-18, "A jukebox"; the owner: "this could be like a jukebox kinda system where
// users can call up what they want to play next. If no one chooses it can pick on its own"). Visitors in a real Chrome
// each, in one room of the kit's own over a real WebRTC channel, the relay a stand-in answered here. What should hold:
//   A. Ada, alone, is her own host: once she has listened to the room (3 s), the jukebox chooses and begins.
//   B. Ben comes in: Ada still hosts, and Ben joins the work where it has got to. How far apart their bars are.
//   C. Ben asks for the second work: on Ada's board, by Ben's name.
//   D. The work ends: after the interval the host begins Ben's, both at the same moment, and his ask is spent.
//   E. Cal comes in with his clock 250 ms off the others': he hears the work that much off, and no more.
//   F. Ada leaves: Ben, there longest now, hosts; at the next end he chooses (the work played longest ago), Cal follows.
//   G. Cal's page is busy at the next start, so its timer comes 80 ms late (as a phone's can): his bar is where it was
//      against Ben's before (within 30 ms), not 80 ms further behind.
//
//   npm run build && npm run trial -- trials/jukebox.mjs <a work's folder holding performance.json>
//   BOARD_PNG=<file>: the board by the stage, as Ada's page draws it once Ben has asked
import { execFileSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { ROOT as NSWP, fulfill } from "./lib.mjs";
const pw = await import(`${NSWP}/node_modules/playwright-core/index.mjs`);

const FROM = process.argv[2];
if (!FROM || !existsSync(join(FROM, "performance.json"))) throw new Error("Name a work's folder holding its performance.json (as nswp music add writes it).");
const performance = JSON.parse(readFileSync(join(FROM, "performance.json"), "utf8"));
// The work itself, and a made-up second one (the same notes under another name): nothing else is brought in.
const WORKS = ["hymns-doxology-old-hundredth", "made-up-second-work"];
const [DOX, SECOND] = WORKS;
const INTERVAL = 2;
const SKEW = 250;

const results = {};
const fail = [];
const check = (name, ok, got) => {
  results[name] = ok ? "ok" : { failed: got ?? null };
  if (!ok) fail.push(name);
};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
setTimeout(() => {
  console.error("jukebox: over five minutes, stopped: something waited with no end");
  process.exit(2);
}, 5 * 60 * 1000).unref();

const page = mkdtempSync(join(tmpdir(), "jukebox-"));
execFileSync(join(NSWP, "node_modules", ".bin", "esbuild"), [join(NSWP, "trials", "jukebox-entry.ts"), "--bundle", "--format=esm", "--log-level=warning", `--outfile=${join(page, "app.js")}`], { stdio: "inherit" });
writeFileSync(join(page, "index.html"), '<!doctype html><meta charset="utf-8"><title>loading</title><script type="module" src="/app.js"></script>');

// The stand-in relay: one for everyone in the trial, nothing reaching anywhere.
const relay = [];
const subs = new Set();
const matches = (f, e) => (!f.kinds || f.kinds.includes(e.kind)) && (!f.authors || f.authors.includes(e.pubkey)) && (!f.since || e.created_at >= f.since) && Object.entries(f).every(([k, v]) => !k.startsWith("#") || e.tags.some((t) => t[0] === k.slice(1) && v.includes(t[1])));

const browser = await pw.chromium.launch({ channel: "chrome", headless: true, args: ["--host-resolver-rules=MAP * ~NOTFOUND", "--disable-features=WebRtcHideLocalIpsWithMdns", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--autoplay-policy=no-user-gesture-required"] });
const errors = [];
const visitor = async (name, skewMs) => {
  const ctx = await browser.newContext();
  await ctx.routeWebSocket(/^wss?:\/\//, (ws) =>
    ws.onMessage((raw) => {
      const m = JSON.parse(String(raw));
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
  await ctx.route("https://juke.localhost/**", (r) => {
    const p = new URL(r.request().url()).pathname;
    const f = join(page, p === "/" ? "index.html" : p);
    return existsSync(f) ? fulfill(r, { status: 200, body: readFileSync(f), contentType: p.endsWith(".js") ? "text/javascript" : "text/html" }) : fulfill(r, { status: 404, body: "" });
  });
  const tab = await ctx.newPage();
  tab.on("pageerror", (e) => errors.push(`${name}: ${String(e).slice(0, 200)}`));
  await tab.goto(process.env.KEEP === "0" ? "https://juke.localhost/?keep=0" : "https://juke.localhost/");
  await tab.waitForFunction(() => document.title === "ready");
  const key = await tab.evaluate((o) => window.go(o), { performance, works: WORKS, skewMs, intervalSec: INTERVAL });
  return { name, tab, ctx, key };
};
const state = (v) => v.tab.evaluate(() => ({ hosting: window.juke.hosting, board: window.juke.board, begun: window.begun }));
const samples = (v) => v.tab.evaluate(() => window.samples);
const waitFor = async (v, fn, arg, ms = 30000) => v.tab.waitForFunction(fn, arg, { timeout: ms });

/** How far apart two visitors' bars are (b's position less a's, at the same moment by the machine's clock), in ms. */
async function apart(a, b, work, overMs = 3000, since = 0) {
  await sleep(overMs);
  const [sa, sb] = [await samples(a), await samples(b)];
  // Only this play of the work (`since`, by the machine's clock): an earlier play of it is somewhere else in it.
  const A = sa.filter((s) => s.work === work && s.wall >= since);
  const diffs = [];
  for (const s of sb.filter((x) => x.work === work && x.wall >= since)) {
    const i = A.findIndex((x) => x.wall >= s.wall);
    if (i <= 0) continue;
    const [p, q] = [A[i - 1], A[i]];
    const atA = p.at + ((q.at - p.at) * (s.wall - p.wall)) / (q.wall - p.wall);
    diffs.push((s.at - atA) * 1000);
  }
  diffs.sort((x, y) => x - y);
  return { n: diffs.length, median: +(diffs[diffs.length >> 1] ?? NaN).toFixed(1), least: +(diffs[0] ?? NaN).toFixed(1), most: +(diffs.at(-1) ?? NaN).toFixed(1) };
}

try {
  // A.
  const ada = await visitor("Ada", 0);
  await waitFor(ada, () => window.juke.board.now !== null, null, 5000);
  const a0 = await state(ada);
  check("A. alone, Ada hosts: once she has listened to the room (3 s), the jukebox chooses and begins", a0.hosting && a0.board.now?.work === DOX && a0.begun.length === 1, a0);

  // B.
  const ben = await visitor("Ben", 0);
  await waitFor(ben, (w) => window.begun.some((b) => b.work === w), DOX);
  const b0 = await state(ben);
  const ab = await apart(ada, ben, DOX);
  results["B. Ben's bar less Ada's, joined mid-work (ms)"] = ab;
  check("B. Ada still hosts; Ben joins the work where it has got to", (await state(ada)).hosting && !b0.hosting && b0.begun[0].from > 0, { ada: (await state(ada)).hosting, ben: b0 });
  check("B. joined mid-work, Ben's bar within 60 ms of Ada's", ab.n > 20 && Math.abs(ab.least) < 60 && Math.abs(ab.most) < 60, ab);

  // C.
  await ben.tab.evaluate((w) => window.juke.ask(w), SECOND);
  await waitFor(ada, (w) => window.juke.board.next[0]?.work === w, SECOND, 5000);
  const a1 = await state(ada);
  const benName = await ada.tab.evaluate(() => window.juke.board.next[0].askedBy[0]);
  // The board by the stage as Ada's page draws it, kept where BOARD_PNG says, to look at.
  if (process.env.BOARD_PNG) writeFileSync(process.env.BOARD_PNG, Buffer.from((await ada.tab.evaluate(() => window.board())).split(",")[1], "base64"));
  check("C. Ben's ask is on Ada's board, by his name", a1.board.next.length === 1 && /^Guest [0-9a-z]{4}$/i.test(benName), a1.board);

  // D.
  for (const v of [ada, ben]) await v.tab.evaluate(() => window.juke.ended());
  await waitFor(ada, (w) => window.begun.some((b) => b.work === w), SECOND, 10000);
  await waitFor(ben, (w) => window.begun.some((b) => b.work === w), SECOND, 10000);
  const [a2, b2] = [await state(ada), await state(ben)];
  const [ba, bb] = [a2.begun.find((b) => b.work === SECOND), b2.begun.find((b) => b.work === SECOND)];
  results["D. the second work's beginning, Ben's less Ada's (ms)"] = +(bb.wall - ba.wall).toFixed(1);
  check("D. after the interval the host begins what Ben asked for, both at its start (within its timer's lateness, 30 ms)", ba.from < 0.03 && bb.from < 0.03 && Math.abs(bb.wall - ba.wall) < 30, { ada: ba, ben: bb });
  check("D. Ben's ask is spent, and the queue empty", b2.board.mine === null && a2.board.queue.length === 0, { ben: b2.board, ada: a2.board });
  const ab2 = await apart(ada, ben, SECOND);
  results["D. Ben's bar less Ada's, begun together (ms)"] = ab2;
  check("D. begun together, their bars within 30 ms", ab2.n > 20 && Math.abs(ab2.least) < 30 && Math.abs(ab2.most) < 30, ab2);

  // E.
  const cal = await visitor("Cal", SKEW);
  await waitFor(cal, (w) => window.begun.some((b) => b.work === w), SECOND);
  const ac = await apart(ada, cal, SECOND);
  results[`E. Cal's bar less Ada's, his clock ${SKEW} ms ahead (ms)`] = ac;
  results["E. the host's time, as Cal reads it"] = await cal.tab.evaluate(() => window.juke.time);
  results["E. the host's time as Cal read it when he began"] = await cal.tab.evaluate(() => window.begun.map((b) => ({ work: b.work, from: b.from, time: b.time })));
  // Each page's sound against the room's timeline: the moment its samples say the work began (the machine's clock),
  // less the work's start by the room's time (the host's clock, which is the machine's for Ada).
  const lag = async (v) => v.tab.evaluate((w) => {
    const b = window.begun.filter((x) => x.work === w).at(-1);
    const s = window.samples.filter((x) => x.work === w).map((x) => x.wall - x.at * 1000).sort((p, q) => p - q);
    return b && s.length ? { implied: +(s[s.length >> 1] - b.start).toFixed(1), beganAtWallLessStart: +(b.wall - (b.start - (b.time ? b.time.offsetMs : 0) + 0) - b.skewMs).toFixed(1), from: b.from } : null;
  }, SECOND);
  results["E. each page's sound less the room's start (ms)"] = { ada: await lag(ada), cal: await lag(cal) };
  const ct = results["E. the host's time, as Cal reads it"];
  check(`E. Cal reads the host's clock as ${SKEW} ms behind his own (within 20 ms), from its answers over the room`, ct?.answered && Math.abs(ct.offsetMs + SKEW) < 20, ct);
  check(`E. so with his clock ${SKEW} ms ahead his bar is with Ada's, not ${SKEW} ms ahead (within 60 ms)`, ac.n > 20 && Math.abs(ac.median) < 60 && Math.abs(ac.least) < 60 && Math.abs(ac.most) < 60, ac);

  // F.
  await ada.tab.evaluate(() => window.leave());
  await waitFor(ben, () => window.juke.hosting, null, 15000);
  const [b3, c3] = [await state(ben), await state(cal)];
  check("F. Ada gone, Ben hosts and Cal doesn't; the work plays on for both", b3.hosting && !c3.hosting && b3.board.now?.work === SECOND && c3.board.now?.work === SECOND, { ben: b3, cal: c3 });
  for (const v of [ben, cal]) await v.tab.evaluate(() => window.juke.ended());
  await waitFor(ben, (n) => window.begun.length > n, b3.begun.length, 10000);
  await waitFor(cal, (n) => window.begun.length > n, c3.begun.length, 10000);
  const [b4, c4] = [await state(ben), await state(cal)];
  check("F. nobody asking, Ben chooses the work played longest ago, and Cal follows him", b4.begun.at(-1).work === DOX && c4.begun.at(-1).work === DOX, { ben: b4.begun, cal: c4.begun });

  // G.
  const bc = await apart(ben, cal, DOX);
  await cal.tab.evaluate(() => window.lateAtStart(80));
  for (const v of [ben, cal]) await v.tab.evaluate(() => window.juke.ended());
  await waitFor(ben, (n) => window.begun.length > n, b4.begun.length, 10000);
  await waitFor(cal, (n) => window.begun.length > n, c4.begun.length, 10000);
  const c5 = await state(cal);
  const b5 = await state(ben);
  const bcBusy = await apart(ben, cal, c5.begun.at(-1).work, 3000, Math.max(c5.begun.at(-1).wall, b5.begun.at(-1).wall) + 200);
  const heldFired = await cal.tab.evaluate(() => window.heldFired);
  const begunAt = c5.begun.at(-1).wall;
  results["G. Cal's bar less Ben's, then with his start's timer 80 ms late (ms)"] = { free: bc, busy: bcBusy, startedFrom: c5.begun.at(-1).from, heldFired, begunAfterHeldMs: heldFired.length ? +(begunAt - heldFired.at(-1).at).toFixed(1) : null };
  const moved = +(bcBusy.median - bc.median).toFixed(1);
  results["G. how far Cal's busy start moved his bar against Ben's (ms)"] = moved;
  check("G. Cal's start timer 80 ms late, his bar is where it was against Ben's (within 30 ms)", heldFired.length > 0 && bc.n > 20 && bcBusy.n > 20 && Math.abs(moved) < 30, { moved, heldFired, free: bc, busy: bcBusy });
  check("no page errors", errors.length === 0, errors);
  for (const v of [ada, ben, cal]) await v.ctx.close();
} finally {
  await browser.close();
  rmSync(page, { recursive: true, force: true });
}
console.log(JSON.stringify(results, null, 2));
console.log(fail.length ? `jukebox: ${fail.length} failed: ${fail.join("; ")}` : "jukebox: one jukebox for the room, begun together, a newcomer joining where it has got to, and the host handed on.");
process.exit(fail.length ? 1 : 0);
