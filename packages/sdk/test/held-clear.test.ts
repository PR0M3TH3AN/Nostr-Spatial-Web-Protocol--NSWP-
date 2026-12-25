// A held thing never covers a card or a key: faint while it is before one of the kit's boards (held-clear.ts, held-over.ts).
import * as THREE from "three";
import { afterEach, describe, expect, it } from "vitest";
import { createHeldClear, HELD_CLEAR } from "../src/held-clear.js";
import { drawnOver, isDrawnOver } from "../src/held-over.js";
import { kitBoard } from "../src/kit-boards.js";

const stops: (() => void)[] = [];
afterEach(() => void stops.splice(0).forEach((s) => s()));

/** A card 1.1 m ahead of eyes at 1.6 m, and a thing in the hand: a body, a glow that is see-through, sparks, a shader of its own. */
function stand(o: { eyes?: number; compile?: (thing: THREE.Object3D) => void } = {}) {
  const scene = new THREE.Scene();
  const card = new THREE.Mesh(new THREE.PlaneGeometry(0.6, 0.5), new THREE.MeshBasicMaterial());
  card.position.set(0, 1.5, -1.1);
  stops.push(kitBoard(card));
  const camera = new THREE.PerspectiveCamera();
  camera.position.set(0, 1.6, 0);
  const body = new THREE.MeshStandardMaterial({ color: 0x336699 });
  const glow = new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.5 });
  const own = new THREE.ShaderMaterial({ uniforms: { t: { value: 1 } } });
  const sparks = new THREE.PointsMaterial();
  const thing = new THREE.Group();
  const box = (m: THREE.Material) => new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.05, 0.05), m);
  thing.add(box(body), box(glow), box(own), new THREE.Points(new THREE.BoxGeometry(0.02, 0.02, 0.02), sparks));
  const other = box(body);
  scene.add(card, camera, thing, other);
  const cameras = [-1, 1].slice(0, o.eyes ?? 0).map((side) => {
    const c = new THREE.PerspectiveCamera();
    c.position.set(0.032 * side, 1.6, 0);
    c.updateMatrixWorld(true);
    return c;
  });
  camera.updateMatrixWorld(true);
  const renderer = { xr: { isPresenting: cameras.length > 0, getCamera: () => ({ cameras }) }, compile: o.compile ?? (() => {}) } as unknown as THREE.WebGLRenderer;
  const clear = createHeldClear({ renderer, camera });
  const now = () => thing.children.map((c) => (c as THREE.Mesh).material as THREE.Material);
  const run = (seconds: number, held: (THREE.Object3D | null)[] = [thing]) => {
    for (let t = 0; t < seconds; t += 1 / 72) clear.tend(1 / 72, held);
  };
  /** Put it on the way from the eyes to a spot of the card's plane, this share of the way there. */
  const between = (x: number, y: number, share: number) => thing.position.set(0, 1.6, 0).lerp(new THREE.Vector3(x, y, -1.1), share);
  return { scene, card, thing, other, body, glow, own, sparks, clear, now, run, between, solid: [body, glow, own, sparks] };
}

