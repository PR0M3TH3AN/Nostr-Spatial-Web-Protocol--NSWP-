// The card among the stars (crossing-sign.ts; the owner's one crossing, 2026-12-24): one place and one width on the whole way,
// under the far end, and every word of it read in a headset.
import * as THREE from "three";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createCrossing } from "../src/chamber.js";
import { CROSSING_SIGN, layCrossingSign } from "../src/crossing-sign.js";

const measure = (s: string, f: string) => s.length * Number(/(\d+)px/.exec(f)![1]) * (f.startsWith("600") ? 0.58 : 0.54);
const long = "https://gallery.bitblocks.network/rooms/east-wing/the-long-hall-of-pictures-and-the-garden-beyond?from=grove&door=north";
const deg = (rad: number) => (rad * 180) / Math.PI;

describe("its words", () => {
  it("are whole, inside it, and never smaller than capitals of half a degree", () => {
    for (const lines of [["To The Grove", "grove.example", "Your Airlock checks the address next"], ["To The Long Hall of Pictures and the Garden Beyond", long, "Arriving\u2026"], ["Arriving at The Observatory"]]) {
      const { rows, tall, end } = layCrossingSign(measure, lines, 44);
      expect(rows.map((r) => r.text).join("").replaceAll(" ", "")).toBe(lines.join("").replaceAll(" ", ""));
      for (const r of rows) {
        expect(measure(r.text, `${r.bold ? "600 " : ""}${r.px}px x`)).toBeLessThanOrEqual(CROSSING_SIGN.across + 0.01);
        expect(r.y + r.px / 2).toBeLessThanOrEqual(end);
        expect(end + 44 + CROSSING_SIGN.under).toBeLessThanOrEqual(tall + 0.01);
        // Its capitals (0.71 of its size), seen from the eyes: from their foot to their top.
        const m = CROSSING_SIGN.wide / CROSSING_SIGN.px;
        const at = (px: number) => Math.atan((CROSSING_SIGN.below + px * m) / CROSSING_SIGN.away);
        expect(deg(at(r.y + r.px * 0.355) - at(r.y - r.px * 0.355)), r.text).toBeGreaterThan(0.5);
      }
    }
  });

  it("say how it stands as large as the address", () => {
    const { rows } = layCrossingSign(measure, ["The Pump House", "forge.bitblocks.network", "Still getting ready\u2026"]);
    expect(rows[2]!.px).toBeGreaterThanOrEqual(rows[1]!.px);
  });

  it("are on a card of one size, the name on the same line, unless there is more than it holds", () => {
    const a = layCrossingSign(measure, ["Arriving at The Grove", "grove.example"], 44);
    const b = layCrossingSign(measure, ["To The Grove", "grove.example", "Your Airlock checks the address next"]);
    expect([a.tall, b.tall]).toEqual([CROSSING_SIGN.least, CROSSING_SIGN.least]);
    expect(a.rows[0]!.y).toBe(b.rows[0]!.y);
    // BitBrowser's card between the two pages: its middle 0.63 m below the eyes.
    expect(CROSSING_SIGN.below + (CROSSING_SIGN.least * CROSSING_SIGN.wide) / CROSSING_SIGN.px / 2).toBeCloseTo(0.63, 2);
    expect(layCrossingSign(measure, ["To", long, "note"]).tall).toBeLessThan(600);
  });

  it("an address with no end keeps every letter, and the card its size", () => {
    const { rows, tall } = layCrossingSign(measure, ["To", `https://x.example/${"a".repeat(3000)}`, "note"]);
    expect(rows.map((r) => r.text).join("")).toBe(`Tohttps://x.example/${"a".repeat(3000)}`);
    expect(tall).toBeLessThanOrEqual(CROSSING_SIGN.most);
  });
});

