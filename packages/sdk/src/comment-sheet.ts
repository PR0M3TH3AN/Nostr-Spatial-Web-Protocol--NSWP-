/**
 * The comment tool's few buttons and the comment's words (comment-tool.ts), in the menu's own look (ui/sheet-look.ts):
 * dark glass, light edges, a white light on what is pointed at, and the menu's colour only on what is on. One
 * description, drawn twice: as a small card on the page, and in a headset on a canvas low in front of them, under
 * their hands. Neither does anything in a frame while nothing changes.
 */
import * as THREE from "three";
import type { PressBoard } from "./press-boxes.js";
import { noteHit } from "./press-pointer.js";
import { kitBoard } from "./kit-boards.js";
import { ICONS, type IconName } from "./ui/icons.js";
import { SHEET_LOOK } from "./ui/sheet-look.js";
import { addViewCover } from "./view-covers.js";
import type { UiTheme } from "./ui/theme.js";

export interface CommentButton {
  id: string;
  label: string;
  icon?: IconName;
  /** A choice of colour: drawn as that colour, its name read aloud. */
  swatch?: string;
  on?: boolean;
  /** A row of its own, as wide as the card, its label at the left. */
  wide?: boolean;
  /** A second, smaller line under the label. With it, the button is one line of each and never grows with what they say. */
  detail?: string;
  /** The one to press next. */
  main?: boolean;
  /** It loses something: in a headset, never taken by a press beside it. */
  careful?: boolean;
  /** There, and does nothing yet. */
  off?: boolean;
}

export interface CommentSheetView {
  title: string;
  /** The comment's words, on the page a box to write in; left out while pointing. */
  words?: { value: string; most: number; empty: string };
  /** A line about what is happening, or "". */
  note: string;
  buttons: CommentButton[];
}

const sheetRgba = (css: string, a: number): string => {
  const n = parseInt(css.slice(1), 16);
  return `rgba(${n >> 16},${(n >> 8) & 255},${n & 255},${a})`;
};

/** The buttons in their rows, the same on the page and in a headset: the colours in one, then two to a row, one alone where no other stands beside it. */
export function commentButtonRows(buttons: readonly CommentButton[]): { swatches: CommentButton[]; rows: CommentButton[][] } {
  const rows: CommentButton[][] = [];
  const rest = buttons.filter((b) => !b.swatch);
  for (let i = 0; i < rest.length; i++) {
    const [b, next] = [rest[i]!, rest[i + 1]];
    if (b.wide || !next || next.wide) rows.push([b]);
    else {
      rows.push([b, next]);
      i++;
    }
  }
  return { swatches: buttons.filter((b) => b.swatch), rows };
}

// ------------------------------------------------------------------ on the page

export interface CommentCard {
  show(view: CommentSheetView, theme: UiTheme): void;
  hide(): void;
  dispose(): void;
}

/** For this long after a press on the card made its buttons others, one that sends or throws away takes no press. */
const SETTLES_MS = 500;

