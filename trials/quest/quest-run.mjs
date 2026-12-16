// One unattended measured run on the owner's Quest 3S over USB adb: no one wears it (Performance, 2026-12-16).
// Design: side-session-notes/local_d5f032a1-…/performance-quest-baselines-design.md (revision 2).
//
//   node quest-run.mjs --run=A|B-rig|B-foot|C|L --browser=bitbrowser|quest --out=<dir> [--round=1] [--check]
//   node quest-run.mjs --check            read-only checks only: device, package names, foreground, sockets, atrace
//
// What it does: checks one authorized device and that the headset is idle (the foreground is the home shell or the
// browser), holds the proximity sensor closed (given back on every exit), streams logcat from its start time (never
// clearing the headset's buffer), opens the
// browser on about:blank, attaches over remote debugging (Chrome DevTools Protocol over `adb forward`), puts an XR
// counter in the page before it loads, starts a page trace, loads the address, enters VR (the page's own arrival,
// else a trusted click on its Launch / Enter VR control), runs the plan's fixed headings through the page's test
// hooks, records a perfetto system trace in the plan's window, and reads the kit meter's NSWP-METER line.
// It never installs, uninstalls, sets props or clock levels: those are the owner's word.
//
// Out: device.json, meta.json (enteredVr and how, every step's epoch ms), logcat.txt, vrapi.txt, bitbrowser.txt,
// console.jsonl, meter.json, page-trace.json, <run>.pftrace. A run whose VR was not entered for real says so in meta
// and is discarded, not reported.
import { execFileSync, spawn } from "node:child_process";
import { createWriteStream, mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const flag = (n, d) => { const a = process.argv.find((x) => x === `--${n}` || x.startsWith(`--${n}=`)); return a === undefined ? d : a.includes("=") ? a.slice(a.indexOf("=") + 1) : true; };
const ADB = process.env.ADB || "/usr/bin/adb";
const PKGS = { bitbrowser: "network.bitblocks.bitbrowser", quest: "com.oculus.browser" };
// The headset is idle when its foreground is one of these (the home shell) or the browser itself. Confirmed against the
// real names at the first --check (dumpsys), and the list is the one place to change.
const SHELLS = ["com.oculus.vrshell", "com.oculus.shellenv", "com.meta.shell", "com.oculus.systemux"];
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const adb = (...a) => execFileSync(ADB, a, { encoding: "utf8", timeout: 30000 }).trim();
const sh = (cmd) => adb("shell", cmd);
const now = () => Date.now();

// ---------------------------------------------------------------- the plans (design §4)
const PLANS = {
  A: { url: "https://portal.bitblocks.network/walk/cyberspace/?meter=60#xr=1", fromLoad: 15, pageTraceS: 15, perfetto: { atS: 15, forS: 20, from: "load" }, steps: [{ wait: 30, label: "arrival heading" }] },
  "B-rig": { url: "https://www.combatrig.net/?m=contract_2010&play=1&infantry=1&start=rig&meter=90", pageTraceS: 15, perfetto: { atS: 20, forS: 20, from: "vr" }, steps: [{ wait: 60, label: "seated" }] },
  "B-foot": { url: "https://www.combatrig.net/?m=contract_2010&play=1&infantry=1&start=foot&meter=90", pageTraceS: 15, perfetto: { atS: 20, forS: 20, from: "vr" }, steps: [{ wait: 60, label: "on foot" }] },
  // BitBrowser's log-read (19e): one short session, about 70 s in VR, then out; its gpu, xr and blit lines are read
  // from logcat. Not an fps run: a dev build, and its copy timer adds queries.
  L: { url: "https://cathedral.bitblocks.network/", pageTraceS: 0, perfetto: null, steps: [{ wait: 70, label: "in VR" }, { eval: "window.__questRun?.end?.(), true", wait: 3, label: "out of VR" }] },
  C: {
    url: "https://cathedral.bitblocks.network/?meter=60", pageTraceS: 15, perfetto: { atS: 2, forS: 20, from: "vr" },
    steps: [
      { eval: "window.__nswpTest?.teleport?.(0, -10), !!window.__nswpTest?.teleport", wait: 2, label: "before the stage" },
      { eval: "window.__nswpTest?.face?.(0), true", wait: 10, label: "facing the stage" },
      { eval: "window.__nswpTest?.face?.(-90), true", wait: 10, label: "right" },
      { eval: "window.__nswpTest?.face?.(180), true", wait: 10, label: "behind" },
      { eval: "window.__nswpTest?.face?.(90), true", wait: 10, label: "left" },
    ],
  },
};
const ENTER_TEXT = /^(Launch|Enter VR|Back into VR)$/i;

// ---------------------------------------------------------------- device checks
function deviceCheck() {
  const list = adb("devices").split("\n").slice(1).filter((l) => /\tdevice$/.test(l));
  if (list.length !== 1) throw Object.assign(new Error(`need exactly one authorized device, got ${list.length}:\n${adb("devices", "-l")}`), { code: 2 });
  const get = (p) => sh(`getprop ${p}`);
  const pkgs = sh("pm list packages").split("\n").map((l) => l.replace(/^package:/, "").trim());
  const fg = foreground();
  const battery = sh("dumpsys battery | grep -E 'level|status|temperature|powered'");
  return { at: new Date().toISOString(), model: get("ro.product.model"), build: get("ro.build.version.incremental"), fingerprint: get("ro.build.fingerprint"), browsers: Object.fromEntries(Object.entries(PKGS).map(([k, p]) => [k, pkgs.includes(p) ? version(p) : null])), shells: pkgs.filter((p) => /shell|systemux|vrshell|home/i.test(p)), ovrMetrics: pkgs.filter((p) => /ovrmonitor|metrics/i.test(p)), foreground: fg, battery };
}
const version = (p) => sh(`dumpsys package ${p} | grep -m1 versionName`).replace(/.*versionName=/, "");
function foreground() {
  const out = sh("dumpsys activity activities | grep -m2 -E 'mResumedActivity|topResumedActivity'");
  return out.split("\n")[0]?.trim() ?? "";
}
function idleOr(pkg) {
  const fg = foreground();
  return { fg, ok: fg.includes(pkg) || SHELLS.some((s) => fg.includes(s)) };
}

// ---------------------------------------------------------------- remote debugging
async function devtools(pkg) {
  // Chromium names its socket <something>_devtools_remote[_pid]; pick the browser's (by pid where it says).
  const pid = sh(`pidof ${pkg} || true`).split(/\s+/)[0];
  const names = [...new Set(sh("cat /proc/net/unix").match(/@[\w.]*devtools_remote[\w]*/g) ?? [])].map((n) => n.slice(1));
  const name = names.find((n) => pid && n.endsWith(`_${pid}`)) ?? names.find((n) => /chrome|webview|bitbrowser|oculus/i.test(n)) ?? names[0];
  if (!name) return { names, ws: null };
  adb("forward", "tcp:9222", `localabstract:${name}`);
  for (let i = 0; i < 20; i++) {
    try {
      const pages = await (await fetch("http://127.0.0.1:9222/json/list")).json();
      const page = pages.find((p) => p.type === "page");
      if (page) return { names, name, ws: page.webSocketDebuggerUrl, pages: pages.map((p) => ({ type: p.type, url: p.url })) };
    } catch {}
    await sleep(500);
  }
  return { names, name, ws: null };
}
function cdp(url, onEvent) {
  const ws = new WebSocket(url);
  let id = 0;
  const waiting = new Map();
  ws.onmessage = (m) => {
    const d = JSON.parse(m.data);
    if (d.id && waiting.has(d.id)) { const w = waiting.get(d.id); waiting.delete(d.id); d.error ? w.no(new Error(JSON.stringify(d.error))) : w.yes(d.result); } else if (d.method) onEvent(d.method, d.params);
  };
  const send = (method, params = {}) => new Promise((yes, no) => { const i = ++id; waiting.set(i, { yes, no }); ws.send(JSON.stringify({ id: i, method, params })); });
  return new Promise((yes, no) => { ws.onopen = () => yes({ send, close: () => ws.close() }); ws.onerror = (e) => no(e); });
}
// In the page before its own code: every XR session asked for and given, and its frames counted (the VR-entered check).
const XR_COUNTER = `(() => {
  const Q = (window.__questRun = { asked: 0, given: 0, refused: [], ended: 0, xrFrames: 0, firstFrameAt: null });
  const xr = navigator.xr; if (!xr) return;
  const ask = xr.requestSession.bind(xr);
  xr.requestSession = (mode, init) => { Q.asked++; return ask(mode, init).then((s) => { Q.given++; s.addEventListener("end", () => Q.ended++); Q.end = () => s.end();
    const raf = s.requestAnimationFrame.bind(s); s.requestAnimationFrame = (cb) => raf((t, f) => { Q.xrFrames++; if (Q.firstFrameAt === null) Q.firstFrameAt = performance.timeOrigin + t; return cb(t, f); }); return s; },
    (e) => { Q.refused.push(String(e && e.name || e)); throw e; }); };
})();`;

// ---------------------------------------------------------------- one run
async function run() {
  const RUN = flag("run"), BROWSER = flag("browser", "bitbrowser"), OUT = flag("out"), ROUND = flag("round", "1");
  const plan = PLANS[RUN];
  if (!plan || !OUT || !PKGS[BROWSER]) throw new Error(`usage: --run=${Object.keys(PLANS).join("|")} --browser=bitbrowser|quest --out=<dir>`);
  const pkg = PKGS[BROWSER];
  mkdirSync(OUT, { recursive: true });
  const meta = { run: RUN, round: ROUND, browser: BROWSER, pkg, url: plan.url, marks: {}, steps: [], enteredVr: false, how: null, notes: [] };
  const mark = (k) => (meta.marks[k] = now());
  const save = () => writeFileSync(join(OUT, "meta.json"), JSON.stringify(meta, null, 2));
  const dev = deviceCheck();
  writeFileSync(join(OUT, "device.json"), JSON.stringify(dev, null, 2));
  meta.version = dev.browsers[BROWSER];
  if (!meta.version) throw new Error(`${pkg} is not installed`);
  const idle = idleOr(pkg);
  if (!idle.ok) { console.log(`STOP: the headset is in use (${idle.fg}); not running`); process.exit(3); }

  let logcat = null, perfettoProc = null, page = null;
  const giveBack = () => {
    try { adb("shell", "am", "broadcast", "-a", "com.oculus.vrpowermanager.automation_disable"); meta.marks.proxRestored = now(); } catch (e) { meta.notes.push(`prox restore failed: ${e.message}`); }
    try { adb("forward", "--remove", "tcp:9222"); } catch {}
    logcat?.kill(); perfettoProc?.kill(); save();
  };
  process.on("SIGINT", () => { giveBack(); process.exit(130); });
  try {
    adb("shell", "am", "broadcast", "-a", "com.oculus.vrpowermanager.prox_close"); mark("proxClosed");
    adb("shell", "am", "force-stop", pkg);
    // The headset's log buffer is never cleared (it is someone else's headset): read from this run's start time only.
    const since = sh("date +'%m-%d %H:%M:%S.000'");
    meta.logcatSince = since;
    logcat = spawn(ADB, ["logcat", "-v", "epoch", "-T", since], { stdio: ["ignore", "pipe", "ignore"] });
    const logOut = createWriteStream(join(OUT, "logcat.txt")); logcat.stdout.pipe(logOut);
    meta.startTemp = sh("dumpsys battery | grep temperature");
    adb("shell", "am", "start", "-a", "android.intent.action.VIEW", "-d", "about:blank", "-p", pkg); mark("browserOpened");
    await sleep(4000);
    const dt = await devtools(pkg);
    meta.devtools = { names: dt.names, used: dt.name ?? null };
    if (!dt.ws) meta.notes.push("no remote debugging page: the address is opened by intent, VR is not entered by script, and the run is not valid unattended");
    const consoleOut = createWriteStream(join(OUT, "console.jsonl"));
    let meter = null; const traceChunks = []; let traceDone = null;
    if (dt.ws) {
      page = await cdp(dt.ws, (method, p) => {
        if (method === "Runtime.consoleAPICalled") {
          const text = p.args.map((a) => a.value ?? a.description ?? "").join(" ");
          consoleOut.write(JSON.stringify({ at: now(), type: p.type, text: text.slice(0, 4000) }) + "\n");
          if (text.startsWith("NSWP-METER")) { meter = text; writeFileSync(join(OUT, "meter.json"), text.slice("NSWP-METER".length).trim()); }
        } else if (method === "Tracing.dataCollected") traceChunks.push(...p.value);
        else if (method === "Tracing.tracingComplete") traceDone?.();
      });
      await page.send("Runtime.enable");
      await page.send("Page.enable");
      await page.send("Page.addScriptToEvaluateOnNewDocument", { source: XR_COUNTER });
      await page.send("Tracing.start", { categories: "devtools.timeline,v8.execute,disabled-by-default-devtools.timeline.frame,gpu,viz,blink.user_timing,loading", transferMode: "ReportEvents" });
      mark("pageTraceStart");
      await page.send("Page.navigate", { url: plan.url }); mark("load");
    } else {
      adb("shell", "am", "start", "-a", "android.intent.action.VIEW", "-d", plan.url, "-p", pkg); mark("load");
    }
    const evalIn = async (expression) => page ? (await page.send("Runtime.evaluate", { expression, returnByValue: true, awaitPromise: true }).catch((e) => ({ result: { value: `error ${e.message}` } }))).result?.value : undefined;
    const q = () => evalIn("JSON.stringify(window.__questRun ?? null)").then((s) => (s ? JSON.parse(s) : null)).catch(() => null);
    const startPerfetto = (forS) => {
      const cfg = [
        "buffers { size_kb: 65536 fill_policy: RING_BUFFER }",
        `duration_ms: ${forS * 1000}`,
        'data_sources { config { name: "linux.ftrace" ftrace_config { ftrace_events: "sched/sched_switch" ftrace_events: "sched/sched_wakeup" ftrace_events: "power/cpu_frequency" ftrace_events: "power/cpu_idle" ftrace_events: "power/gpu_frequency" atrace_categories: "gfx" atrace_categories: "view" atrace_categories: "webview" atrace_categories: "input" atrace_categories: "sched" atrace_categories: "freq" atrace_apps: "*" } } }',
        'data_sources { config { name: "linux.process_stats" } }',
        'data_sources { config { name: "android.power" } }',
        'data_sources { config { name: "track_event" } }',
      ].join("\n");
      const file = `/data/misc/perfetto-traces/quest-run-${RUN}-${ROUND}.pftrace`;
      perfettoProc = spawn(ADB, ["shell", `perfetto -c - --txt -o ${file}`], { stdio: ["pipe", "pipe", "pipe"] });
      perfettoProc.stdin.end(cfg);
      mark("perfettoStart");
      return new Promise((r) => perfettoProc.on("exit", () => { mark("perfettoEnd"); try { adb("pull", file, join(OUT, `${RUN}.pftrace`)); adb("shell", "rm", "-f", file); } catch (e) { meta.notes.push(`perfetto pull: ${e.message}`); } r(); }));
    };
    let perfettoDone = null;
    if (plan.perfetto?.from === "load") setTimeout(() => (perfettoDone = startPerfetto(plan.perfetto.forS)), plan.perfetto.atS * 1000);
    if (page && plan.pageTraceS) setTimeout(async () => { await page.send("Tracing.end").catch(() => {}); mark("pageTraceEnd"); }, (plan.pageTraceS ?? 15) * 1000);
    traceDone = () => writeFileSync(join(OUT, "page-trace.json"), JSON.stringify({ traceEvents: traceChunks }));

    // Into VR: the page's own arrival first (BitBrowser grants it); then a trusted click on its control, every 2 s.
    const deadline = now() + 60000;
    let clicks = 0;
    while (page && now() < deadline) {
      const s = await q();
      if (s && s.xrFrames > 30) { meta.how = meta.how ?? (clicks ? "trusted click" : "the page's own arrival"); break; }
      if (now() - meta.marks.load > 6000 || (s && s.refused.length)) {
        const at = await evalIn(`(() => { const re = ${ENTER_TEXT}; const b = [...document.querySelectorAll("button,[role=button]")].find((e) => re.test((e.textContent||"").trim()) && e.getClientRects().length && getComputedStyle(e).visibility !== "hidden"); if (!b) return null; const r = b.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2, text: b.textContent.trim() }; })()`);
        if (at && typeof at === "object") {
          for (const type of ["mousePressed", "mouseReleased"]) await page.send("Input.dispatchMouseEvent", { type, x: at.x, y: at.y, button: "left", clickCount: 1 });
          clicks++; meta.notes.push(`clicked "${at.text}" at ${Math.round(at.x)},${Math.round(at.y)}`);
          await sleep(1500);
        }
      }
      await sleep(500);
    }
    const s0 = await q();
    meta.xrAtEntry = s0;
    if (s0 && s0.xrFrames > 30) { meta.marks.vr = Math.round(s0.firstFrameAt); if (plan.perfetto?.from === "vr") setTimeout(() => (perfettoDone = startPerfetto(plan.perfetto.forS)), plan.perfetto.atS * 1000); }
    else meta.notes.push("VR not entered within 60 s");

    for (const step of plan.steps) {
      const st = { label: step.label, at: now() };
      if (step.eval) st.said = await evalIn(step.eval);
      await sleep(step.wait * 1000);
      st.end = now(); meta.steps.push(st); save();
    }
    const s1 = await q();
    meta.xrAtEnd = s1;
    // Entered for real: frames counted in the page and still coming at the end, and the session never ended. VrApi's
    // lines for the browser's process are the third check, read when the run is parsed.
    meta.enteredVr = !!(s0 && s1 && s1.xrFrames - s0.xrFrames > 500 * ((now() - meta.marks.load) / 1000 > 20 ? 1 : 0.5) && (RUN === "L" || s1.ended === 0));
    // The meter reports at its own end (meter=N seconds after VR began, plus 5): wait for it up to 100 s more.
    const meterBy = now() + 100000;
    while (page && !meter && now() < meterBy && meta.enteredVr && plan.url.includes("meter=")) await sleep(2000);
    if (!meter && plan.url.includes("meter=")) meta.notes.push("no NSWP-METER line read");
    await perfettoDone;
  } finally {
    giveBack();
    page?.close();
    const all = (await import("node:fs")).readFileSync(join(OUT, "logcat.txt"), "utf8").split("\n");
    writeFileSync(join(OUT, "vrapi.txt"), all.filter((l) => /VrApi|OVR_Metrics|FPS=/.test(l)).join("\n"));
    writeFileSync(join(OUT, "bitbrowser.txt"), all.filter((l) => /BitBrowser (gpu|xr|blit|fov|perf)|the headset's own GL offers/.test(l)).join("\n"));
    console.log(`${meta.run} round ${meta.round} ${meta.browser}: enteredVr ${meta.enteredVr} (${meta.how}), meter ${meta.notes.includes("no NSWP-METER line read") ? "none" : "read"}, vrapi ${all.filter((l) => /VrApi/.test(l)).length} lines; notes: ${meta.notes.join(" | ")}`);
  }
}

if (flag("check")) {
  const d = deviceCheck();
  d.atraceCategories = sh("atrace --list_categories").split("\n").map((l) => l.trim().split(/\s+/)[0]).filter(Boolean);
  d.idle = idleOr(PKGS.bitbrowser);
  console.log(JSON.stringify(d, null, 2));
} else await run();
