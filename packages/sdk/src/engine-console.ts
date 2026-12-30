/**
 * The console in a headset, for an engine that isn't JavaScript's.
 *
 * In a headset the page and its menu can't be seen, so a world shows its controls on a panel in the world. In a
 * Three.js world the kit hangs the flat menu's own drawing there (console.ts, console-sheet.ts). An engine has no such
 * scene of the kit's, so the kit draws the same menu here, with the same code (menu-drawing.ts), and hands the engine
 * the pixels to show its own way: one picture, the sheet with the bar 5 cm under it, 1.0 m wide.
 *
 *   const now = JSON.parse(NSWP.console('{"open":true}'));   // what the console is, and where its rows are
 *   if (now.stamp !== have) pixels = NSWP.consolePixels();   // the picture, only when it has changed
 *   // a ray at the panel gives a place on it: the row whose rectangle holds that place is lit, as `lit` says
 *   NSWP.console(JSON.stringify({ press: row.id, at: [x, y] }));   // at a press on it, and where it landed
 *   NSWP.console(JSON.stringify({ scroll: dy }));            // a stick pushed while a hand points at it
 *
 * **Pointing never changes the picture.** It is drawn plain. The engine lights the row pointed at itself, with a
 * box over the row's own rectangle whose colours and corners the kit says (`lit`, the flat menu's own hover), so
 * that the look stays the kit's and the pixels cross only when what the menu shows changes: a press, a tab, a scroll.
 *
 * **One list says where the rows are.** `rows` is what a ray points at and what a press lands on: an engine keeps
 * no list of its own.
 */
import { askHowTheyMove, sayArmBar } from "./engine-hands.js";
import { ARM_MENU } from "./arm-up.js";
import { engineParts, onSession, tellEngine } from "./engine-menu.js";
import type { Controls } from "./ui/model.js";
import { createClock, type ClockSays } from "./ui/clock.js";
import { boxAt, createMenuDrawing, drawClock, layClock, type MenuBox, type MenuDrawing } from "./menu-drawing.js";
import { pressMenu } from "./menu-press.js";
import { VR_ASKS_TAB } from "./ui/row-now.js";
import { SHEET_LOOK as LOOK } from "./ui/sheet-look.js";
import { ARM_TILE_PX, paintArchTile, paintWorldTile } from "./arm-tiles.js";

/**
 * The flat menu's own drawing, for an engine (docs/plans/headset-menu.md, step 4): one picture, the sheet with the
 * bar 5 cm under it, 1.0 m wide. `rows` are its pressable things, each lit as the flat menu lights what is under the
 * mouse. Two inputs besides `open`, `press` and `have`, both optional: `scroll`, how far to move the list (in the flat
 * menu's pixels, down positive), for a stick pushed while a hand points at the menu; and `at`, where on the picture a
 * press landed, for a song's bar.
 */
export const SHEET_IN_ENGINES = { scale: 1.6, wide: 1.0, barGap: 39, top: 0.12, most: 520 } as const;

/**
 * Where the console floats and how big, in metres, as the kit's own does in a Three.js world (console.ts): so wide,
 * so far in front of the visitor when it opens, so far below their eyes and never lower than `least`, and put away
 * once they have walked `away` from it.
 */
export const CONSOLE_PLACE = { wide: 0.84, reach: 1.05, drop: 0.18, least: 0.4, away: 2.6 } as const;

/** The flat menu's drawing for an engine, and the one picture it is put together into. */
let sheetMade: { controls: Controls; d: MenuDrawing; canvas: HTMLCanvasElement; g: CanvasRenderingContext2D; measure: (text: string, f: string) => number; clock: () => ClockSays; said: ClockSays | null; top: number; rows: { id: string; x: number; y: number; w: number; h: number; lit: unknown }[]; stop: () => void } | null = null;
let open = false;
/** Goes up each time the picture is drawn anew: an engine takes the pixels again only when it differs. */
let stamp = 0;
let asked = false;

const setOpen = (next: boolean): void => {
  if (next === open) return;
  open = next;
  if (!open) sayArmBar(undefined);
  const parts = engineParts();
  if (!parts) return;
  parts.controls.signal(open ? "menuOpen" : "menuClose");
  if (open) sheetFor(parts.controls).d.again();
};

// As a headset session ends the console is put away, and the next session may ask afresh.
onSession((presenting) => {
  if (presenting) return;
  asked = false;
  setOpen(false);
});

