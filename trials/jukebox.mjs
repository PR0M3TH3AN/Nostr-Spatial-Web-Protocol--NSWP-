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
//      against Ben's before (within 30 ms), not 80 ms further behind. His choir is not kept to the room for that start
//      (a kept one begins where the room is, whatever its timer did), and his bar is read before a keeper's first move.
//      Where the late timer never fires (a busy page gets the host's word after its start, and sets no timer), it is
//      tried again at the next work, three times at most, and is a failure, "not exercised", if it never is.
//
// Each visitor's page sends a pose ten times a second, as a world does: the room lets go of a member silent for 8 s.
//
// Each choir is kept to the room's timeline as a world keeps it (`Choir.start(…, { keep: () => juke.position(w) })`;
// KEEP=0, not). A busy page's sound can come out late at a start (the host's too: 85 to 110 ms on a desk at load 15 to
// 20, 2026-12-10), and its keeper moves it back at its first reading, two seconds in. So B, D and E read the bars from
// SETTLE_MS after the later of the two began: waiting for that, not a wider limit. Each page's sound against the room's
// start is printed beside them, so a page that slipped shows by name. And the first seconds are bounded too:
//   K. Each page's sound comes within 60 ms of the room's timeline by IN_STEP_BY_S after it began (each page's way out
//      to its speakers left aside), and is back within it no more than IN_STEP_BY_S after any later slip (a stall of
//      the machine, which its keeper moves it back from), the times printed: Ada's and Ben's in both works, Cal's in the
//      one he joined. Not judged with KEEP=0 (an unkept choir begins 150 ms behind on purpose, all alike).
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
// From a start until the bars are read: a keeper's first reading (four looks half a second apart) and a move after it.
const SETTLE_MS = 4500;
// By when each page's sound is to be in step with the room, after it began; and how close is in step.
const IN_STEP_BY_S = 4;
const IN_STEP_MS = 60;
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

/** The bars of `a` and `b` in `work` from SETTLE_MS after the later of their last starts of it: kept by then. */
async function keptApart(a, b, work) {
  const at = async (v) => v.tab.evaluate((w) => window.begun.filter((x) => x.work === w).at(-1)?.wall ?? 0, work);
  const from = Math.max(await at(a), await at(b)) + SETTLE_MS;
  await sleep(Math.max(0, from - Date.now()));
  return apart(a, b, work, 3000, from);
}

/** Each page's sound against the room's start of `work`: the moment its samples say it began, less that start (ms). */
async function soundLessStart(v, work) {
  return v.tab.evaluate((w) => {
    const b = window.begun.filter((x) => x.work === w).at(-1);
    const s = window.samples.filter((x) => x.work === w && x.wall >= (b?.wall ?? 0)).map((x) => x.wall - x.at * 1000).sort((p, q) => p - q);
    // The room's start by the machine's clock: the host's clock less this page's own offset from the machine's.
    return b && b.start !== null && s.length ? +(s[s.length >> 1] - (b.start - (b.time?.offsetMs ?? 0) - b.skewMs)).toFixed(1) : null;
  }, work);
}

/**
 * How `v`'s sound kept to the room in its last play of `work`: seconds from its begin until it was first within
 * IN_STEP_MS of the room's timeline (null: never), each later slip past it (when, for how long, how far), and whether it
 * was still off at the last sample.
 */