/** The card on the page. What is typed is told as it is typed (`onWords`), and stays while the card is drawn again. */
export function createCommentCard(o: { onPress(id: string): void; onWords(text: string): void }): CommentCard {
  const host = document.createElement("div");
  host.setAttribute("data-nswp-comment", "");
  const root = host.attachShadow({ mode: "open" });
  const L = SHEET_LOOK;
  const css = `
:host { position: fixed; left: 0; right: 0; bottom: calc(max(12px, env(safe-area-inset-bottom)) + var(--nswp-cover-bottom, 0px)); z-index: 2147482000; pointer-events: none;
  display: grid; justify-items: center; padding: 0 10px; color: var(--ink); font: 500 calc(${L.text.size}px * var(--s)) / ${L.text.line} ${L.text.family}; }
:host([hidden]) { display: none; }
* { box-sizing: border-box; }
/* The menu's own glass, corners and lit top edge (hud.ts, .glass and .sheet). */
section { position: relative; overflow: hidden; pointer-events: auto; -webkit-user-select: none; user-select: none; width: min(100%, ${L.sheet.narrow}px); display: grid; gap: 8px; padding: ${L.rows.pad}px; background: var(--glass); border: 1px solid var(--edge); border-radius: ${L.sheet.corners.map((n) => `${n}px`).join(" ")};
  -webkit-backdrop-filter: blur(12px) saturate(1.25); backdrop-filter: blur(12px) saturate(1.25); }
section::before { content: ""; position: absolute; left: 0; right: 0; top: 0; height: ${L.sheet.top.line}px; pointer-events: none; background: linear-gradient(90deg, transparent, var(--on), transparent); box-shadow: 0 0 ${L.sheet.top.glow}px var(--on); }
h2 { margin: 0; font: inherit; font-weight: 650; }
p { margin: 0; color: var(--soft); }
p:empty { display: none; }
/* A press that slides over the card marks none of its words, only those they write. */
textarea { -webkit-user-select: text; user-select: text; width: 100%; min-height: 64px; resize: vertical; font: inherit; font-size: max(16px, 1em); color: inherit; background: var(--box); border: 1px solid var(--line); border-radius: ${L.field.boxCorners}px; padding: 8px 10px; }
/* Two columns of one width: no button moves or grows with what another one says. */
div { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); gap: ${L.rows.gap}px; }
div div { grid-column: 1 / -1; display: flex; flex-wrap: wrap; }
button { min-width: 0; min-height: 44px; padding: 6px 12px; font: inherit; color: inherit; background: var(--fill); border: 1px solid var(--line); border-radius: ${L.row.corners}px; cursor: pointer; touch-action: manipulation;
  display: inline-flex; gap: 7px; align-items: center; justify-content: center; -webkit-tap-highlight-color: transparent; }
button svg { width: 1.4em; height: 1.4em; fill: none; stroke: currentColor; stroke-width: 1.6; stroke-linecap: round; stroke-linejoin: round; }
button i { width: 22px; height: 22px; border-radius: 50%; border: 1px solid var(--line); }
button.swatch { flex: 0 0 44px; padding: 0; }
button[aria-pressed="true"] { border-color: var(--on); background: var(--onfill); }
button.alone { grid-column: 1 / -1; }
button.wide { justify-content: flex-start; text-align: left; }
button svg { flex: none; }
button span { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; text-align: left; }
button small { display: block; overflow: hidden; text-overflow: ellipsis; font-size: .85em; font-weight: 500; color: var(--soft); }
button.main { font-weight: 650; border-color: var(--strong); }
button:hover:not(:disabled), button:focus-visible, textarea:focus-visible { border-color: var(--ink); outline: 0; box-shadow: 0 0 0 1px var(--ink); }
button:disabled { opacity: .45; cursor: default; }
/* A small phone: no more than half of it is the card's. The box still grows by its corner. */
@media (max-height: 700px) { section { gap: 6px; } textarea { height: 48px; min-height: 48px; } }`;
  // A constructed stylesheet, not a <style> element: a strict content security policy refuses inline styles, and the
  // card then stands unseen behind the world while the pen has the presses (BitPortal's own room, kit 0.181.0).
  try {
    const sheet = new CSSStyleSheet();
    sheet.replaceSync(css);
    root.adoptedStyleSheets = [sheet];
  } catch {
    const style = document.createElement("style");
    style.textContent = css;
    root.append(style);
  }
  const section = document.createElement("section");
  section.setAttribute("aria-label", "Your comment");
  const title = document.createElement("h2");
  const box = document.createElement("textarea");
  const note = document.createElement("p");
  note.setAttribute("role", "status");
  const row = document.createElement("div");
  section.append(title, box, note, row);
  root.append(section);
  host.hidden = true;
  box.addEventListener("input", () => o.onWords(box.value));
  // What is typed here is no key of the world's or the menu's.
  for (const by of ["keydown", "keyup", "keypress", "paste"]) host.addEventListener(by, (e) => (e as KeyboardEvent).key !== "Escape" && e.stopPropagation());
  row.addEventListener("click", (e) => {
    const b = (e.target as Element).closest("button");
    // The second half of a double click on Done never throws the comment away or sends it.
    if (b?.dataset.careful !== undefined && performance.now() - changed < SETTLES_MS) return;
    if (!b?.dataset.id) return;
    pressing = true;
    try {
      o.onPress(b.dataset.id);
    } finally {
      pressing = false;
    }
  });
  let drawn = "";
  /** When a press on the card last made its buttons others, in the page's milliseconds. */
  let changed = -Infinity;
  let pressing = false;
  let ids = "";
  // A line said for a moment never lies over a button: the menu's, or a client's above, stand over the card.
  const uncover = addViewCover(() => (host.hidden ? [] : [section.getBoundingClientRect()]), "card");
  return {
    show(view, t) {
      const wasHidden = host.hidden;
      host.hidden = false;
      const look: Record<string, string> = {
        "--ink": t.ink, "--s": String(t.scale), "--glass": sheetRgba(t.glass, L.glass.fill), "--edge": sheetRgba(t.accent, L.glass.edge), "--soft": sheetRgba(t.ink, 0.78),
        "--line": sheetRgba(t.ink, L.row.edge), "--strong": sheetRgba(t.ink, 0.7), "--box": sheetRgba(t.glass, 0.6), "--fill": sheetRgba(t.ink, L.row.fill), "--on": t.accent, "--onfill": sheetRgba(t.accent, L.row.primaryFill),
      };
      for (const [name, value] of Object.entries(look)) host.style.setProperty(name, value);
      if (!host.isConnected) document.body.append(host);
      title.textContent = view.title;
      note.textContent = view.note;
      const hadBox = !box.hidden && !wasHidden;
      box.hidden = !view.words;
      if (view.words) {
        box.maxLength = view.words.most;
        box.placeholder = view.words.empty;
        box.setAttribute("aria-label", view.words.empty);
        // Never while they type: the box is ahead of what was told, and its caret is theirs.
        if (box.value !== view.words.value) box.value = view.words.value;
        // Ready to write in, at a desk. On a phone that would bring its keyboard up over the place at once.
        if (!hadBox && !matchMedia("(pointer: coarse)").matches) box.focus({ preventScroll: true });
      }
      const next = JSON.stringify(view.buttons);
      if (next === drawn) return;
      drawn = next;
      const now = view.buttons.map((b) => b.id).join();
      if (now !== ids && pressing) changed = performance.now();
      ids = now;
      const held = (root.activeElement as HTMLElement | null)?.dataset.id;
      const { swatches, rows } = commentButtonRows(view.buttons);
      const made = (b: CommentButton, alone = false) => {
          const el = document.createElement("button");
          el.type = "button";
          el.dataset.id = b.id;
          if (b.careful) el.dataset.careful = "";
          el.disabled = !!b.off;
          el.className = [b.swatch ? "swatch" : "", alone ? "alone" : "", b.wide ? "wide" : "", b.main ? "main" : ""].filter(Boolean).join(" ");
          if (b.on !== undefined) el.setAttribute("aria-pressed", String(b.on));
          if (b.swatch) {
            el.setAttribute("aria-label", b.label);
            const dot = document.createElement("i");
            dot.style.background = b.swatch;
            el.append(dot);
          } else {
            if (b.icon) el.append(sheetIcon(b.icon));
            if (b.detail) {
              const both = document.createElement("span");
              const under = document.createElement("small");
              under.textContent = b.detail;
              both.append(b.label, under);
              el.append(both);
            } else el.append(b.label);
          }
          return el;
      };
      const inks = document.createElement("div");
      inks.append(...swatches.map((b) => made(b)));
      row.replaceChildren(...(swatches.length ? [inks] : []), ...rows.flatMap((r) => r.map((b) => made(b, r.length === 1))));
      if (held) row.querySelector<HTMLElement>(`[data-id="${held}"]`)?.focus();
    },
    hide() {
      host.hidden = true;
    },
    dispose() {
      uncover();
      host.remove();
    },
  };
}

