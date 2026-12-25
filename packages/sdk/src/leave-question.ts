/**
 * "Something here isn't saved yet. Go anyway?" Asked before one of the kit's own ways out (a door, home, the main
 * place, a link) takes somebody from a place where leaving would cost them something they made. The browser's own
 * "Leave site?" never comes through those (keep-open.ts), and in a headset it couldn't be answered where they stand.
 *
 * On a flat screen it is a dialog of the page's, which the keyboard and a screen reader know. In a headset it is a
 * panel ahead of them, pressed like every other. "Stay" comes first and is what everything else means too: Escape,
 * the panel's cross, going into VR or out of it.
 *
 *   const question = createLeaveQuestion({ panels, camera, flat: () => !renderer.xr.isPresenting });
 *   const why = leaveWhy(cfg.leavingCosts?.());            // asked fresh, at the press
 *   if (!why || (await question.ask(why))) go();
 */
import * as THREE from "three";
import type { Panel, Panels } from "./panels.js";
import type { PressBox } from "./press-boxes.js";

export const LEAVE_ASKS = {
  title: "Before you go",
  why: "Something here isn't saved yet.",
  ask: "Go anyway?",
  stay: "Stay",
  go: "Go",
  /** A reason a world gives is cut at this many characters. */
  most: 140,
  /** "Go" does nothing for this long: the second half of a double press isn't an answer. */
  restMs: 400,
} as const;

/** What a world says of leaving now, as the sentence to show: its own, or the kit's for a plain yes. Null: nothing to ask. */
export function leaveWhy(cost: boolean | string | null | undefined): string | null {
  if (cost === true) return LEAVE_ASKS.why;
  const said = typeof cost === "string" ? cost.replace(/\s+/g, " ").trim() : "";
  return said ? (said.length > LEAVE_ASKS.most ? said.slice(0, LEAVE_ASKS.most - 1).trimEnd() + "…" : said) : null;
}

export interface LeaveQuestionOptions {
  panels: Panels;
  camera: THREE.PerspectiveCamera;
  /** Whether they are out of a headset now. */
  flat: () => boolean;
  accent?: string;
  ink?: string;
  /** Called as it comes up, before anything is shown: what is held (keys, a walk) is let go of here. */
  onOpen?: () => void;
  now?: () => number;
}

export interface LeaveQuestion {
  readonly open: boolean;
  /** The sentence asked about, while it is open. */
  readonly why: string | null;
  /** True where they pressed "Go". Asked again while it is open, the one before is answered "Stay". */
  ask(why: string): Promise<boolean>;
  /** Put it away, as "Stay" does. */
  close(): void;
  /** Where a button of the headset's panel is, for a test to point at. */
  pointOf(id: "stay" | "go"): THREE.Vector3 | null;
  dispose(): void;
}

const ASK_BOARD = { width: 640, pad: 36, line: 46, font: 34, row: 84, gap: 20, scale: 2, metres: 0.62 } as const;
const askFont = (weight: number) => `${weight} ${ASK_BOARD.font}px system-ui, sans-serif`;

/** The panel's words in lines that fit it, and its two buttons under them. */
export function layLeaveQuestion(why: string, measure: (text: string) => number): { height: number; lines: { text: string; y: number }[]; boxes: PressBox[] } {
  const B = ASK_BOARD;
  const wide = B.width - B.pad * 2;
  const lines: { text: string; y: number }[] = [];
  let y = B.pad;
  for (const part of [why, LEAVE_ASKS.ask]) {
    let row = "";
    for (const word of part.split(" ")) {
      let rest = word;
      // One word wider than the panel is cut, so nothing runs over its edge.
      while (measure(rest) > wide && rest.length > 1) {
        if (row) (lines.push({ text: row, y }), (y += B.line), (row = ""));
        let n = rest.length - 1;
        while (n > 1 && measure(rest.slice(0, n)) > wide) n--;
        lines.push({ text: rest.slice(0, n), y });
        y += B.line;
        rest = rest.slice(n);
      }
      const longer = row ? `${row} ${rest}` : rest;
      if (measure(longer) <= wide) row = longer;
      else (lines.push({ text: row, y }), (y += B.line), (row = rest));
    }
    if (row) (lines.push({ text: row, y }), (y += B.line));
    y += 10;
  }
  y += B.gap;
  const w = (wide - B.gap) / 2;
  const boxes: PressBox[] = [
    { id: "stay", x: B.pad, y, w, h: B.row },
    { id: "go", x: B.pad + w + B.gap, y, w, h: B.row, careful: true },
  ];
  return { height: y + B.row + B.pad, lines, boxes };
}

