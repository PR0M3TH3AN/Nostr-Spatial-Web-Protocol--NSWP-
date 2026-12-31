import { libraryEnabled } from "./library-switch.js";
import { chrWrites } from "./character-level-data.js";
import {buildEnabled} from "./build-mode.js";
import { farScenery } from "./far-switch.js";
import { storeEnabled } from "./store-switch.js";
// Desktop and XR use this order. World and Studio are one switch: people work in a level or in a model, not in both.
export const topGroups = [
  ["Project", ["World", "Studio", "Worlds", "Undo", "Redo", "Delete"]],
  ["View", ["View", "Tilt", "Walk", "Fit", "XYZ"]],
  ["Workspace", ["Comments", "Team", "HUD", "Preview", "Explore", "Jump", "Bag"]],
] as const;
export const railGroups = [
  ["Tools", ["Select", "Clear", ...(chrWrites ? ["Characters"] as const : []), ...(libraryEnabled ? ["Library"] as const : storeEnabled ? ["Store"] as const : [])]],
  buildEnabled?["Places",["Room","Path"]] as const:["Build", ["Wall", "Room", "Floor", "Path"]] as const,
  ["Terrain", ["Raise", "Dig", "Smooth", "Erode", "Water", "Paint", "Plant", "Nature", "Heightmap"]],
  ["Finish", ["Surfaces", "Materials"]],
  ["Scene", ["Sky", "Light", "Entities", "Signs", "Volumes", "Logic", "Kits", "Particles", "Settings"]],
] as const;
/** What the button that puts a tool away says. In the overview it leaves one moving the map, and Build's is always called so. */
export const releaseWord = (f: { view: { active: boolean }; blockout?: { building?: boolean } }) => f.view.active || f.blockout?.building ? "Pan" : "Clear";
/** What a tool is called where its name alone doesn't say enough: World's one way to all that is built. */
export const toolLabels:Partial<Record<string,string>>=buildEnabled?{Room:"Walls and rooms"}:{};
export type Focus = "Heightmap" | "Water" | "Nature" | "Paint" | "Materials" | "Surfaces" | "Sky" | "Settings";
// Place active stream controls ahead of global sea and wave settings.
// Both surfaces receive the same actions and use the same ordering.
export const riverChoice = (id: string) => /^fg-water-(mode|flow)-/.test(id);
export const riverSetting = (id: string) => /^fg-water-(mode-|flow-|help$|speed$|rock-style$|rocks$|seed$|mend$|delete-layer$|update$|scale$|reset$|remove$)/.test(id);
export const riverGroup = "River & falls";
export const pondSetting = (id: string) => /^fg-water-(outline|brush|pond-help|pond-level)$/.test(id);
export const pondGroup = "Pond";
export const clockStops = [
  [0, "#253457"], [.21, "#926485"], [.26, "#ffaf70"], [.37, "#78bbec"],
  [.63, "#78bbec"], [.74, "#ffaf70"], [.79, "#926485"], [1, "#253457"],
] as const;
export const skyGroups = ["Sun & time", "Stars & planets", "Weather & fog", "Clouds", ...(farScenery ? ["Far scenery"] : []), "Wind", "Sky mode"];
export function skyGroup(id: string) {
  if (farScenery && id.startsWith("fg-far-")) return "Far scenery";
  if (id.startsWith("fg-day-orbit-")) return "Stars & planets";
  if (/^fg-day-(weather-|front-info|amount|fog|sound|signal)/.test(id)) return "Weather & fog";
  if (/^fg-day-(clouds|scale|stretch|pattern|speed|haze)$/.test(id)) return "Clouds";
  if (id.startsWith("fg-day-wind-")) return "Wind";
  if (id === "fg-day-toggle" || !id.startsWith("fg-day-")) return "Sky mode";
  return "Sun & time";
}
export const palettes: Record<Focus, RegExp> = {
  Heightmap: /^fg-elevation-/,
  Settings: /^fg-access-/,
  Sky: farScenery ? /^fg-(far-|day-|tune-(fill|sun|azimuth|elevation)$|sky$)/ : /^fg-(day-|tune-(fill|sun|azimuth|elevation)$|sky$)/,
  Water: /^fg-(wave-|water-|sea$|land-(pond|river|drain)$|range-land|width-)/,
  Paint: /^fg-(road-|paint-mat|region-|outcrop-.+|land-(road|unroad|grass|soil|rock|outcrop|sand|mineral|restore|region)$|range-land|width-|accent|softness)/,
  Nature: /^fg-wind/,
  Materials: /^fg-(mat-|slope-|natural|rock-type|soil-type|cover-type|snow|damp)/,
  Surfaces: /^fg-(size$|coat-|pin-tint|finish$|surface$)/,
};
