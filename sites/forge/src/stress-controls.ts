import { installBenchmark } from "./benchmark.js";
import { runningBuild } from "nswp-sdk/three";
import type { WorldKit } from "../../shared/world.js";
import type { Forge } from "./forge.js";
import { arrivesUnseen } from "nswp-sdk/menu";
import { eligible, StressShare, maps, type MapKey } from "./stress-share.js";
import type { StressPulse } from "./stress-pulse.js";
import { sceneArea } from "./stress-run.js";
import { saveJSON } from "./test-readout.js";
import { switchedNow } from "./test-settings.js";

import type { AdaptiveReading } from "./stress-diagnostics.js";

export function installSharing(
  kit: WorldKit,
  monitor: NonNullable<WorldKit["monitor"]>,
  pulse: StressPulse | undefined,
  adaptive?: () => AdaptiveReading,
  forge?: Forge,
) {
  const diagnostics = pulse?.diagnostics;
  const { controls } = kit;
  const xr = kit.editorXR?.();
  let unseen = true;
  try {
    unseen = localStorage.getItem("nswp:unseen") === "1";
  } catch {
    /* Storage unavailable. Keep this session local. */
  }
  window.addEventListener("storage", (e) => {
    if (e.key === "nswp:unseen") {
      unseen = e.newValue === "1";
      if (unseen) share.suspend();
    }
  });
  let benchmark: ReturnType<typeof installBenchmark> | undefined;
  const eligibleSample = () => {
    const sample = forge?.performanceSample;
    if (
      !forge ||
      !sample ||
      !forge.ready ||
      forge.busyDrawing ||
      forge.hydrating ||
      forge.team?.active ||
      forge.bench?.active ||
      forge.stream?.editing ||
      unseen ||
      arrivesUnseen()
    )
      return;
    const session = xr?.getSession();
    return eligible(
      {
        href: location.href,
        topLevel: window.top === window,
        visible: !document.hidden,
        xr:
          !!session &&
          !!xr?.isPresenting &&
          session.visibilityState !== "hidden" &&
          session.visibilityState !== "visible-blurred",
        globalPrivacyControl: (navigator as Navigator & { globalPrivacyControl?: boolean }).globalPrivacyControl,
        doNotTrack: navigator.doNotTrack,
      },
      sample.test,
      forge.published,
    )
      ? sample
      : undefined;
  };
  const allowed = () => benchmark?.running() ? undefined : eligibleSample();
  const share = new StressShare(
    allowed,
    (message) => {
      controls.add();
      controls.say(message);
    },
    (probe) => {
      if (forge) forge.frameProbe = probe;
    },
  );
  const suspend = () => {
    diagnostics?.pause();
    share.suspend();
  };
  const watchSession = () => {
    const session = xr?.getSession();
    if (!session) return;
    const changed = () => {
      if (!allowed()) suspend();
    };
    session.addEventListener("visibilitychange", changed);
    session.addEventListener(
      "end",
      () => {
        session.removeEventListener("visibilitychange", changed);
        suspend();
      },
      { once: true },
    );
  };
  watchSession();
  xr?.addEventListener("sessionstart", watchSession);
  window.addEventListener("pagehide", suspend);
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) suspend();
  });
  // Use the kit's stereo render callback. No second animation loop or per-eye sampling.
  {
    const blocked = monitor.options.blocked;
    let panelId: number | undefined;
    monitor.options.blocked = () => {
      const paused = blocked?.() ?? false;
      const session = xr?.getSession();
      if (panelId !== monitor.panel?.id) {
        panelId = monitor.panel?.id;
        diagnostics?.pause();
      }
      if (paused || !session || session.visibilityState === "hidden" || session.visibilityState === "visible-blurred")
        diagnostics?.pause();
      else if (diagnostics) pulse?.frame(performance.now(), session.frameRate);
      if (share.probe) {
        share.probe.blocked = paused;
        if (paused) share.probe.pause();
      }
      return paused;
    };
  }
  const previous = monitor.options.sample;
  monitor.options.sample = (ms, fps, hz) => {
    previous?.(ms, fps, hz);
    pulse?.sample(ms, fps, hz, monitor.reading);
    if (diagnostics && adaptive) diagnostics.sample(adaptive());
    if (share.state !== "recording" || !monitor.reading) return;
    const rig = kit.gamePosition?.();
    share.sample(
      ms,
      fps,
      hz,
      monitor.reading,
      rig && forge?.performanceSample?.test === "bellwater" ? sceneArea(rig.x, rig.z) : "other",
    );
  };

  // View has nothing of this but on a stress map's own page (the owner, decision 487).
  const section = pulse ? "view" : "travel";
  const report = "forge-report";
  const open = () => {
    if (!share.busy) share.review();
    if (!share.busy) return;
    controls.add();
    controls.signal("show:" + report);
  };
  const reviewHidden = () => share.state !== "review" || !allowed();
  const readyHidden = () => share.state !== "ready" || !allowed();
  const map = () => maps[forge?.performanceSample?.test as MapKey];
  const label = () =>
    share.state === "recording"
      ? "Recording · " + share.seconds + " / 30 s"
      : share.state === "ready"
        ? "Review & send"
        : share.state === "sending"
          ? "Sending…"
          : "Share performance";
  const disclosure = [
    () => "Forge · " + map() + " · Private report to BitPulse. BitPulse's operator and the operator's own AI assistants can read it.",
    () => "30 active VR seconds. FPS, slowest frame, Hz, triangles, draws, LOD and area totals where available.",
    () =>
      "One virtual position, mode, preview and scale at the slowest frame. Peak app CPU time, sampled GPU time and JS heap when available.",
    () => "Cloudflare sees your IP. Encrypted for 167 hours plus up to 30 days in backups. No identity or route.",
    () => "Review before sending. Open Report to stop or discard.",
  ];
  controls.addSection?.({ id: report, label: "Report", icon: "vr" });
  const entry = (id: string, section: string) => ({
    id,
    section,
    label,
    icon: "vr" as const,
    hidden: () => share.state === "sending" || !allowed(),
    act: open,
  });
  const value = (n: number | null, unit: string) => (n === null ? "unavailable" : n + " " + unit);
  // Reuse formatted strings while the wrist UI lays out the same result.
  const formatted = new WeakMap<object, string[]>();
  /** The walk measures the Forge as they have it, so its review says what isn't as everyone sees it. Read here only, never sent. */
  let switched: string[] = [];
  const own = () => (forge ? switchedNow(kit, forge) : []);
  const lines = () => {
    const b = share.body;
    if (!b) return [];
    const cached = formatted.get(b);
    if (cached) return cached;
    const { metrics: m, hardware: h, location: l, view: v } = b;
    const reviewRows = [
      "Forge · " + map() + " · 30 s · " + (b.device === "quest_3s" ? "Quest 3S" : "Device unspecified"),
      v.mode +
        " · " +
        { game: "Game lighting", neutral: "Neutral lighting", wire: "LOD wireframe" }[v.preview] +
        " · " +
        v.scalePpm / 1000000 +
        "×",
      "Slowest frame · " +
        (v.mode === "editor" && v.scalePpm !== 1000000 ? "Map focus" : "Avatar") +
        " XYZ (m) " +
        [l.x, l.y, l.z].join(", "),
      value(m.fps, "FPS") + " · Peak " + value(m.peakMs, "ms") + " · Refresh " + value(m.hz, "Hz"),
      "Peak " + value(m.triangles, "triangles") + " · " + value(m.calls, "draws"),
      "Terrain saved " + value(m.terrainPct, "%") + " · Plants reduced " + value(m.plantsPct, "%"),
      "Peak app CPU " + value(h.cpuMs, "ms") + " · Sampled GPU " + value(h.gpuMs, "ms"),
      "Peak JS heap " + value(h.heapMiB, "MiB") + " · Ref " + b.nonce.slice(0, 10),
      ...Object.entries(b.areas).map(
        ([name, a]) => name + " · " + value(a!.fps, "FPS") + " · Peak " + value(a!.peakMs, "ms"),
      ),
      switched.length ? "Not as most people have it, and only said here · " + switched.join(", ") : "Settings as most people have them",
    ];
    formatted.set(b, reviewRows);
    return reviewRows;
  };
  const leave = () => {
    share.cancel();
    controls.add();
    controls.signal("show:" + section);
  };
  controls.add(
    ...(pulse ? [entry("forge-pulse-share", section)] : []),
    entry("forge-pulse-quick", "travel"),
    ...(!forge?.published ? [entry("forge-pulse-settings", "world-settings")] : []),
    ...disclosure.map((label, i) => ({
      id: "forge-pulse-info-" + i,
      section: report,
      kind: "line" as const,
      label,
      hidden: reviewHidden,
      act() {},
    })),
    {
      id: "forge-pulse-model",
      section: report,
      label: "Include Quest 3S",
      hidden: reviewHidden,
      on: () => share.quest3s,
      act() {
        share.quest3s = !share.quest3s;
        controls.add();
      },
    },
    {
      id: "forge-pulse-start",
      section: report,
      label: "Record 30 seconds",
      hidden: reviewHidden,
      act() {
        if (!monitor.active) monitor.toggle();
        if (!monitor.active) return;
        switched = own();
        share.start();
        controls.add();
        kit.closeEditor?.();
        controls.say("Recording locally. Open Report to review or discard.");
      },
    },
    ...Array.from({ length: 15 }, (_, i) => ({
      id: "forge-pulse-result-" + i,
      section: report,
      kind: "line" as const,
      label: () => lines()[i] ?? "",
      hidden: () => readyHidden() || !lines()[i],
      act() {},
    })),
    {
      id: "forge-pulse-send",
      section: report,
      label: "Send to BitPulse",
      hidden: readyHidden,
      act() {
        void share.confirm();
        controls.add();
        controls.signal("show:" + section);
      },
    },
    {
      id: "forge-pulse-cancel",
      section: report,
      label: () => (share.state === "ready" ? "Discard report" : "Cancel"),
      hidden: () => reviewHidden() && readyHidden(),
      act: leave,
    },
    {
      id: "forge-pulse-stop",
      section: report,
      label: () => "Stop & discard · " + share.seconds + " s",
      hidden: () => share.state !== "recording",
      act: leave,
    },
    {
      id: "forge-pulse-status",
      section,
      kind: "line",
      hidden: () => !["sending", "sent", "failed", "quota"].includes(share.state),
      label: () =>
        share.state === "sent"
          ? "BitPulse received · " + share.receipt
          : share.state === "sending"
            ? "Sending to BitPulse…"
            : share.state === "quota"
              ? "BitPulse limit reached. Try later."
              : "Delivery unconfirmed. No automatic retry.",
      act() {},
    },
  );
  if (pulse && diagnostics && adaptive) {
    let open = false;
    const hidden = () => share.busy;
    const mib = (bytes: number) => (bytes / 1048576).toFixed(1) + " MiB";
    const lines = [
      () => {
        const r = diagnostics.report();
        return r.frames
          ? "Frame p95 " + r.p95Ms + " ms · " + r.slowFramePct + "% slow"
          : "Turn on Performance monitor in VR to time frames.";
      },
      () => {
        const r = diagnostics.report().current;
        return r?.total
          ? "Tiles " +
              r.resident +
              "/" +
              r.total +
              (r.branches ? " · Index reads " + r.branchReads : "") +
              " · " +
              r.reads +
              " reads · " +
              r.failures +
              " failed"
          : "Tiles · local scene";
      },
      () => {
        const r = diagnostics.report();
        return (
          "Terrain peak " +
          mib(r.peak.trackedBytes) +
          (r.pressure ? " · high" : "") +
          " · Mesh " +
          mib(r.current?.meshBytes ?? 0)
        );
      },
      () => {
        const r = diagnostics.report();
        return (
          "Build " +
          Math.round(r.peak.generationMs) +
          " ms · Install " +
          Math.round(r.peak.installMs) +
          " ms · Read " +
          Math.round(r.peak.readMs) +
          " ms"
        );
      },
    ];
    controls.add(
      {
        id: "forge-pulse-details",
        section,
        hidden,
        label: "Streaming · " + diagnostics.sideM + " m · local",
        on: () => open,
        act() {
          open = !open;
          if (open && !monitor.active) diagnostics.sample(adaptive());
          controls.add();
        },
      },
      ...lines.map((label, i) => ({
        id: "forge-pulse-detail-" + i,
        section,
        kind: "line" as const,
        label,
        hidden: () => !open || hidden(),
        act() {},
      })),
      {
        id: "forge-pulse-export",
        section,
        label: "Save local JSON",
        hidden: () => !open || hidden(),
        act() {
          if (!monitor.active) diagnostics.sample(adaptive());
          saveJSON({...pulse.report(),build:runningBuild()},"forge-bitpulse-" + diagnostics.sideM + "m.json");
        },
      },
    );
  }
  if(forge && diagnostics?.sideM===640 && forge.published)
    benchmark=installBenchmark(kit,forge,()=>share.busy,saveJSON);
  return share;
}
