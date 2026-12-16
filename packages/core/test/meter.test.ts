/** The headset meter (meter.ts): the counting apart from any browser, what the address asks, and one run through a made-up session. */
import { afterEach, describe, expect, it, vi } from "vitest";
import { browserName, DRAW_BUDGET, drawsPerEye, keptReports, METER, METER_VISIT_FORMAT, MeterCount, meterAddress, meterAsked, meterLink, meterLinkFor, meterNote, meterPhase, meterVisitLine, resetMeterForTests, startMeter, type MeterReport, type MeterSeen, type MeterVisit } from "../src/index.js";

const P = 1000 / 72;

/** Frames at 72 Hz from `from` for `ms`, each `skip`-th one a period late (one missed). */
function feed(c: MeterCount, from: number, ms: number, o: { every?: number; missEvery?: number } = {}) {
  let t = from;
  let n = 0;
  const out: ReturnType<MeterCount["frame"]>[] = [];
  while (t < from + ms) {
    n++;
    t += o.missEvery && n % o.missEvery === 0 ? 2 * P : (o.every ?? P);
    out.push(c.frame(t, { hz: 72, scriptMs: 2 }));
    if (c.state === "done") break;
  }
  return { t, out };
}

describe("MeterCount", () => {
  it("counts nothing in the first 5 s, then starts part 1 on the first frame after", () => {
    const c = new MeterCount({ seconds: 60 });
    expect(c.frame(1000)).toEqual({});
    expect(c.state).toBe("warming");
    expect(c.frame(1000 + METER.warmupMs - 1)).toEqual({});
    expect(c.frame(1000 + METER.warmupMs)).toEqual({ partStarted: 1 });
    expect(c.state).toBe("counting");
    expect(c.summary().whole.frames).toBe(0);
    c.frame(1000 + METER.warmupMs + P, { hz: 72 });
    expect(c.summary().whole.frames).toBe(1);
  });

  it("an interval k display periods long missed k − 1 frames", () => {
    const c = new MeterCount({ seconds: 60, warmupMs: 0 });
    c.frame(0);
    c.frame(P, { hz: 72 }); // on time: 0
    c.frame(P + 2 * P, { hz: 72 }); // two periods: 1
    c.frame(3 * P + 3 * P, { hz: 72 }); // three: 2
    c.frame(6 * P + 1.4 * P, { hz: 72 }); // 1.4 rounds to 1: 0
    c.frame(7.4 * P + 1.6 * P, { hz: 72 }); // 1.6 rounds to 2: 1
    const w = c.summary().whole;
    expect(w.frames).toBe(5);
    expect(w.missed).toBe(4);
    expect(w.missedPct).toBeCloseTo((100 * 4) / 9, 1);
  });

  it("counts missed frames at the session's rate, or 72 Hz where it says none", () => {
    const at90 = new MeterCount({ seconds: 60, warmupMs: 0 });
    at90.frame(0);
    at90.frame(1000 / 45, { hz: 90 }); // two 90 Hz periods
    expect(at90.summary().whole.missed).toBe(1);
    expect(at90.hzSource).toBe("session");
    const unsaid = new MeterCount({ seconds: 60, warmupMs: 0 });
    unsaid.frame(0);
    unsaid.frame(2 * P);
    expect(unsaid.summary().whole.missed).toBe(1);
    expect(unsaid.hz).toBe(72);
    expect(unsaid.hzSource).toBe("assumed");
  });

  it("splits the run into 30-s parts, says when each begins, and finishes at the run's length", () => {
    const c = new MeterCount({ seconds: 90 });
    c.frame(0);
    c.frame(METER.warmupMs);
    const { out } = feed(c, METER.warmupMs, 200_000, { missEvery: 100 });
    const started = out.map((s) => s.partStarted).filter(Boolean);
    expect(started).toEqual([2, 3]);
    expect(out.at(-1)).toMatchObject({ finished: true });
    expect(c.state).toBe("done");
    expect(c.endReason).toBe("time");
    const { parts, whole } = c.summary();
    expect(parts.map((p) => p.part)).toEqual([1, 2, 3]);
    for (const p of parts) expect(p.frames).toBeGreaterThan(2000);
    expect(whole.frames).toBe(parts.reduce((a, p) => a + p.frames, 0));
    expect(whole.missed).toBe(parts.reduce((a, p) => a + p.missed, 0));
    expect(whole.missed).toBeGreaterThan(50);
    expect(whole.medianMs).toBeCloseTo(P, 1);
    expect(c.counted()).toBeCloseTo(90, 0);
    // Frames after the end change nothing.
    c.frame(1e9, { hz: 72 });
    expect(c.summary().whole.frames).toBe(whole.frames);
  });

  it("stops when VR ends, and says it ended early with only the parts reached", () => {
    const c = new MeterCount({ seconds: 120, warmupMs: 0 });
    c.frame(0);
    feed(c, 0, 40_000);
    c.end("vr-ended");
    expect(c.state).toBe("done");
    expect(c.endReason).toBe("vr-ended");
    const { parts, whole } = c.summary();
    expect(parts).toHaveLength(2);
    expect(whole.frames).toBeGreaterThan(2800);
    expect(c.counted()).toBeCloseTo(40, 0);
    // Ending before counting began leaves nothing counted.
    const early = new MeterCount({ seconds: 120 });
    early.frame(0);
    early.frame(2000);
    early.end("vr-ended");
    expect(early.summary()).toEqual({ parts: [], whole: expect.objectContaining({ frames: 0, missed: 0, medianMs: null }) });
  });

  it("takes two callbacks in one frame as one frame, their script times added", () => {
    const c = new MeterCount({ seconds: 60, warmupMs: 0 });
    c.frame(0);
    c.frame(P, { scriptMs: 3 });
    c.frame(P, { scriptMs: 4 });
    c.frame(2 * P, { scriptMs: 5 });
    const w = c.summary().whole;
    expect(w.frames).toBe(2);
    expect(w.scriptMedianMs).toBe(5);
    expect(w.scriptP95Ms).toBe(7);
  });

  it("doesn't count the gap while the session was hidden", () => {
    const c = new MeterCount({ seconds: 60, warmupMs: 0 });
    c.frame(0);
    c.frame(P, { hz: 72 });
    c.hide();
    c.frame(P + 3000, { hz: 72 }); // back: starts again, no frame
    c.frame(P + 3000 + P, { hz: 72 });
    const w = c.summary().whole;
    expect(c.hidden).toBe(1);
    expect(w.frames).toBe(2);
    expect(w.missed).toBe(0);
    expect(w.worstMs).toBeCloseTo(P, 1);
  });

  it("puts long tasks and GPU times in their parts, and none from before the count or after its end", () => {
    const c = new MeterCount({ seconds: 60, warmupMs: 0 });
    c.longTask(-5, 80);
    c.frame(0);
    c.longTask(100, 60);
    c.longTask(31_000, 120);
    c.gpu(10, 6);
    c.gpu(20, 8);
    feed(c, 0, 61_000);
    c.longTask(70_000, 500);
    c.gpu(70_000, 99);
    const { parts, whole } = c.summary();
    expect(parts[0]).toMatchObject({ longTasks: 1, longTaskMs: 60, gpuMedianMs: 6, gpuP95Ms: 8 });
    expect(parts[1]).toMatchObject({ longTasks: 1, longTaskMs: 120, gpuMedianMs: null });
    expect(whole).toMatchObject({ longTasks: 2, longTaskMs: 180 });
  });

  it("gives each of the world's phases its frames from VR's first, warm-up included, and its long tasks", () => {
    const c = new MeterCount({ seconds: 60 });
    c.phase("briefing", 0);
    c.phase("cockpit", 3000);
    let t = 0;
    c.frame(t);
    while (t < 2000) c.frame((t += P), { scriptMs: 2 });
    c.frame((t += 4 * P)); // a hitch in the briefing, in the warm-up: the steady run never sees it
    while (t < 8000) c.frame((t += P));
    c.longTask(1000, 80);
    c.longTask(4000, 60);
    const [briefing, cockpit] = c.phases();
    expect(briefing).toMatchObject({ name: "briefing", atMs: 0, missed: 3, longTasks: 1, longTaskMs: 80 });
    expect(briefing!.worstMs).toBeCloseTo(4 * P, 0);
    expect(cockpit).toMatchObject({ name: "cockpit", atMs: 3000, missed: 0, longTasks: 1, longTaskMs: 60 });
    expect(briefing!.frames + cockpit!.frames).toBe(c.phases().reduce((n, p) => n + p.frames, 0));
    // The steady run starts at 5 s and has none of it.
    expect(c.summary().whole).toMatchObject({ missed: 0, longTasks: 0 });
    // A phase marked later than its frames gets none; a phase without frames or long tasks isn't listed.
    c.phase("later", 1e9);
    expect(c.phases().map((p) => p.name)).toEqual(["briefing", "cockpit"]);
  });
  it("starts a phase's count again after the session was hidden", () => {
    const c = new MeterCount({ seconds: 60 });
    c.phase("play", 0);
    let t = 0;
    c.frame(t);
    c.frame((t += P));
    c.hide();
    c.frame((t += 5000));
    c.frame((t += P));
    expect(c.phases()[0]).toMatchObject({ frames: 2, missed: 0 });
  });

  it("takes the median of calls and triangles", () => {
    const c = new MeterCount({ seconds: 60, warmupMs: 0 });
    c.frame(0);
    [10, 30, 20].forEach((calls, i) => c.frame((i + 1) * P, { calls, triangles: calls * 1000 }));
    expect(c.summary().whole).toMatchObject({ calls: 20, triangles: 20000 });
  });

  it("gives draws' and triangles' median and most, in each part, the whole and each phase", () => {
    const c = new MeterCount({ seconds: 60, warmupMs: 0 });
    c.phase("arrival", 0);
    c.frame(0);
    [40, 196, 60, 50, 45].forEach((calls, i) => c.frame((i + 1) * P, { calls, triangles: calls * 125 }));
    const want = { calls: 50, triangles: 6250, drawsP50: 50, drawsMax: 196, trisP50: 6250, trisMax: 24500 };
    expect(c.summary().whole).toMatchObject(want);
    expect(c.summary().parts[0]).toMatchObject(want);
    expect(c.phases()[0]).toMatchObject({ name: "arrival", ...want });
    // None given: null, never a guess.
    const none = new MeterCount({ seconds: 60, warmupMs: 0 });
    none.frame(0);
    none.frame(P);
    expect(none.summary().whole).toMatchObject({ drawsP50: null, drawsMax: null, trisP50: null, trisMax: null });
  });
});

