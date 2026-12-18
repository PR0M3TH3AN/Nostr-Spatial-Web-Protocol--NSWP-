import { afterEach, expect, it, vi } from "vitest";
import type { WorldKit } from "../../shared/world.js";
import { StressPulse } from "../src/stress-pulse.js";
import { installSharing } from "../src/stress-controls.js";

const reading = {
  bytes: 12 * 1024 * 1024,
  maskBytes: 1024,
  patches: 36,
  levels: { 8: 28, 128: 8 },
  swaps: 4,
  generationMs: 12.4,
  failed: false,
  focus: { x: 42, z: 16 },
  stream: {
    resident: 5,
    total: 100,
    pinned: 1,
    bytes: 4096,
    reads: 6,
    branches: 9,
    branchReads: 3,
    readBytes: 1623,
    readMs: 7.6,
    reachMm: 64000,
    holdMm: 88000,
    failures: 1,
    url: "not-exported",
  },
};

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

it("separates paused, slow and rate-changed frames without keeping a frame trace", () => {
  const pulse = new StressPulse(220, 640);
  pulse.frame(0, 72);
  for (let i = 1; i <= 19; i++) pulse.frame(14 * i, 72);
  pulse.frame(292, 72);
  pulse.diagnostics!.pause();
  pulse.frame(4000, 72);
  pulse.sample(500, 72, 72);
  expect(pulse.report().diagnostics).toMatchObject({ sideM: 640, frames: 20, p95Ms: 14, slowFramePct: 5 });
  pulse.frame(4100, 90);
  pulse.frame(4111, 90);
  expect(pulse.report()).toMatchObject({ activeMs: 0, hz: 90, diagnostics: { frames: 1, p95Ms: 11, slowFramePct: 0 } });
  pulse.reset();
  expect(pulse.report().diagnostics).toMatchObject({ frames: 0, p95Ms: null, slowFramePct: null });
  expect(new StressPulse(0).report().diagnostics).toBeUndefined();
});

it("peaks use simultaneous terrain buffer sizes and exclude coordinates and metadata", () => {
  const pulse = new StressPulse(0, 320);
  const d = pulse.diagnostics!;
  d.sample({ ...reading, bytes: 64 * 1024 * 1024, generationMs: 21, lastInstallMs: 5.7 });
  d.sample({ ...reading, maskBytes: 4 * 1024 * 1024 });
  expect(d.report()).toMatchObject({
    samples: 2,
    pressure: true,
    peak: { trackedBytes: 64 * 1024 * 1024 + 5120, generationMs: 21, installMs: 5.7, readMs: 7.6 },
    current: {
      patches: 36,
      levels: { 8: 28, 128: 8 },
      swaps: 4,
      resident: 5,
      total: 100,
      pinned: 1,
      branches: 9,
      branchReads: 3,
      pageBytes: 4096,
      reachMm: 64000,
      holdMm: 88000,
      readBytes: 1623,
      failures: 1,
    },
  });
  expect(JSON.stringify(pulse.report())).not.toMatch(/focus|url|not-exported/);
  pulse.reset();
  expect(d.report()).toMatchObject({ samples: 0, pressure: false, peak: { trackedBytes: 0 }, current: undefined });
});

it("keeps 640 m local even on a changed URL, samples only through the kit monitor and exports JSON", async () => {
  vi.useFakeTimers();
  const link = { href: "", download: "", click: vi.fn() };
  const make = vi.spyOn(URL, "createObjectURL").mockReturnValue("blob:local");
  const revoke = vi.spyOn(URL, "revokeObjectURL").mockImplementation(() => {});
  const fetch = vi.fn();
  vi.stubGlobal("fetch", fetch);
  const win = new EventTarget();
  vi.stubGlobal("window", Object.assign(win, { top: win }));
  vi.stubGlobal("document", Object.assign(new EventTarget(), { hidden: false, createElement: () => link }));
  vi.stubGlobal("location", { href: "https://forge.bitblocks.network/?example=stress" });
  const session = Object.assign(new EventTarget(), { frameRate: 72, visibilityState: "visible" });
  const xr = Object.assign(new EventTarget(), { isPresenting: true, getSession: () => session });
  type Row = { id: string; hidden: () => boolean; act: () => void };
  const rows: Record<string, Row> = {};
  const kit = {
    editorXR: () => xr,
    controls: {
      add(...items: Row[]) {
        for (const row of items) rows[row.id] = row;
      },
    },
  } as unknown as WorldKit;
  const pulse = new StressPulse(120, 640);
  let paused = false;
  const previous = vi.fn();
  const monitor = {
    active: true,
    panel: { id: 3 },
    options: { blocked: () => paused, sample: previous },
  } as unknown as NonNullable<WorldKit["monitor"]>;
  const read = vi.fn(() => reading);
  const sharing = installSharing(kit, monitor, pulse, read);
  expect(rows["forge-pulse-share"].hidden()).toBe(true);
  sharing.review();
  expect(sharing.state).toBe("local");
  const frame = monitor.options.blocked!;
  frame();
  vi.advanceTimersByTime(14);
  frame();
  paused = true;
  expect(frame()).toBe(true);
  vi.advanceTimersByTime(500);
  paused = false;
  frame();
  session.dispatchEvent(new Event("visibilitychange"));
  vi.advanceTimersByTime(200);
  frame();
  expect(read).not.toHaveBeenCalled();
  monitor.options.sample!(500, 72, 72);
  expect(previous).toHaveBeenCalledWith(500, 72, 72);
  expect(read).toHaveBeenCalledTimes(1);
  expect(rows["forge-pulse-export"].hidden()).toBe(true);
  rows["forge-pulse-details"].act();
  expect(rows["forge-pulse-export"].hidden()).toBe(false);
  rows["forge-pulse-export"].act();
  expect(link.click).toHaveBeenCalledOnce();
  expect(link.download).toBe("forge-bitpulse-640m.json");
  const blob = make.mock.calls[0][0] as Blob;
  expect(JSON.parse(await blob.text())).toMatchObject({
    diagnostics: { frames: 1, p95Ms: 14, samples: 1, current: { resident: 5 } },
  });
  vi.advanceTimersByTime(30000);
  expect(revoke).toHaveBeenCalledWith("blob:local");
  expect(fetch).not.toHaveBeenCalled();
});