/**
 * What the console is now, after doing what was asked. `input` is JSON, every part optional:
 *
 * - `open`: `true` to bring it up, `false` to put it away (the menu button on a controller does one, then the other).
 * - `press`: the `id` of the row a press landed on. Only an id from `rows`, as last given.
 * - `have`: the `stamp` of the picture the engine already holds. `rows` is left out while it is still that one.
 * - `at`: with `press`, where on the picture it landed, `[x, y]` in its own units: a press along a song's bar.
 * - `scroll`: how far to move the list, in the flat menu's pixels (down positive), for a stick pushed while a hand
 *   points at the menu.
 *
 * It answers with JSON:
 *
 * - `open`.
 * - `stamp`: goes up when the picture changed. Then, and only then, take `NSWP.consolePixels()` again.
 * - `w`, `h`: the picture's size, in its own units, which `rows` is in too.
 * - `wide`, `reach`, `drop`, `least`, `away`: where it floats, in metres, as in every world (`CONSOLE_PLACE`, with
 *   `wide` 1.0 and `drop` worked out so that its top is a little above the eyes).
 * - `scrolls`: true. A stick pushed while a hand points at it is the menu's (`scroll`), and doesn't walk or turn them.
 * - `rows`: each thing that can be pressed, `{ id, x, y, w, h, lit }`. `lit` is how it is lit when pointed at
 *   (`{ fill, fillAlpha, stroke, strokeAlpha, line, corners }`, the corners clockwise from the top left), or null
 *   where nothing lights it. A place on the panel that is in no row is the pane: it lights nothing, presses
 *   nothing, and a ray at it reaches nothing behind.
 *
 * An engine that calls this draws the console, so it is here that a visitor is asked, the first time they are in
 * a headset, which way they would like to move: the question is one of the console's sections.
 */
export function engineConsole(input?: string): string {
  const parts = engineParts();
  if (!parts) return JSON.stringify({ open: false, stamp, w: 0, h: 0, ...CONSOLE_PLACE, rows: [] });
  return sheetConsole(parts.controls, parts.presenting, input);
}

/**
 * The console's picture as it now is: `w` by `h` pixels, four bytes each (red, green, blue, how solid), from the
 * top row down. Null while the console is put away. Take it only when `stamp` has changed: it is about 4 MB.
 */
export function consolePixels(): Uint8ClampedArray | null {
  const parts = engineParts();
  if (!parts || !open) return null;
  const m = sheetFor(parts.controls);
  if (composeSheet(m)) stamp++;
  return m.g.getImageData(0, 0, m.canvas.width, m.canvas.height).data;
}

/** The flat menu's drawing for these controls, made once. */
function sheetFor(controls: Controls): NonNullable<typeof sheetMade> {
  if (sheetMade?.controls === controls) return sheetMade;
  sheetMade?.stop();
  const canvas = document.createElement("canvas");
  const g = canvas.getContext("2d", { willReadFrequently: true })!;
  const measureG = document.createElement("canvas").getContext("2d")!;
  const measure = (text: string, f: string) => {
    measureG.font = f;
    return measureG.measureText(text).width;
  };
  const d = createMenuDrawing(controls, { width: LOOK.sheet.wide, scale: SHEET_IN_ENGINES.scale, glass: 0.95, most: SHEET_IN_ENGINES.most, shown: () => open });
  const stopView = controls.subscribe(() => d.again());
  // Something asks for the controls on one of their sections ("show:<section>": the kit's first-time question,
  // someone's picture pressed): in a headset the menu opens there, and the engine is told to show it.
  let cameBy: { open: boolean; section: string; at: number } | null = null;
  const stopSignals = controls.onSignal((name) => {
    // Closed on it by a press: nothing to go back to.
    if (name === `closed:${VR_ASKS_TAB}`) cameBy = null;
    // Put away again by what brought it up ("hide:<section>": the first-time note, gone by itself), if still there.
    if (name.startsWith("hide:")) {
      if (open && d.section === name.slice(5)) {
        setOpen(false);
        tellEngine({ type: "console", open: false });
      }
      return;
    }
    // The question they were shown is over: back to where they were, unless they have gone to another tab since.
    if (name === `away:${VR_ASKS_TAB}`) {
      const by = cameBy;
      cameBy = null;
      if (!by || !open || d.section !== VR_ASKS_TAB) return;
      [d.section, d.rowsScroll] = [by.section, by.at];
      if (by.open) return void d.again();
      setOpen(false);
      return void tellEngine({ type: "console", open: false });
    }
    if (!name.startsWith("show:") || !engineParts()?.presenting) return;
    if (name === `show:${VR_ASKS_TAB}` && !(open && d.section === VR_ASKS_TAB)) cameBy = { open, section: d.section, at: d.rowsScroll };
    d.openOn(name.slice(5));
    setOpen(true);
    tellEngine({ type: "console", open: true });
  });
  sheetMade = {
    controls,
    d,
    canvas,
    g,
    measure,
    clock: createClock(),
    said: null,
    top: 0,
    rows: [],
    stop: () => {
      stopView();
      stopSignals();
    },
  };
  return sheetMade;
}

