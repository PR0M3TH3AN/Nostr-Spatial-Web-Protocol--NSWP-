/**
 * The keyboard's own sheet (key-sheet.ts says when), with the menu's look: made with the keyboard, and in its file.
 */
import * as THREE from "three";
import { fieldPart, KEY_SHEET, KEY_SHEET_SCALE, keyLookOfPage, type KeySheet, type SheetKeys } from "./key-sheet.js";
import { keyRound, type AskLayout, type Writing } from "./menu-drawing.js";
import { caretAt, drawAsk, layAsk } from "./menu-writing.js";
import { paintOn, sheetPlaces } from "./sheet-place.js";
import type { UiView } from "./ui/model.js";
import { DEFAULT_THEME } from "./ui/theme.js";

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
      view = keyLookOfPage() ?? plain;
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
