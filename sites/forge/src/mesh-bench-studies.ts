// Worker only. Keep the studies editable, including their unapplied smoothing.
import { empty, face, point, type Mesh, type V } from "./mesh/core.js";
import { MeshDesk } from "./mesh/edit.js";
import { chair, hand } from "./mesh/studies.js";

export type Study = "Chair" | "Hand" | "Mug";

export function study(name: Study): Mesh {
  if (name !== "Mug") return new MeshDesk().preview(name === "Chair" ? chair() : hand());

  // A thrown cup. Follow the profile from under the foot, over the rolled
  // lip and down inside. Leave two sockets for a continuous strap handle.
  const m = empty(), sides = 20;
  const glaze = { color: 0x367896, material: "Glaze" };
  const slip = { color: 0xf7dbac, material: "Slip" };
  const profile = [
    [32, 0], [37, 0], [38, 4], [38, 7], [43, 9], [46, 18],
    [48, 31], [49, 46], [50, 65], [50, 82], [50, 97], [50, 111],
    [51, 116], [50, 119], [45, 119], [44, 116], [45, 110],
    [45, 84], [44, 62], [43, 40], [40, 21], [34, 13], [28, 12],
  ];
  const rings = profile.map(([r, y]) => Array.from({ length: sides }, (_, i) => {
    const angle = (i - .5) * 2 * Math.PI / sides;
    return point(m, [r * Math.cos(angle), y, r * Math.sin(angle)]);
  }));
  const sockets: number[][] = [];
  for (let j = 0; j + 1 < rings.length; j++) {
    for (let i = 0; i < sides; i++) {
      const k = (i + 1) % sides;
      const v = [rings[j][i], rings[j + 1][i], rings[j + 1][k], rings[j][k]];
      if (i === sides / 2 && (j === 6 || j === 9)) sockets.push(v);
      else face(m, v, j === 3 || j >= 12 ? slip : glaze);
    }
  }
  face(m, rings[0], slip);
  face(m, rings.at(-1)!.slice().reverse(), slip);

  // Cross sections roll from up to out to down along the crook.
  let previous = sockets[0];
  function bridge(next: number[]) {
    for (let i = 0; i < 4; i++) {
      const k = (i + 1) % 4;
      face(m, [previous[i], previous[k], next[k], next[i]], glaze);
    }
    previous = next;
  }
  for (const [x, y, dx, dy, width] of [
    [-54, 39, 0, 6, 7], [-66, 41, 2, 5, 6], [-77, 50, 5, 3, 6],
    [-80, 69, 6, 0, 6], [-77, 85, 5, -4, 6], [-67, 91, 1, -6, 7], [-55, 90, 0, -6, 7],
  ]) {
    const corner = (s: number, z: number): V => [x + s * dx, y + s * dy, z];
    bridge([corner(-1, width), corner(1, width), corner(1, -width), corner(-1, -width)].map(p => point(m, p)));
  }
  const [a, b, c, d] = sockets[1];
  bridge([b, a, d, c]);
  m.modifiers.push(["smooth", 1]);
  return m;
}