/**
 * Put the sheet and the bar together into the one picture, where either was drawn anew, and say where every pressable
 * thing is on it, with how it is lit. True where the picture changed.
 */
function composeSheet(m: NonNullable<typeof sheetMade>): boolean {
  const { d, canvas, g } = m;
  const says = m.clock();
  if (!d.paint() && says === m.said && canvas.width > 1) return false;
  const L = d.sheetLayout;
  const B = d.barLayout;
  if (!L) return false;
  const k = SHEET_IN_ENGINES.scale;
  const view = m.controls.view();
  const withBar = view.presence === "full" && !!B && B.keys.length > 0;
  const gap = SHEET_IN_ENGINES.barGap;
  // The clock over its top right corner (ui/clock.ts): a strip along the picture's top, with nothing to press on it.
  m.said = says;
  const clock = layClock(view, says, m.measure);
  const top = (m.top = clock.height + LOOK.clock.gap);
  const W = Math.round(L.width * k);
  const H = Math.round((top + L.height + (withBar && B ? gap + B.height : 0)) * k);
  canvas.width = W;
  canvas.height = H;
  g.clearRect(0, 0, W, H);
  drawClock(g, view, clock, { scale: k, glass: 0.95, at: [Math.round((L.width - clock.width) * k), 0] });
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.drawImage(d.sheet, 0, Math.round(top * k));
  const barX = withBar && B ? (L.width - B.width) / 2 : 0;
  const barY = L.height + gap;
  if (withBar) g.drawImage(d.bar, Math.round(barX * k), Math.round((top + barY) * k));
  // How a thing is lit when pointed at: as in the kit's own worlds, in the colour of the words (`LOOK.aimed`).
  const lit = (corners: readonly number[]) => ({ fill: view.theme.ink, fillAlpha: LOOK.aimed.fill, stroke: view.theme.ink, strokeAlpha: LOOK.aimed.edge, line: LOOK.aimed.line * k, corners: corners.map((c) => c * k) });
  const at = (b: Pick<MenuBox, "x" | "y" | "w" | "h">, dx = 0, dy = 0) => ({ x: (b.x + dx) * k, y: (b.y + dy + top) * k, w: b.w * k, h: b.h * k });
  const rows: typeof m.rows = [];
  for (const t of L.tabs) {
    const b = boxAt(L, t.id, d.rowsScroll);
    if (b) rows.push({ id: t.id, ...at(b), lit: lit([LOOK.tabs.tab.corners, LOOK.tabs.tab.corners, 0, 0]) });
  }
  for (const side of ["tabs-left", "tabs-right"]) {
    const b = boxAt(L, side, d.rowsScroll);
    if (b) rows.push({ id: side, ...at(b), lit: lit([LOOK.tabs.tab.corners, LOOK.tabs.tab.corners, LOOK.tabs.tab.corners, LOOK.tabs.tab.corners]) });
  }
  const T = LOOK.tile.corners;
  for (const r of L.rows) {
    if (!r.item || r.kind === "line") continue;
    const b = boxAt(L, r.id, d.rowsScroll);
    if (!b) continue;
    const corners = r.kind === "tile" ? [T[0], T[0], T[1], T[1]] : r.kind === "swatch" ? [LOOK.swatch.corners[0], LOOK.swatch.corners[0], LOOK.swatch.corners[1], LOOK.swatch.corners[1]] : [LOOK.row.corners, LOOK.row.corners, LOOK.row.corners, LOOK.row.corners];
    rows.push({ id: r.id, ...at(r.kind === "file" ? { ...b, h: LOOK.row.height } : b), lit: lit(corners) });
  }
  if (L.pin) rows.push({ id: "pin", ...at(L.pin), lit: lit([LOOK.foot.pin.corners, LOOK.foot.pin.corners, LOOK.foot.pin.corners, LOOK.foot.pin.corners]) });
  rows.push({ id: "close", ...at(L.close), lit: lit([LOOK.foot.close.corners, LOOK.foot.close.corners, LOOK.foot.close.corners, LOOK.foot.close.corners]) });
  if (withBar && B) {
    const K = LOOK.key;
    // A key is lit by its arch, as on a flat screen.
    for (const key of B.keys) rows.push({ id: `bar:${key.id}`, ...at({ x: key.x + (K.width - K.arch[0]) / 2, y: key.y, w: K.arch[0], h: K.arch[1] }, barX, barY), lit: lit([K.corners[0], K.corners[0], K.corners[1], K.corners[1]]) });
  }
  m.rows = rows;
  return true;
}

