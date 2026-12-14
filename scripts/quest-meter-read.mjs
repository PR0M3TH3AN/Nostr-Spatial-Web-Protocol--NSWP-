#!/usr/bin/env node
// Reads a headset run's figures out of BitBrowser's test log (headset.log, written by
// ~/bitbrowser-build/log-collector.py) or out of the drop page's inbox, and prints one
// summary per run, so nobody has to read the log.
//
//   node scripts/quest-meter-read.mjs [~/bitbrowser-build/logs/headset.log] [--since HH:MM] [--json]
//   node scripts/quest-meter-read.mjs ~/bitbrowser-build/logs/inbox/20261214-103824-meter.txt
//
// It understands two kinds of line:
// - "NSWP-METER {...}": the kit meter's report (@nswp/core startMeter), one line per run, with
//   its parts already split by the meter's own clock. Also what a "-meter.txt" inbox drop holds.
// - "[combatrig:xr] {...}": COMBATRIG's own ?perf=1 window, one per ~10 s of XR frames, as a JSON
//   string. The windows are grouped into runs (a gap over 30 s, or another page, starts a new run)
//   and into 30-s parts counted from the run's first window, which only approximates the route's
//   parts: the first window closes 10 s after the first frame.
// It reads nothing else and sends nothing anywhere.
import { createReadStream, statSync } from 'node:fs';
import { createInterface } from 'node:readline';
import { homedir } from 'node:os';

const args = process.argv.slice(2);
const asJson = args.includes('--json');
const sinceAt = args.indexOf('--since');
const since = sinceAt >= 0 ? args[sinceAt + 1] : null;
const file = args.find((a, i) => !a.startsWith('--') && args[i - 1] !== '--since')
  ?? `${homedir()}/bitbrowser-build/logs/headset.log`;

const PART_MS = 30_000;
const RUN_GAP_MS = 30_000;

/** "E 10:34:02.278 console[1] https://host/path.js:788 message" → { clock, source, message } */
export function parseLogLine(line) {
  const m = /^E (\d\d):(\d\d):(\d\d)\.(\d{3}) console\[\d\] (\S+?):\d+ (.*)$/.exec(line);
  if (m) {
    const clock = ((+m[1] * 60 + +m[2]) * 60 + +m[3]) * 1000 + +m[4];
    return { clock, source: m[5], message: m[6] };
  }
  return { clock: null, source: null, message: line };
}

/** the JSON after a marker, or null */
export function payload(message, marker) {
  const at = message.indexOf(marker);
  if (at < 0) return null;
  const rest = message.slice(at + marker.length).trim();
  if (!rest.startsWith('{')) return { unreadable: rest.slice(0, 40) };
  try { return JSON.parse(rest); } catch { return { unreadable: rest.slice(0, 40) }; }
}

const median = (xs) => {
  const s = xs.filter(Number.isFinite).sort((a, b) => a - b);
  return s.length ? s[Math.floor((s.length - 1) / 2)] : null;
};
const max = (xs) => { const s = xs.filter(Number.isFinite); return s.length ? Math.max(...s) : null; };
const sum = (xs) => xs.filter(Number.isFinite).reduce((a, b) => a + b, 0);
const r1 = (x) => (x == null ? null : Math.round(x * 10) / 10);

/** one part's summary from COMBATRIG windows */
export function summariseWindows(windows) {
  const intervals = sum(windows.map((w) => w.intervals));
  const elapsed = sum(windows.map((w) => w.elapsedMs));
  const missed = windows.some((w) => w.estimatedMissed == null) ? null : sum(windows.map((w) => w.estimatedMissed));
  return {
    windows: windows.length,
    hz: median(windows.map((w) => w.hz)),
    fps: elapsed ? r1((intervals * 1000) / elapsed) : null,
    medianMs: r1(median(windows.map((w) => w.medianMs))),
    p95Ms: r1(max(windows.map((w) => w.p95Ms))),
    p99Ms: r1(max(windows.map((w) => w.p99Ms))),
    worstMs: r1(max(windows.map((w) => w.worstMs))),
    missed,
    missedPct: missed == null || !intervals ? null : r1((100 * missed) / (intervals + missed)),
    calls: median(windows.map((w) => w.calls)),
    triangles: median(windows.map((w) => w.triangles)),
    worldCalls: median(windows.map((w) => w.worldCalls)),
    cabinCalls: median(windows.map((w) => w.cabinCalls)),
    culledRoots: median(windows.map((w) => w.culledRoots)),
    prepareMs: r1(median(windows.map((w) => w.prepareMs))),
    worldSubmitMs: r1(median(windows.map((w) => w.worldSubmitMs))),
    cabinSubmitMs: r1(median(windows.map((w) => w.cabinSubmitMs))),
  };
}

/** COMBATRIG windows (each { at, source, w }) grouped into runs and 30-s parts */
export function groupRuns(entries) {
  const runs = [];
  let run = null;
  for (const e of entries) {
    if (!run || e.source !== run.source || e.at - run.last > RUN_GAP_MS) {
      run = { source: e.source, first: e.at, last: e.at, windows: [] };
      runs.push(run);
    }
    run.last = e.at;
    run.windows.push(e);
  }
  return runs.map((r) => {
    const parts = [];
    for (const e of r.windows) {
      const i = Math.floor((e.at - r.first) / PART_MS);
      (parts[i] ??= []).push(e.w);
    }
    return {
      source: r.source, firstClock: r.first, seconds: Math.round((r.last - r.first) / 1000) + 10,
      whole: summariseWindows(r.windows.map((e) => e.w)),
      parts: parts.map((p, i) => ({ part: i + 1, ...(p ? summariseWindows(p) : { windows: 0 }) })),
    };
  });
}

