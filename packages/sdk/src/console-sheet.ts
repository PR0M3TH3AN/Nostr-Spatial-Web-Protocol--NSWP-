/**
 * The headset's menu as the flat one (docs/plans/headset-menu.md, step 3): the sheet drawn by `createMenuDrawing`,
 * hung 1.0 m wide where the console opens, the bar under it leaning back to the eyes, and whatever is pointed at come
 * forward off it, and the chat panel beside it. The console (console.ts) hosts it, with its Menu button, its wrist and
 * where it stands, and asks it what a ray points at and what a press does.
 *
 * Drawn over the room and under the visitor's own hands (`MENU_ORDER`, then `HANDS_ORDER`, input.ts), as the
 * console is.
 */
import { heardPad } from "./hands-off.js";
import * as THREE from "three";
import { createClock, type ClockSays } from "./ui/clock.js";
import { barPresses, boxAt, chatAt, keyRound, menuWriting, chatPresses, chatSides, createMenuDrawing, ASKED_BOX, drawBar, drawChat, drawClock, drawSheet, headsetBar, kindLaid, layChat, layClock, sheetPresses, sliderTrack, type ChatLayout, type ClockLayout, type ChatSide, type MenuBox, type MenuDrawing, type SheetLayout, type Writing } from "./menu-drawing.js";
import { pressMenu } from "./menu-press.js";
import { readersOf } from "./ui/chat-box.js";
import type { Controls } from "./ui/model.js";
import { SHEET_LOOK as LOOK } from "./ui/sheet-look.js";
import { noteHit } from "./press-pointer.js";
import type { PressBoard, PressBox } from "./press-boxes.js";
import { paintOn, sheetPlaces } from "./sheet-place.js";
import { fieldPart, KEY_SHEET, type KeySheet, type SheetKeys } from "./key-sheet.js";
import type { AskWords } from "./menu-press.js";
import type { PanelAnswer, PanelAsk } from "./ui/model.js";
import { onSignerKey, signerKeyNow } from "./ui/identity.js";

/** The sheet's width, in metres, floating (the owner's B) and on the wrist. */
export const SHEET_M = { floating: 1.0, wrist: 0.36 } as const;
/** How far a thing pointed at comes forward, in metres, and how long it takes, in seconds. */
export const FORWARD = { by: 0.035, takes: 0.12, clear: 0.01 } as const;
/** The bar: how far under the sheet, and how far it leans back to face the eyes. */
const BAR_GAP = 0.05;
const BAR_TILT = (28 * Math.PI) / 180;
/** The sheet's top, above where the console stands. */
const TOP = 0.3;
/** How tall the chat panel is while it is written in, in the flat menu's pixels. */
const CHAT_WRITTEN = 560;
const ROOM_MADE_MS = 500;
/** How far the picture of a thing's place reaches round it, in the flat menu's pixels: its edge's own softness. */
const ROUND = 2;
/** Canvas pixels to each of the flat menu's: sharper than a Quest 3S shows the sheet. */
const SCALE = 2;
/**
 * The most the sheet may be tall, in the flat menu's pixels: floating, 520 (0.67 m, about 35° down at 1.05 m with
 * the bar, the design's B); on the wrist, a phone's 640 (0.48 m). A longer tab scrolls, as on a flat screen.
 */
export const SHEET_MOST = { floating: 520, wrist: LOOK.sheet.tall.narrow } as const;
/**
 * How tall the sheet may be while a field of it is written in on the arm: the tabs, the row being answered and the keys. As
 * wide there as the menu always is (26 cm), so a key is 2.6° across and 2.8° tall from 45 cm (arm-up.ts `ARM_MENU.scale`).
 */
export const WRITTEN_ON_ARM = 450;

/** Snapshot at trigger-down, so a hand drag stays on the original axis even as the wrist turns. */
export interface SliderGrab {
  id: string;
  direction: THREE.Vector3;
  width: number;
  at: number;
  max: number;
}
export interface SheetMenu {
  readonly surface: THREE.Mesh;
  readonly layout: SheetLayout | null;
  grabSlider(hit: string): SliderGrab | null;
  /** Its meshes, to add to the console's group. */
  readonly root: THREE.Group;
  /** The tab that is up. */
  section: string;
  /** How far its list is scrolled. */
  scrolled: number;
  /** Draw it for this mount, where anything it shows has changed. */
  paint(mount: "wrist" | "floating"): void;
  /** What this ray points at: "sheet:<id>", "bar:<id>", "pane" (the glass, nothing on it), or null. */
  pick(raycaster: THREE.Raycaster): string | null;
  /** What of it can be pressed now, and where, the front one first (menu-aim.ts). */
  boards(worn?: "left" | "right"): PressBoard[];
  /** How far along its ray the last `pick` met the menu, in metres. */
  readonly far: number;
  /** How wide the bar is, in metres at the menu's own size: 0 where none is shown. */
  barWide(presence: string): number;
  aim(hit: string | null): void;
  /** Do what pressing it does. Says "close" where it closed the menu. */
  press(hit: string): "close" | void;
  /** Each frame while open: scrolls by the sticks, brings the thing pointed at forward. */
  update(dt: number, session: XRSession | null | undefined, mount: "wrist" | "floating", presence: string): void;
  /** Whether a ray rests on it: the sticks are its, and don't walk or turn the visitor. */
  readonly holding: boolean;
  /** A field on it is being written in, with the keys on its lower part. */
  readonly writing: boolean;
  /** And it is over a page's own panel, which keeps its size and its place for it. */
  readonly writingOnPanel: boolean;
  /**
   * Words for the page itself, written on the menu that is up: over the lower part of the page's own panel, where the tab is
   * one, else under the rows of the tab. Null where there is no keyboard.
   */
  ask(o: PanelAsk): Promise<PanelAnswer | null> | null;
  /**
   * The menu is put away. Within a moment of the first letter that is a page that makes room for a keyboard of the older
   * kind: the keyboard goes on on a sheet of its own. Later it is the person, and the writing is over.
   */
  away(): void;
  /** For tests: the tabs, and the pressable things of the open tab, by their words. */
  describe(): { sections: string[]; buttons: string[]; lines: string[]; note: string; card: string; clock: string; section: string };
  /** For tests: press the thing with these words. */
  pressLabelled(label: string): boolean;
  /**
   * For tests: where the thing with these words is in the room, its middle: a tab, a row, "Close", "Keep this tab on
   * your bar", or "bar:<words>" for a key on the bar. Null where it isn't shown.
   */
  whereIs(label: string): [number, number, number] | null;
  /** For tests: how far the list is scrolled, whether something has come forward and how far, and the chat panel's side. */
  readonly state: { rowsScroll: number; forward: string; lifted: number; chat: string };
}

