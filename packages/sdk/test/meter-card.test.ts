/** The meter's live card (meter-card.ts): its words against the budget, painted seldom, its own draws left out. */
import { describe, expect, it } from "vitest";
import * as THREE from "three";
import { DRAW_BUDGET, drawsPerEye, type MeterSeen } from "@nswp/core";
import { createMeterCard, meterCardRows, METER_CARD, shortCount } from "../src/meter-card.js";

const seen = (calls: number, triangles: number, views = 2, more: Partial<MeterSeen> = {}): MeterSeen => ({
  calls,
  triangles,
  views,
  programs: 23,
  textures: 41,
  frameMs: 13.9,
  eye: drawsPerEye(calls, triangles, views),
  budget: DRAW_BUDGET,
  ...more,
});

/** A canvas with a 2D context that only counts its paintings: no DOM here. */
function madeUpCanvas() {
  let paints = 0;
  const texts: string[] = [];
  const g = new Proxy({} as Record<string, unknown>, {
    get: (t, k) => {
      if (k === "clearRect") return () => void paints++;
      if (k === "fillText") return (text: string) => void texts.push(text);
      if (k in t) return t[k as string];
      return () => {};
    },
    set: (t, k, v) => ((t[k as string] = v), true),
  });
  const canvas = { width: 0, height: 0, getContext: () => g } as unknown as HTMLCanvasElement;
  return { canvas, paints: () => paints, texts };
}

describe("the meter's live card", () => {
  it("says each eye's draws and triangles against the budget, red where over", () => {
    const rows = meterCardRows(seen(196, 24_500));
    expect(rows[0]).toEqual({ text: "Draws 98 an eye (2 views: 196) / 50", over: true });
    expect(rows[1]).toEqual({ text: "Triangles 12k an eye (2 views: 25k) / 100k", over: false });
    expect(rows[2]!.text).toBe("programs 23 · textures 41 · 13.9 ms");
    expect(rows.at(-1)!.text).toBe("Budget at the arrival, an eye. This card left out.");
    expect(meterCardRows(seen(40, 1200, 1))[0]).toEqual({ text: "Draws 40 an eye / 50", over: false });
  });

  it("writes counts short", () => {
    expect([980, 1234, 12_345, 100_000, 1_234_567, 23_000_000].map(shortCount)).toEqual(["980", "1.2k", "12k", "100k", "1.2M", "23M"]);
  });

  it("is hidden until the meter's first counts, paints the most since the last time no more than four times a second, and only when its words change", () => {
    const camera = new THREE.PerspectiveCamera();
    const c = madeUpCanvas();
    const card = createMeterCard(camera, { canvas: () => c.canvas });
    expect(card.object.parent).toBe(camera);
    expect(card.object.visible).toBe(false);
    expect(card.object.renderOrder).toBe(METER_CARD.order);
    card.show(seen(60, 1000), 0);
    expect(card.object.visible).toBe(true);
    expect(c.paints()).toBe(1);
    // A frame of 196 between paintings is the one painted, not the last frame's 60.
    card.show(seen(196, 1000), 100);
    card.show(seen(60, 1000), 200);
    expect(c.paints()).toBe(1);
    card.show(seen(60, 1000), 300);
    expect(c.paints()).toBe(2);
    expect(card.rows[0]).toMatchObject({ text: expect.stringContaining("Draws 98 an eye"), over: true });
    // The same words again: not painted.
    card.show(seen(60, 1000), 600);
    card.show(seen(60, 1000), 900);
    expect(c.paints()).toBe(3);
    card.show(seen(60, 1000), 1200);
    expect(c.paints()).toBe(3);
    card.hide();
    expect(card.object.visible).toBe(false);
  });

  it("counts its own draws in the renderer's frame, one a view, so they are left out", () => {
    const card = createMeterCard(new THREE.PerspectiveCamera(), { canvas: () => madeUpCanvas().canvas });
    const renderer = { info: { render: { frame: 7 } } } as unknown as THREE.WebGLRenderer;
    const after = () => card.object.onAfterRender(renderer, new THREE.Scene(), new THREE.PerspectiveCamera(), card.object.geometry, card.object.material as THREE.Material, null);
    expect(card.drawnIn(7)).toBe(0);
    after();
    after();
    expect(card.drawnIn(7)).toBe(2);
    expect(card.drawnIn(6)).toBe(0);
    (renderer.info.render as { frame: number }).frame = 8;
    after();
    expect(card.drawnIn(8)).toBe(1);
  });
});