function sheetIcon(name: IconName): SVGElement {
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("viewBox", "0 0 24 24");
  svg.setAttribute("aria-hidden", "true");
  const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
  path.setAttribute("d", ICONS[name]);
  svg.append(path);
  return svg;
}

// ------------------------------------------------------------------ in a headset

export const COMMENT_BOARD = { wide: 480, pad: 16, row: 52, gap: 8, swatch: 52, px: 2, tall: 60, metres: 0.46, ahead: 0.6, below: 0.34, tilt: -35, order: 30, foot: -0.2 } as const;

interface BoardBox extends CommentButton {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** Where each button stands on the board. */
export function commentButtonBoxes(buttons: readonly CommentButton[], top: number): { boxes: BoardBox[]; bottom: number } {
  const B = COMMENT_BOARD;
  const boxes: BoardBox[] = [];
  const room = B.wide - B.pad * 2;
  let y = top;
  const { swatches, rows } = commentButtonRows(buttons);
  swatches.forEach((b, i) => boxes.push({ ...b, x: B.pad + i * (B.swatch + B.gap), y, w: B.swatch, h: B.swatch }));
  if (swatches.length) y += B.swatch + B.gap;
  for (const r of rows) {
    const w = (room - B.gap * (r.length - 1)) / r.length;
    const h = r.some((b) => b.detail) ? B.tall : B.row;
    r.forEach((b, i) => boxes.push({ ...b, x: B.pad + i * (w + B.gap), y, w, h }));
    y += h + B.gap;
  }
  return { boxes, bottom: y - B.gap };
}

function sheetWrap(g: CanvasRenderingContext2D, text: string, most: number, lines: number): string[] {
  const out: string[] = [];
  let line = "";
  for (const word of text.split(/\s+/).filter(Boolean)) {
    // A word longer than the line is cut where it must be.
    let rest = word;
    while (line === "" && rest.length > 1 && g.measureText(rest).width > most) {
      let n = rest.length - 1;
      while (n > 1 && g.measureText(rest.slice(0, n)).width > most) n--;
      out.push(rest.slice(0, n));
      rest = rest.slice(n);
    }
    const next = line ? `${line} ${rest}` : rest;
    if (g.measureText(next).width <= most) line = next;
    else {
      if (line) out.push(line);
      line = rest;
    }
  }
  if (line) out.push(line);
  return out.length > lines ? [...out.slice(0, lines - 1), `${out[lines - 1]}…`] : out;
}

export interface CommentBoard {
  readonly group: THREE.Group;
  readonly up: boolean;
  show(view: CommentSheetView, theme: UiTheme): void;
  hide(): void;
  /** Put it low in front of them: as it comes up, and again once they have walked off or turned well away from it. */
  follow(camera: THREE.Camera): void;
  pick(raycaster: THREE.Raycaster): string | null;
  aim(hit: string | null): void;
  press(hit: string): void;
  boards(): PressBoard[];
  dispose(): void;
}

export function createCommentBoard(scene: THREE.Object3D, onPress: (id: string) => void): CommentBoard {
  const B = COMMENT_BOARD;
  const L = SHEET_LOOK;
  const canvas = document.createElement("canvas");
  const g = canvas.getContext("2d")!;
  const group = new THREE.Group();
  group.name = "nswp-comment-board";
  group.visible = false;
  // Over the room, as the menu is, and under their hands, which are drawn after it.
  const material = new THREE.MeshBasicMaterial({ transparent: true, depthTest: false, depthWrite: false, fog: false, toneMapped: false });
  const sheet = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), material);
  sheet.renderOrder = B.order;
  sheet.frustumCulled = false;
  group.add(sheet);
  scene.add(group);
  const unread = kitBoard(group);
  let texture: THREE.CanvasTexture | null = null;
  let boxes: BoardBox[] = [];
  let kept: PressBoard[] = [];
  let height = 0;
  let aimed: string | null = null;
  let now: { view: CommentSheetView; theme: UiTheme } | null = null;
  let drawn = "";
  let placed = false;
  const font = (size: number, weight = 500) => `${weight} ${size}px ${L.text.family}`;

  const paint = () => {
    if (!now) return;
    const { view, theme: t } = now;
    const key = JSON.stringify([view, t, aimed]);
    if (key === drawn) return;
    drawn = key;
    const room = B.wide - B.pad * 2;
    g.font = font(18);
    const words = view.words ? sheetWrap(g, view.words.value || view.words.empty, room - 20, 6) : [];
    g.font = font(15);
    const note = view.note ? sheetWrap(g, view.note, room, 4) : [];
    g.font = font(17, 650);
    const title = sheetWrap(g, view.title, room, 2);
    const wordsTop = B.pad + title.length * 24 + 6;
    const wordsHigh = view.words ? words.length * 26 + 20 : 0;
    const noteTop = wordsTop + (wordsHigh ? wordsHigh + 10 : 0);
    const laid = commentButtonBoxes(view.buttons, noteTop + (note.length ? note.length * 21 + 8 : 0));
    boxes = laid.boxes;
    height = Math.ceil(laid.bottom + B.pad);
    kept = [];
    // A canvas of a new size needs a texture of its own.
    if (canvas.width !== B.wide * B.px || canvas.height !== height * B.px || !texture) {
      canvas.width = B.wide * B.px;
      canvas.height = height * B.px;
      texture?.dispose();
      texture = new THREE.CanvasTexture(canvas);
      texture.colorSpace = THREE.SRGBColorSpace;
      texture.anisotropy = 4;
      if (!material.map) material.needsUpdate = true;
      material.map = texture;
    } else texture.needsUpdate = true;
    sheet.scale.set(B.metres, (B.metres * height) / B.wide, 1);
    // It grows upward: more words or a longer line above move no button under a hand on its way.
    sheet.position.y = B.foot + sheet.scale.y / 2;
    g.setTransform(B.px, 0, 0, B.px, 0, 0);
    g.clearRect(0, 0, B.wide, height);
    const round = (x: number, y: number, w: number, h: number, r: number | number[]) => {
      g.beginPath();
      g.roundRect(x, y, w, h, r);
    };
    // The menu's own glass, corners and lit top edge (menu-drawing.ts).
    round(0.5, 0.5, B.wide - 1, height - 1, [...L.sheet.corners]);
    g.fillStyle = sheetRgba(t.glass, 0.95);
    g.fill();
    g.lineWidth = 1;
    g.strokeStyle = sheetRgba(t.accent, L.glass.edge);
    g.stroke();
    g.save();
    g.clip();
    const lit = g.createLinearGradient(0, 0, B.wide, 0);
    lit.addColorStop(0, sheetRgba(t.accent, 0));
    lit.addColorStop(0.5, t.accent);
    lit.addColorStop(1, sheetRgba(t.accent, 0));
    g.fillStyle = lit;
    g.shadowColor = t.accent;
    g.shadowBlur = L.sheet.top.glow * B.px;
    g.fillRect(L.sheet.corners[0], 0, B.wide - 2 * L.sheet.corners[0], L.sheet.top.line);
    g.restore();
    g.textBaseline = "middle";
    g.textAlign = "left";
    g.fillStyle = t.ink;
    g.font = font(17, 650);
    title.forEach((line, i) => g.fillText(line, B.pad, B.pad + 12 + i * 24));
    if (view.words) {
      round(B.pad, wordsTop, room, wordsHigh, L.field.boxCorners);
      g.strokeStyle = sheetRgba(t.ink, L.field.boxEdge);
      g.stroke();
      g.font = font(18);
      g.fillStyle = sheetRgba(t.ink, view.words.value ? 1 : 0.6);
      words.forEach((line, i) => g.fillText(line, B.pad + 10, wordsTop + 23 + i * 26));
    }
    g.font = font(15);
    g.fillStyle = sheetRgba(t.ink, 0.8);
    note.forEach((line, i) => g.fillText(line, B.pad, noteTop + 10 + i * 21));
    for (const b of boxes) {
      const hot = aimed === `cm:${b.id}` && !b.off;
      g.globalAlpha = b.off ? 0.45 : 1;
      round(b.x, b.y, b.w, b.h, L.row.corners);
      g.fillStyle = b.on ? sheetRgba(t.accent, L.row.primaryFill) : sheetRgba(t.ink, L.row.fill);
      g.fill();
      g.lineWidth = 1;
      g.strokeStyle = b.on ? t.accent : sheetRgba(t.ink, b.main ? 0.7 : L.row.edge);
      g.stroke();
      if (hot) {
        g.fillStyle = sheetRgba(t.ink, L.aimed.fill);
        g.fill();
        g.lineWidth = L.aimed.line;
        g.strokeStyle = sheetRgba(t.ink, L.aimed.edge);
        g.stroke();
      }
      if (b.swatch) {
        g.beginPath();
        g.arc(b.x + b.w / 2, b.y + b.h / 2, 14, 0, Math.PI * 2);
        g.fillStyle = b.swatch;
        g.fill();
      } else {
        g.fillStyle = t.ink;
        g.font = font(17, b.main ? 650 : 500);
        if (b.wide) {
          const most = b.w - 28;
          const mid = b.y + b.h / 2;
          g.fillText(sheetWrap(g, b.label, most, 1)[0] ?? "", b.x + 14, b.detail ? mid - 11 : mid, most);
          if (b.detail) {
            g.font = font(15);
            g.fillStyle = sheetRgba(t.ink, 0.8);
            g.fillText(sheetWrap(g, b.detail, most, 1)[0] ?? "", b.x + 14, mid + 12, most);
          }
        } else {
          g.textAlign = "center";
          const mid = b.y + b.h / 2;
          g.fillText(b.label, b.x + b.w / 2, b.detail ? mid - 11 : mid, b.w - 16);
          if (b.detail) {
            g.font = font(15);
            g.fillStyle = sheetRgba(t.ink, 0.8);
            g.fillText(sheetWrap(g, b.detail, b.w - 16, 1)[0] ?? "", b.x + b.w / 2, mid + 12, b.w - 16);
          }
          g.textAlign = "left";
        }
      }
      g.globalAlpha = 1;
    }
  };

  const eye = new THREE.Vector3();
  const facing = new THREE.Vector3();
  const to = new THREE.Vector3();
  const api: CommentBoard = {
    group,
    get up() {
      return group.visible;
    },
    show(view, theme) {
      now = { view, theme };
      if (!group.visible) placed = false;
      group.visible = true;
      paint();
    },
    hide() {
      group.visible = false;
      aimed = null;
    },
    follow(camera) {
      if (!group.visible) return;
      eye.setFromMatrixPosition(camera.matrixWorld);
      facing.setFromMatrixColumn(camera.matrixWorld, 2).negate().setY(0);
      if (facing.lengthSq() < 1e-4) return; // looking straight up or down: no way ahead to put it
      facing.normalize();
      to.copy(group.position).sub(eye).setY(0);
      if (placed && to.length() < 1.1 && to.normalize().dot(facing) > 0.35) return;
      placed = true;
      group.position.copy(eye).addScaledVector(facing, B.ahead);
      group.position.y -= B.below;
      group.rotation.set(THREE.MathUtils.degToRad(B.tilt), Math.atan2(-facing.x, -facing.z), 0, "YXZ");
      group.updateMatrixWorld(true);
    },
    pick(raycaster) {
      if (!group.visible) return null;
      const hit = raycaster.intersectObject(sheet, false)[0];
      if (!hit?.uv) return null;
      noteHit(raycaster, hit);
      const [x, y] = [hit.uv.x * B.wide, (1 - hit.uv.y) * height];
      return `cm:${boxes.find((b) => x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h)?.id ?? ""}`;
    },
    aim(hit) {
      if (hit === aimed) return;
      aimed = hit;
      if (group.visible) paint();
    },
    press(hit) {
      const b = boxes.find((k) => hit === `cm:${k.id}`);
      if (b && !b.off) onPress(b.id);
    },
    boards() {
      if (!group.visible) return [];
      if (!kept.length)
        kept = [{ surface: sheet, width: B.wide, height, menu: true, boxes: boxes.map((b) => ({ id: `cm:${b.id}`, x: b.x, y: b.y, w: b.w, h: b.h, ...(b.careful ? { careful: true } : {}), ...(b.off ? { off: true } : {}) })) }];
      return kept;
    },
    dispose() {
      unread();
      group.removeFromParent();
      sheet.geometry.dispose();
      material.dispose();
      texture?.dispose();
    },
  };
  return api;
}