const MENU_ORDER = 30;

/** The panel of chat, posts and letters beside the sheet: how far from its edge, and how far it is turned to the eyes. */
const CHAT_GAP = 0.03;
const CHAT_TURN = (20 * Math.PI) / 180;

export interface SheetMenuOptions {
  localPanel?: (section: string) => import("./ui/model.js").ConsolePanel | undefined;
  menuOrder?: number;
  motion: () => boolean;
  shown: () => boolean;
  /** Ask for words on the kit's keyboard (keyboard.ts, `ask`), for a typed row and the chat panel. Null: no keyboard. */
  ask?: AskWords;
  /** The arm it is on now, or "": written in, it keeps its width and its place there. */
  worn?: () => "left" | "right" | "" | "lowered";
  /** Whether it is out of sight with a lowered arm, with what is being written in it (`KeySheet.waits`). */
  waits?: () => boolean;
  /** Bring the menu up: the chat panel stands beside it, so asking for the panel brings it up too. */
  open?: () => void;
}

export function createSheetMenu(controls: Controls, opts: SheetMenuOptions): SheetMenu {
  const order = opts.menuOrder ?? MENU_ORDER;
  const root = new THREE.Group();
  root.name = "nswp-menu-sheet";
  const desk = createMenuDrawing(controls, { width: LOOK.sheet.wide, scale: SCALE, glass: 0.95, most: SHEET_MOST.floating, workspace:true, aimedApart: true, ...(opts.localPanel && { localPanel: opts.localPanel }), shown: opts.shown });
  const narrow = createMenuDrawing(controls, { width: LOOK.sheet.narrow, scale: SCALE, glass: 0.95, most: SHEET_MOST.wrist, aimedApart: true, shown: opts.shown });
  let mount: "wrist" | "floating" = "floating";
  /** A field of the menu's being written in: what the keyboard says of it, where it is, and how to put the keyboard away. */
  let writing: { w: Writing; on: "sheet" | "chat" | "panel"; end: () => void; since: number; section: string } | null = null;
  /** What the page asked for, not a row of the menu's: what is asked, and the answer the asker hears before the next press does anything. */
  let asked: { title: string; answer?: Promise<PanelAnswer | null> } | null = null;
  const typed = document.createElement("canvas");
  /** What that picture shows: drawn once for each letter, however often the menu is looked over. */
  let typedAs: { w?: Writing; L?: SheetLayout | ChatLayout } = {};
  const drawing = (): MenuDrawing => (mount === "wrist" || writing?.on === "sheet" ? narrow : desk);

  const plane = (name: string, renderOrder: number) => {
    const material = new THREE.MeshBasicMaterial({ transparent: true, depthTest: false, depthWrite: false });
    const mesh: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial> = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), material);
    mesh.name = name;
    mesh.renderOrder = renderOrder;
    return mesh;
  };
  const sheet = plane("sheet", order);
  const bar = plane("bar", order);
  const piece = plane("forward", order + 1);
  /** Each small picture's canvas, kept from one thing to the next. */
  const cuts = new Map<THREE.Mesh, CanvasRenderingContext2D>();
  const chat = plane("chat", order);
  bar.rotation.x = -BAR_TILT;
  /** On each: the words being typed, and over them what is pointed at, lit, or its slot while it has come forward. */
  const [sheetWords, sheetSpot] = sheetPlaces(sheet);
  const [, barSpot] = sheetPlaces(bar);
  const [chatWords] = sheetPlaces(chat);
  piece.visible = false;
  chat.visible = false;
  chat.rotation.y = -CHAT_TURN;
  // The clock over the sheet's top right corner (ui/clock.ts). Read, never pressed: a ray goes through it.
  const clock = plane("clock", order);
  clock.raycast = () => {};
  const clockG = document.createElement("canvas").getContext("2d")!;
  const clockNow = createClock();
  let clockLayout: ClockLayout | null = null;
  let clockSaid: ClockSays | null = null;
  let clockDrawn = "";
  root.add(sheet, bar, piece, chat, clock);
  const chatCanvas = document.createElement("canvas");
  const chatG = chatCanvas.getContext("2d")!;
  const measureG = document.createElement("canvas").getContext("2d")!;
  const measure = (text: string, f: string) => {
    measureG.font = f;
    return measureG.measureText(text).width;
  };
  /** Which side of the panel is up, or null while it is put away; and what it was last drawn as. */
  let chatSide: ChatSide | null = null;
  let chatLayout: ChatLayout | null = null;
  let chatDrawn = "";
  let chatHot: string | null = null;
  /** Where on the sheet the last ray met it, in the flat menu's pixels: where a press along a song's bar lands. */
  let lastPoint = { x: 0, y: 0 };

  /** Metres to each of the flat menu's pixels, for the mount it is on. */
  const perPx = () => writing && writing.on !== "panel" ? (opts.worn?.() ? SHEET_M.floating / KEY_SHEET.width : KEY_SHEET.perPx) : (drawing().sheetLayout?.workspace ? 1.52 : SHEET_M[mount]) / (drawing().sheetLayout?.width ?? LOOK.sheet.wide);

  const place = () => {
    const d = drawing();
    const L = d.sheetLayout;
    if (!L) return;
    const per = perPx();
    const h = L.height * per;
    sheet.scale.set(L.width * per, h, 1);
    sheet.position.set(0, mount === "wrist" ? 0 : TOP - h / 2, 0);
    if (writing && writing.on !== "panel") {
      // Its middle, sideways, and where the field meets the keys are at the menu's own place (in-front.ts). On the arm it
      // grows upward from the menu's lower edge, which stays where it is (console.ts, `menuFoot`): the keys keep their place.
      const [mesh, at] = writing.on === "sheet" ? [sheet, L] : [chat, chatLayout];
      if (!at?.writing) return;
      mesh.scale.set(at.width * per, at.height * per, 1);
      mesh.position.set(0, (at.height / 2 - (at.height - at.writing.keys[0]!.y)) * per, 0);
      mesh.rotation.y = 0;
      return;
    }
    chat.rotation.y = -CHAT_TURN;
    if (chatLayout) {
      const cw = chatLayout.width * per;
      const ch = chatLayout.height * per;
      chat.scale.set(cw, ch, 1);
      chat.position.set((L.width * per) / 2 + CHAT_GAP + (cw / 2) * Math.cos(CHAT_TURN), TOP - ch / 2, (cw / 2) * Math.sin(CHAT_TURN));
    }
    if (clockLayout) {
      const [cw, ch] = [clockLayout.width * per, clockLayout.height * per];
      // The sheet's own corner, or on a world's workspace that of the panel along its top.
      const top = Math.min(...(L.workspacePanels ?? []).map((p) => p.y));
      const right = L.workspacePanels?.length ? Math.max(...L.workspacePanels.filter((p) => p.y <= top + 1).map((p) => p.x + p.w)) : L.width;
      const over = L.workspacePanels?.length ? top : 0;
      clock.scale.set(cw, ch, 1);
      clock.position.set((right - L.width / 2) * per - cw / 2, sheet.position.y + h / 2 + (LOOK.clock.gap - over) * per + ch / 2, 0);
    }
    const B = d.barLayout;
    if (B && mount === "floating") {
      const bh = B.height * per;
      bar.scale.set(B.width * per, bh, 1);
      bar.position.set(0, TOP - h - BAR_GAP - (bh / 2) * Math.cos(BAR_TILT), 0.03 + (bh / 2) * Math.sin(BAR_TILT));
    }
  };

  /** The clock as it is now: drawn when its minute, or the menu's colours, have changed, and looked at no more than the menu is. */
  const tendClock = (repainted: boolean) => {
    // Away while the sheet is a keyboard's; a panel that is written in keeps its size, and the clock over it.
    clock.visible = !writing || writing.on === "panel";
    const says = clockNow();
    if (says === clockSaid && !repainted) return;
    clockSaid = says;
    const view = controls.view();
    const t = view.theme;
    const as = JSON.stringify([says, t.accent, t.ink, t.glass, t.scale, view.looks]);
    if (as !== clockDrawn) {
      clockDrawn = as;
      clockLayout = layClock(view, says, measure);
      clockG.canvas.width = Math.ceil(clockLayout.width * SCALE);
      clockG.canvas.height = Math.ceil(clockLayout.height * SCALE);
      drawClock(clockG, view, clockLayout, { scale: SCALE, glass: 0.95 });
      paintOn(clock, clockG.canvas);
      place();
    }
  };

  let aimed: string | null = null;
  let lift = 0;
  let pieceFor = "";
  let pieceLifts = false;
  let barShown = false;

  /**
   * The thing pointed at, over the sheet or the bar, whose own picture stays as it is: only this one thing is drawn, on a
   * small canvas, and sent to the graphics chip (trials/menu-row-cost.mjs). `lifts`: it comes forward, and an empty
   * slot is shown in its place. Else it is shown there itself, lit.
   */
  const makePiece = (hit: string, lifts: boolean) => {
    const d = drawing();
    const onBar = hit.startsWith("bar:");
    const id = hit.slice(onBar ? 4 : 6);
    const S = onBar ? null : d.sheetLayout;
    const B = onBar ? d.barLayout : null;
    let box: MenuBox | null = S ? boxAt(S, id, d.rowsScroll) : (B?.keys.find((k) => k.id === id) ?? null);
    if (!box) return false;
    if (onBar) box = { ...box, y: box.y - 6, h: box.h + 6 };
    const view = headsetBar(controls.view());
    const w = S?.writing ? writing?.w : undefined;
    const cut = (mesh: THREE.Mesh, look: { hot?: string; hollow?: string }, by: number) => {
      const g = (cuts.get(mesh) ?? cuts.set(mesh, document.createElement("canvas").getContext("2d")!).get(mesh))!;
      // Whole canvas pixels of the picture under it, so that the two lie true to each other.
      const x = Math.floor((box.x - by) * SCALE) / SCALE;
      const y = Math.floor((box.y - by) * SCALE) / SCALE;
      const part = { x, y, w: Math.ceil((box.x + box.w + by) * SCALE) / SCALE - x, h: Math.ceil((box.y + box.h + by) * SCALE) / SCALE - y };
      g.canvas.width = Math.max(1, Math.round(part.w * SCALE));
      g.canvas.height = Math.max(1, Math.round(part.h * SCALE));
      if (S) drawSheet(g, view, S, { scale: SCALE, glass: 0.95, ...look, rowsScroll: d.rowsScroll, part, ...(w ? { writing: w } : {}) });
      else drawBar(g, view, B!, { scale: SCALE, glass: 0.95, ...look, open: d.section, part });
      return part;
    };
    const from = onBar ? bar : sheet;
    const L = (S ?? B)!;
    const p = cut(from, lifts ? { hollow: id } : { hot: id }, ROUND);
    (onBar ? barSpot : sheetSpot).show(cuts.get(from)!.canvas, p, L);
    if (!lifts) return true;
    const at = cut(piece, { hot: id }, 0);
    paintOn(piece, cuts.get(piece)!.canvas);
    // Where its middle is, on the sheet or the bar, in the console's own space.
    const per = perPx();
    from.updateMatrix();
    piece.position.set((at.x + at.w / 2) / L.width - 0.5, 0.5 - (at.y + at.h / 2) / L.height, 0).applyMatrix4(from.matrix);
    piece.rotation.copy(from.rotation);
    piece.scale.set(at.w * per * 1.03, at.h * per * 1.03, 1);
    piece.userData.normal = new THREE.Vector3(0, 0, 1).applyEuler(from.rotation);
    piece.userData.base = piece.position.clone();
    return true;
  };

  /** The words as they are now, on the sheet or the chat panel: the field alone is drawn, the rest stays as it was sent. */
  const typeIn = (mesh: THREE.Mesh, L: SheetLayout | ChatLayout | null, w: Writing) => {
    if (!L?.writing || (typedAs.w === w && typedAs.L === L)) return;
    typedAs = { w, L };
    const view = headsetBar(controls.view());
    const asks = "asks" in L ? L.asks : undefined;
    const part = fieldPart(asks ? asks.L.writing.field : L.writing.field);
    typed.width = part.w * SCALE;
    typed.height = part.h * SCALE;
    const g = typed.getContext("2d")!;
    if (asks) {
      menuWriting().drawAsk(g, view, asks.L, { scale: SCALE, writing: w, joined: true, part });
      return sheetWords.show(typed, { x: part.x * asks.by, y: asks.y + part.y * asks.by, w: part.w * asks.by, h: part.h * asks.by }, L);
    }
    if (mesh === chat) drawChat(g, view, L as ChatLayout, { scale: SCALE, glass: 0.95, writing: w, part });
    else drawSheet(g, view, L as SheetLayout, { scale: SCALE, glass: 0.95, writing: w, rowsScroll: drawing().rowsScroll, part });
    (mesh === chat ? chatWords : sheetWords).show(typed, part, L);
  };
  const chatTall = () => (opts.worn?.() ? WRITTEN_ON_ARM : CHAT_WRITTEN);
  /** How tall the chat's field is with these words: a line more, and the panel is laid out anew. */
  const chatFieldTall = (w: Writing) => (chatSide ? (layChat(controls.view(), chatSide, { measure, height: chatTall(), width: KEY_SHEET.width, writing: w }).writing?.field.h ?? 0) : 0);

  /** So many lines of what is written in a page's own panel, and it scrolls from there: a row of the menu's shows four. */
  const PANEL_LINES = 3;
  /** One of the menu's fields, for the keyboard to be drawn under (key-sheet.ts). */
  const keySheet = (on: "sheet" | "chat" | "panel"): KeySheet => ({
    get waits() {
      return !!writing && !!opts.waits?.();
    },
    get worn() {
      const on = opts.worn?.();
      return on === "left" || on === "right" ? on : undefined;
    },
    write(typed, end) {
      // A page's own panel shows less of the words, so that more of what is answered stays over them.
      const w = typed && on === "panel" ? { ...typed, most: PANEL_LINES } : typed;
      // Out of sight with its arm, it is written on all the same: as they are, the words are there when it comes up.
      if (w && writing && opts.waits?.()) return void (writing.w = w);
      if (w && !(root.visible && opts.shown())) return;
      const first = !writing && !!w;
      if (first) narrow.section = desk.section;
      writing = w ? { w, on, end: end ?? writing?.end ?? (() => {}), since: writing?.since ?? performance.now(), section: writing?.section ?? desk.section } : null;
      if (!w) asked = null;
      narrow.writing = writing?.on === "sheet" ? w : null;
      desk.writing = writing?.on === "panel" ? w : null;
      narrow.asked = desk.asked = asked?.title ?? null;
      if (first || !w) {
        aimed = chatHot = null;
        chatDrawn = "";
        typedAs = {};
        sheetWords.clear();
        chatWords.clear();
        desk.again();
        narrow.again();
      }
      s.paint(mount);
    },
    get keys(): SheetKeys | null {
      if (!writing || !root.visible || !opts.shown()) return null;
      const { w } = writing;
      const L = on === "chat" ? chatLayout : drawing().sheetLayout;
      const at = L?.writing;
      if (!L || !at) return null;
      const view = controls.view();
      const asks = "asks" in L ? L.asks : undefined;
      if (asks) return { ...at, surface: sheet, width: L.width, height: L.height, round: keyRound(view) * asks.by, caretAt: (x, y) => menuWriting().caretAt(view, "console", measure, asks.L.writing.words, w, x / asks.by, (y - asks.y) / asks.by) };
      return { ...at, surface: on === "chat" ? chat : sheet, width: L.width, height: L.height, round: keyRound(view), caretAt: (x, y) => menuWriting().caretAt(view, on === "chat" ? "panels" : "console", measure, at.words, w, x, y) };
    },
  });
  /**
   * What was typed and not sent, by its field and what that was about (another person's letter is another thing), with what
   * the field held then: there again the next time it is pressed, for the same thing, while that is as it was. It is
   * whoever's typed it, and forgotten as somebody signs in or out.
   */
  const unsent = new Map<string, { words: string; held: string }>();
  let typist = signerKeyNow();
  onSignerKey(() => {
    const now = signerKeyNow();
    if (now === typist) return;
    typist = now;
    unsent.clear();
  });
  const askOn = async (on: "sheet" | "chat", id: string, o: Parameters<AskWords>[0]): Promise<string | null> => {
    const said = await answered(on, id, o);
    return said?.by === "done" ? said.text : null;
  };
  /** The words, and what ended the writing (`PanelAnswer`). `id`: which field they are kept for; `box`: where on the sheet it is. */
  const answered = async (on: "sheet" | "chat" | "panel", id: string, o: Parameters<AskWords>[0], box = id, onText?: (text: string) => void, wanted: () => boolean = () => true): Promise<PanelAnswer | null> => {
    const spot = o.about ? JSON.stringify([id, o.about]) : null;
    const held = o.value ?? "";
    const was = spot ? unsent.get(spot) : undefined;
    const value = was?.held === held ? was.words : o.value;
    const by = typist;
    let left = value ?? "";
    let gaveUp = false;
    const under = keySheet(on);
    const section = desk.section;
    const heard = (words: string) => {
      if (words === left) return;
      left = words;
      onText?.(words);
    };
    // What was kept for it from the last time is news to whoever asked with other words.
    if (left !== held) onText?.(left);
    const text = await opts.ask!({
      ...o, ...(value ? { value } : {}), id: box, gaveUp: () => (gaveUp = true),
      on: { write: (w, end) => (w && heard(w.words), under.write(w, end)), get keys() { return under.keys; }, get waits() { return under.waits ?? false; }, get worn() { return under.worn; }, get there() { return root.visible && opts.shown() && desk.section === section && wanted(); } },
    });
    if (text !== null) heard(text);
    if (spot && by === typist) {
      if (text === null && left.trim() && left !== held) unsent.set(spot, { words: left, held });
      else unsent.delete(spot);
    }
    return text !== null ? { text, by: "done" } : gaveUp ? null : { text: left, by: "left" };
  };
  const ask = (o: PanelAsk): Promise<PanelAnswer | null> | null => {
    if (!opts.ask) return null;
    const { onText, until, ...words } = o;
    if (until?.aborted) return Promise.resolve({ text: o.value ?? "", by: "left" });
    // One field at a time, and the one before hears first.
    writing?.end();
    const on = drawing().sheetLayout?.local ? "panel" : "sheet";
    const mine: NonNullable<typeof asked> = { title: o.title };
    asked = mine;
    const answer = answered(on, o.id ?? "", words, ASKED_BOX, onText, () => asked === mine && !until?.aborted);
    mine.answer = answer;
    const stop = () => {
      if (asked === mine) writing?.end();
    };
    until?.addEventListener("abort", stop);
    void answer.then(() => {
      until?.removeEventListener("abort", stop);
      // Its keys never came: nothing was put up that would have taken it back.
      if (asked === mine && !writing) asked = null;
    });
    return answer;
  };
  /** Who writes on a side of the chat panel, and to whom: the room, their own feed, or the one person. */
  const readers = (side: ChatSide): string => `${signerKeyNow()} ${readersOf(controls, side)}`;
  let writingTo = "";

  /** The chat panel, beside the floating sheet, while a side of it is up and there is a side to show. */
  const paintChat = () => {
    const view = controls.view();
    const sides = chatSides(view);
    if (chatSide && !sides.includes(chatSide)) chatSide = sides[0] ?? null;
    const L = drawing().sheetLayout;
    const w = writing?.on === "chat" ? writing.w : undefined;
    // Another conversation came up, or somebody else signed in: those words weren't for them. They wait where they belong.
    if (w && (!chatSide || readers(chatSide) !== writingTo)) {
      const mine = writing!.since;
      queueMicrotask(() => writing?.since === mine && writing.end());
    }
    const show = !!chatSide && mount === "floating" && !!L && !L.local && writing?.on !== "sheet";
    chat.visible = show;
    if (!show || !chatSide || !L) return;
    const sig = JSON.stringify([chatSide, view.theme, view.chat.version, view.feed.version, view.letters.version, view.letters.suggestion, sides, chatHot, L.height, w ? chatTall() : 0, w ? { ...w, words: "", caret: 0, says: !!w.says } : null, w ? chatFieldTall(w) : 0, Math.floor(Date.now() / 60000)]);
    if (sig === chatDrawn) return w && typeIn(chat, chatLayout, w);
    chatDrawn = sig;
    chatLayout = layChat(view, chatSide, { measure, height: w ? chatTall() : L.height, ...(w ? { width: KEY_SHEET.width, writing: w } : {}) });
    chatCanvas.width = Math.round(chatLayout.width * SCALE);
    chatCanvas.height = Math.round(chatLayout.height * SCALE);
    drawChat(chatG, view, chatLayout, { scale: SCALE, glass: 0.95, hot: chatHot, ...(w ? { writing: w } : {}) });
    paintOn(chat, chatCanvas);
    chatWords.clear();
    typedAs = {};
    place();
    if (chatSide === "room") controls.chat.seen();
    if (chatSide === "letters") controls.letters.seen();
  };
  /** Asked for by the world as a flat menu is: the room's chat, the visitor's feed, a conversation. */
  controls.onSignal((name) => {
    const side: ChatSide | null = name === "toggle:chat" ? "room" : name === "toggle:feed" ? "feed" : name === "open:letters" ? "letters" : null;
    if (!side || !opts.shown()) return;
    // One that is out of sight isn't up: a press brings it, and never puts away what nobody saw.
    const seen = root.visible && chat.visible ? chatSide : null;
    chatSide = name === "open:letters" || seen !== side ? side : null;
    if (chatSide === "feed") controls.feed.opened();
    if (chatSide) opts.open?.();
    s.paint(mount);
    // A tab a page draws itself fills the menu, with no chat beside it: to the Room tab, or another it can stand beside.
    // Not for a conversation: such a tab may show its own (BitAgents').
    if (!chatSide || side === "letters" || !drawing().sheetLayout?.local) return;
    const beside = controls.view().sections.filter((x) => !opts.localPanel?.(x.id));
    const to = beside.find((x) => x.id === "room") ?? beside[0];
    if (!to) return;
    s.section = to.id;
    s.paint(mount);
  });
  /** Words from the kit's keyboard, for where to write in the panel: sent, and anything said of it said. */
  const writeInChat = () => {
    if (!opts.ask || !chatSide) return;
    const view = controls.view();
    const side = chatSide;
    const ask =
      side === "feed"
        ? { title: "Write a post, for anyone to read.", maxLength: view.feed.limit, ...(view.feed.unsent ? { value: view.feed.unsent } : {}) }
        : side === "letters"
          ? { title: `Write to ${view.letters.with}. Only they can read it.`, maxLength: view.letters.limit, multiline: true }
          : { title: "Write to the room.", maxLength: view.chat.limit };
    const about = (writingTo = readers(side));
    void askOn("chat", "chat-write", { ...ask, about, does: side === "feed" ? "Post" : "Send" }).then((text) => {
      if (!text?.trim()) return;
      if (readers(side) !== about) return controls.say("Not sent: who it would go to has changed.");
      const trouble = side === "feed" ? controls.feed.send(text) : side === "letters" ? controls.letters.send(text) : controls.chat.send(text);
      if (trouble) controls.say(trouble);
    });
  };
  const lifts = (dt: number) => {
    // Coming forward, eased, over its time.
    if (piece.visible && piece.userData.base) {
      lift = Math.min(1, lift + dt / FORWARD.takes);
      const eased = 1 - (1 - lift) * (1 - lift);
      piece.position.copy(piece.userData.base as THREE.Vector3).addScaledVector(piece.userData.normal as THREE.Vector3, eased * FORWARD.by);
    }
  };
  let far = Infinity;
  let kept: { L: SheetLayout; rows: number; tabs: number; boxes: PressBox[] } | null = null;
  let keptChat: { L: ChatLayout; boxes: PressBox[] } | null = null;
  let keptBar: { B: NonNullable<MenuDrawing["barLayout"]>; boxes: PressBox[] } | null = null;
  controls.rowsNow?.seenBy((id) => opts.shown() && !!controls.view().sections.find((x) => x.id === desk.section)?.items.some((i) => i.id === id && kindLaid(i) !== "run"));
  const s: SheetMenu = {
    surface: sheet,
    get far() { return far; },
    barWide(presence) {
      const B = drawing().barLayout;
      return presence === "full" && B?.keys.length ? B.width * perPx() : 0;
    },
    get layout() { return drawing().sheetLayout; },
    grabSlider(hit) {
      if (!hit.startsWith("sheet:act:")) return null;
      const d = drawing();
      const L = d.sheetLayout;
      if (!L?.workspace) return null;
      const b = boxAt(L, hit.slice(6), d.rowsScroll);
      const item = b?.item;
      if (!b || !item?.slider) return null;
      const track = sliderTrack(b, item.slider.text?.() ?? "", measure, controls.theme.scale || 1);
      const at = THREE.MathUtils.clamp((lastPoint.x - track.left) / Math.max(1, track.wide), 0, 1);
      sheet.updateWorldMatrix(true, false);
      const direction = new THREE.Vector3().setFromMatrixColumn(sheet.matrixWorld, 0);
      const width = direction.length() * track.wide / L.width;
      return { id: item.id, at, max: item.slider.max(), direction: direction.normalize(), width };
    },
    root,
    get section() {
      return desk.section;
    },
    set section(id: string) {
      desk.openOn(id);
      narrow.openOn(id);
    },
    get scrolled() {
      return drawing().rowsScroll;
    },
    set scrolled(at: number) {
      drawing().rowsScroll = at;
    },
    paint(next) {
      mount = next;
      narrow.writtenMost = opts.worn?.() ? WRITTEN_ON_ARM : null;
      const d = drawing();
      sheet.visible = writing?.on !== "chat";
      const forward = opts.motion();
      const hit = aimed;
      d.aimed = hit?.startsWith("sheet:") ? hit.slice(6) : null;
      d.barAimed = hit?.startsWith("bar:") ? hit.slice(4) : null;
      // Come forward, its place is an empty slot: its words aren't seen twice. Still, for someone who turned movement
      // down: it is lit where it is, as on a flat screen.
      d.hollow = forward ? d.aimed : null;
      d.barHollow = forward ? d.barAimed : null;
      const repainted = d.paint();
      if (repainted) {
        paintOn(sheet, d.sheet);
        if (d.barLayout?.keys.length) paintOn(bar, d.bar);
        sheetWords.clear();
        typedAs = {};
        place();
      }
      tendClock(repainted);
      if (writing && writing.on !== "chat" && !repainted) typeIn(sheet, d.sheetLayout, writing.w);
      paintChat();
      // On a world's workspace the row is lit in its own drawing; the bar under it is the kit's.
      const wantPiece = hit && (hit.startsWith("bar:") || (hit.startsWith("sheet:") && !d.sheetLayout?.workspace && hit !== `sheet:${writing?.w.id}`)) ? hit : "";
      // Drawn anew too where the menu was under it, the same thing still pointed at: its words may have changed (a switch
      // row just pressed reads "on", then "off"). It stays as far forward.
      const other = wantPiece !== pieceFor || forward !== pieceLifts;
      if (other || (wantPiece && repainted)) {
        if (other) lift = 0;
        pieceFor = wantPiece;
        pieceLifts = forward;
        sheetSpot.clear();
        barSpot.clear();
        piece.visible = !!wantPiece && makePiece(wantPiece, forward) && forward;
      }
    },
    pick(raycaster) {
      const d = drawing();
      const L = d.sheetLayout;
      if (!L) return null;
      if (chat.visible && chatLayout) {
        const onChat = raycaster.intersectObject(chat, false)[0];
        if (onChat?.uv) {
          noteHit(raycaster, onChat);
          far = onChat.distance;
          const id = chatAt(chatLayout, onChat.uv.x * chatLayout.width, (1 - onChat.uv.y) * chatLayout.height);
          return id ? `chat:${id}` : "pane";
        }
        if (writing?.on === "chat") return null;
      }
      const onSheet = raycaster.intersectObject(sheet, false)[0];
      if (onSheet?.uv) {
        far = onSheet.distance;
        const x = onSheet.uv.x * L.width;
        const y = (1 - onSheet.uv.y) * L.height;
        // A workspace may have a transparent centre through which the user edits.
        if (L.workspacePanels && !L.workspacePanels.some(p =>
          x >= p.x && x <= p.x+p.w && y >= p.y && y <= p.y+p.h)) return null;
        noteHit(raycaster, onSheet);
        lastPoint = { x, y };
        // What has come forward stays so until the ray is a centimetre clear of it: no flicker as the hand shakes.
        if (aimed?.startsWith("sheet:")) {
          const keep = boxAt(L, aimed.slice(6), d.rowsScroll);
          const clear = (L.workspace ? 0.002 : FORWARD.clear) / perPx();
          if (keep && x >= keep.x - clear && x <= keep.x + keep.w + clear && y >= keep.y - clear && y <= keep.y + keep.h + clear) return aimed;
        }
        const id = d.sheetAt(x, y);
        return id ? `sheet:${id}` : "pane";
      }
      const B = d.barLayout;
      if (barShown && bar.visible && B) {
        const onBar = raycaster.intersectObject(bar, false)[0];
        if (onBar?.uv) {
          noteHit(raycaster, onBar);
          far = onBar.distance;
          const id = d.barAt(onBar.uv.x * B.width, (1 - onBar.uv.y) * B.height);
          return id ? `bar:${id}` : "pane";
        }
      }
      return null;
    },
    boards(worn) {
      const d = drawing();
      const L = d.sheetLayout;
      if (!L) return [];
      const named = (of: string, boxes: PressBox[]) => boxes.map((b) => ({ ...b, id: `${of}:${b.id}` }));
      const board = (surface: THREE.Mesh, size: { width: number; height: number }, boxes: PressBox[]): PressBoard => ({ surface, width: size.width, height: size.height, boxes, menu: true, ...(worn ? { worn } : {}) });
      // Kept until something is laid out anew or slid: this is asked for every frame the menu is up.
      // The field being written in is the keyboard's (key-sheet.ts).
      const others = (boxes: PressBox[]) => (writing ? boxes.filter((b) => b.id !== writing!.w.id && b.id !== "chat-send" && b.id !== "chat-suggestion") : boxes);
      if (kept?.L !== L || kept.rows !== d.rowsScroll || kept.tabs !== L.tabsScroll) kept = { L, rows: d.rowsScroll, tabs: L.tabsScroll, boxes: named("sheet", others(sheetPresses(L, d.rowsScroll))) };
      if (chatLayout && keptChat?.L !== chatLayout) keptChat = { L: chatLayout, boxes: named("chat", others(chatPresses(chatLayout))) };
      if (writing?.on === "chat") return chat.visible && chatLayout ? [board(chat, chatLayout, keptChat!.boxes)] : [];
      const B = d.barLayout;
      if (B && keptBar?.B !== B) keptBar = { B, boxes: named("bar", barPresses(B)) };
      return [
        ...(chat.visible && chatLayout ? [board(chat, chatLayout, keptChat!.boxes)] : []),
        { ...board(sheet, L, kept.boxes), ...(L.workspacePanels ? { areas: L.workspacePanels } : {}) },
        ...(barShown && bar.visible && B ? [board(bar, B, keptBar!.boxes)] : []),
      ];
    },
    aim(hit) {
      if (hit === aimed) return;
      aimed = hit;
      chatHot = hit?.startsWith("chat:") ? hit.slice(5) : null;
      s.paint(mount);
    },
    press(hit) {
      // Another row, a tab: the writing is over, and what was typed waits in its field.
      // Slid along the tabs, it goes on; a song's bar is only where it was on the sheet that was up.
      const d = drawing();
      if (writing && !["sheet:tabs-left", "sheet:tabs-right"].includes(hit)) {
        if (hit === "pane") return;
        const { sheetLayout: L, rowsScroll } = d;
        const first = asked?.answer;
        writing.end();
        // Whoever asked for those words has them before another thing of the page's, pressed, does anything.
        if (first && /^(sheet:(local|act)|bar:act):/.test(hit)) return void first.then(() => s.press(hit));
        if (L && boxAt(L, hit.slice(6), rowsScroll)?.kind === "slider") return;
      }
      if (hit.startsWith("sheet:local:")) {
        const L = d.sheetLayout;
        if (!L?.tabs.find((b) => b.id === hit.slice(6))?.off) L?.local?.press(hit.slice(6), ...(opts.ask ? [{ ask: (o: PanelAsk) => ask(o)! }] : []));
        return;
      }
      if (hit.startsWith("chat:")) {
        const id = hit.slice(5);
        if (id.startsWith("chat-tab:")) chatSide = id.slice(9) as ChatSide;
        else if (id === "chat-close") chatSide = null;
        else if (id === "chat-write") writeInChat();
        // The conversation's suggestion, sent with one press: never without one.
        else if (id === "chat-suggestion") {
          const trouble = controls.letters.take();
          if (trouble) controls.say(trouble);
        }
        // A link someone wrote: the page's way through their Airlock, with the card (ui/chat.ts, `follow`).
        else if (id.startsWith("chat-link:")) {
          const url = chatLayout?.links.find((k) => k.box.id === id)?.url;
          if (url) controls.chat.follow(url);
        }
        if (chatSide === "feed") controls.feed.opened();
        s.paint(mount);
        return;
      }
      const said = pressMenu(controls, d, hit.startsWith("sheet:") ? hit.slice(6) : hit, {
        at: lastPoint,
        ...(opts.ask ? { ask: (o) => askOn("sheet", o.id ?? "", o) } : {}),
        measure,
        section: () => s.section,
        setSection: (id) => (s.section = id),
      });
      if (said === "close") return "close";
      s.paint(mount);
    },
    update(dt, session, next, presence) {
      mount = next;
      barShown = !writing && next === "floating" && s.barWide(presence) > 0;
      bar.visible = barShown;
      // Another tab came up, and nobody pressed one (a question of BitLogin's, a page's own `show`): the writing is over.
      if (writing && writing.on !== "chat" && writing.section !== desk.section) writing.end();
      // The sticks, while a ray is on the sheet: up and down the list, or along the strip of tabs.
      // A page's own panel is still scrolled over its keys.
      if (writing && writing.on !== "panel") return lifts(dt);
      if (aimed && aimed !== "pane" ? aimed.startsWith("sheet:") : aimed === "pane") {
        let x = 0;
        let y = 0;
        for (const source of session?.inputSources ?? []) {
          const axes = heardPad(session, source)?.axes ?? [];
          const sx = axes[2] ?? 0;
          const sy = axes[3] ?? 0;
          if (Math.abs(sx) > Math.abs(x)) x = sx;
          if (Math.abs(sy) > Math.abs(y)) y = sy;
        }
        const d = drawing();
        const L = d.sheetLayout;
        if (L?.local && Math.abs(y) > 0.15) {
          L.local.scroll(lastPoint.x, lastPoint.y, y * dt * 600);
        } else if (L && Math.abs(y) > 0.15 && L.rowsAt) {
          const most = Math.max(0, L.rowsContent - L.rowsAt.h);
          const was = d.rowsScroll;
          d.rowsScroll = Math.max(0, Math.min(most, d.rowsScroll + y * dt * 600));
          if (d.rowsScroll !== was) (controls.signal("menuUsed"), s.paint(mount));
        } else if (L && !L.workspace && Math.abs(x) > 0.3 && aimed?.startsWith("sheet:tab")) {
          d.tabsScroll = Math.max(0, d.tabsScroll + x * dt * 600);
          controls.signal("menuUsed");
          s.paint(mount);
        }
      }
      lifts(dt);
    },
    get writing() {
      return !!writing;
    },
    get writingOnPanel() {
      return writing?.on === "panel";
    },
    ask,
    away() {
      if (!writing) return;
      const { since, end } = writing;
      if (asked || opts.waits?.() || performance.now() - since > ROOM_MADE_MS) return end();
      writing = narrow.writing = null;
      chatDrawn = "";
      desk.again();
    },
    get holding() {
      return aimed !== null && !aimed.startsWith("chat:");
    },
    describe() {
      const view = controls.view();
      const current = view.sections.find((x) => x.id === s.section) ?? view.sections[0];
      return {
        sections: view.sections.map((x) => x.label),
        section: current?.id ?? "",
        buttons: current?.items.filter((i) => i.kind !== "line").map((i) => i.label) ?? [],
        lines: current?.items.filter((i) => i.kind === "line").map((i) => i.label) ?? [],
        note: current?.note ?? "",
        card: current?.card?.title ?? "",
        clock: clock.visible && clockSaid ? `${clockSaid.day} ${clockSaid.time}` : "",
      };
    },
    whereIs(label) {
      const d = drawing();
      const view = controls.view();
      const L = d.sheetLayout;
      const B = d.barLayout;
      if (!L) return null;
      let box: MenuBox | null = null;
      let on: THREE.Mesh = sheet;
      let size = { w: L.width, h: L.height };
      if (label === "clock") {
        root.updateMatrixWorld(true);
        return clock.visible ? (clock.getWorldPosition(new THREE.Vector3()).toArray() as [number, number, number]) : null;
      }
      if (label.startsWith("chat:")) {
        // The chat panel's own: "chat:write", "chat:close", "chat:tab:<side>", "chat:link:<n>" (the nth link drawn).
        if (!chat.visible || !chatLayout) return null;
        const id = `chat-${label.slice(5)}`;
        const b = [...chatLayout.tabs, chatLayout.close, chatLayout.write, ...chatLayout.links.map((k) => k.box)].find((x) => x.id === id) ?? null;
        if (!b) return null;
        root.updateMatrixWorld(true);
        return chat.localToWorld(new THREE.Vector3((b.x + b.w / 2) / chatLayout.width - 0.5, 0.5 - (b.y + b.h / 2) / chatLayout.height, 0)).toArray() as [number, number, number];
      }
      const along = /^(.*)@([\d.]+)$/.exec(label);
      if (along) {
        // A song's bar, at a share of the way along it: "<its words>@0.75".
        const item = view.sections.find((x) => x.id === s.section)?.items.find((i) => i.label === along[1] && i.kind === "slider");
        const b = item ? boxAt(L, `act:${item.id}`, d.rowsScroll) : null;
        if (!item || !b) return null;
        const track = sliderTrack(b, item.slider?.text?.() ?? "", measure, view.theme.scale || 1);
        const x = track.left + Number(along[2]) * track.wide;
        root.updateMatrixWorld(true);
        return sheet.localToWorld(new THREE.Vector3(x / L.width - 0.5, 0.5 - (b.y + b.h - 18) / L.height, 0)).toArray() as [number, number, number];
      }
      if (label.startsWith("bar:")) {
        const words = label.slice(4);
        box = B?.keys.find((k) => (k.lines ?? []).join(" ") === words) ?? null;
        on = bar;
        size = { w: B?.width ?? 1, h: B?.height ?? 1 };
        if (!bar.visible) return null;
      } else if (L.workspace) {
        const fixed = L.tabs.find(b => b.lines?.[0] === label);
        const row = L.rows.find(b => b.item?.label === label);
        box = fixed ?? (row ? boxAt(L,row.id,d.rowsScroll) : null);
      } else if (label === "Close") box = L.close;
      else if (label === "tabs-left" || label === "tabs-right") box = boxAt(L, label, d.rowsScroll);
      else if (L.pin && label === L.pin.lines?.[0]) box = L.pin;
      else {
        const tab = view.sections.find((x) => x.label === label);
        const item = view.sections.find((x) => x.id === s.section)?.items.find((i) => i.label === label && i.kind !== "line");
        const id = tab ? `tab:${tab.id}` : item ? `act:${item.id}` : null;
        box = id ? boxAt(L, id, d.rowsScroll) : null;
      }
      if (!box) return null;
      root.updateMatrixWorld(true);
      const local = new THREE.Vector3((box.x + box.w / 2) / size.w - 0.5, 0.5 - (box.y + box.h / 2) / size.h, 0);
      return on.localToWorld(local).toArray() as [number, number, number];
    },
    get state() {
      return { chat: chat.visible ? (chatSide ?? "") : "", rowsScroll: drawing().rowsScroll, forward: piece.visible ? pieceFor : "", lifted: piece.visible ? Math.round(((piece.userData.base as THREE.Vector3 | undefined)?.distanceTo(piece.position) ?? 0) * 1000) / 1000 : 0 };
    },
    pressLabelled(label) {
      const view = controls.view();
      if (label === "Close") return s.press("sheet:close") === "close";
      const fixed = drawing().sheetLayout;
      const key = fixed?.workspace && fixed.tabs.find(b => b.lines?.[0] === label);
      if (key && key.id !== "close") {
        s.press("sheet:" + key.id);
        return true;
      }
      const tab = view.sections.find((x) => x.label === label);
      if (tab) {
        s.press(`sheet:tab:${tab.id}`);
        return true;
      }
      const current = view.sections.find((x) => x.id === s.section);
      const item = current?.items.find((i) => i.label === label && i.kind !== "line");
      if (!item) return false;
      s.press(`sheet:act:${item.id}`);
      return true;
    },
  };
  return s;
}
