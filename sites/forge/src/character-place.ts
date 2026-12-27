import * as T from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { chrPath, chrRise, chrStairs, chrTread, chrLever } from "./character-course.js";

// The path and its tread edges are drawn from the same dimensions used for contacts.
export function chrPlace() {
  const group = new T.Group(),
    pieces: T.BufferGeometry[] = [];
  function plank(x: number, y: number, z: number, w: number, h: number, d: number, color: number, tilt = 0) {
    const geo = new T.BoxGeometry(w, h, d),
      tint = new T.Color(color);
    const pos = geo.attributes.position,
      colors = new T.BufferAttribute(new Float32Array(pos.count * 3), 3);
    for (let i = 0; i < pos.count; i++) {
      const factor = pos.getY(i) > 0 ? 1 : 0.52;
      colors.setXYZ(i, tint.r * factor, tint.g * factor, tint.b * factor);
    }
    geo.setAttribute("color", colors);
    geo.deleteAttribute("uv");
    geo.rotateX(-tilt).translate(x, y, z);
    pieces.push(geo);
  }
  const oak = 0x885036,
    brass = 0xd99b50,
    slate = 0x394658;
  for (let i = 1; i < chrPath.length; i++) {
    const [z, y] = chrPath[i - 1],
      [end, top] = chrPath[i];
    const slope = Math.atan2(top - y, end - z);
    plank(
      0,
      (top + y) / 2 - 0.1 * Math.cos(slope),
      (end + z) / 2 + 0.1 * Math.sin(slope),
      16,
      0.2,
      Math.hypot(top - y, end - z),
      i % 2 ? 0x789a89 : 0x8daa92,
      slope,
    );
  }
  for (let i = 0; i < 6; i++) {
    const z = chrStairs + i * chrTread,
      top = (i - 5) * chrRise;
    plank(0, top - 0.32, z + chrTread / 2, 16, 0.64, chrTread, i % 2 ? 0x938474 : 0xb39e85);
    plank(0, top - 0.019, z - 0.001, 16, 0.035, 0.002, brass);
  }
  plank(0, -0.12, 4, 16, 0.24, 8, 0xab997f);
  // A workbench and a brass handle. Nothing is toggled by the reaching hand.
  plank(0, 0.78, 1.75, 1, 0.075, 0.38, oak);
  for (const x of [-0.4, 0.4]) {
    plank(x, 0.38, 1.75, 0.075, 0.76, 0.29, slate);
    plank(x, 0.05, 1.75, 0.12, 0.1, 0.42, oak);
  }
  plank(0, 0.25, 1.75, 0.8, 0.06, 0.08, oak);
  plank(chrLever.x, 0.85, chrLever.z, 0.2, 0.07, 0.18, brass);
  plank(chrLever.x, 0.95, chrLever.z, 0.035, 0.17, 0.035, slate);
  plank(chrLever.x, chrLever.y, chrLever.z, 0.115, 0.053, 0.057, 0xc84c33);
  const merged = mergeGeometries(pieces)!;
  for (const piece of pieces) piece.dispose();
  const surface = new T.Mesh(merged, new T.MeshLambertMaterial({ vertexColors: true }));
  surface.receiveShadow = true;
  group.add(surface);
  return {
    group,
    dispose() {
      group.removeFromParent();
      surface.geometry.dispose();
      surface.material.dispose();
    },
  };
}

export function chrSun(span: number) {
  const sun = new T.DirectionalLight(0xffeed7, 2.2);
  sun.position.set(4, 7, 3);
  sun.castShadow = true;
  Object.assign(sun.shadow.camera, { left: -span, right: span, top: span, bottom: -span, near: 0.1, far: 22 });
  sun.shadow.camera.updateProjectionMatrix();
  sun.shadow.mapSize.set(1024, 1024);
  sun.shadow.normalBias = 0.004;
  sun.shadow.bias = -0.00018;
  sun.shadow.radius = 2;
  return sun;
}
