/**
 * How a laser on something held is seen: a red dot on what its line meets, and its beam, which in clear air is next to
 * nothing and shows in fog, dust and rain. It lights nothing: the dot is laid on what is there. Which lasers are on and
 * where their lenses are is held-lamp.ts's; what a line meets, play.ts's.
 *
 * A world with weather its fog doesn't say (rain, dust in the air) says how much of a beam shows there itself, from 0
 * to 1: `scene.userData.nswpBeams`.
 */
import * as THREE from "three";
import { dotAt, throughFog } from "./bullets.js";

/** How wide the dot is close by, in metres, and the least it may be, in dots of the screen; how far one is looked for,
 * and somebody else's, and in what pieces, one a picture; the most that are drawn, and the pictures from where one search
 * for its dot begins to where the next does: more of them where a search takes long, so that it comes to about `cost`
 * milliseconds a picture (half of what all of a laser may take), but never more than `apart` milliseconds of them, or
 * than it has pieces. `aside`: no beam goes to a dot further off the gun's own way than this cosine (30 degrees). */
export const LASER = { dot: 0.003, least: 1.5, beam: 0.0016, far: 300, others: 60, pieces: [60, 130, 210], clear: 0.02, most: 4, looks: 3, cost: 0.25, apart: 170, aside: 0.87 } as const;

/** Pictures until the next search begins, where one takes `search` milliseconds in all and a picture comes every `picture`. */
export const laserWait = (search: number, picture: number): number =>
  Math.max(LASER.looks, Math.min(Math.ceil(search / LASER.cost), Math.floor(LASER.apart / Math.max(1, picture))));

/**
 * How much of a gun's own turn its laser goes with, from 0 to 1, by how many radians its lens points elsewhere than at
 * rest. A shot's small kick (1.5 degrees) is none of it: the dot is where the bullet goes. A reload's is all of it.
 */
export const laserTurn = (off: number): number => THREE.MathUtils.smoothstep(THREE.MathUtils.radToDeg(off), 2, 8);

const ROUND = 16;
/** Of a dot, from its middle out: how far, how white and how much of it is there. */
const RINGS = [
  [0, 0.75, 1],
  [0.7, 0.25, 1],
  [1, 0, 0.8],
  [1.5, 0, 0.16],
  [3.4, 0, 0],
] as const;
const RED = [1, 0.035, 0.02] as const;

export interface LaserSeen {
  readonly dot: THREE.Mesh;
  readonly beam: THREE.Mesh;
  /** From its lens to what it meets, or as far as `LASER.far` with `lands` false: then no dot. */
  draw(lens: THREE.Vector3, to: THREE.Vector3, lands: boolean, camera: THREE.PerspectiveCamera, presenting: boolean, scene: THREE.Scene): void;
  hide(): void;
  dispose(): void;
}

let dotShape: THREE.BufferGeometry | null = null;
function roundDot(): THREE.BufferGeometry {
  if (dotShape) return dotShape;
  const at: number[] = [];
  const color: number[] = [];
  const index: number[] = [];
  RINGS.forEach(([far, white, there], r) => {
    for (let k = 0; k < ROUND; k++) {
      const a = (k / ROUND) * Math.PI * 2;
      at.push(Math.cos(a) * far, Math.sin(a) * far, 0);
      color.push(...RED.map((c) => c + (1 - c) * white), there);
      if (!r) continue;
      const [p, q] = [(r - 1) * ROUND, r * ROUND];
      const n = (k + 1) % ROUND;
      index.push(p + k, q + k, q + n, p + k, q + n, p + n);
    }
  });
  dotShape = new THREE.BufferGeometry();
  dotShape.setAttribute("position", new THREE.Float32BufferAttribute(at, 3));
  dotShape.setAttribute("color", new THREE.Float32BufferAttribute(color, 4));
  dotShape.setIndex(index);
  return dotShape;
}

const unseenByRays = <M extends THREE.Mesh>(mesh: M): M => {
  mesh.frustumCulled = false;
  mesh.userData.nswpNoHit = true;
  mesh.raycast = () => {};
  mesh.visible = false;
  return mesh;
};

