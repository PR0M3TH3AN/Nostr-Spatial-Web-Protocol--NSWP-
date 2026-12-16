/**
 * The meter's live card: with `?meter=live` in a world's address, a small card in view in the headset says what each
 * frame draws, against the kit's budget (`DRAW_BUDGET`, core's meter.ts): draw calls and triangles for each eye, red
 * where over, and the shader programs, textures and frame time beside them. For the world's maker, never a visitor:
 * without `?meter=live` none of this is made, and nothing runs (addViewControls makes it only when the meter says so).
 *
 * It rides on the camera, up and to the left of the middle of the view, over everything (no depth test): the numbers
 * change as the visitor looks round, so it goes where they look. It is painted again four times a second at most, and
 * only when its words change, with the most each eye drew since it was last painted: a budget is a most, not a mean.
 *
 * Its own draws (one a view, `drawnIn`) and its canvas's texture are left out of what it and the meter's report count
 * (addViewControls takes them off): the counts are the world's and the kit's, as they are without the card. Its shader program may be one
 * more, where no other plain textured thing in the world has made it already.
 */
import * as THREE from "three";
import { DRAW_BUDGET, type MeterSeen } from "@nswp/core";

export const METER_CARD = {
  /** Where, in the camera's own space (metres): up and to the left of the middle of the view, a little way out. */
  at: [-0.2, 0.13, -0.7] as const,
  /** How wide, in metres, and its canvas in pixels. */
  wide: 0.22,
  px: { w: 512, h: 208 },
  /** Painted again no sooner than this after the last time. */
  everyMs: 250,
  /** Drawn after the menu (30) and the said line (35), before the hands (40). */
  order: 36,
} as const;

/** One row of the card: its words, and whether it is over the budget (painted red). */
export interface MeterCardRow {
  text: string;
  over: boolean;
}

/** A count in few letters: 980, 12.3k, 1.2M. */
export function shortCount(n: number): string {
  if (!Number.isFinite(n)) return "?";
  const a = Math.abs(n);
  if (a >= 1e6) return `${(n / 1e6).toFixed(a >= 1e7 ? 0 : 1)}M`;
  if (a >= 1e4) return `${Math.round(n / 1e3)}k`;
  if (a >= 1e3) return `${(n / 1e3).toFixed(1)}k`;
  return String(Math.round(n));
}

/** The card's words for what was seen (the most since it was last painted). */
export function meterCardRows(seen: MeterSeen): MeterCardRow[] {
  const b = seen.budget ?? DRAW_BUDGET;
  const both = seen.views > 1 ? ` (${seen.views} views: ` : "";
  const rows: MeterCardRow[] = [
    { text: `Draws ${seen.eye.draws} an eye${both ? `${both}${shortCount(seen.calls)})` : ""} / ${b.draws}`, over: seen.eye.over.draws },
    { text: `Triangles ${shortCount(seen.eye.tris)} an eye${both ? `${both}${shortCount(seen.triangles)})` : ""} / ${shortCount(b.tris)}`, over: seen.eye.over.tris },
  ];
  const more = [
    seen.programs !== undefined ? `programs ${seen.programs}` : "",
    seen.textures !== undefined ? `textures ${seen.textures}` : "",
    seen.frameMs !== null ? `${seen.frameMs.toFixed(1)} ms` : "",
  ].filter(Boolean);
  if (more.length) rows.push({ text: more.join(" · "), over: false });
  rows.push({ text: `Budget at the ${b.at}, an ${b.per}. This card left out.`, over: false });
  return rows;
}

export interface MeterCard {
  object: THREE.Mesh;
  /** A frame's counts from the meter (`onLive`): kept, and painted when it is time. */
  show(seen: MeterSeen, now?: number): void;
  /** Hidden until the next frame's counts (the session ended). */
  hide(): void;
  /** The card's own draws in the renderer's frame `frame` (`renderer.info.render.frame`), to leave out of the counts. */
  drawnIn(frame: number): number;
  /** The words painted now (for tests). */
  readonly rows: MeterCardRow[];
}

/** The card, on `camera` (which must be in the scene: the kit's worlds keep it in the rig). */
export function createMeterCard(camera: THREE.Object3D, o: { canvas?: () => HTMLCanvasElement } = {}): MeterCard {
  const canvas = o.canvas?.() ?? document.createElement("canvas");
  canvas.width = METER_CARD.px.w;
  canvas.height = METER_CARD.px.h;
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  const material = new THREE.MeshBasicMaterial({ map: texture, transparent: true, depthTest: false, depthWrite: false, toneMapped: false });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(METER_CARD.wide, (METER_CARD.wide * METER_CARD.px.h) / METER_CARD.px.w), material);
  mesh.name = "nswp-meter-card";
  mesh.position.set(...METER_CARD.at);
  mesh.renderOrder = METER_CARD.order;
  mesh.frustumCulled = false;
  mesh.visible = false;
  camera.add(mesh);
  // Its own draws, by the renderer's frame: one a view.
  let drawnFrame = -1;
  let drawn = 0;
  mesh.onAfterRender = (renderer) => {
    const f = renderer.info.render.frame;
    if (f !== drawnFrame) {
      drawnFrame = f;
      drawn = 0;
    }
    drawn++;
  };
  // The most seen since it was last painted, the latest programs and textures, and the longest frame.
  let most: MeterSeen | null = null;
  let paintedAt = -Infinity;
  let painted = "";
  let rows: MeterCardRow[] = [];
  const paint = (next: MeterCardRow[]) => {
    const g = canvas.getContext("2d") as CanvasRenderingContext2D | null;
    if (!g) return;
    const { w, h } = METER_CARD.px;
    g.clearRect(0, 0, w, h);
    g.fillStyle = "rgba(10,12,18,0.82)";
    g.beginPath();
    g.roundRect?.(0, 0, w, h, 18);
    g.fill();
    g.textBaseline = "top";
    next.forEach((row, i) => {
      const last = i === next.length - 1;
      g.font = last ? "20px system-ui, sans-serif" : i < 2 ? "bold 34px system-ui, sans-serif" : "26px system-ui, sans-serif";
      g.fillStyle = row.over ? "#ff5a5a" : last ? "#9aa4b2" : "#e8ecf2";
      g.fillText(row.text, 20, 16 + i * 46, w - 40);
    });
    texture.needsUpdate = true;
  };
  return {
    object: mesh,
    show(seen, now = performance.now()) {
      if (!most) most = { ...seen, eye: { ...seen.eye } };
      else {
        const draws = Math.max(most.eye.draws, seen.eye.draws);
        const tris = Math.max(most.eye.tris, seen.eye.tris);
        const b = seen.budget ?? DRAW_BUDGET;
        most = {
          ...seen,
          calls: Math.max(most.calls, seen.calls),
          triangles: Math.max(most.triangles, seen.triangles),
          views: Math.max(most.views, seen.views),
          frameMs: seen.frameMs === null ? most.frameMs : Math.max(most.frameMs ?? 0, seen.frameMs),
          eye: { draws, tris, over: { draws: draws > b.draws, tris: tris > b.tris } },
        };
      }
      mesh.visible = true;
      if (now - paintedAt < METER_CARD.everyMs) return;
      paintedAt = now;
      const next = meterCardRows(most);
      most = null;
      const words = next.map((r) => `${r.over ? "!" : ""}${r.text}`).join("\n");
      if (words === painted) return;
      painted = words;
      rows = next;
      paint(next);
    },
    hide() {
      mesh.visible = false;
      most = null;
    },
    drawnIn: (frame) => (frame === drawnFrame ? drawn : 0),
    get rows() {
      return rows;
    },
  };
}
