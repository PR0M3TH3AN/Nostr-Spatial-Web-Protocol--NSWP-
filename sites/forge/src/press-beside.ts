// Which of the Forge's rows take a press just beside them in a headset. A held-out hand sways, so the kit gives a press
// up to 1.5° off to the nearest button, but only to a row that says `careful: false`. Here are the rows that may: each
// only opens or shows something, picks a tool or a setting, or makes a change the same press or Undo puts back.
// Whatever isn't named takes only a press on itself: what saves, publishes, sends, shares, signs, deletes, imports,
// opens another world in place of this one, starts a test, or leads away.
import type { UiAction } from "nswp-sdk/ui";
import { STEP_DOWN, STEP_UP } from "./slider-steps.js";

/** Families of rows, by how their id begins. What of them takes something away or hands it over is in `EXACT`. */
const BESIDE = new RegExp("^(?:" + [
  // The arm's own tools and views, the tabs, the pages of the wrist, and the way back from each.
  "arm-", "fg-(?:tab|quick|wrist)-", "fg-(?:release|explore|back|library|prev|next|before|after|details|history|bin|visitors|refresh)$",
  "forge-(?:add|dig|undo|redo|view|walk|fit|reference|signs)$", "team-view$",
  // Looking through worlds, and what a new one shall be like; making or opening it is not among them.
  "fg-(?:mode|browse|tile|result|terrain|auto|policy)-", "fg-(?:query|category|rank|check-feed|performance|size-check)$",
  "fg-(?:world-size|flat|relief|roughness|rainfall|new-curve)$", "fg-new-elevation-",
  // Building.
  "fg-(?:build|room|coat|size|path|join|pin)-", "fg-(?:build|lighting)[xyz]-",
  "fg-(?:trace|align|free|guides|angle|entrance|turn|cutaway|preset|snap|finish|surface|repaint|cladding)$",
  // Ground, plants, water, roads and materials.
  "fg-(?:tune|range|form|slope|plant|wave|wind|water|land|width|road|paint|region|elevation|mat)-",
  "fg-(?:smooth|erode|forms|lower|sculpt-curve|pattern|strength|wear|natural|wind|sea|snow|damp|softness|accent)$", "fg-(?:rock|soil|cover)-type$",
  // Sky, light, doors, volumes, signs and effects.
  "fg-(?:day|sky|light|lighting|zone|destination|sign|decal|fx|spawn)-", "fg-(?:sky|zones|sign|decal|fx|spawn|local-light|bitportal|level-transition)$",
  // Kits, the Studio and the game HUD.
  "fg-(?:kit|mix|geo|studio)-", "fg-hud-", "fg-access-(?:device|input)-",
  "fg-access-(?:trees|button-names|sun-shadows|baked|ground|swim|gravity|buoyancy|items|skins|npc|companion|map-\\d+)$",
  // A drawn comment's pen, and going through the comments.
  "fg-comment-(?:pen|ink|weight|undo|redo|next|previous|reviews|back|cycle|keep|step-color|step-back)$",
].join("|") + ")");

/** The rows of those families that take only a press on themselves. */
const EXACT = new RegExp([
  "-(?:yes|delete|remove|clear|reset|discard|forget|drop|erase|off|prune|restore|untint|unroad|separate|bake)(?:-|$)",
  "-(?:save|keep|share|copy-code|import|image|export|send|public|sync|load|recall|place|create|apply|replace)(?:-|$)",
  // They listen, take speech for the final words, move the visitor, or can't be had back the same.
  "^fg-hud-(?:copy|radio-(?:record|dictate|stop|correct|accept)|(?:talk|message)-(?:dictate|speak-reply))$",
  "^fg-spawn-(?:probe|test)$", "^fg-terrain-preview$", "^fg-studio-open$",
].join("|"));

/** The few whose name says less of them than it seems to. */
const STILL = new Set(["arm-clear", "fg-form-reset", "fg-road-apply", "fg-room-wall-restore", "fg-comment-keep", "fg-hud-radio-keep", "fg-hud-rule-off"]);

/** Whether a press just beside this row may count as a press on it. */
export function pressBeside(id: string): boolean {
  // A slider's step arrows go with nothing but their value, and the other arrow puts it back.
  if (id.endsWith(STEP_DOWN) || id.endsWith(STEP_UP)) return true;
  return STILL.has(id) || (BESIDE.test(id) && !EXACT.test(id));
}

/**
 * Say so on each row as it enters the menu. The row itself is marked, never a copy: some of them work out their words and
 * pictures anew each time they are read. What a row says of itself stays, and one in a warning tone is never marked.
 */
export function markBeside(controls: { add(...rows: UiAction[]): void }): void {
  const add = controls.add;
  controls.add = (...rows) => {
    for (const row of rows) if (row.careful === undefined && row.tone !== "warn" && typeof row.tone !== "function" && pressBeside(row.id)) row.careful = false;
    add.apply(controls, rows);
  };
}
