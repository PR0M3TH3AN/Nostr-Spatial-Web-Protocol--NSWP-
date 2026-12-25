/**
 * How comments look in the world they were made in (comment-tool.ts): the lines of the one in hand, and a pin for each
 * that waits. All of it is one mesh with one plain material, so it is one draw, and none at all with no comments. The
 * shape is made again only when something changes; a line being drawn adds its own few numbers to it. Nothing is
 * done for it in a frame.
 *
 * Seen by its maker alone: it is in this page's scene and nothing of it is said to anyone.
 */
import * as THREE from "three";
import type { SpatialComment } from "@nswp/core";

/** A few plain colours, the Forge's own first four. */
export const COMMENT_COLOURS: readonly { name: string; hex: string }[] = [
  { name: "Amber", hex: "#ffbb32" },
  { name: "Aqua", hex: "#1beaff" },
  { name: "Rose", hex: "#ff4380" },
  { name: "White", hex: "#ffffff" },
];

/** A line's width as a share of how far off it was drawn from, and its least and most, in metres. A pin's height, likewise. */
export const COMMENT_INK = { width: { of: 0.005, least: 0.005, most: 0.4 }, pin: { of: 0.05, least: 0.09, most: 3 } } as const;

type InkSeen = Pick<SpatialComment, "view" | "anchorMm" | "weight">;
const inkFar = (c: InkSeen): number => Math.hypot(...c.view.positionMm.map((v, i) => v - c.anchorMm[i]!)) / 1000;
const inkSize = (far: number, s: { of: number; least: number; most: number }) => Math.min(s.most, Math.max(s.least, far * s.of));
/** How wide a comment's lines are, in metres. It follows from the comment alone, so it is the same whenever it is drawn. */
export const commentWidth = (c: InkSeen): number => inkSize(inkFar(c), COMMENT_INK.width) * c.weight;
export const commentPinHeight = (c: InkSeen): number => inkSize(inkFar(c), COMMENT_INK.pin);
/** Where a waiting comment's pin has its head, in the world: what a press on it meets, and how large that is. */
export function commentPinHead(c: InkSeen, into: THREE.Sphere): THREE.Sphere {
  const h = commentPinHeight(c);
  into.center.set(c.anchorMm[0] / 1000, c.anchorMm[1] / 1000 + h * 0.8, c.anchorMm[2] / 1000);
  into.radius = h * 0.32;
  return into;
}

const inkBall = new THREE.OctahedronGeometry(1, 1);

export interface CommentInk {
  readonly mesh: THREE.Mesh;
  /** Show these: a pin for each of `waiting`, and the lines of the one in `hand`. */
  show(waiting: readonly SpatialComment[], hand: SpatialComment | null): void;
  /** One more point of the line being drawn, the last of `hand`'s. */
  add(point: THREE.Vector3): void;
  /** Beneath the keyboard while it is up, also where it was drawn nearer than that: no line lies over the keys. */
  beneath(on: boolean): void;
  dispose(): void;
}