/** `engineConsole`: the flat menu's own drawing, handed over. */
function sheetConsole(controls: Controls, presenting: boolean, input?: string): string {
  const m = sheetFor(controls);
  const { d } = m;
  let ask: { open?: unknown; press?: unknown; have?: unknown; scroll?: unknown; at?: unknown } = {};
  try {
    const read: unknown = input ? JSON.parse(input) : {};
    if (read && typeof read === "object") ask = read as typeof ask;
  } catch {
    /* nothing asked, then */
  }
  const k = SHEET_IN_ENGINES.scale;
  if (typeof ask.open === "boolean") setOpen(ask.open);
  if (open && typeof ask.scroll === "number" && Number.isFinite(ask.scroll) && d.sheetLayout?.rowsAt) {
    if (ask.scroll) controls.signal("menuUsed");
    const L = d.sheetLayout;
    d.rowsScroll = Math.max(0, Math.min(L.rowsContent - (L.rowsAt?.h ?? 0), d.rowsScroll + Math.max(-400, Math.min(400, ask.scroll))));
  }
  // Only for something on the menu as it was last handed over: a press is by id, and nothing else can be pressed.
  if (open && typeof ask.press === "string" && m.rows.some((r) => r.id === ask.press)) {
    const where = Array.isArray(ask.at) && ask.at.length === 2 && ask.at.every((n) => typeof n === "number") ? { x: (ask.at[0] as number) / k, y: (ask.at[1] as number) / k - m.top } : undefined;
    controls.signal("menuUsed");
    const said = pressMenu(controls, d, ask.press, { ...(where ? { at: where } : {}), measure: m.measure, section: () => d.section, setSection: (id) => { d.section = id; d.rowsScroll = 0; } });
    if (said === "close") {
      // On a question that is a no (ui/vr-way.ts).
      if (d.section === VR_ASKS_TAB) controls.signal(`closed:${VR_ASKS_TAB}`);
      setOpen(false);
    }
  }
  if (presenting && !asked) {
    asked = true;
    askHowTheyMove();
  }
  if (open && composeSheet(m)) stamp++;
  const bar = m.controls.view().presence === "full" && d.barLayout?.keys.length ? d.barLayout.width : 0;
  sayArmBar(open ? ((bar * SHEET_IN_ENGINES.wide) / LOOK.sheet.wide) * ARM_MENU.scale : undefined);
  const fresh = open && ask.have !== stamp;
  const tall = m.canvas.height / k;
  // Where it floats: 1.0 m wide, its sheet's top a little above the eyes and the clock over that, as the kit's own (console-sheet.ts) is.
  const wide = SHEET_IN_ENGINES.wide;
  const place = { ...CONSOLE_PLACE, wide, drop: (tall * wide) / LOOK.sheet.wide / 2 - SHEET_IN_ENGINES.top - (m.top * wide) / LOOK.sheet.wide };
  // `scrolls`: a stick pushed while a hand points at it scrolls it (`scroll`, above), and doesn't walk or turn them.
  return JSON.stringify({ open, stamp, w: m.canvas.width, h: m.canvas.height, ...place, scrolls: true, ...(fresh ? { rows: m.rows } : {}) });
}

/**
 * The two tiles on the forearm, for an engine that draws the menu on the arm (`hands()` answers `arm`): the arch, and
 * the world's own tile beside it where the world has one. `input` is JSON, every part optional:
 *
 * - `aimed`: `"open"` (the arch) or `"world"` (the world's tile) while a hand points at it, else `""`: it is lit.
 * - `press`: `"open"` or `"world"`, at a trigger on it. The arch opens BitPortal's menu, or puts it away; the world's
 *   tile opens the world's own tabs, or is the world's press (`world_menu_pressed`). Where the arch is a toggle with
 *   the game's own interface (`worldMenu`'s `toggle`), there is no world's tile (`world` false), and while BitPortal's
 *   menu is open the arch's half shows the world's tile and its press puts the menu away (`menu_toggled(false)`).
 * - `have`: the `stamp` of the picture the engine already holds.
 *
 * It answers with JSON: `stamp` (take `NSWP.armTilesPixels()` again when it changes), `w` and `h` (the picture: the
 * arch's tile on the left half, the world's on the right), `world` (whether there is a world's tile to show) and `open`
 * (whether the menu is open now, after a press: open it on the arm, as `armMenu` says).
 */
