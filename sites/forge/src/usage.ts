import type { WorldKit } from "../../shared/world.js";
import "./usage-client.js";

type Counter = { enabled(): boolean; setEnabled(on: boolean): void };
type Surface = "stress" | "world";
type Client = { install(options: { app: "forge"; surface: Surface; eligible(): boolean }): Counter; switchWords(): string };

// Invoked only after a catalog door has passed readLevel, or Bellwater
// stress has loaded. Never accept a caller-selected seed or a draft.
export function countPublicVisit(kit: WorldKit, verifiedSlug: string | undefined, stress: boolean): void {
  try {
    if (window !== window.top || (!verifiedSlug && !stress)) return;
    const address = "https://forge.bitblocks.network/" + (stress ? "?example=stress" : verifiedSlug);
    const allowed = () => location.href === address && localStorage.getItem("nswp:unseen") !== "1";
    const client = (window as Window & { BitPulseUsage?: Client }).BitPulseUsage;
    if (!client || !allowed()) return;
    const xr = kit.editorXR?.();
    let tell = localStorage.getItem("bitpulse.usage.v1") === null;
    let usage: Counter | undefined;
    const counter = usage = client.install({
      app: "forge", surface: stress ? "stress" : "world",
      eligible: () => {
        if (!allowed() || xr?.isPresenting || kit.editorCovered?.() || kit.crossingActive?.() ||
          document.pointerLockElement || document.querySelector("dialog[open]")) return false;
        // Asked before the script looks at the switch: a browser where nothing is counted isn't told that something is.
        if (tell && usage?.enabled()) {
          tell = false;
          kit.controls.say("Public visits are counted", "Turn off usage totals for bitblocks.network in View. No names or page addresses are shared.");
        }
        return true;
      },
    });
    kit.controls.add({
      id: "forge-usage-totals",
      section: "view",
      label: "Usage totals across bitblocks.network",
      on: counter.enabled,
      act() {
        const on = !counter.enabled();
        counter.setEnabled(on);
        kit.controls.add();
        // A browser that asks sites not to count is only overruled by a press the browser itself has seen: not by one in VR.
        kit.controls.say(counter.enabled() !== on ? "Turn this on outside VR" : on ? "Sharing public visit counts" : "Public visit counts off");
      },
    }, {
      id: "forge-usage-wish",
      section: "view",
      kind: "line",
      label: () => client.switchWords(),
      hidden: () => !client.switchWords(),
      act() {},
    });
  } catch {
    // Storage, blockers and counter failures never stop a world opening.
  }
}