describe("its place", () => {
  beforeEach(() => {
    const pen: object = new Proxy(function () {}, { get: (_t, key) => (key === "measureText" ? () => ({ width: 10 }) : () => pen), set: () => true, apply: () => pen });
    vi.stubGlobal("document", { createElement: () => ({ width: 0, height: 0, getContext: () => pen }) });
  });
  afterEach(() => vi.unstubAllGlobals());

  function setup(headset: boolean) {
    const scene = new THREE.Scene(), rig = new THREE.Group(), camera = new THREE.PerspectiveCamera(70, 1.5);
    const eyes = [new THREE.PerspectiveCamera(), new THREE.PerspectiveCamera()];
    camera.position.set(-0.03, 1.6, 0);
    rig.add(camera, ...eyes);
    eyes.forEach((e, i) => e.position.set(i ? 0.03 : -0.03, 1.6, 0));
    rig.position.set(4, 0, 2);
    rig.rotation.y = 0.8;
    scene.add(rig);
    scene.updateMatrixWorld(true);
    let sign: THREE.Mesh<THREE.PlaneGeometry> | null = null;
    const renderer = {
      autoClear: true, shadowMap: {}, xr: { isPresenting: headset, getCamera: () => ({ cameras: eyes }) },
      getClearColor: (v: THREE.Color) => v, getClearAlpha: () => 0, getScissorTest: () => false, setClearColor() {}, clear() {},
      render: (s: THREE.Scene) => { const m = s.children.find((c) => c.name === "nswp-crossing-address"); if (m) sign = m as typeof sign; },
    } as unknown as THREE.WebGLRenderer;
    const crossing = createCrossing({ scene, camera, accent: "#fff", style: "wormhole" });
    /** The card as the eyes have it: degrees below straight ahead of its upper edge, its width, and how far off to a side. */
    const seen = () => {
      crossing.update(1, 0.5);
      sign = null;
      crossing.renderFrame(renderer, () => {});
      if (!sign) return null;
      const m = sign as THREE.Mesh<THREE.PlaneGeometry>;
      m.updateMatrix();
      const { width, height } = m.geometry.parameters;
      const at = (x: number, y: number) => rig.worldToLocal(new THREE.Vector3(x * width, y * height, 0).applyMatrix4(m.matrix)).sub(new THREE.Vector3(headset ? 0 : -0.03, 1.6, 0));
      const top = at(0, 0.5), left = at(-0.5, 0.5), right = at(0.5, 0.5);
      return { below: deg(Math.atan2(-top.y, -top.z)), wide: 2 * deg(Math.atan((right.x - left.x) / 2 / -top.z)), aside: top.x, away: -top.z };
    };
    return { crossing, seen, rig, scene, camera };
  }

  it("in a headset is one, leaving and arriving: 10 degrees under the far end, 18 wide, from between the eyes", async () => {
    const { crossing, seen, rig, scene } = setup(true);
    await crossing.leave({ title: "The Grove", address: "grove.example" });
    const leaving = seen()!;
    expect(leaving.below).toBeCloseTo(10.2, 1);
    expect(leaving.wide).toBeCloseTo(18.6, 1);
    expect(leaving.aside).toBeCloseTo(0, 5);
    expect(leaving.away).toBeCloseTo(2.5, 5);
    crossing.dismiss();
    crossing.arrive({ title: "The Grove", ready: new Promise(() => {}) });
    const arriving = seen()!;
    for (const k of ["below", "wide", "aside", "away"] as const) expect(arriving[k], k).toBeCloseTo(leaving[k], 5);
    // The world puts them where they are to stand while it is up: it goes with them.
    rig.position.set(-20, 3, 9);
    rig.rotation.y = -2;
    scene.updateMatrixWorld(true);
    const after = seen()!;
    for (const k of ["below", "wide", "aside", "away"] as const) expect(after[k], k).toBeCloseTo(leaving[k], 5);
    crossing.dispose();
  });

  it("on a screen is under the far end too, as large as it was", async () => {
    const { crossing, seen } = setup(false);
    await crossing.leave({ title: "The Grove" });
    const s = seen()!;
    expect(s.below).toBeCloseTo(10.2, 1);
    expect(s.wide).toBeCloseTo(2 * deg(Math.atan(0.52 / 1.6)), 5);
    crossing.dispose();
  });

  it("stands where they look when they went in backwards, and over a card with a button stays as it was", async () => {
    const { crossing, seen, camera } = setup(false);
    crossing.coverNow();
    camera.rotation.y = Math.PI;
    camera.updateMatrixWorld(true);
    await crossing.leave({ title: "The Grove" });
    expect(seen()!.away).toBeCloseTo(-1.6, 5);
    camera.rotation.y = 0;
    camera.updateMatrixWorld(true);
    crossing.dismiss();
    await crossing.leave({ title: "The Grove" });
    void crossing.stop();
    // Above the card's own top edge, a metre off: not under the far end.
    expect(seen()!.away).toBeCloseTo(1.05, 2);
    crossing.dispose();
  });
});
