import * as T from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { chrNames } from "./character-examples.js";
import type { ChrCompany, ChrOrder, ChrVisitor } from "./character-company.js";

export function chrResidents(room: ChrCompany, visitors: ChrVisitor[]) {
  const places = [
    [-1.1, 0.84],
    [0.48, 0.4],
    [-2.28, -0.85],
    [-0.24, 2.15],
    [1.85, 0.08],
    [0, -1.38],
  ];
  const orders: ChrOrder[] = [];
  chrNames.forEach((name, i) => {
    const [x, z] = places[i];
    orders.push({ do: "put", name, at: { x, z, y: 0, yaw: -x * 0.18 } });
    if (name !== "villager") orders.push({ do: "mode", id: i + 1, mode: name === "dog" ? "follow" : "roam" });
  });
  const result = room.run(orders, visitors[0].session, visitors, false);
  if (!result.ok) throw Error(result.error);
}

// A twelve-metre enclosed garden. All flower beds, rails and posts sit
// outside the walkable lawn. One combined surface for the static scenery.
export function chrYard() {
  const shapes: T.BufferGeometry[] = [];
  let seed = 870;
  function rand() {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  }
  function shape(g: T.BufferGeometry, x: number, y: number, z: number, color: number, contrast = 0.3) {
    const p = g.attributes.position,
      shade = new T.Color(color);
    const c = new T.BufferAttribute(new Float32Array(p.count * 3), 3);
    g.computeBoundingBox();
    const low = g.boundingBox!.min.y,
      height = g.boundingBox!.max.y - low;
    for (let i = 0; i < p.count; i++) {
      const t = 1 - contrast * (1 - (p.getY(i) - low) / Math.max(0.001, height));
      c.setXYZ(i, shade.r * t, shade.g * t, shade.b * t);
    }
    g.setAttribute("color", c);
    g.deleteAttribute("uv");
    shapes.push(g.translate(x, y, z));
  }
  const grass = new T.PlaneGeometry(44, 44, 112, 112).rotateX(-Math.PI / 2);
  shape(grass, 0, 0, 0, 0x91aa67);
  const p = grass.attributes.position,
    c = grass.attributes.color;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i),
      z = p.getZ(i),
      d = Math.max(Math.abs(x), Math.abs(z));
    const mix = 0.9 + 0.055 * Math.sin(x * 2 - z) + rand() * 0.06 - Math.min(0.32, Math.max(0, d - 4.5) * 0.2);
    c.setXYZ(i, c.getX(i) * mix, c.getY(i) * mix, c.getZ(i) * mix);
  }
  for (let side = 0; side < 4; side++) {
    const angle = (side * Math.PI) / 2,
      cs = Math.cos(angle),
      sn = Math.sin(angle);
    function put(g: T.BufferGeometry, x: number, y: number, z: number, color: number) {
      shape(g.rotateY(angle), cs * x + sn * z, y, cs * z - sn * x, color);
    }
    for (let i = -4; i < 4; i++) {
      const x = i * 1.6;
      put(new T.BoxGeometry(0.15, 1, 0.15), x, 0.5, -6.4, 0x865136);
      put(new T.CylinderGeometry(0.045, 0.128, 0.15, 4).rotateY(0.785), x, 1.075, -6.4, 0x644032);
      for (const y of [0.35, 0.78]) put(new T.BoxGeometry(1.6, 0.105, 0.07), x + 0.8, y, -6.4, 0xb37a4d);
    }
    for (let i = 0; i < 26; i++) {
      const x = -6.3 + i * 0.49;
      put(
        new T.SphereGeometry(1, 9, 6).scale(0.7, 0.42 + rand() * 0.83, 0.8),
        x,
        0.4,
        -7.1,
        rand() < 0.5 ? 0x42634a : 0x537446,
      );
      put(new T.BoxGeometry(0.48, 0.065, 0.24), x, 0.027, -5.94, rand() < 0.5 ? 0xc4b695 : 0xb6a388);
      for (let j = 0; j < 3; j++) {
        const px = x + rand() * 0.32,
          h = 0.16 + rand() * 0.24;
        put(new T.SphereGeometry(1, 6, 4).scale(0.19, h, 0.17), px, 0.025, -6.18, 0x6a8e4e);
        put(
          new T.SphereGeometry(0.058, 6, 4).scale(1, 0.8, 1),
          px,
          h + 0.02,
          -6.16,
          [0xffca60, 0xf6f1d0, 0xda745d, 0xafa1d2][Math.floor(rand() * 4)],
        );
      }
    }
    for (let i = 0; i < 8; i++) {
      const x = rand() * 30 - 15;
      put(new T.SphereGeometry(1, 14, 8).scale(7, 2 + rand() * 4, 5), x, -1, -16 - rand() * 4, 0x779788);
    }
  }
  const g = mergeGeometries(shapes)!;
  for (const piece of shapes) piece.dispose();
  const mesh = new T.Mesh(g, new T.MeshLambertMaterial({ vertexColors: true }));
  mesh.receiveShadow = mesh.castShadow = true;
  return {
    mesh,
    dispose() {
      mesh.removeFromParent();
      mesh.material.dispose();
      g.dispose();
    },
  };
}