async function inStepBy(v, work) {
  return v.tab.evaluate(([w, within]) => {
    const b = window.begun.filter((x) => x.work === w).at(-1);
    if (!b || b.start === null) return null;
    // The room's start by the machine's clock: the host's clock less this page's latest reading of it, less its skew.
    const startWall = b.start - (window.juke.time?.offsetMs ?? 0) - b.skewMs;
    const s = window.samples.filter((x) => x.work === w && x.wall >= b.wall);
    if (s.length < 20) return null;
    let first = null;
    const slips = [];
    let slip = null;
    for (const x of s) {
      const gap = (x.pos - (x.wall - startWall) / 1000) * 1000;
      const off = Math.abs(gap) > within;
      if (first === null) {
        if (!off) first = x.wall;
        continue;
      }
      if (off && !slip) slips.push((slip = { atSec: +((x.wall - b.wall) / 1000).toFixed(2), from: x.wall, to: x.wall, mostMs: 0 }));
      if (off) (slip.to = x.wall), (slip.mostMs = Math.max(slip.mostMs, +Math.abs(gap).toFixed(1)));
      else slip = null;
    }
    return {
      inStepBySec: first === null ? null : +((first - b.wall) / 1000).toFixed(2),
      slips: slips.map((x) => ({ atSec: x.atSec, forSec: +((x.to - x.from) / 1000 + 0.05).toFixed(2), mostMs: x.mostMs })),
      offAtEnd: slip !== null,
      watchedSec: +((s.at(-1).wall - b.wall) / 1000).toFixed(1),
    };
  }, [work, IN_STEP_MS]);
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
  const ab = await keptApart(ada, ben, DOX);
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
  const ab2 = await keptApart(ada, ben, SECOND);
  results["D. Ben's bar less Ada's, begun together (ms)"] = ab2;
  check("D. begun together, their bars within 30 ms", ab2.n > 20 && Math.abs(ab2.least) < 30 && Math.abs(ab2.most) < 30, ab2);

  // E.
  const cal = await visitor("Cal", SKEW);
  await waitFor(cal, (w) => window.begun.some((b) => b.work === w), SECOND);
  const ac = await keptApart(ada, cal, SECOND);
  results[`E. Cal's bar less Ada's, his clock ${SKEW} ms ahead (ms)`] = ac;
  results["E. the host's time, as Cal reads it"] = await cal.tab.evaluate(() => window.juke.time);
  results["E. the host's time as Cal read it when he began"] = await cal.tab.evaluate((w) => window.begun.filter((b) => b.work === w).map((b) => b.time), SECOND);
  results["E. each page's sound less the room's start, its way out included (ms)"] = { ada: await soundLessStart(ada, SECOND), cal: await soundLessStart(cal, SECOND) };
  // K.
  const kept = process.env.KEEP !== "0";
  const steps = { "Ada, the Doxology": await inStepBy(ada, DOX), "Ben, the Doxology (joined)": await inStepBy(ben, DOX), "Ada, the second work": await inStepBy(ada, SECOND), "Ben, the second work": await inStepBy(ben, SECOND), "Cal, the second work (joined, his clock 250 ms ahead)": await inStepBy(cal, SECOND) };
  results[`K. how soon each page's sound came within ${IN_STEP_MS} ms of the room (s), and each slip after (s, ms)`] = steps;
  const late = Object.entries(steps).filter(([, x]) => !x || x.inStepBySec === null || x.inStepBySec > IN_STEP_BY_S || x.offAtEnd || x.slips.some((y) => y.forSec > IN_STEP_BY_S));
  if (kept) check(`K. each page's sound comes within ${IN_STEP_MS} ms of the room by ${IN_STEP_BY_S} s after it begins, and is back within ${IN_STEP_BY_S} s of any slip`, late.length === 0, Object.fromEntries(late));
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

  // G. Each try: Cal's bars against Ben's in the first moments after a start (before a keeper's first reading), with
  // his choir not kept for it, first as it comes and then with his start's timer held 80 ms.
  const firstMoments = async (a, b) => {
    const [ca, cb] = [await state(a), await state(b)];
    const work = cb.begun.at(-1).work;
    return apart(a, b, work, 1700, Math.max(ca.begun.at(-1).wall, cb.begun.at(-1).wall) + 200);
  };
  const nextStart = async () => {
    const [nb, nc] = [(await state(ben)).begun.length, (await state(cal)).begun.length];
    for (const v of [ben, cal]) await v.tab.evaluate(() => window.juke.ended());
    await waitFor(ben, (n) => window.begun.length > n, nb, 15000);
    await waitFor(cal, (n) => window.begun.length > n, nc, 15000);
  };
  await cal.tab.evaluate(() => (window.keep = false));
  const tries = [];
  let busy = null;
  for (let i = 0; i < 3 && !busy; i++) {
    await nextStart();
    const free = await firstMoments(ben, cal);
    const before = (await cal.tab.evaluate(() => window.heldFired)).length;
    await cal.tab.evaluate(() => window.lateAtStart(80));
    await nextStart();
    const heldFired = (await cal.tab.evaluate(() => window.heldFired)).slice(before);
    const late = await firstMoments(ben, cal);
    const t = { free, late, heldFired, startedFrom: (await state(cal)).begun.at(-1).from };
    tries.push(t);
    if (heldFired.length > 0) busy = t;
  }
  await cal.tab.evaluate(() => (window.keep = true));
  results["G. Cal's first bars less Ben's, as they come and with his start's timer 80 ms late (ms), each try"] = tries;
  if (!busy) check("G. Cal's start timer 80 ms late, his bar is where it was against Ben's (within 30 ms)", false, `not exercised: in ${tries.length} tries the held start timer never fired (the host's word came after its start, and no timer was set)`);
  else {
    const moved = +(busy.late.median - busy.free.median).toFixed(1);
    results["G. how far Cal's busy start moved his bar against Ben's (ms)"] = moved;
    check("G. Cal's start timer 80 ms late, his bar is where it was against Ben's (within 30 ms)", busy.free.n > 10 && busy.late.n > 10 && Math.abs(moved) < 30, { moved, ...busy });
  }
  check("no page errors", errors.length === 0, errors);
  for (const v of [ada, ben, cal]) await v.ctx.close();
} finally {
  await browser.close();
  rmSync(page, { recursive: true, force: true });
}
console.log(JSON.stringify(results, null, 2));
console.log(fail.length ? `jukebox: ${fail.length} failed: ${fail.join("; ")}` : "jukebox: one jukebox for the room, begun together, a newcomer joining where it has got to, and the host handed on.");
process.exit(fail.length ? 1 : 0);
