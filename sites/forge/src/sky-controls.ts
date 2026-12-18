import { noon, orbitLimits, type Day } from "./environment.js";
import type { Studio } from "./voxel/studio.js";

// Keep the saved daylight gains in the existing Studio fields. Reading a
// legacy balance never rewrites it. Moving Brightness sets both gains.
export const brightness = (s: Studio) => Math.min(300, Math.round(50 * (s.sun / 195 + s.fill / 115)));

export function setBrightness(s: Studio, percent: number) {
  s.sun = Math.round(195 * percent / 100);
  s.fill = Math.round(115 * percent / 100);
}

export const daySliders = [
  ["clouds", "Cloud cover"],
  ["scale", "Cloud size"],
  ["stretch", "Cloud stretch"],
  ["pattern", "Cloud pattern"],
  ["speed", "Drift"],
  ["haze", "Distance haze"],
] as const;

// The overview previews a shallow copy while dragging. Only release commits
// an undo step. A preview must never request a shadow bake or rebuild meshes.
export function previewSky(s: Studio, id: string, value: number): Studio | undefined {
  const atmosphere: Day = { ...noon, ...s.atmosphere, shadows: false };
  const copy = { ...s, atmosphere };
  if (id === "fg-day-time") atmosphere.minutes = value;
  else if (id === "fg-day-brightness") setBrightness(copy, value);
  else if (id === "fg-day-bearing") copy.azimuth = value;
  else if (id.startsWith("fg-day-orbit-")) {
    const key = (Object.keys(orbitLimits) as (keyof typeof orbitLimits)[]).find(k => id === "fg-day-orbit-" + k);
    if (!key) return;
    atmosphere[key] = value + orbitLimits[key][0];
  } else {
    const key = daySliders.find(([key]) => id === "fg-day-" + key)?.[0];
    if (!key) return;
    atmosphere[key] = value + (key === "scale" ? 1 : 0);
  }
  return copy;
}
