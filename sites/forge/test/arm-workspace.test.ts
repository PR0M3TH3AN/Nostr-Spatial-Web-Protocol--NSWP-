import { expect, it, vi } from "vitest";
import { Group, Vector3, PerspectiveCamera } from "three";
import type { UiSectionView } from "nswp-sdk/ui";
import type { Forge } from "../src/forge.js";
import { armWorkspace } from "../src/arm-workspace.js";
import { railGroups, topGroups } from "../src/workspace.js";
import { Overview } from "../src/overview.js";

it.each([false, true])("keeps desktop controls and complete icon bounds inside the wrist panel, overview %s", (active) => {
  const f = {
    panel: "build",
    mode: "off",
    editing: true,
    showScale: true,
    blockout: { tool: "room", alignment: { mode: "Magnet" } },
    view: { active },
  } as unknown as Forge;
  const sheet = armWorkspace(f, false);
  const keys = [...railGroups, ...topGroups]
    .flatMap(([, keys]) => [...keys])
    .filter((key) => !["Jump", "Bag"].includes(key) && (active || !["Fit", "Walk", "Tilt", "XYZ"].includes(key)));
  const ids = [
    ...keys.map((k) => "arm-" + k.toLowerCase()),
    "fg-free",
    "fg-align",
    "fg-trace",
    ...Array.from({ length: 30 }, (_, i) => "property" + i),
  ];
  const section = { items: ids.map((id) => ({ id, label: id, kind: "button" })) } as unknown as UiSectionView;
  const centres: { x: number; y: number; size: number }[] = [];
  let pos = { x: 0, y: 0 };
  const g = new Proxy(
    {
      measureText: (s: string) => ({ width: s.length * 10 }),
      translate: (x: number, y: number) => {
        pos = { x, y };
      },
      scale: (k: number) => centres.push({ ...pos, size: k * 24 }),
    },
    { get: (o, k) => Reflect.get(o, k) ?? (() => {}) },
  ) as unknown as CanvasRenderingContext2D;
  vi.stubGlobal("Path2D", class {});
  try {
    const draw = (scroll: number) => sheet.draw(g, section, "act:arm-xyz", scroll, () => ({ left: 0, wide: 1 }));
    const { fixed, viewport, content } = draw(0);
    expect(fixed).toHaveLength(keys.length + 4);
    expect(content).toBeGreaterThan(viewport.h);
    // First icon is the decorative project mark. Done is text only.
    expect(centres).toHaveLength(fixed.length);
    for (const [i, a] of fixed.entries()) {
      expect(a.x).toBeGreaterThanOrEqual(4);
      expect(a.y).toBeGreaterThanOrEqual(4);
      expect(a.x + a.w).toBeLessThanOrEqual(sheet.width - 4);
      expect(a.y + a.h).toBeLessThanOrEqual(sheet.height - 4);
      for (const b of fixed.slice(i + 1)) {
        if (a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y)
          throw Error(a.id + " overlaps " + b.id);
      }
      if (a.id === "close") continue;
      const p = centres[i + 1];
      expect(p.x).toBeGreaterThanOrEqual(a.x + 3);
      expect(p.x + p.size).toBeLessThanOrEqual(a.x + a.w - 3);
      expect(p.y).toBeGreaterThanOrEqual(a.y + 3);
      expect(p.y + p.size).toBeLessThanOrEqual(a.y + a.h - 3);
    }
    expect(draw(content - viewport.h).fixed).toEqual(fixed);
  } finally {
    vi.unstubAllGlobals();
  }
});

it("tilts around the centre, levels after a turn, and leaves the viewer still", () => {
  const model = new Group(),
    camera = new PerspectiveCamera(),
    view = new Overview(model);
  camera.position.set(0.5, 1.6, 2);
  view.fit(camera, true);
  const centre = () => model.localToWorld(new Vector3(0, 4, 0));
  const before = centre();
  view.tiltTable();
  expect(centre().distanceTo(before)).toBeLessThan(1e-6);
  expect(view.inclination).toBeGreaterThan(0);
  model.rotateY(0.5);
  view.tiltTable();
  expect(centre().distanceTo(before)).toBeLessThan(1e-6);
  expect(new Vector3(0, 1, 0).applyQuaternion(model.quaternion).y).toBeCloseTo(1);
  expect(camera.position.toArray()).toEqual([0.5, 1.6, 2]);
});