export function createLeaveQuestion(o: LeaveQuestionOptions): LeaveQuestion {
  const now = o.now ?? (() => performance.now());
  const accent = o.accent ?? "#7fd8ff";
  const ink = o.ink ?? "#eef6ff";
  let live: { why: string; end: (go: boolean) => void; pointOf: (id: "stay" | "go") => THREE.Vector3 | null } | null = null;

  const onPage = (why: string, answer: (go: boolean) => void): (() => void) => {
    const dialog = document.createElement("dialog");
    dialog.setAttribute("aria-label", LEAVE_ASKS.title);
    Object.assign(dialog.style, { width: "min(88vw, 400px)", boxSizing: "border-box", padding: "22px", border: "1px solid #3a4452", borderRadius: "14px", background: "#0d131c", color: ink, font: "17px/1.45 system-ui, sans-serif" });
    const words = [why, LEAVE_ASKS.ask].map((text, i) => {
      const p = document.createElement("p");
      p.textContent = text;
      Object.assign(p.style, { margin: i ? "0 0 20px" : "0 0 4px", overflowWrap: "anywhere" });
      return p;
    });
    const row = document.createElement("div");
    Object.assign(row.style, { display: "grid", gridTemplateColumns: "1fr 1fr", gap: "12px" });
    const button = (label: string, first: boolean, act: () => void) => {
      const b = document.createElement("button");
      b.type = "button";
      b.textContent = label;
      Object.assign(b.style, { font: "inherit", fontWeight: first ? "700" : "500", minHeight: "48px", borderRadius: "9px", border: `1px solid ${first ? accent : "#4a5565"}`, background: first ? accent : "none", color: first ? "#0d131c" : ink, cursor: "pointer" });
      b.addEventListener("click", act);
      return b;
    };
    const stay = button(LEAVE_ASKS.stay, true, () => answer(false));
    row.append(stay, button(LEAVE_ASKS.go, false, () => answer(true)));
    dialog.addEventListener("cancel", (e) => {
      e.preventDefault();
      answer(false);
    });
    dialog.append(...words, row);
    document.body.append(dialog);
    dialog.showModal();
    stay.focus();
    return () => {
      dialog.close();
      dialog.remove();
    };
  };

  const ahead = (why: string, answer: (go: boolean) => void): { away: () => void; pointOf: (id: "stay" | "go") => THREE.Vector3 | null } => {
    const B = ASK_BOARD;
    const canvas = typeof OffscreenCanvas === "function" ? new OffscreenCanvas(8, 8) : document.createElement("canvas");
    const g = canvas.getContext("2d") as OffscreenCanvasRenderingContext2D | null;
    const L = layLeaveQuestion(why, (t) => (g ? ((g.font = askFont(500)), g.measureText(t).width) : t.length * B.font * 0.55));
    canvas.width = B.width * B.scale;
    canvas.height = Math.round(L.height * B.scale);
    if (g) {
      g.scale(B.scale, B.scale);
      g.fillStyle = "#0d131c";
      g.fillRect(0, 0, B.width, L.height);
      g.textBaseline = "top";
      g.textAlign = "left";
      g.fillStyle = ink;
      g.font = askFont(500);
      for (const l of L.lines) g.fillText(l.text, B.pad, l.y);
      g.textAlign = "center";
      g.textBaseline = "middle";
      for (const b of L.boxes) {
        const first = b.id === "stay";
        g.beginPath();
        g.roundRect(b.x, b.y, b.w, b.h, 14);
        // Light words on both: the light laid over a pointed-at button would wash dark ones out.
        g.fillStyle = first ? "#34465c" : "#1b2431";
        g.fill();
        g.strokeStyle = first ? accent : "#5b6879";
        g.lineWidth = first ? 4 : 2;
        g.stroke();
        g.fillStyle = ink;
        g.font = askFont(first ? 700 : 500);
        g.fillText(first ? LEAVE_ASKS.stay : LEAVE_ASKS.go, b.x + b.w / 2, b.y + b.h / 2);
      }
    }
    const texture = new THREE.CanvasTexture(canvas as never);
    texture.colorSpace = THREE.SRGBColorSpace;
    const parts = L.boxes.map((b): PressBox => ({ ...b, x: b.x / B.width, y: b.y / L.height, w: b.w / B.width, h: b.h / L.height }));
    o.camera.updateMatrixWorld(true);
    const head = new THREE.Vector3().setFromMatrixPosition(o.camera.matrixWorld);
    const toward = new THREE.Vector3(0, 0, -1).transformDirection(o.camera.matrixWorld);
    toward.y = 0;
    if (toward.lengthSq() < 1e-6) toward.set(0, 0, -1);
    toward.normalize();
    const panel: Panel = o.panels.open(
      {
        kind: "custom",
        title: LEAVE_ASKS.title,
        texture,
        aspect: B.width / L.height,
        onPress(x, y) {
          const on = parts.find((b) => x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h);
          if (on) answer(on.id === "go");
        },
        buttons: () => parts,
        onClose: () => answer(false),
      },
      { keep: false, over: true, place: { position: [head.x + toward.x, head.y - 0.12, head.z + toward.z], yaw: THREE.MathUtils.radToDeg(Math.atan2(-toward.x, -toward.z)) || 0, pitch: 0, width: B.metres } },
    );
    return {
      away: () => {
        panel.close();
        texture.dispose();
      },
      pointOf(id) {
        const body = panel.group.children.find((c) => c.name.endsWith(":body"));
        const b = parts.find((p) => p.id === id)!;
        return body ? body.localToWorld(new THREE.Vector3(b.x + b.w / 2 - 0.5, 0.5 - (b.y + b.h / 2), 0)) : null;
      },
    };
  };

  return {
    get open() {
      return !!live;
    },
    get why() {
      return live?.why ?? null;
    },
    ask(why) {
      live?.end(false);
      return new Promise((done) => {
        const at = now();
        let over = false;
        let away: () => void = () => {};
        const end = (go: boolean) => {
          if (over) return;
          over = true;
          live = null;
          away();
          done(go);
        };
        const answer = (go: boolean) => {
          if (go && now() - at < LEAVE_ASKS.restMs) return;
          end(go);
        };
        // Open from here on, so that what lets go of the mouse for it knows why.
        const mine = { why, end, pointOf: (_id: "stay" | "go") => null as THREE.Vector3 | null };
        live = mine;
        o.onOpen?.();
        if (o.flat()) {
          if (document.pointerLockElement) document.exitPointerLock();
          away = onPage(why, answer);
        } else {
          const shown = ahead(why, answer);
          away = shown.away;
          mine.pointOf = shown.pointOf;
        }
      });
    },
    close: () => live?.end(false),
    pointOf: (id) => live?.pointOf(id) ?? null,
    dispose: () => live?.end(false),
  };
}