describe("a held thing before a card", () => {
  it("turns faint, and is itself again once out of the way", () => {
    const s = stand();
    s.between(0, 1.5, 0.5);
    s.run(0.4);
    const [body, glow, own, sparks] = s.now() as [THREE.MeshStandardMaterial, THREE.MeshBasicMaterial, THREE.ShaderMaterial, THREE.PointsMaterial];
    for (const m of [body, own, sparks]) expect([m.transparent, m.blending, m.blendSrc, m.blendDst, m.blendAlpha, m.depthWrite]).toEqual([true, THREE.CustomBlending, THREE.ConstantAlphaFactor, THREE.OneMinusConstantAlphaFactor, HELD_CLEAR.share, false]);
    expect([glow.blending, glow.opacity, glow.depthWrite]).toEqual([THREE.NormalBlending, 0.5 * HELD_CLEAR.share, false]);
    expect(s.clear.faint(s.thing)).toBe(true);
    // Others with the same material stay as they are.
    expect([s.other.material, s.body.transparent, s.glow.opacity]).toEqual([s.body, false, 0.5]);
    // Beside the card.
    s.between(0.6, 1.5, 0.5);
    s.run(HELD_CLEAR.keepS + HELD_CLEAR.lookS + HELD_CLEAR.turnS + 0.1);
    expect(s.now()).toEqual(s.solid);
    expect(s.now().every((m, i) => m === s.solid[i])).toBe(true);
    expect(s.clear.faint(s.thing)).toBe(false);
  });

  it("is left alone behind the card, beside it, behind the eyes, and where the card isn't drawn", () => {
    const s = stand();
    const stays = (why: string) => {
      s.run(0.6);
      expect(s.clear.faint(s.thing), why).toBe(false);
    };
    s.between(0, 1.5, 1.3);
    stays("behind the card");
    s.between(0, 0.9, 0.5);
    stays("under it");
    s.between(0, 1.5, -0.5);
    stays("behind the eyes");
    s.between(0, 1.5, 0.5);
    s.card.visible = false;
    stays("a card put away");
    s.card.visible = true;
    s.card.position.z = -4;
    stays("a card too far off to read");
  });

  it("counts for either eye", () => {
    const [one, two] = [stand(), stand({ eyes: 2 })];
    // Close to the left eye and just outside the card's edge for a middle eye.
    for (const s of [one, two]) {
      s.thing.position.set(-0.075, 1.56, -0.12);
      s.run(0.4);
    }
    expect([one.clear.faint(one.thing), two.clear.faint(two.thing)]).toEqual([false, true]);
  });

  it("is faint over a card at a desk though it is held further off, being drawn over the world", () => {
    const s = stand();
    s.between(0, 1.5, 1.3);
    drawnOver(s.thing, true);
    s.run(0.4);
    expect(s.clear.faint(s.thing)).toBe(true);
    // Asked again each frame, as the kit does: still over the world, still faint, and nothing made anew.
    const was = s.now();
    drawnOver(s.thing, true);
    s.clear.tend(1 / 72, [s.thing]);
    expect(s.now().every((m, i) => m === was[i])).toBe(true);
    drawnOver(s.thing, false);
    expect(s.now().some(isDrawnOver)).toBe(false);
    expect(s.now()[0]).toBe(s.body);
  });

  it("is faint before a wide board as far off as that one is read, and left alone before a small one there", () => {
    // 3 m off: a board 1.7 m wide with keys on it, and the card, 0.6 m wide.
    for (const [wide, faint] of [[1.7, true], [0.6, false]] as const) {
      const s = stand();
      s.card.position.z = -3;
      s.card.scale.setScalar(wide / 0.6);
      s.thing.position.set(0, 1.56, -0.6);
      s.run(0.4);
      expect(s.clear.faint(s.thing), `${wide} m wide`).toBe(faint);
      s.card.removeFromParent();
    }
  });

  it("let go while faint, is solid at once", () => {
    const s = stand();
    s.between(0, 1.5, 0.5);
    s.run(0.4);
    s.clear.tend(1 / 72, [null]);
    expect(s.now().every((m, i) => m === s.solid[i])).toBe(true);
  });

  it("keeps a tint given to it meanwhile", () => {
    const s = stand();
    s.between(0, 1.5, 0.5);
    s.run(0.4);
    (s.now()[0] as THREE.MeshStandardMaterial).color.set(0xff0000);
    s.clear.tend(1 / 72, []);
    expect(s.body.color.getHex()).toBe(0xff0000);
  });

  it("leaves a card held in the hand alone", () => {
    const s = stand();
    s.between(0, 1.5, 0.5);
    s.thing.attach(s.card);
    s.run(0.4);
    expect(s.clear.faint(s.thing)).toBe(false);
  });

  it("has its shaders made once, as a card comes up beside it, not as it first covers one", () => {
    const seen: boolean[] = [];
    const s = stand({ compile: (t) => seen.push(((t.children[0] as THREE.Mesh).material as THREE.Material).transparent) });
    s.between(0.6, 1.5, 0.5);
    s.run(0.5);
    expect(seen).toEqual([true]);
    expect(s.now().every((m, i) => m === s.solid[i])).toBe(true);
    s.between(0, 1.5, 0.5);
    s.run(0.5);
    expect(seen).toEqual([true]);
  });
});