const hhmm = (ms) => {
  const t = Math.floor(ms / 1000);
  return `${String(Math.floor(t / 3600) % 24).padStart(2, '0')}:${String(Math.floor(t / 60) % 60).padStart(2, '0')}:${String(t % 60).padStart(2, '0')}`;
};

function printCombatrig(run, n) {
  console.log(`\nCOMBATRIG run ${n}: ${hhmm(run.firstClock)} for about ${run.seconds} s, ${run.source}`);
  const cols = ['part', 'windows', 'fps', 'medianMs', 'p95Ms', 'p99Ms', 'worstMs', 'missed', 'missedPct', 'calls', 'triangles', 'culledRoots', 'prepareMs', 'worldSubmitMs', 'cabinSubmitMs'];
  console.log(cols.join('\t'));
  for (const p of [...run.parts, { part: 'all', ...run.whole }]) console.log(cols.map((c) => p[c] ?? '-').join('\t'));
}

function printMeter(report, n) {
  const where = [report.label, report.browser, report.page].filter(Boolean).join(', ');
  console.log(`\nKit meter report ${n}: ${where}`);
  if (report.unreadable) { console.log(`  unreadable: ${report.unreadable}`); return; }
  const hz = report.hzSource === 'assumed' ? `${report.hz ?? '?'} Hz (assumed, the session gave none)` : `${report.hz ?? '?'} Hz`;
  console.log(`  run ${report.run ?? '?'}${report.version ? `, ${report.version}` : ''}${report.kit ? `, kit ${report.kit}` : ''}; eye ${report.device?.eyeWidth ?? '?'}×${report.device?.eyeHeight ?? '?'}`);
  console.log(`  ${hz}, ${report.seconds ?? '?'} s counted${report.endedEarly ? ' (VR ended early)' : ''}; gpu: ${report.gpu ?? 'not given'}; frame times are the page's own callbacks, not frames the headset delivered`);
  const cols = ['part', 'frames', 'medianMs', 'p95Ms', 'p99Ms', 'worstMs', 'missed', 'missedPct', 'scriptMedianMs', 'scriptP95Ms', 'longTasks', 'longTaskMs', 'gpuMedianMs', 'calls', 'triangles'];
  console.log(cols.join('\t'));
  for (const p of [...(report.parts ?? []), ...(report.whole ? [{ part: 'all', ...report.whole }] : [])]) {
    console.log(cols.map((c) => p[c] ?? '-').join('\t'));
  }
  if (report.startup?.length) {
    console.log('  start-up track (from the page\'s start):');
    for (const m of report.startup) console.log(`    ${String(m.atMs).padStart(7)} ms  ${m.by === 'kit' ? '[kit] ' : ''}${m.name}${m.longTasks ? `  (${m.longTasks} long task(s), ${m.longTaskMs} ms, before the next)` : ''}`);
  }
  if (report.phases?.length) {
    console.log('  by phase (VR frames from the first, warm-up included):');
    console.log(['phase', ...cols.slice(1)].join('\t'));
    for (const p of report.phases) console.log([p.name, ...cols.slice(1).map((c) => p[c] ?? '-')].join('\t'));
  }
}

async function main() {
  statSync(file);
  const sinceMs = since ? (([h, m]) => (+h * 60 + +m) * 60_000)(since.split(':')) : null;
  const windows = [];
  const reports = [];
  let unreadableWindows = 0;
  const lines = createInterface({ input: createReadStream(file, 'utf8'), crlfDelay: Infinity });
  for await (const line of lines) {
    if (!line.includes('[combatrig:xr]') && !line.includes('NSWP-METER')) continue;
    const { clock, source, message } = parseLogLine(line);
    if (sinceMs != null && clock != null && clock < sinceMs) continue;
    const meter = payload(message, 'NSWP-METER');
    if (meter) { reports.push(meter); continue; }
    const w = payload(message, '[combatrig:xr]');
    if (!w || w.unreadable || clock == null) { unreadableWindows++; continue; }
    windows.push({ at: clock, source, w });
  }
  const runs = groupRuns(windows);
  if (asJson) { console.log(JSON.stringify({ file, reports, combatrig: runs, unreadableWindows }, null, 1)); return; }
  console.log(`${file}: ${reports.length} kit meter report(s), ${runs.length} COMBATRIG run(s)`);
  reports.forEach((r, i) => printMeter(r, i + 1));
  runs.forEach((r, i) => printCombatrig(r, i + 1));
  if (unreadableWindows) {
    console.log(`\n${unreadableWindows} [combatrig:xr] line(s) had no numbers: COMBATRIG logged an object, which the log keeps only as "[object Object]". It needs to log JSON.stringify(...).`);
  }
}

if (import.meta.url === `file://${process.argv[1]}`) main().catch((e) => { console.error(String(e?.message ?? e)); process.exit(1); });
