import type { WorldKit } from "../../shared/world.js";
import "./usage-client.js";

type Counter = { enabled(): boolean; setEnabled(on: boolean): void };
type Surface = "stress" | "world";
type Client = { install(options: { app: "forge"; surface: Surface; eligible(): boolean }): Counter };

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
    const usage = client.install({
      app: "forge", surface: stress ? "stress" : "world",
      eligible: () => {
        if (!allowed() || xr?.isPresenting || kit.editorCovered?.() || kit.crossingActive?.() ||
          document.pointerLockElement || document.querySelector("dialog[open]")) return false;
        if (tell) {
          tell = false;
          kit.controls.say("Public visits are counted", "Turn off usage totals for Portal and Forge in View. No names or page addresses are shared.");
        }
        return true;
      },
    });
    kit.controls.add({
      id: "forge-usage-totals",
      section: "view",
      label: "Portal and Forge usage totals",
      on: usage.enabled,
      act() {
        usage.setEnabled(!usage.enabled());
        kit.controls.add();
        kit.controls.say(usage.enabled() ? "Sharing public visit counts" : "Public visit counts off");
      },
    });
  } catch {
    // Storage, blockers and counter failures never stop a world opening.
  }
}