export function armTiles(input?: string): string {
  let ask: { aimed?: unknown; press?: unknown } = {};
  try {
    const read: unknown = input ? JSON.parse(input) : {};
    if (read && typeof read === "object") ask = read as typeof ask;
  } catch {
    /* nothing asked */
  }
  const parts = engineParts();
  const w = ARM_TILE_PX.w * 2;
  const h = ARM_TILE_PX.h;
  if (!parts) return JSON.stringify({ stamp: tilesStamp, w, h, world: false, open });
  const { controls } = parts;
  const view = controls.view();
  if (ask.press === "open" || ask.press === "world") {
    const m = sheetFor(controls);
    const tile = controls.worldTile;
    if (ask.press === "open" && backToGame(view)) {
      // The arch, worn as the game's tile while BitPortal's menu is open: back to the game, as Close puts it away.
      setOpen(false);
    } else if (ask.press === "world" && view.world?.toggle) {
      /* a toggle has no tile beside the arch */
    } else if (ask.press === "world" && tile?.press) tile.press();
    else if (ask.press === "world" && !view.world) {
      /* no world's tile: nothing to press */
    } else {
      const section = ask.press === "world" ? (view.world?.tabs[0] ?? "") : "";
      // Pressed again on what is open: put away. Else open there.
      if (open && (ask.press === "open" ? !onWorldTab(m) : onWorldTab(m))) setOpen(false);
      else {
        m.d.openOn(section);
        if (open) m.d.again();
        else setOpen(true);
      }
    }
  }
  const aimed = ask.aimed === "open" || ask.aimed === "world" ? ask.aimed : "";
  const world = view.world;
  const sig = JSON.stringify([view.theme.accent, view.theme.ink, view.theme.glass, world?.name, world?.icon, world?.accent, world?.picture?.() ? 1 : 0, aimed, backToGame(controls.view())]);
  if (sig !== tilesSig) {
    tilesSig = sig;
    tilesAimed = aimed;
    tilesStamp++;
  }
  return JSON.stringify({ stamp: tilesStamp, w, h, world: !!world && !world.toggle, open });
}

/** The two tiles' picture as it now is: `w` by `h` pixels, four bytes each, from the top row down. About 570 kB. */
export function armTilesPixels(): Uint8ClampedArray | null {
  const parts = engineParts();
  if (!parts) return null;
  tilesCanvas ??= document.createElement("canvas");
  const c = tilesCanvas;
  c.width = ARM_TILE_PX.w * 2;
  c.height = ARM_TILE_PX.h;
  const g = c.getContext("2d", { willReadFrequently: true })!;
  const half = document.createElement("canvas");
  half.width = ARM_TILE_PX.w;
  half.height = ARM_TILE_PX.h;
  const hg = half.getContext("2d")!;
  const view = parts.controls.view();
  g.clearRect(0, 0, c.width, c.height);
  if (backToGame(view)) paintWorldTile(hg, half.width, half.height, view, tilesAimed === "open");
  else paintArchTile(hg, half.width, half.height, view.theme, tilesAimed === "open");
  g.drawImage(half, 0, 0);
  paintWorldTile(hg, half.width, half.height, view, tilesAimed === "world");
  g.drawImage(half, ARM_TILE_PX.w, 0);
  return g.getImageData(0, 0, c.width, c.height).data;
}

/**
 * The arch's half is the way back to the game: a toggle world's, with the console open (a toggle is a press, with no
 * tabs of the world's own, so an open console is BitPortal's menu).
 */
const backToGame = (view: { world: { toggle: boolean } | null }): boolean => !!view.world?.toggle && open;
let tilesStamp = 0;
let tilesSig = "";
let tilesAimed: "open" | "world" | "" = "";
let tilesCanvas: HTMLCanvasElement | null = null;
/** Whether the console shows one of the world's own tabs now. */
const onWorldTab = (m: NonNullable<typeof sheetMade>): boolean => !!m.controls.view().sections.find((x) => x.id === m.d.section)?.world;

/** For tests: forget the console that was made. */
export function resetConsole(): void {
  sheetMade?.stop();
  sheetMade = null;
  open = false;
  stamp = 0;
  asked = false;
  tilesStamp = 0;
  tilesSig = "";
  tilesAimed = "";
}