export function createLaserSeen(scene: THREE.Scene): LaserSeen {
  const ink = { vertexColors: true, transparent: true, depthWrite: false, toneMapped: false, fog: false } as const;
  const dot = unseenByRays(new THREE.Mesh(roundDot(), new THREE.MeshBasicMaterial({ ...ink })));
  // Over what it lies on, and over the marks there.
  dot.renderOrder = 6;
  const shape = new THREE.BufferGeometry();
  // Along it: its lens, half a metre on, where it passes the eye and a little before and after that, and its end; across
  // it: nothing, its middle, nothing.
  const ALONG = 6;
  const position = new THREE.BufferAttribute(new Float32Array(ALONG * 3 * 3), 3);
  const color = new THREE.BufferAttribute(new Float32Array(ALONG * 3 * 3), 3);
  shape.setAttribute("position", position);
  shape.setAttribute("color", color);
  shape.setIndex([0, 1, 2, 3, 4].flatMap((i) => [0, 1].flatMap((k) => [i * 3 + k, i * 3 + k + 1, i * 3 + k + 3, i * 3 + k + 1, i * 3 + k + 4, i * 3 + k + 3])));
  const beam = unseenByRays(new THREE.Mesh(shape, new THREE.MeshBasicMaterial({ ...ink, blending: THREE.AdditiveBlending, side: THREE.DoubleSide })));
  scene.add(dot, beam);
  const [eye, p, side, way] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
  return {
    dot,
    beam,
    draw(lens, to, lands, camera, presenting, world) {
      camera.getWorldPosition(eye);
      const one = dotAt(camera, presenting);
      const far = eye.distanceTo(to);
      dot.visible = lands;
      if (lands) {
        // A little toward the eye, so that it lies on what it lies on, whichever way that faces.
        dot.position.copy(to).addScaledVector(p.copy(eye).sub(to).normalize(), Math.min(0.02, 0.002 + far * 0.0008));
        dot.lookAt(eye);
        dot.scale.setScalar(Math.max(LASER.dot, far * one * LASER.least) / 2);
        // Also right before a picture, when three has worked out where everything is already.
        dot.updateMatrixWorld();
        (dot.material as THREE.MeshBasicMaterial).opacity = throughFog(world.fog, far);
      }
      // As much of it as the air throws back: by how much of the light ten metres of it take.
      const said = Number(world.userData.nswpBeams) || 0;
      const air = Math.min(1, LASER.clear + (1 - throughFog(world.fog, 10)) * 2.5 + said * 0.5) * 0.6;
      beam.visible = true;
      way.copy(to).sub(lens);
      const length = way.length();
      // It is as wide as a dot of the screen where it is seen, so it is thinnest where it passes nearest: somebody else's
      // comes by close, and would be a broad band there with nothing between its lens and an end far off.
      const by = Math.min(length, Math.max(0, p.copy(eye).sub(lens).dot(way) / (length || 1)));
      const off = p.copy(lens).addScaledVector(way, by / (length || 1)).distanceTo(eye);
      const along = [0, Math.min(0.5, length / 2), by - off, by, by + off, length].map((x) => Math.min(length, Math.max(0, x)) / (length || 1)).sort((a, b) => a - b);
      along.forEach((f, i) => {
        p.copy(lens).addScaledVector(way, f);
        const far = p.distanceTo(eye);
        const wide = Math.max(LASER.beam, far * one * 1.2);
        side.copy(eye).sub(p).cross(way).normalize().multiplyScalar(wide);
        // One dot wide at the least, and then as much fainter as it is thinner than that.
        const bright = air * Math.min(1, (LASER.beam / wide) * 3) * (i === ALONG - 1 && !lands ? 0 : throughFog(world.fog, far));
        for (const k of [-1, 0, 1]) {
          const at = i * 3 + k + 1;
          position.setXYZ(at, p.x + side.x * k, p.y + side.y * k, p.z + side.z * k);
          const b = k ? 0 : bright;
          color.setXYZ(at, RED[0] * b, RED[1] * b, RED[2] * b);
        }
      });
      position.needsUpdate = color.needsUpdate = true;
    },
    hide() {
      dot.visible = beam.visible = false;
    },
    dispose() {
      dot.removeFromParent();
      beam.removeFromParent();
      (dot.material as THREE.Material).dispose();
      shape.dispose();
      (beam.material as THREE.Material).dispose();
    },
  };
}
