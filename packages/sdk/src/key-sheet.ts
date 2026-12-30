/**
 * What the keyboard in a headset is drawn on (keyboard.ts). Where a menu's field is written in, that is the menu itself: the
 * keys open out of its lower edge, under its own field, on the same sheet (console-sheet.ts). Where a scene asks for words
 * with no menu up, it is a sheet of its own with the menu's look, made here. The keyboard is the same one in both.
 */
import * as THREE from "three";
import { caretAt, drawAsk, keyRound, layAsk, type AskLayout, type MenuPart, type Writing, type WritingPlaces } from "./menu-drawing.js";
import { DEFAULT_THEME } from "./ui/theme.js";
import type { UiView } from "./ui/model.js";
import { paintOn, sheetPlaces } from "./sheet-place.js";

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

export const KEY_SHEET = {
  /** The flat menu's pixels across, and metres to each: 0.65 m wide. */
  width: 480,
  perPx: 0.00135,
} as const;
const KEY_SHEET_SCALE = 2;

/** What of a sheet the words change: the field alone, where the keys and the sheet's size stay as they are. */
export function fieldPart(field: MenuPart): MenuPart {
  const x = Math.floor(field.x * KEY_SHEET_SCALE) / KEY_SHEET_SCALE;
  const y = Math.floor(field.y * KEY_SHEET_SCALE) / KEY_SHEET_SCALE;
  return { x, y, w: Math.ceil(field.w * KEY_SHEET_SCALE) / KEY_SHEET_SCALE, h: Math.ceil(field.h * KEY_SHEET_SCALE) / KEY_SHEET_SCALE };
}

/** The keyboard's own sheet, for words asked for with no menu up. Its middle, sideways, and where its field meets its keys are at 0. */
export function createKeySheet(o: { accent: string; ink: string }): KeySheet & { mesh: THREE.Mesh; title: string; dispose(): void } {
  const plain = { title: "", sections: [], theme: { ...DEFAULT_THEME, accent: o.accent, ink: o.ink } } as unknown as UiView;
  const material = new THREE.MeshBasicMaterial({ transparent: true, toneMapped: false, depthTest: false, depthWrite: false });
  const mesh: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial> = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), material);
  mesh.name = "keyboard-sheet";
  mesh.renderOrder = 32;
  mesh.visible = false;
  const [words] = sheetPlaces(mesh);
  const canvas = document.createElement("canvas");
  const small = document.createElement("canvas");
  const pen = document.createElement("canvas").getContext("2d")!;
  const measure = (text: string, f: string) => ((pen.font = f), pen.measureText(text).width);
  let L: AskLayout | null = null;
  let last: Writing | null = null;
  let drawn = "";
  let view = plain;
  const sheet = {
    mesh,
    title: "",
    write(w: Writing | null) {
      last = w;
      mesh.visible = !!w;
      if (!w) return void (drawn = "");
      view = pageLook?.() ?? plain;
      L = layAsk(view, { measure, width: KEY_SHEET.width, title: sheet.title, writing: w });
      const { words: _w, caret: _c, ...rest } = w;
      const sig = JSON.stringify([rest, !!w.says, sheet.title, view.theme, view.looks, L.height]);
      if (sig !== drawn) {
        drawn = sig;
        canvas.width = L.width * KEY_SHEET_SCALE;
        canvas.height = L.height * KEY_SHEET_SCALE;
        drawAsk(canvas.getContext("2d")!, view, L, { scale: KEY_SHEET_SCALE, writing: w });
        paintOn(mesh, canvas);
        words.clear();
        const keysTall = L.height - L.writing.keys[0]!.y;
        mesh.scale.set(L.width * KEY_SHEET.perPx, L.height * KEY_SHEET.perPx, 1);
        mesh.position.set(0, (L.height / 2 - keysTall) * KEY_SHEET.perPx, 0);
        return;
      }
      const part = fieldPart(L.writing.field);
      small.width = part.w * KEY_SHEET_SCALE;
      small.height = part.h * KEY_SHEET_SCALE;
      drawAsk(small.getContext("2d")!, view, L, { scale: KEY_SHEET_SCALE, writing: w, part });
      words.show(small, part, L);
    },
    get keys(): SheetKeys | null {
      const at = L;
      const w = last;
      if (!at || !w) return null;
      return { ...at.writing, surface: mesh, width: at.width, height: at.height, round: keyRound(view), caretAt: (x, y) => caretAt(view, "console", measure, at.writing.words, w, x, y) };
    },
    dispose() {
      mesh.geometry.dispose();
      material.map?.dispose();
      material.dispose();
    },
  };
  return sheet;
}
