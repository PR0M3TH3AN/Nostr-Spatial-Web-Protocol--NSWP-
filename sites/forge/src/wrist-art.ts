import type { UiAction } from "nswp-sdk/ui";
import { toolPaths as tools, toolStroke, toolbarInk } from "./tool-icons.js";

// The wrist groups several desktop shortcuts into a category. Use a familiar
// shortcut for its cover, and a distinct outline for each extra brush.
const rock = "M2 16l4-8 9-3 7 7-2 7-9 2zM6 8l6 4 7-3m-7 3-1 9";
const forest = "M7 5L2 16h8M7 16v4M16 2L9 17h14zM16 17v5";
const grass = "M6 21Q6 13 2 8Q8 9 10 15Q10 8 15 4Q13 10 14 15Q17 9 22 9Q18 15 18 21Z";
const erase = "M3 14l11-11 7 7-11 11H9zM8 9l7 7M9 21h13";
const icons: Record<string, string> = {
  "fg-day-weather-Clear": "M12 5a7 7 0 1 0 .1 0M1 12h2m18 0h2M12 1v2m0 18v2",
  "fg-day-weather-Rain": "M2 12a5 5 0 0 1 6-6 6 6 0 0 1 11 2 4 4 0 0 1 2 6M7 14l-3 6m9-6-3 6m9-6-3 6",
  "fg-day-weather-Snow": "M12 2v20M3 7l18 10M3 17L21 7M8 3l4 4 4-4M8 21l4-4 4 4",
  "fg-day-weather-Fog": "M3 6h14M8 10h13M3 14h13M8 18h13",
  "fg-day-weather-Ash": "M2 19l6-8h6l7 8H2zM9 8L7 5m6 2 1-4m3 5 4-3",
  "fg-day-weather-Dust": "M1 12q6-10 12 0t10 0M3 18q5-5 8 0M4 5h3m8 0h2",
  "fg-quick-water": tools.Water, "fg-quick-paint": tools.Paint, "fg-quick-materials": tools.Materials,
  "fg-quick-sky": tools.Sky, "fg-quick-surface":tools.Surfaces,
  "fg-tab-build": tools.Inside, "fg-tab-terrain": tools.Raise,
  "fg-tab-nature": tools.Nature, "fg-tab-lighting": tools.Light,
  "fg-tab-entities": tools.Entities, "fg-tab-hud": tools.HUD,
  "fg-tab-kits": tools.Kits, "fg-tab-studio": tools.Studio, "fg-tab-comments": tools.Comments, "fg-tab-team": tools.Team,
  "fg-explore": tools.Explore, "forge-view": tools.View, "forge-walk": tools.Walk,
  "forge-add": tools.Raise, "forge-dig": tools.Dig, "fg-smooth": tools.Smooth, "fg-erode": tools.Erode,
  "fg-build-wall": tools.Wall, "fg-build-room": tools.Room, "fg-build-floor": tools.Floor,
  "fg-build-path": tools.Path, "fg-build-select": tools.Select,
  "fg-lighting-select": tools.Select, "fg-lighting-light": tools.Light,
  "fg-spawn": tools.Entities, "fg-sign": tools.Signs, "fg-zones": tools.Volumes,
  "fg-wrist-plants": tools.Plant, "fg-wrist-ground": rock, "fg-wrist-water": tools.Water,
  "fg-wrist-forest": forest, "fg-wrist-paint": "M4 14l11-11a4 4 0 0 1 6 5L11 18C10 22 6 22 2 21Q5 19 4 14zM5 14l6 4",
  "fg-wind": "M2 8h10a3 3 0 1 0-3-3M2 12h17a3 3 0 1 0-3-3M4 16h10a3 3 0 1 1-3 3",
  "fg-wrist-waves":"M2 7q3-4 7 0t7 0t6 0M2 13q3-4 7 0t7 0t6 0M2 19q3-4 7 0t7 0t6 0",
  "fg-wrist-materials":"M2 12a10 10 0 1 0 20 0 10 10 0 1 0-20 0M6 5l13 13M4 9l11 11M9 3l12 12",
  "fg-wrist-sky": "M17 12a5 5 0 1 1-10 0 5 5 0 1 1 10 0M12 1v3m0 16v3M1 12h3m16 0h3M4 4l2 2m12 12 2 2M4 20l2-2M18 6l2-2",
  "fg-wrist-skybox": "M2 19L9 6l4 7 3-5 6 11zM6 12l3 2 3-2M13 13l2 3",
  "fg-plant-oak": "M7 17C1 17 1 8 6 8C7 1 17 1 18 8C23 8 23 17 17 17zM12 22V10m0 5 4-3",
  "fg-plant-pine": "M12 2l6 8h-3l6 8H3l6-8H6zM12 18v4",
  "fg-plant-grass": grass, "fg-plant-erase": erase,
  "fg-plant-fern": "M12 21V9M12 13Q2 13 3 5Q10 5 12 13M12 17Q12 8 21 9Q20 17 12 17M12 20Q4 21 3 15Q10 14 12 20",
  "fg-form-mountain":tools.Raise,"fg-form-crag":rock,"fg-form-cliff":"M3 20L6 5h9v11l6 4z",
  "fg-form-terrace":"M2 20h20M3 17h5v-5h6V7h7","fg-form-talus":"M2 20L7 5l5 9 10 6zM15 17l2-3 3 2",
  "fg-form-arete":"M2 20L9 6l3 3 4-6 6 17zM16 3l-2 12","fg-form-fault":"M2 6h8L8 20m14-14h-7l-3 14",
  "fg-form-glacier":"M2 5l4 11q6 9 12 0l4-11M8 6v7m8-7v7","fg-form-karst":"M2 20L6 5l11 1 5 14h-6q-4-16-8 0z",
  "fg-form-dune":"M2 17Q8 18 14 6L22 17M3 21h18",
  "fg-land-road":tools.Path,"fg-land-unroad":erase,
  "fg-land-mineral":"M3 9l4-5h10l4 5-9 11zM3 9h18M8 9l4 11 4-11-4-5z",
  "fg-land-pond": tools.Water, "fg-land-river": tools.Runoff, "fg-land-drain": erase,
  "fg-land-forest": forest, "fg-land-grow": tools.Jump, "fg-land-shrink": "M12 3v17m-7-7 7 7 7-7",
  "fg-land-clear": erase, "fg-land-grass": grass, "fg-land-rock": rock, "fg-land-restore": erase,
  "fg-land-sand": "M2 17q5-8 10-3t10-2M2 21h20M5 8h2m4-4h2m4 5h2",
  "fg-land-soil": "M2 7l10-3 10 3v10l-10 3-10-3zM2 7l10 3 10-3M2 12l10 3 10-3m-10-2v10",
};
const names: Record<string, string> = {
  "fg-wrist-waves":"Waves","fg-wrist-materials":"Materials",
  "fg-wrist-plants": "Plants", "fg-wrist-ground": "Ground", "fg-wrist-water": "Water", "fg-wrist-paint": "Textures",
  "fg-wrist-forest": "Forest", "fg-wrist-sky": "Sky", "fg-wrist-skybox": "Skybox", "fg-smooth": "Smooth",
  "fg-land-river": "River", "fg-land-pond": "Pond", "fg-zones": "Volumes", "fg-sign": "Signs",
  "fg-land-forest": "Forest", "fg-land-shrink": "Shrink", "fg-land-grow": "Grow", "fg-land-clear": "Clear",
  "fg-land-restore": "Erase", "fg-plant-erase": "Erase",
};
// One raster per distinct path, created only when a visible tile needs it.
const pictures = new Map<string, HTMLCanvasElement>();
function stamp(path: string) {
  let canvas = pictures.get(path);
  if (!canvas) {
    canvas = document.createElement("canvas");
    canvas.width = canvas.height = 192;
    const g = canvas.getContext("2d")!;
    // Retain comfortable margins around the enlarged toolbar glyph.
    g.translate(24, 24);
    g.scale(6, 6);
    g.lineJoin = "round";
    g.lineWidth = toolStroke;
    g.strokeStyle = toolbarInk;
    g.stroke(new Path2D(path));
    pictures.set(path, canvas);
  }
  return canvas;
}

