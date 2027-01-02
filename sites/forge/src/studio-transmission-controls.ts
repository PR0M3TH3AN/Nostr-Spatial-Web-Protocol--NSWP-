import type { UiAction } from "nswp-sdk/ui";
import { sliderText, sliderStep } from "./slider-steps.js";
import type { StudioSlider } from "./studio-controls.js";
import type { Draft, Model } from "./studio-model.js";
import { getStudioTransmission, presetTransmission, setStudioTransmission } from "./studio-transmission.js";

const titles = { candle: "Wax", hand: "Skin", leaf: "Leaf" };
type Look = ReturnType<typeof presetTransmission>;

/** Preview the existing shared enamel. Keep controls out of the editor's
 * layer submenus and offer the same sliders on the wrist as on a desk. */
export function transmissionControls(row: (item: UiAction) => void, draft: Draft, hide: () => boolean, refresh: () => void) {
  let model: Model | undefined, current: Look | undefined;
  let expanded = false, tuning = false;
  // A draft replaces the entire model on each committed edit. The preview
  // follows that edit, while Undo can still find the earlier recipe's look.
  draft.onEdited = (before, after) => {
    const look = getStudioTransmission(before);
    if (look && !getStudioTransmission(after)) setStudioTransmission(after, look);
  };
  function read() {
    if (model !== draft.model) {
      model = draft.model;
      current = getStudioTransmission(model);
    }
    return current;
  }
  function change(value?: Look) {
    setStudioTransmission(draft.model, value);
    model = undefined;
    refresh();
  }
  const closed = () => hide() || !expanded;
  const label = () => { const v = read(); return v ? titles[v.profile] : "Off"; };
  row({
    id: "transmission", label: () => "Light through enamel · " + label() + " · Local preview",
    hidden: hide, on: () => expanded, act: () => { expanded = !expanded; tuning = false; },
  });
  row({
    id: "transmission-off", label: "Off · This device only", hidden: closed, on: () => !read(),
    act: () => { tuning = false; change(); },
  });
  for (const profile of ["candle", "hand", "leaf"] as const) {
    row({
      id: "transmission-" + profile, label: titles[profile], hidden: closed,
      on: () => read()?.profile === profile,
      act: () => change(presetTransmission(profile)),
    });
  }
  const inactive = () => closed() || !read();
  function slider(id: string, name: string, max: number, get: (look: Look) => number,
    set: (look: Look, n: number) => void, text: (n: number) => string, extra = false) {
    const fullId = "fg-studio-surface-transmission-" + id;
    sliderText.set(fullId, text);
    const millimetres = id === "thickness" || id === "distance";
    if (millimetres) sliderStep.set(fullId, 1);
    const value = () => { const v = read(); return v ? get(v) : 0; };
    const hidden = () => inactive() || (extra && !tuning);
    const track: StudioSlider = { value, max: () => max, text: () => text(value()) };
    if (millimetres) track.studio = { min: 1, unit: " mm", stepsPerUnit: 100 };
    row({
      id: "transmission-" + id, label: name, kind: "slider", hidden, slider: track,
      act: raw => {
        const look = read(), n = Number(raw);
        if (!look || hidden() || !raw?.trim() || !Number.isInteger(n) || n < 0 || n > max) return;
        const next = { ...look };
        set(next, n);
        change(next);
      },
    });
  }
  slider("strength", "Transmitted light", 100, v => v.strength, (v, n) => { v.strength = n; }, n => n + "%");
  // Leaf thickness needs hundredths of a millimetre. A zero-based slider
  // still has a positive minimum for the attenuation distance.
  const mm = (n: number) => ((n + 1) / 100).toFixed(2) + " mm";
  slider("thickness", "Layer thickness", 2999, v => Math.round(100 * v.thickness) - 1,
    (v, n) => { v.thickness = (n + 1) / 100; }, mm);
  row({ id: "transmission-tune", label: "Scatter and tint", hidden: inactive, on: () => tuning,
    act: () => { tuning = !tuning; } });
  slider("distance", "Scatter distance", 2999, v => Math.round(100 * v.distance) - 1,
    (v, n) => { v.distance = (n + 1) / 100; }, mm, true);
  slider("wrap", "Edge wrap", 100, v => v.wrap, (v, n) => { v.wrap = n; }, n => n + "%", true);
  for (const [i, name] of ["Red", "Green", "Blue"].entries()) {
    const shift = (2 - i) * 8;
    slider("tint-" + i, "Light " + name, 255, v => (v.tint >> shift) & 255,
      (v, n) => { v.tint = (v.tint & ~(255 << shift)) | (n << shift); }, String, true);
  }
}
