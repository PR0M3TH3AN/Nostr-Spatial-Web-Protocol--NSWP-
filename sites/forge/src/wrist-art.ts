import type { UiAction } from "nswp-sdk/ui";

// Line work in a 48-unit square, sized for a controller ray at arm's length.
// Colours group related tools. Silhouettes and labels work without colour.
const clay = "#ffad70", moss = "#9ade96", pool = "#74d9ef", sun = "#ffda72", iris = "#c0b5ff", chalk = "#fff2d6";
type Stamp = readonly [string, string, string?];
const hut: Stamp = [clay, "M5 23L24 7 43 23H37V40H28V27H20V40H11V23Z", "M5 23L24 7 43 23M33 12V8H38V16"];
const hill: Stamp = [moss, "M3 37L17 12 25 25 31 16 45 37Z", "M12 21L17 24 21 20M22 30L25 25"];
const tree: Stamp = [moss, "M24 4L36 21H31L41 35H7L17 21H12Z", "M24 25V43M18 28L24 33"];
const oak: Stamp = [moss, "M14 34C2 34 1 18 12 16C14 2 34 2 36 16C48 19 44 36 33 34Z", "M24 42V20M24 29L31 22M24 32L16 25"];
const cursor: Stamp = [chalk, "M9 5L42 25 27 27 20 42Z", "M27 27L39 40"];
const light: Stamp = [sun, "M18 32C18 25 11 25 11 16A13 13 0 1 1 37 16C37 25 30 25 30 32Z", "M19 38H29M22 43H26M20 18L24 22 28 18M24 22V31"];
const flag: Stamp = [iris, "M12 8Q20 3 27 8T42 8V25Q35 30 27 25T12 25Z", "M11 6V42M5 42H18"];
const river: Stamp = [pool, "M11 6H29Q49 15 28 23T40 42H13Q-6 31 16 22T11 6Z", "M24 10Q37 15 22 20M21 30Q16 33 26 38"];
const brush: Stamp = [clay, "M17 28L35 6Q44 2 41 12L23 33ZM17 28Q9 26 9 34Q9 39 4 41Q22 45 23 33Z", "M20 25L26 30"];
const forest: Stamp = [moss, "M13 10L2 33H24ZM31 4L17 36H45Z", "M13 33V39M31 27V43"];
const water: Stamp = [pool, "M23 4Q1 30 23 32Q45 30 23 4Z", "M18 21Q17 25 21 26M4 39Q9 35 14 39T24 39T34 39T44 39"];
const stone: Stamp = [iris, "M4 32L12 15 30 9 43 25 39 37H14Z", "M12 15L24 24 30 9M24 24L20 37"];
const grass: Stamp = [moss, "M12 40Q12 24 4 15Q17 18 21 30Q19 13 31 5Q28 17 28 30Q32 20 44 17Q35 27 35 40Z"];
const wipe: Stamp = [chalk, "M5 29L28 6 43 21 24 40H16Z", "M15 19L30 34M24 40H44"];
const panel: Stamp = [pool, "M5 10H43V37H5Z", "M11 17H25M11 23H18M30 28H37"];
const icons: Record<string, Stamp> = {
  "fg-wind": [pool, "", "M5 16H24A6 6 0 1 0 18 10M4 24H37A5 5 0 1 0 32 19M10 32H27A5 5 0 1 1 22 37"],
  "fg-tab-build": hut, "fg-tab-terrain": hill, "fg-tab-nature": tree, "fg-tab-lighting": light,
  "fg-tab-entities": flag, "fg-tab-hud": panel,
  "fg-tab-kits": [clay, "M4 15L24 5 44 15 24 25Z", "M4 24L24 34 44 24M4 33L24 43 44 33"],
  "fg-tab-comments": [sun, "M5 8H43V33H23L13 41V33H5Z", "M13 17H35M13 24H26"],
  "fg-tab-team": [iris, "M7 16A7 7 0 1 0 21 16A7 7 0 1 0 7 16M27 16A7 7 0 1 0 41 16A7 7 0 1 0 27 16", "M3 39Q14 19 25 39M26 32Q36 23 45 39"],
  "fg-explore": [moss, "M13 6L42 24 13 42Z"],
  "forge-view": [pool, "M3 24Q24 -4 45 24Q24 52 3 24Z", "M17 24A7 7 0 1 0 31 24A7 7 0 1 0 17 24"],
  "forge-walk": [chalk, "M8 30Q2 9 13 9Q23 9 18 30ZM30 23Q25 3 36 3Q47 4 40 23Z", "M10 37Q13 43 17 37M31 30Q35 36 39 30"],
  "forge-add": [moss, "M4 40Q12 40 17 31T31 31Q36 40 44 40Z", "M24 19V4M16 12L24 4 32 12"],
  "forge-dig": [clay, "M4 28Q12 28 17 37T31 37Q36 28 44 28Z", "M24 5V24M16 16L24 24 32 16"],
  "fg-smooth": [pool, "M4 35Q16 25 24 28T44 27V39H4Z", "M6 22Q14 15 25 19T42 18M11 11Q16 7 24 10T37 10"],
  "fg-erode": [clay, "M3 39L20 8 26 21 19 29 24 39ZM31 23L36 28 44 39H30L26 31Z", "M35 6L30 14M42 11L37 19"],
  "fg-build-wall": [clay, "M5 9H43V39H5Z", "M5 19H43M5 29H43M17 9V19M31 9V19M24 19V29M17 29V39M31 29V39"],
  "fg-build-room": [clay, "M5 7H43V41H31V35H37V13H11V35H17V41H5Z", "M17 39V26Q28 26 30 35"],
  "fg-build-floor": [clay, "M3 23L24 11 45 23 24 36Z", "M14 17L34 29M14 29L34 17M4 29L24 41 44 29"],
  "fg-build-path": [sun, river[1], "M24 10L28 14M25 20L21 22M19 30L22 36"],
  "fg-build-select": cursor, "fg-lighting-select": cursor, "fg-lighting-light": light,
  "fg-spawn": flag, "fg-sign": [sun, "M5 8H43V29H5Z", "M24 30V42M12 15H36M12 22H26"],
  "fg-zones": [iris, "M5 14L24 4 43 14V34L24 44 5 34Z", "M5 14L24 24 43 14M24 24V44"],
  "fg-wrist-plants": oak, "fg-wrist-ground": stone, "fg-wrist-water": water,
  "fg-wrist-forest": forest, "fg-wrist-paint": brush,
  "fg-wrist-sky": [sun, "M14 24A10 10 0 1 0 34 24A10 10 0 1 0 14 24", "M24 3V8M24 40V45M3 24H8M40 24H45M9 9L13 13M35 35L39 39M9 39L13 35M35 13L39 9"],
  "fg-wrist-skybox": hill,
  "fg-plant-oak": oak, "fg-plant-pine": tree, "fg-plant-grass": grass, "fg-plant-erase": wipe,
  "fg-plant-fern": [moss, "M23 19Q5 20 6 8Q22 6 23 19M25 30Q26 14 43 16Q42 31 25 30M22 36Q5 36 5 25Q22 24 22 36", "M24 42V17"],
  "fg-land-pond": water, "fg-land-river": river, "fg-land-drain": wipe, "fg-land-forest": forest,
  "fg-land-grow": [moss, tree[1], "M24 34V15M16 23L24 15 32 23"],
  "fg-land-shrink": [sun, tree[1], "M24 15V32M16 24L24 32 32 24"],
  "fg-land-clear": wipe, "fg-land-grass": grass, "fg-land-rock": stone, "fg-land-restore": wipe,
  "fg-land-sand": [sun, hill[1]], "fg-land-soil": [clay, stone[1], "M11 24L32 18M16 32L37 26"],
};
const names: Record<string, string> = {
  "fg-wrist-plants": "Plants", "fg-wrist-ground": "Ground", "fg-wrist-water": "Water", "fg-wrist-paint": "Textures",
  "fg-wrist-forest": "Forest", "fg-wrist-sky": "Daylight", "fg-wrist-skybox": "Skybox", "fg-smooth": "Smooth",
  "fg-land-river": "River", "fg-land-pond": "Pond", "fg-zones": "Volumes", "fg-sign": "Signs",
  "fg-land-forest": "Forest", "fg-land-shrink": "Shrink", "fg-land-grow": "Grow", "fg-land-clear": "Clear",
  "fg-land-restore": "Erase", "fg-plant-erase": "Erase",
};
const pictures = new Map<Stamp, HTMLCanvasElement>();
function stamp(icon: Stamp) {
  let canvas = pictures.get(icon);
  if (!canvas) {
    canvas = document.createElement("canvas");
    canvas.width = canvas.height = 192;
    const g = canvas.getContext("2d")!;
    g.scale(4, 4);
    g.lineJoin = g.lineCap = "round";
    g.lineWidth = 3;
    g.strokeStyle = "#193336";
    g.fillStyle = icon[0];
    const face = new Path2D(icon[1]);
    g.stroke(face);
    g.fill(face);
    if (icon[2]) {
      const lines = new Path2D(icon[2]);
      g.lineWidth = 5;
      g.stroke(lines);
      g.strokeStyle = chalk;
      g.lineWidth = 2.5;
      g.stroke(lines);
    }
    pictures.set(icon, canvas);
  }
  return canvas;
}

export const readyToDraw = (id: string) =>
  /^(forge-(add|dig|walk)|fg-(build-(wall|floor|room|path|select)|lighting-(light|select)|plant-.+|land-.+|erode|smooth|spawn))$/.test(id);
export function priority(id: string) {
  if (id === "fg-wrist-back" || id === "fg-wrist-home") return 0;
  if (id === "forge-reference" || id === "forge-fit") return 0;
  if (id.startsWith("fg-tab-")) return 1;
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