export function priority(id: string) {
  if (id==="fg-water-depth" || id==="fg-size-terrain" || id==="fg-size-nature" || id.startsWith("fg-range-")||id.startsWith("fg-tune-")||id.startsWith("fg-day-")||id.endsWith("-range")) return 2;
  if (id === "fg-stop-here") return -1;
  if (id === "fg-wrist-tools") return 0.3;
  if (id.startsWith("fg-agent-")) return 0.2;
  if (id === "fg-wrist-back" || id === "fg-wrist-home") return 0;
  if (id === "forge-reference" || id === "forge-fit") return 0;
  // The way back out of the material editor, like the other ways back.
  if (id === "fg-mat-back") return 0.5;
  if (id.startsWith("fg-tab-") || id.startsWith("fg-quick-")) return 1;
  // Which water a page of settings is for stands above all of them.
  if (/^fg-wave-(pick|one|all|which|back)$/.test(id)) return 1.5;
  if (id === "forge-add" || id === "forge-dig") return 2;
  if (icons[id]) return id.startsWith("fg-wrist-") ? 4 : 3;
  return 5;
}
export function illustrated(a: UiAction, xr: () => boolean): UiAction {
  const icon = icons[a.id];
  if (!icon) return a;
  return {
    ...a,
    get kind() { return xr() ? "tile" as const : a.kind; },
    get label() { return xr() ? names[a.id] ?? a.label : a.label; },
    get picture() { return xr() ? picture : a.picture; },
  };
  function picture() { return stamp(icon); }
}