describe("the draw budget", () => {
  it("is 50 draws and 100,000 triangles an eye at the arrival", () => {
    expect(DRAW_BUDGET).toEqual({ draws: 50, tris: 100_000, per: "eye", at: "arrival" });
  });

  it("counts for each eye: a headset drawing each eye apart halves the frame's", () => {
    expect(drawsPerEye(196, 24_500, 2)).toEqual({ draws: 98, tris: 12_250, over: { draws: true, tris: false } });
    expect(drawsPerEye(100, 200_000, 2)).toEqual({ draws: 50, tris: 100_000, over: { draws: false, tris: false } });
    expect(drawsPerEye(102, 200_002, 2).over).toEqual({ draws: true, tris: true });
    expect(drawsPerEye(40, 1000)).toMatchObject({ draws: 40, tris: 1000 });
    for (const odd of [0, -1, NaN]) expect(drawsPerEye(40, 1000, odd)).toMatchObject({ draws: 40 });
  });
});

describe("what the address asks", () => {
  it("is off without ?meter, 120 s with it bare, and held between 10 and 600 s", () => {
    expect(meterAsked("")).toBeNull();
    expect(meterAsked("?perf=1")).toBeNull();
    expect(meterAsked("?meter")).toEqual({ seconds: 120, to: null, note: null, live: false });
    expect(meterAsked("?meter=1")).toEqual({ seconds: 120, to: null, note: null, live: false });
    expect(meterAsked("?meter=150")).toEqual({ seconds: 150, to: null, note: null, live: false });
    expect(meterAsked("?meter=3")).toEqual({ seconds: 10, to: null, note: null, live: false });
    expect(meterAsked("?meter=9999")).toEqual({ seconds: 600, to: null, note: null, live: false });
    expect(meterAsked("?meter=abc")).toBeNull();
    expect(meterAsked("?meter=150&meterTo=192.168.68.82:8898")).toEqual({ seconds: 150, to: "192.168.68.82:8898", note: null, live: false });
  });

  it("asks for the live counter with ?meter=live, a run of the usual length", () => {
    expect(meterAsked("?meter=live")).toEqual({ seconds: 120, to: null, note: null, live: true });
    expect(meterAsked("?meter=live&meterNote=arrival")).toMatchObject({ live: true, note: "arrival" });
    expect(meterAsked("?meter=lively")).toBeNull();
  });

  it("carries a run's name from its link, plain and short", () => {
    expect(meterAsked("?meter=60&meterTo=192.168.68.82:8898&meterNote=B%20optimised")).toEqual({ seconds: 60, to: "192.168.68.82:8898", note: "B optimised", live: false });
    expect(meterNote("D, cadence+log 2")).toBe("D, cadence+log 2");
    expect(meterNote("  A   today's  build  ")).toBe("A todays build");
    expect(meterNote('<img src=x onerror="1">')).toBe("img srcx onerror1");
    expect(meterNote("x".repeat(80))).toBe("x".repeat(40));
    for (const none of [null, "", "   ", "<>\"'"]) expect(meterNote(none)).toBeNull();
  });

  it("offers a report only to a computer on this network", () => {
    for (const near of ["192.168.68.82:8898", "10.0.0.2", "172.16.4.4:80", "172.31.0.1", "127.0.0.1:8898", "laptop.local:8898"]) {
      expect(meterAddress(near)).toBe(near);
    }
    for (const far of ["8.8.8.8", "172.32.0.1", "192.169.1.1", "example.com", "evil.com:8898", "192.168.1.300", "192.168.1.1:99999", "a b", "http://192.168.1.1", "192.168.1.1/x", "local", null, ""]) {
      expect(meterAddress(far)).toBeNull();
    }
  });

  it("names the browser", () => {
    expect(browserName("Mozilla/5.0 (X11; Linux x86_64; Quest 3S) AppleWebKit/537.36 (KHTML, like Gecko) OculusBrowser/38.0 Chrome/130 VR Safari/537.36")).toBe("Quest Browser");
    expect(browserName("Mozilla/5.0 (Android 14; Mobile VR) Chrome/138 Mobile Safari/537.36 Wolvic/1.8")).toBe("BitBrowser");
    expect(browserName("Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 Chrome/140 Safari/537.36")).toBe("Chrome");
  });
});