export function createCommentInk(): CommentInk {
  const geometry = new THREE.BufferGeometry();
  const mesh = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide, fog: false, toneMapped: false }));
  mesh.name = "nswp-comments";
  mesh.raycast = () => {};
  mesh.visible = false;
  // A line grows as it is drawn, and its bounds with every point: it is one draw, so it is never asked.
  mesh.frustumCulled = false;
  let at = new Float32Array(0);
  let shade = new Float32Array(0);
  let index = new Uint32Array(0);
  let points = 0;
  let corners = 0;
  const colour = new THREE.Color();
  // The line being drawn: its last point, its side, and how wide it is.
  const last = new THREE.Vector3();
  const side = new THREE.Vector3();
  const along = new THREE.Vector3();
  const up = new THREE.Vector3();
  const p = new THREE.Vector3();
  const eye = new THREE.Vector3();
  let half = 0;
  let inLine = 0;

  /** Room for this many more, twice what there was at least: three makes new buffers of a new size only then. */
  const room = (morePoints: number, moreCorners: number) => {
    const grown = <T extends Float32Array | Uint32Array>(old: T, need: number): T => {
      if (need <= old.length) return old;
      const next = new (old.constructor as new (n: number) => T)(Math.max(need, old.length * 2, 1536));
      next.set(old as never);
      return next;
    };
    const [a, s, i] = [grown(at, (points + morePoints) * 3), grown(shade, (points + morePoints) * 3), grown(index, corners + moreCorners)];
    if (a === at && s === shade && i === index) return;
    [at, shade, index] = [a, s, i];
    // The old buffers are let go on the graphics side before these take their place.
    geometry.dispose();
    geometry.setAttribute("position", new THREE.BufferAttribute(at, 3).setUsage(THREE.DynamicDrawUsage));
    geometry.setAttribute("color", new THREE.BufferAttribute(shade, 3).setUsage(THREE.DynamicDrawUsage));
    geometry.setIndex(new THREE.BufferAttribute(index, 1).setUsage(THREE.DynamicDrawUsage));
  };
  const vertex = (x: number, y: number, z: number) => {
    at.set([x, y, z], points * 3);
    shade.set([colour.r, colour.g, colour.b], points * 3);
    return points++;
  };
  /** A round thing at `c`, `r` across from its middle. */
  const ball = (c: THREE.Vector3, r: number) => {
    const from = inkBall.getAttribute("position");
    room(from.count, from.count);
    for (let i = 0; i < from.count; i++) index[corners++] = vertex(c.x + from.getX(i) * r, c.y + from.getY(i) * r, c.z + from.getZ(i) * r);
  };
  /** Three points round the line at `c`, joined to the three before. */
  const ring = (c: THREE.Vector3, joined: boolean) => {
    up.crossVectors(along, side);
    for (let k = 0; k < 3; k++) {
      const [x, y] = [Math.cos((k * Math.PI * 2) / 3) * half, Math.sin((k * Math.PI * 2) / 3) * half];
      vertex(c.x + side.x * x + up.x * y, c.y + side.y * x + up.y * y, c.z + side.z * x + up.z * y);
    }
    if (!joined) return;
    const [now, was] = [points - 3, points - 6];
    for (let k = 0; k < 3; k++) {
      const n = (k + 1) % 3;
      index.set([was + k, was + n, now + k, was + n, now + n, now + k], corners);
      corners += 6;
    }
  };
  /** A drawn point stands off what it was drawn on, towards who drew it, by half the line: the comment keeps the true one. */
  const lifted = (point: THREE.Vector3) => p.copy(eye).sub(point).normalize().multiplyScalar(half).add(point);
  const extend = (point: THREE.Vector3) => {
    lifted(point);
    if (inLine === 0) {
      // A spot, and the round start of a line.
      ball(p, half * 2.4);
    } else {
      along.subVectors(p, last);
      if (along.lengthSq() < 1e-12) return;
      along.normalize();
      // The side is carried along the line, so that it never turns over between two points.
      if (inLine > 1) side.addScaledVector(along, -side.dot(along));
      if (inLine === 1 || side.lengthSq() < 1e-6) {
        side.set(0, 0, 0).setComponent([Math.abs(along.x), Math.abs(along.y), Math.abs(along.z)].reduce((m, v, i, all) => (v < all[m]! ? i : m), 0), 1);
        side.addScaledVector(along, -side.dot(along));
      }
      side.normalize();
      room(6, 6 * 3);
      if (inLine === 1) ring(last, false);
      ring(p, true);
    }
    last.copy(p);
    inLine++;
  };
  const begin = (c: SpatialComment) => {
    colour.set(c.color);
    half = commentWidth(c) / 2;
    eye.fromArray(c.view.positionMm).divideScalar(1000);
    inLine = 0;
  };
  const drawn = (firstPoint = 0, firstCorner = 0) => {
    geometry.setDrawRange(0, corners);
    mesh.visible = corners > 0;
    if (!corners) return;
    for (const name of ["position", "color"]) {
      const a = geometry.getAttribute(name) as THREE.BufferAttribute;
      a.addUpdateRange(firstPoint * 3, (points - firstPoint) * 3);
      a.needsUpdate = true;
    }
    geometry.index!.addUpdateRange(firstCorner, corners - firstCorner);
    geometry.index!.needsUpdate = true;
  };
  const head = new THREE.Sphere();
  const q = new THREE.Vector3();
  return {
    mesh,
    show(waiting, hand) {
      points = corners = 0;
      for (const c of waiting) {
        if (c.id === hand?.id) continue;
        colour.set(c.color);
        commentPinHead(c, head);
        ball(head.center, head.radius);
        // Its point, down to the spot itself.
        room(4, 12);
        const [r, y] = [head.radius * 0.8, head.center.y - head.radius * 0.45];
        const tip = vertex(head.center.x, c.anchorMm[1] / 1000, head.center.z);
        const around = [0, 1, 2].map((k) => vertex(head.center.x + Math.cos((k * Math.PI * 2) / 3) * r, y, head.center.z + Math.sin((k * Math.PI * 2) / 3) * r));
        for (let k = 0; k < 3; k++) index.set([tip, around[k]!, around[(k + 1) % 3]!], corners), (corners += 3);
      }
      for (const mark of hand?.marks ?? []) {
        begin(hand!);
        for (const point of mark.pointsMm) extend(q.fromArray(point).divideScalar(1000));
      }
      drawn();
    },
    add(point) {
      const [firstPoint, firstCorner] = [points, corners];
      extend(point);
      if (points > firstPoint) drawn(firstPoint, firstCorner);
    },
    beneath(on) {
      // Last of all that is solid, and leaving no depth: what is seen through, as the keyboard is, is drawn over it.
      (mesh.material as THREE.Material).depthWrite = !on;
      mesh.renderOrder = on ? 1000 : 0;
    },
    dispose() {
      mesh.removeFromParent();
      geometry.dispose();
      (mesh.material as THREE.Material).dispose();
    },
  };
}
