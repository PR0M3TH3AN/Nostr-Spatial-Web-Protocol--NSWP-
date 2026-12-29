import type { UiAction } from "nswp-sdk/ui";
import type { WorldKit } from "../../shared/world.js";
import type { Climate } from "./environment.js";
import type { Forge } from "./forge.js";

// Use the existing 420-particle batch. A zero-strength climate deliberately
// overrides even a live weather signal, leaving the world's distance haze.
const presets = [
  { key: "rain", label: "Downpour", kind: "Rain", amount: 100, fog: 34 },
  { key: "snow", label: "Whiteout", kind: "Snow", amount: 100, fog: 68 },
  { key: "dust", label: "Dust storm", kind: "Dust", amount: 100, fog: 52 },
  { key: "mist", label: "Dense fog", kind: "Fog", amount: 85, fog: 90 },
  { key: "clear", label: "Clear", kind: "Fog", amount: 0, fog: 0 },
] as const;
type Preset = typeof presets[number];

export function weatherStop(kit: WorldKit, f: Forge, section: string): UiAction[] {
  const sky = f.blockout.atmosphere, c = kit.controls;
  const id = "fg-access-weather";
  const off = () => !sky.weatherPreview;
  const available = () => {
    const day = f.blockout.state?.atmosphere;
    return !!day && !day.space && !f.sceneFrame && !f.benchmarkFrame && !f.testWaits;
  };
  const selected = (p: Preset) => sky.weatherPreview?.kind === p.kind && sky.weatherPreview.amount === p.amount;
  function show(p: Preset, fog = true) {
    if (!available() || !f.ready || !f.group.visible || f.busyDrawing || f.transitioning || document.hidden) {
      c.say("Wait for the map or the current task to finish.");
      return;
    }
    if (f.blockout.water.submerged) {
      c.say("Come above water to compare weather.");
      return;
    }
    const w: Climate = { kind: p.kind, amount: p.amount, fog: fog ? p.fog : 0, sound: 0, channel: 0 };
    const starting = off();
    sky.previewWeather(w);
    const menu = section === "travel" ? "Travel" : section === "my-worlds" ? "Worlds" : "World Settings";
    const hint = p.kind === "Fog" ? "" : !c.theme.motion ? " · Motion off" : f.view.active ? " · Walk to see particles" : "";
    const density = w.fog ? " · Fog " + w.fog + "%" : p.amount ? " · Added fog off" : "";
    c.say(p.label + (starting ? " · " + menu + " for presets and exit" : density) + hint);
  }
  function end() {
    if (off()) return;
    sky.previewWeather();
    c.add();
  }
  // Closing the menu lets the visitor look around. Leaving the session,
  // hiding the page or explicitly ending the stop gives the weather back.
  kit.editorXR?.()?.addEventListener?.("sessionend", end);
  document.addEventListener("visibilitychange", () => { if (document.hidden) end(); });
  globalThis.addEventListener?.("pagehide", end);

  return [
    { id, section, label: "Compare weather & fog", detail: "Preview a downpour here. Nothing is saved.",
      hidden: () => !off() || !available(), act: () => show(presets[0]) },
    { id: id + "-end", section, label: "End weather preview", hidden: off, careful: false,
      act() { end(); c.say("World weather restored."); } },
    ...presets.map((p): UiAction => ({
      id: id + "-" + p.key, section, label: p.label, hidden: off, careful: false,
      on: () => selected(p), act() { if (!off()) show(p); },
    })),
    { id: id + "-fog", section, hidden: () => !sky.weatherPreview?.amount, careful: false,
      label: () => "Added fog · " + (sky.weatherPreview?.fog ? sky.weatherPreview.fog + "%" : "Off"),
      on: () => !!sky.weatherPreview?.fog,
      act() {
        const p = presets.find(selected);
        if (p) show(p, !sky.weatherPreview?.fog);
      } },
  ];
}