describe("startMeter", () => {
  afterEach(() => {
    resetMeterForTests();
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  /** A made-up WebXR: a session whose frames the test drives. */
  function madeUpXr() {
    const sessions: { session: EventTarget & Record<string, unknown>; frame: (t: number) => void; buzzes: number }[] = [];
    const xr = {
      requestSession(_mode: string) {
        const callbacks: ((t: number, f: unknown) => void)[] = [];
        const target = new EventTarget() as EventTarget & Record<string, unknown>;
        const made = { session: target, frame: (t: number) => callbacks.splice(0).forEach((cb) => cb(t, {})), buzzes: 0 };
        Object.assign(target, {
          frameRate: 72,
          supportedFrameRates: new Float32Array([72, 90]),
          visibilityState: "visible",
          inputSources: [{ gamepad: { hapticActuators: [{ pulse: () => void made.buzzes++ }] } }],
          renderState: { baseLayer: { framebufferWidth: 3456, framebufferHeight: 1824, fixedFoveation: 1 } },
          requestAnimationFrame: (cb: (t: number, f: unknown) => void) => callbacks.push(cb),
        });
        sessions.push(made);
        return Promise.resolve(target);
      },
    };
    return { xr, sessions };
  }

  // A game that starts the meter itself and the kit that starts it in every world: one handle, one run, one report
  // that both are told of, in either order. The first caller's options stand; a later one fills in what it left out.
  for (const order of [["game", "kit"], ["kit", "game"]] as const) {
    it(`gives every caller the same handle and one run, ${order[0]} first`, async () => {
      vi.useFakeTimers();
      const { xr, sessions } = madeUpXr();
      vi.stubGlobal("navigator", { xr, userAgent: "x" });
      const lines: string[] = [];
      vi.spyOn(console, "info").mockImplementation((...a: unknown[]) => void lines.push(a.map(String).join(" ")));
      const told: Record<string, MeterReport[]> = { game: [], kit: [] };
      const call = {
        game: () => startMeter({ search: "?meter=10", label: "combatrig", version: "combatrig 2.4.1", onReport: (r) => told.game.push(r) }),
        kit: () => startMeter({ search: "?meter=10", label: () => "Kit's title", kit: "0.155.0", stats: () => ({ calls: 12, triangles: 3400 }), onReport: (r) => told.kit.push(r) }),
      };
      const first = call[order[0]]();
      const second = call[order[1]]();
      expect(first).not.toBeNull();
      expect(second).toBe(first);
      // The second session the kit hands it, as well as the one the wrapped requestSession saw, is the same one run.
      const session = (await xr.requestSession("immersive-vr")) as unknown as EventTarget & { requestAnimationFrame: (cb: (t: number) => void) => number };
      second!.watch(session);
      const loop = () => session.requestAnimationFrame(loop);
      loop();
      let t = 0;
      while (t < 7000) sessions[0]!.frame((t += P));
      session.dispatchEvent(new Event("end"));
      vi.advanceTimersByTime(METER.settleMs);
      expect(told.game).toHaveLength(1);
      expect(told.kit).toHaveLength(1);
      expect(told.kit[0]).toBe(told.game[0]);
      expect(lines.filter((l) => l.startsWith("NSWP-METER "))).toHaveLength(1);
      expect(lines.filter((l) => l.startsWith("NSWP meter on"))).toHaveLength(1);
      const r = told.game[0]!;
      // Each caller's own where the other left it out; the first caller's label where both gave one.
      expect(r).toMatchObject({ version: "combatrig 2.4.1", kit: "0.155.0", label: order[0] === "game" ? "combatrig" : "Kit's title" });
      expect(r.whole).toMatchObject({ calls: 12, triangles: 3400 });
    });
  }

  it("gives no handle to a page whose address doesn't ask, however many call", () => {
    const { xr } = madeUpXr();
    vi.stubGlobal("navigator", { xr, userAgent: "test" });
    expect(startMeter({ search: "" })).toBeNull();
    expect(startMeter({ search: "", version: "2" })).toBeNull();
  });

  /** A tab's own sessionStorage, made up. */
  function tabStore() {
    const m = new Map<string, string>();
    return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, String(v)), removeItem: (k: string) => void m.delete(k), get size() { return m.size; } };
  }
  /** One short run: VR begun, a few frames, stopped, reported. */
  async function oneRun(xr: ReturnType<typeof madeUpXr>["xr"], sessions: ReturnType<typeof madeUpXr>["sessions"], handle: { stop(): void }) {
    const session = (await xr.requestSession("immersive-vr")) as unknown as { requestAnimationFrame: (cb: (t: number) => void) => number };
    const loop = () => session.requestAnimationFrame(loop);
    loop();
    let t = 0;
    while (t < 200) sessions.at(-1)!.frame((t += P));
    handle.stop();
    vi.advanceTimersByTime(METER.settleMs);
  }

  it("keeps each report in the tab until sent, its name from the link, so one press sends them all", async () => {
    vi.useFakeTimers();
    const { xr, sessions } = madeUpXr();
    vi.stubGlobal("navigator", { xr, userAgent: "x" });
    vi.stubGlobal("sessionStorage", tabStore());
    vi.spyOn(console, "info").mockImplementation(() => {});
    const reports: MeterReport[] = [];
    const handle = startMeter({ search: "?meter=10&meterTo=192.168.68.82:8898&meterNote=B%20optimised", onReport: (r) => reports.push(r) })!;
    await oneRun(xr, sessions, handle);
    await oneRun(xr, sessions, handle);
    expect(reports.map((r) => r.note)).toEqual(["B optimised", "B optimised"]);
    const kept = keptReports();
    expect(kept).toEqual(reports.map((r) => "NSWP-METER " + JSON.stringify(r)));
    // One link, both lines: the drop page saves them as one file, a line each.
    expect(decodeURIComponent(meterLinkFor("192.168.68.82:8898", kept).split("#")[1]!).split("\n")).toEqual(kept);
    expect(meterLink("192.168.68.82:8898", reports[0]!)).toBe(meterLinkFor("192.168.68.82:8898", [kept[0]!]));
  });

  it("keeps only the newest, by count and by size, and nothing without meterTo", async () => {
    vi.useFakeTimers();
    const { xr, sessions } = madeUpXr();
    vi.stubGlobal("navigator", { xr, userAgent: "x" });
    const store = tabStore();
    vi.stubGlobal("sessionStorage", store);
    vi.spyOn(console, "info").mockImplementation(() => {});
    const reports: MeterReport[] = [];
    const handle = startMeter({ search: "?meter=10&meterTo=192.168.68.82:8898", onReport: (r) => reports.push(r) })!;
    for (let i = 0; i < METER.keptReports + 2; i++) await oneRun(xr, sessions, handle);
    expect(keptReports()).toEqual(reports.slice(-METER.keptReports).map((r) => "NSWP-METER " + JSON.stringify(r)));
    // Big ones already waiting: the oldest go until all of them fit in one visit to the drop page.
    const big = (n: number) => `NSWP-METER {"run":"${n}","pad":"${"x".repeat(9000)}"}`;
    store.setItem("nswp-meter-unsent", JSON.stringify([1, 2, 3, 4, 5, 6, 7].map(big)));
    await oneRun(xr, sessions, handle);
    const kept = keptReports();
    expect(kept.join("\n").length).toBeLessThanOrEqual(METER.keptChars);
    expect(kept.at(-1)).toBe("NSWP-METER " + JSON.stringify(reports.at(-1)));
    expect(kept.slice(0, -1)).toEqual([2, 3, 4, 5, 6, 7].map(big).slice(-(kept.length - 1)));
    // Without meterTo, nothing is kept at all.
    resetMeterForTests();
    const bare = tabStore();
    vi.stubGlobal("sessionStorage", bare);
    const plain = startMeter({ search: "?meter=10" })!;
    await oneRun(xr, sessions, plain);
    expect(bare.size).toBe(0);
  });

  /** BitBrowser's bridge, made up: it offers the meter and keeps what it is handed; and the page's own events. */
  function browserThatTakesIt(offers = true) {
    const handed: string[] = [];
    vi.stubGlobal("nswp", { can: (name: string) => offers && name === "meter", meter: (line: string) => void handed.push(line), navigate: () => false });
    const on: Record<string, () => void> = {};
    vi.stubGlobal("addEventListener", (type: string, fn: () => void) => void (on[type] = fn));
    const doc = { visibilityState: "visible", addEventListener: (type: string, fn: () => void) => void (on[type] = fn) };
    vi.stubGlobal("document", doc);
    vi.stubGlobal("location", { search: "", origin: "https://grove.bitblocks.network", pathname: "/" });
    return { handed, hide: () => ((doc.visibilityState = "hidden"), on.visibilitychange?.()), show: () => void (doc.visibilityState = "visible"), leave: () => on.pagehide?.() };
  }

  it("meters each visit in a browser that takes it, unasked and unfelt, and hands it the summary when the page goes", async () => {
    vi.useFakeTimers();
    let now = 0;
    vi.stubGlobal("performance", { now: () => now, mark: () => undefined });
    const { xr, sessions } = madeUpXr();
    vi.stubGlobal("navigator", { xr, userAgent: "Mozilla/5.0 (Android 14; Mobile VR) Chrome/150 Wolvic/1.8" });
    const lines: string[] = [];
    vi.spyOn(console, "info").mockImplementation((...a: unknown[]) => void lines.push(a.map(String).join(" ")));
    const browser = browserThatTakesIt();
    const told: MeterReport[] = [];
    const handle = startMeter({ label: "Grove", kit: "0.160.1", onReport: (r) => told.push(r) })!;
    expect(handle.seconds).toBe(METER.visitSeconds);
    now = 400;
    meterPhase("hangar");
    now = 1000;
    const session = (await xr.requestSession("immersive-vr")) as unknown as EventTarget & { requestAnimationFrame: (cb: (t: number) => void) => number };
    const loop = () => session.requestAnimationFrame(loop);
    loop();
    let t = 1000;
    while (t < 70_000) sessions[0]!.frame((t += P));
    now = t;
    // The page is left with VR still on: the run is ended there and reported at once, with no timer to wait for.
    browser.leave();
    expect(browser.handed).toHaveLength(1);
    const visit = JSON.parse(browser.handed[0]!) as MeterVisit;
    expect(visit).toMatchObject({ format: METER_VISIT_FORMAT, label: "Grove", kit: "0.160.1", browser: "BitBrowser", page: "https://grove.bitblocks.network/" });
    expect(visit.startup.map((m) => m.name)).toEqual(["page start", "hangar", "vr start", "first frame"]);
    expect(visit.runs).toHaveLength(1);
    expect(visit.runs[0]).toMatchObject({ endReason: "left", endedEarly: true, asked: METER.visitSeconds });
    expect(visit.runs[0]!.parts.length).toBe(3);
    expect(told).toHaveLength(1);
    // Nothing felt, nothing on screen, no report line in the console: only that the meter is on.
    expect(sessions[0]!.buzzes).toBe(0);
    expect(lines.some((l) => l.startsWith("NSWP-METER"))).toBe(false);
    expect(lines.filter((l) => l.startsWith("NSWP meter on"))).toHaveLength(1);
    // Hidden again with no new run: nothing new to hand.
    browser.hide();
    expect(browser.handed).toHaveLength(1);
  });

  it("hands each run once: a VR run that ended goes with the next hiding, the earlier ones not again", async () => {
    vi.useFakeTimers();
    const { xr, sessions } = madeUpXr();
    vi.stubGlobal("navigator", { xr, userAgent: "x" });
    vi.spyOn(console, "info").mockImplementation(() => {});
    const browser = browserThatTakesIt();
    startMeter({ label: "Grove" });
    const vrFor = async (ms: number) => {
      const session = (await xr.requestSession("immersive-vr")) as unknown as EventTarget & { requestAnimationFrame: (cb: (t: number) => void) => number };
      const loop = () => session.requestAnimationFrame(loop);
      loop();
      let t = 0;
      while (t < ms) sessions.at(-1)!.frame((t += P));
      session.dispatchEvent(new Event("end"));
      vi.advanceTimersByTime(METER.settleMs);
    };
    await vrFor(8000);
    browser.hide();
    browser.show();
    await vrFor(9000);
    browser.hide();
    browser.leave();
    expect(browser.handed.map((l) => (JSON.parse(l) as MeterVisit).runs.map((r) => r.endReason))).toEqual([["vr-ended"], ["vr-ended"]]);
    const [a, b] = browser.handed.map((l) => (JSON.parse(l) as MeterVisit).runs[0]!.run);
    expect(a).not.toBe(b);
  });

  it("is off where the browser doesn't take it, and the address's own run, felt and offered, is handed over as well", async () => {
    vi.spyOn(console, "info").mockImplementation(() => {});
    browserThatTakesIt(false);
    expect(startMeter({ label: "Grove" })).toBeNull();
    meterPhase("hangar");
    resetMeterForTests();
    vi.unstubAllGlobals();
    vi.useFakeTimers();
    const { xr, sessions } = madeUpXr();
    vi.stubGlobal("navigator", { xr, userAgent: "x" });
    const browser = browserThatTakesIt();
    const handle = startMeter({ search: "?meter=10", label: "Grove" })!;
    expect(handle.seconds).toBe(10);
    const session = (await xr.requestSession("immersive-vr")) as unknown as EventTarget & { requestAnimationFrame: (cb: (t: number) => void) => number };
    const loop = () => session.requestAnimationFrame(loop);
    loop();
    let t = 0;
    while (t < 20_000) sessions[0]!.frame((t += P));
    vi.advanceTimersByTime(METER.settleMs);
    expect(sessions[0]!.buzzes).toBeGreaterThan(0);
    browser.leave();
    expect((JSON.parse(browser.handed[0]!) as MeterVisit).runs.map((r) => [r.endReason, r.asked])).toEqual([["time", 10]]);
  });

  it("keeps a visit's line to its size: the oldest runs' parts go first, then the oldest runs, the newest kept whole", () => {
    const part = { frames: 2160, medianMs: 13.9, p95Ms: 15.2, p99Ms: 22.1, worstMs: 48.3, missed: 12, missedPct: 0.6, scriptMedianMs: 4.1, scriptP95Ms: 7.7, longTasks: 1, longTaskMs: 80, gpuMedianMs: null, gpuP95Ms: null, calls: 212, triangles: 180_000 };
    const run = (n: number, parts: number) => ({ run: String(n), endReason: "left", parts: Array.from({ length: parts }, (_, i) => ({ part: i + 1, ...part })), whole: part, phases: [], startup: [] }) as unknown as MeterReport;
    const visit = (runs: MeterReport[]): MeterVisit => ({ format: METER_VISIT_FORMAT, label: "Grove", browser: "BitBrowser", page: "https://grove.bitblocks.network/", atS: 3600, startup: [], runs });
    const small = visit([run(1, 4)]);
    expect(meterVisitLine(small)).toBe(JSON.stringify(small));
    // Five half-hour runs (15 KB each here): too much for one line.
    const big = visit([run(1, 60), run(2, 60), run(3, 60), run(4, 60), run(5, 60)]);
    const line = meterVisitLine(big)!;
    expect(new TextEncoder().encode(line).length).toBeLessThanOrEqual(METER.visitBytes);
    const kept = JSON.parse(line) as MeterVisit;
    expect(kept.runs.map((r) => [r.run, r.parts.length])).toEqual([["1", 0], ["2", 0], ["3", 60], ["4", 60], ["5", 60]]);
    expect(kept.partsLeftOut).toBe(2);
    expect(big.runs[0]!.parts).toHaveLength(60);
    // Past even that, the oldest runs go.
    const many = visit(Array.from({ length: 400 }, (_, i) => run(i, 1)));
    const fewer = JSON.parse(meterVisitLine(many)!) as MeterVisit;
    expect(fewer.runsLeftOut).toBeGreaterThan(0);
    expect(fewer.runs.at(-1)!.run).toBe("399");
    expect(fewer.runs.length + fewer.runsLeftOut!).toBe(400);
  });

  it("does nothing unless the address asks: no counts read, nothing handed on, no session wrapped", async () => {
    const { xr, sessions } = madeUpXr();
    vi.stubGlobal("navigator", { xr, userAgent: "test" });
    const before = xr.requestSession;
    const stats = vi.fn(() => ({ calls: 1, triangles: 2 }));
    const onLive = vi.fn();
    expect(startMeter({ search: "?perf=1", stats, onLive })).toBeNull();
    expect(xr.requestSession).toBe(before);
    const session = (await xr.requestSession("immersive-vr")) as unknown as { requestAnimationFrame: (cb: (t: number) => void) => number };
    const loop = () => session.requestAnimationFrame(loop);
    loop();
    for (let t = 0; t < 7000; ) sessions[0]!.frame((t += P));
    expect(stats).not.toHaveBeenCalled();
    expect(onLive).not.toHaveBeenCalled();
  });

  it("hands each frame's counts on with ?meter=live, each eye's against the budget, and reports their median and most", async () => {
    vi.useFakeTimers();
    const { xr, sessions } = madeUpXr();
    vi.stubGlobal("navigator", { xr, userAgent: "x" });
    vi.spyOn(console, "info").mockImplementation(() => {});
    const reports: MeterReport[] = [];
    const seen: MeterSeen[] = [];
    let n = 0;
    const handle = startMeter({
      search: "?meter=live",
      stats: () => (n++ % 10 === 0 ? { calls: 196, triangles: 24_500, programs: 23, textures: 41, views: 2 } : { calls: 80, triangles: 9000, programs: 23, textures: 41, views: 2 }),
      onLive: (s) => seen.push(s),
      onReport: (r) => reports.push(r),
    })!;
    expect(handle.live).toBe(true);
    expect(handle.seconds).toBe(120);
    const session = (await xr.requestSession("immersive-vr")) as unknown as EventTarget & { requestAnimationFrame: (cb: (t: number) => void) => number };
    const loop = () => session.requestAnimationFrame(loop);
    loop();
    let t = 0;
    while (t < 7000) sessions[0]!.frame((t += P));
    // Every frame from VR's first, warm-up included.
    expect(seen.length).toBe(n);
    expect(seen[0]).toMatchObject({ calls: 196, views: 2, programs: 23, textures: 41, frameMs: null, eye: { draws: 98, tris: 12_250, over: { draws: true, tris: false } }, budget: DRAW_BUDGET });
    expect(seen[1]).toMatchObject({ calls: 80, eye: { draws: 40, over: { draws: false } } });
    expect(seen[1]!.frameMs).toBeCloseTo(P, 5);
    session.dispatchEvent(new Event("end"));
    vi.advanceTimersByTime(METER.settleMs);
    const r = reports[0]!;
    expect(r.views).toBe(2);
    expect(r.whole).toMatchObject({ drawsP50: 80, drawsMax: 196, trisP50: 9000, trisMax: 24_500 });
    expect(r.parts[0]).toMatchObject({ drawsP50: 80, drawsMax: 196 });
  });

  it("hands nothing on for plain ?meter: a measured run has no card in it", async () => {
    vi.useFakeTimers();
    const { xr, sessions } = madeUpXr();
    vi.stubGlobal("navigator", { xr, userAgent: "x" });
    vi.spyOn(console, "info").mockImplementation(() => {});
    const onLive = vi.fn();
    const reports: MeterReport[] = [];
    const handle = startMeter({ search: "?meter=10", stats: () => ({ calls: 30, triangles: 900 }), onLive, onReport: (r) => reports.push(r) })!;
    expect(handle.live).toBe(false);
    const session = (await xr.requestSession("immersive-vr")) as unknown as EventTarget & { requestAnimationFrame: (cb: (t: number) => void) => number };
    const loop = () => session.requestAnimationFrame(loop);
    loop();
    let t = 0;
    while (t < 7000) sessions[0]!.frame((t += P));
    session.dispatchEvent(new Event("end"));
    vi.advanceTimersByTime(METER.settleMs);
    expect(onLive).not.toHaveBeenCalled();
    // No views said: none in the report.
    expect(reports[0]!.views).toBeUndefined();
    expect(reports[0]!.whole).toMatchObject({ drawsP50: 30, drawsMax: 30, trisMax: 900 });
  });

  it("measures a run through a session, buzzes at each part, and reports when VR ends", async () => {
    vi.useFakeTimers();
    const { xr, sessions } = madeUpXr();
    vi.stubGlobal("navigator", { xr, userAgent: "Mozilla/5.0 OculusBrowser/38.0 Chrome/130", hardwareConcurrency: 6 });
    const reports: MeterReport[] = [];
    const lines: string[] = [];
    vi.spyOn(console, "info").mockImplementation((...a: unknown[]) => void lines.push(a.map(String).join(" ")));
    const handle = startMeter({ search: "?meter=60", label: "test-world", stats: () => ({ calls: 31, triangles: 73000 }), onReport: (r) => reports.push(r) });
    expect(handle?.seconds).toBe(60);
    const session = (await xr.requestSession("immersive-vr")) as unknown as EventTarget & { requestAnimationFrame: (cb: (t: number) => void) => number };
    const made = sessions[0]!;
    // A world's loop, as three's: asks for the next frame from inside each one.
    const loop = () => session.requestAnimationFrame(loop);
    loop();
    let t = 0;
    while (t < 40_000) made.frame((t += P));
    expect(made.buzzes).toBe(2); // part 1 at 5 s, part 2 at 35 s
    session.dispatchEvent(new Event("end"));
    vi.advanceTimersByTime(METER.settleMs);
    expect(reports).toHaveLength(1);
    const r = reports[0]!;
    expect(r.run).toMatch(/^[0-9a-f]{16}$/);
    expect(r).toMatchObject({ format: "nswp-meter/1", cadence: "page", phases: [], label: "test-world", browser: "Quest Browser", hz: 72, hzSource: "session", asked: 60, endedEarly: true, endReason: "vr-ended", gpu: "not given" });
    expect(r.device).toEqual({ cores: 6, eyeWidth: 1728, eyeHeight: 1824, foveation: 1, frameRates: [72, 90] });
    expect(r.parts).toHaveLength(2);
    expect(r.whole).toMatchObject({ missed: 0, calls: 31, triangles: 73000 });
    expect(r.seconds).toBeCloseTo(35, 0);
    const line = lines.find((l) => l.startsWith("NSWP-METER "));
    expect(JSON.parse(line!.slice("NSWP-METER ".length))).toEqual(r);
    expect(decodeURIComponent(meterLink("192.168.68.82:8898", r).split("#")[1]!)).toBe(line);
  });

  it("keeps a start-up track: the world's phases by name and the kit's own marks, its frames in each phase, nothing without ?meter", async () => {
    vi.useFakeTimers();
    let now = 0;
    vi.stubGlobal("performance", { now: () => now, mark: () => undefined });
    const { xr, sessions } = madeUpXr();
    vi.stubGlobal("navigator", { xr, userAgent: "x" });
    vi.spyOn(console, "info").mockImplementation(() => {});
    const reports: MeterReport[] = [];
    const handle = startMeter({ search: "?meter=10", version: "combatrig 2.4.1", onReport: (r) => reports.push(r) })!;
    now = 100;
    meterPhase("hangar");
    now = 900;
    handle.phase("briefing");
    now = 2000;
    const session = (await xr.requestSession("immersive-vr")) as unknown as EventTarget & { requestAnimationFrame: (cb: (t: number) => void) => number };
    const loop = () => session.requestAnimationFrame(loop);
    loop();
    let t = 2000;
    while (t < 4000) sessions[0]!.frame((t += P));
    now = t;
    meterPhase("cockpit");
    session.dispatchEvent(new Event("selectstart"));
    session.dispatchEvent(new Event("selectstart"));
    while (t < 6000) sessions[0]!.frame((t += P));
    session.dispatchEvent(new Event("end"));
    vi.advanceTimersByTime(METER.settleMs);
    const r = reports[0]!;
    expect(r.version).toBe("combatrig 2.4.1");
    expect(r.startup.map((m) => `${m.by}:${m.name}`)).toEqual(["kit:page start", "world:hangar", "world:briefing", "kit:vr start", "kit:first frame", "world:cockpit", "kit:first input"]);
    expect(r.startup[0]).toMatchObject({ atMs: 0, longTasks: 0 });
    expect(r.startup[1]).toMatchObject({ atMs: 100, longTasks: 0 });
    expect(r.phases.map((p) => p.name)).toEqual(["briefing", "cockpit"]);
    expect(r.phases[0]!.frames + r.phases[1]!.frames).toBeGreaterThan(100);
    // A second run is another id.
    resetMeterForTests();
    expect(r.run).not.toBe("");
  });

  it("counts a long task from before any mark under the page's start, and each later one under the mark before it", async () => {
    vi.useFakeTimers();
    let now = 0;
    vi.stubGlobal("performance", { now: () => now, mark: () => undefined });
    // A browser's long-task watcher, buffered: what ran before it was made is given as soon as it is.
    const tasks = [
      { startTime: 20, duration: 2400 },
      { startTime: 2600, duration: 120 },
      { startTime: 3100, duration: 80 },
    ];
    class Watcher {
      static supportedEntryTypes = ["longtask"];
      constructor(private tell: (l: { getEntries: () => typeof tasks }) => void) {}
      observe(o: { type: string; buffered?: boolean }) {
        if (o.type === "longtask" && o.buffered) this.tell({ getEntries: () => tasks });
      }
      disconnect() {}
    }
    vi.stubGlobal("PerformanceObserver", Watcher);
    const { xr, sessions } = madeUpXr();
    vi.stubGlobal("navigator", { xr, userAgent: "x" });
    vi.spyOn(console, "info").mockImplementation(() => {});
    const reports: MeterReport[] = [];
    // The game's first mark comes after its module body ran (2,420 ms of it); its split pieces after that.
    now = 2500;
    const handle = startMeter({ search: "?meter=10", onReport: (r) => reports.push(r) })!;
    meterPhase("boot: data");
    now = 3000;
    meterPhase("boot: scene");
    now = 3500;
    const session = (await xr.requestSession("immersive-vr")) as unknown as EventTarget & { requestAnimationFrame: (cb: (t: number) => void) => number };
    const loop = () => session.requestAnimationFrame(loop);
    loop();
    let t = 3500;
    while (t < 4000) sessions[0]!.frame((t += P));
    handle.stop();
    vi.advanceTimersByTime(METER.settleMs);
    const rows = Object.fromEntries(reports[0]!.startup.map((m) => [m.name, [m.atMs, m.longTasks, m.longTaskMs]]));
    expect(rows["page start"]).toEqual([0, 1, 2400]);
    expect(rows["boot: data"]).toEqual([2500, 1, 120]);
    expect(rows["boot: scene"]).toEqual([3000, 1, 80]);
  });

  it("keeps nothing for a phase when the address doesn't ask", () => {
    vi.stubGlobal("location", { search: "", origin: "https://x", pathname: "/" });
    const mark = vi.fn();
    vi.stubGlobal("performance", { now: () => 1, mark });
    meterPhase("hangar");
    meterPhase("briefing");
    expect(mark).not.toHaveBeenCalled();
  });

  it("finishes at the run's length with two buzzes, and reports once", async () => {
    vi.useFakeTimers();
    const { xr, sessions } = madeUpXr();
    vi.stubGlobal("navigator", { xr, userAgent: "x" });
    vi.spyOn(console, "info").mockImplementation(() => {});
    const reports: MeterReport[] = [];
    startMeter({ search: "?meter=10", onReport: (r) => reports.push(r) });
    const session = (await xr.requestSession("immersive-vr")) as unknown as EventTarget & { requestAnimationFrame: (cb: (t: number) => void) => number };
    const loop = () => session.requestAnimationFrame(loop);
    loop();
    let t = 0;
    while (t < 20_000) sessions[0]!.frame((t += P));
    expect(sessions[0]!.buzzes).toBe(2); // the start, and the first of the end's two
    vi.advanceTimersByTime(200);
    expect(sessions[0]!.buzzes).toBe(3);
    session.dispatchEvent(new Event("end"));
    vi.advanceTimersByTime(METER.settleMs * 2);
    expect(reports).toHaveLength(1);
    expect(reports[0]).toMatchObject({ endedEarly: false, endReason: "time" });
    expect(reports[0]!.seconds).toBeCloseTo(10, 0);
  });
});
