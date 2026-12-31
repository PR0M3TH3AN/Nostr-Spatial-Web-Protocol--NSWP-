/**
 * What the keyboard in a headset is drawn on (keyboard.ts). Where a menu's field is written in, that is the menu itself: the
 * keys open out of its lower edge, under its own field, on the same sheet (console-sheet.ts). Where a scene asks for words
 * with no menu up, it is a sheet of its own with the menu's look (own-key-sheet.ts). The keyboard is the same one in both.
 */
import type * as THREE from "three";
import type { MenuPart, Writing, WritingPlaces } from "./menu-drawing.js";
import type { UiView } from "./ui/model.js";

/** What a sheet is written on with, and what it can ask of the keyboard. */
export interface KeySheet {
  /** Show the field as it stands now; null: the writing is over. `end` puts the keyboard away, for a press elsewhere on the sheet. */
  write(w: Writing | null, end?: () => void): void;
  /** Where its keys are; null while it isn't in view, and then the keyboard goes on on a sheet of its own. */
  readonly keys: SheetKeys | null;
  /** Its menu is out of sight with the arm that wears it: the keyboard waits for it with the words, and nothing presses it. */
  readonly waits?: boolean;
  /** False once what was asked for is out of sight before its keys had come: they don't come up for it then (keyboard-late.ts). */
  readonly there?: boolean;
  /** The arm that wears the menu: it presses none of its keys. */
  readonly worn?: "left" | "right" | undefined;
}

export interface SheetKeys extends WritingPlaces {
  surface: THREE.Mesh;
  /** The sheet's size, in the units the keys are placed in. */
  width: number;
  height: number;
  /** How round its keys are, in the same. */
  round: number;
  /** Where in the words a point on them is. */
  caretAt(x: number, y: number): number;
}

let pageLook: (() => UiView) | null = null;
/** The page's menu, whose colours and shapes a sheet of keys without a menu takes too. */
export function setKeyLookOfPage(look: () => UiView): void {
  pageLook = look;
}
export const keyLookOfPage = (): UiView | null => pageLook?.() ?? null;

export const KEY_SHEET = {
  /** The flat menu's pixels across, and metres to each: 0.65 m wide. */
  width: 480,
  perPx: 0.00135,
} as const;
export const KEY_SHEET_SCALE = 2;

/** What of a sheet the words change: the field alone, where the keys and the sheet's size stay as they are. */
export function fieldPart(field: MenuPart): MenuPart {
  const x = Math.floor(field.x * KEY_SHEET_SCALE) / KEY_SHEET_SCALE;
  const y = Math.floor(field.y * KEY_SHEET_SCALE) / KEY_SHEET_SCALE;
  return { x, y, w: Math.ceil(field.w * KEY_SHEET_SCALE) / KEY_SHEET_SCALE, h: Math.ceil(field.h * KEY_SHEET_SCALE) / KEY_SHEET_SCALE };
}
