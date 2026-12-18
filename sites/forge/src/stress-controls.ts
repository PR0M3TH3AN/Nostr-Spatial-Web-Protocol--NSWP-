import { runningBuild } from "nswp-sdk/three";
import type { WorldKit } from "../../shared/world.js";
import { eligible, StressShare, submit } from "./stress-share.js";
import type { StressPulse } from "./stress-pulse.js";
import { sceneArea } from "./stress-run.js";

import type { AdaptiveReading } from "./stress-diagnostics.js";

function exportReport(pulse: StressPulse) {
  const link = document.createElement("a");
  const url = URL.createObjectURL(new Blob([JSON.stringify({ ...pulse.report(), build: runningBuild() }, null, 2)], { type: "application/json" }));
  link.href = url;
  link.download = "forge-bitpulse-" + pulse.diagnostics?.sideM + "m.json";
  try {
    link.click();
  } finally {
    setTimeout(() => URL.revokeObjectURL(url), 30000);
  }
}

export function installSharing(
  kit: WorldKit,
  monitor: NonNullable<WorldKit["monitor"]>,
  pulse: StressPulse,
  adaptive?: () => AdaptiveReading,
) {
  const diagnostics = pulse.diagnostics;
  const { controls } = kit;
  const xr = kit.editorXR?.();
  const allowed = () => {
    if (diagnostics?.sideM === 640) return false;
    const session = xr?.getSession();
    return eligible({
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
    });
  };
  const share = new StressShare(allowed, submit, (message) => {
    controls.add();
    controls.say(message);
  });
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
  if (diagnostics) {
    const blocked = monitor.options.blocked;
    let panelId: number | undefined;
    monitor.options.blocked = () => {
      const paused = blocked?.() ?? false;
      const session = xr?.getSession();
      if (panelId !== monitor.panel?.id) {
        panelId = monitor.panel?.id;
        diagnostics.pause();
      }
      if (paused || !session || session.visibilityState === "hidden" || session.visibilityState === "visible-blurred")
        diagnostics.pause();
      else pulse.frame(performance.now(), session.frameRate);
      return paused;
    };
  }
  const previous = monitor.options.sample;
  monitor.options.sample = (ms, fps, hz) => {
    previous?.(ms, fps, hz);
    pulse.sample(ms, fps, hz, monitor.reading);
    if (diagnostics && adaptive) diagnostics.sample(adaptive());
    if (share.state !== "recording" || !monitor.reading) return;
    share.sample(ms, fps, hz, monitor.reading, sceneArea(kit.head.x, kit.head.z));
  };

  const reviewHidden = () => share.state !== "review" || !allowed();
  const section = "view";
  const disclosure = [
    "Automatically send one private Bellwater report to the BitPulse operator. No public results.",
    "30 active VR seconds. Median FPS, worst frame time, refresh rate, peak triangles and draw calls, terrain and plant LOD percentages.",
    "Includes FPS and worst frame time by area, optional device and a random reference. No identity, coordinates or route.",
    "Cloudflare can see your IP. Encrypted storage up to 7 days plus up to 30 days in provider backups.",
    "Close this menu to measure. Return to View to stop and discard before the run finishes.",
  ];
  controls.add(
    {
      id: "forge-pulse-share",
      section,
      label: "Share one run…",
      icon: "vr",
      hidden: () => !allowed() || share.state === "review" || share.state === "recording" || share.state === "sending",
      act() {
        share.review();
        controls.add();
      },
    },
    ...disclosure.map((label, i) => ({
      id: "forge-pulse-info-" + i,
      section,
      kind: "line" as const,
      label,
      hidden: reviewHidden,
      act() {},
    })),
    {
      id: "forge-pulse-model",
      section,
      label: "Include Quest 3S",
      hidden: reviewHidden,
      on: () => share.quest3s,
      act() {
        share.quest3s = !share.quest3s;
        controls.add();
      },
    },
    {
      id: "forge-pulse-cancel",
      section,
      label: "Keep local",
      hidden: reviewHidden,
      act() {
        share.cancel();
        controls.add();
      },
    },
    {
      id: "forge-pulse-start",
      section,
      label: "Start & send · 30 s",
      hidden: reviewHidden,
      act() {
        if (!monitor.active) monitor.toggle();
        if (!monitor.active) return;
        share.start();
        controls.add();
        controls.say("Close the menu and explore. Return to View to stop and discard.");
      },
    },
    {
      id: "forge-pulse-stop",
      section,
      label: () => "Stop & discard · " + share.seconds + " s",
      hidden: () => share.state !== "recording",
      act() {
        share.cancel();
        controls.add();
        controls.say("Discarded. Nothing sent.");
      },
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
  if (diagnostics && adaptive) {
    let open = false;
    const hidden = () => share.state === "review" || share.state === "recording" || share.state === "sending";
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
          ? "Tiles " + r.resident + "/" + r.total + (r.branches ? " · Index reads " + r.branchReads : "") +
            " · " + r.reads + " reads · " + r.failures + " failed"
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
          exportReport(pulse);
        },
      },
    );
  }
  return share;
}
