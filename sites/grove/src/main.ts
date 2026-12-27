/**
 * The Grove: a ring of seats round a hearth, under lantern trees.
 * It exists for sitting down and talking with whoever else is here.
 */
import * as THREE from "three";
import { addCrystal, addLamp, addTree, createHalo, MeshBuilder } from "nswp-sdk/home";
import { startWorld } from "../../shared/world.js";
import { hypot } from "@nswp/core";

const HEARTH: [number, number] = [0, -2];
/** How far from the hearth the Grove's ground goes: where a visitor may stand, and a thrown ball may come down. */
const REACH = 15;
/** The ball's stand: in front of the hearth, on the side left open towards the way in, clear of the path. */
const STAND: [number, number] = [1.1, 0.1];
const STAND_TOP = 0.8;
const BALL = 0.065;
/** How long a thrown ball lies where it came to rest before it is back on its stand, in seconds. */
const BALL_BACK = 10;

/**
 * The Grove's glows, all drawn at once: each is the kit's halo (`createHalo`, the same picture, colour, added light,
 * fog and tone), one square of a single mesh that turns to face the eye as a sprite does, instead of a sprite of its
 * own. Six sprites were six draw calls a frame, and twelve in a headset; this is one, and two. The mesh stands at the
 * first glow, so it is sorted among the see-through things where that one was.
 */
function glows(color: THREE.Color, list: readonly (readonly [x: number, y: number, z: number, size: number])[]): THREE.Mesh {
  const material = (createHalo(color, 1).material as THREE.SpriteMaterial).clone();
  // Three's sprite shader, where each square's middle and size come from the mesh's own data, not from its matrix.
  material.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace("void main() {", "attribute vec3 glowAt;\nattribute float glowSize;\nvoid main() {")
      .replace("vec4 mvPosition = modelViewMatrix[ 3 ];", "vec4 mvPosition = modelViewMatrix * vec4( glowAt, 1.0 );")
      .replace("vec2 scale = vec2( length( modelMatrix[ 0 ].xyz ), length( modelMatrix[ 1 ].xyz ) );", "vec2 scale = vec2( glowSize );");
  };
  material.customProgramCacheKey = () => "grove-glows";
  const [ox, oy, oz] = list[0]!;
  const corner: number[] = [], uv: number[] = [], at: number[] = [], size: number[] = [], index: number[] = [];
  let reach = 0;
  list.forEach(([x, y, z, s], i) => {
    for (const [cx, cy] of [[-0.5, -0.5], [0.5, -0.5], [0.5, 0.5], [-0.5, 0.5]] as const) {
      corner.push(cx, cy, 0);
      uv.push(cx + 0.5, cy + 0.5);
      at.push(x - ox, y - oy, z - oz);
      size.push(s);
    }
    index.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4, i * 4 + 2, i * 4 + 3);
    reach = Math.max(reach, Math.hypot(x - ox, y - oy, z - oz) + s * Math.SQRT1_2);
  });
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(corner, 3));
  geometry.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  geometry.setAttribute("glowAt", new THREE.Float32BufferAttribute(at, 3));
  geometry.setAttribute("glowSize", new THREE.Float32BufferAttribute(size, 1));
  geometry.setIndex(index);
  // Where the squares are drawn is the shader's: what three culls by is every glow's whole reach.
  geometry.boundingSphere = new THREE.Sphere(new THREE.Vector3(), reach);
  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = "grove-glows";
  mesh.position.set(ox, oy, oz);
  // Three hands a sprite's material the sprite's own `center` each draw: a mesh has none, so it is given one, the
  // middle of each square, as a sprite's is.
  Object.assign(mesh, { center: new THREE.Vector2(0.5, 0.5) });
  // Light added, never in the way: nothing aims at a glow.
  mesh.raycast = () => {};
  return mesh;
}

void startWorld({
  site: "grove",
  title: "The Grove",
  // What this world offers to put in a visitor's bag (the dart blaster everywhere, the owner's word of 2026-12-02),
  // as its world.json's items_offered says: the build checks the two agree.
  itemsOffered: ["37303:546f9f791aba0984777051d93605b66e87ce0dc88fb0053fbe8475eec19aa00c:dart-blaster"],
  // What people carry is drawn here: the one thing each holds (protocol/17-items.md). It is what this world's
  // announcement says, and the build checks that the two agree.
  items: "allowed",
  purpose: "Somewhere to sit and talk. Joined, you see and hear whoever else is here, and they see you. Not joined, nobody does.",
  palette: { ground: 0x0d0804, accent: 0xffb703, text: "#fff3d6" },
  entryPoints: {
    "main-entrance": { position: [0, 0, 5], yaw: 0, places: [{ position: [-1.2, 0, 5], yaw: 0 }, { position: [1.2, 0, 5], yaw: 0 }, { position: [-2.4, 0, 5], yaw: 0 }, { position: [2.4, 0, 5], yaw: 0 }, { position: [0, 0, 6.2], yaw: 0 }, { position: [-1.2, 0, 6.2], yaw: 0 }, { position: [1.2, 0, 6.2], yaw: 0 }] },
    clearing: { position: [-4, 0, -2], yaw: -90, places: [{ position: [-4, 0, -3.2], yaw: -90 }, { position: [-4, 0, -0.8], yaw: -90 }, { position: [-4, 0, -4.4], yaw: -90 }, { position: [-4, 0, 0.4], yaw: -90 }, { position: [-5.2, 0, -2], yaw: -90 }, { position: [-5.2, 0, -3.2], yaw: -90 }, { position: [-5.2, 0, -0.8], yaw: -90 }] },
  },
  doors: [
    { to: "gallery", label: "The Gallery", position: [-3.2, 0, -9] },
    { to: "observatory", label: "The Observatory", position: [3.2, 0, -9] },
  ],
  middle: HEARTH,
  // The hearth, as wide as its stone step.
  centrepiece: { at: HEARTH, half: 1.5 },
  reach: REACH,
  // No eye here gets past 17 m from the middle (15 m round the hearth, 2 m off it), nor much above 2 m (no seat,
  // vehicle or flying lifts one): the skyline leaves out what nobody here sees, with room to spare.
  environment: { seenFrom: { radius: 40, high: 30 } },
  // In pieces, with a frame of the stars between, where someone waits behind them in a headset (`kit.pause`).
  async build(kit) {
    const grove = kit.builder;
    const leaf = grove.tone.clone().lerp(kit.accent, 0.035);
    const [hx, hz] = HEARTH;
    // The hearth: a low round step with crystals growing from it, the brightest thing here.
    grove.at([hx, 0, hz]);
    grove.lathe([[1.5, 0], [1.5, 0.1], [1.3, 0.14], [1.3, 0.24], [1.15, 0.28], [0.0005, 0.28]], [0, 0, 0], 12, (row) => (row === 1 || row === 3 ? { glow: 0.7 } : { shade: 1.1 }));
    addCrystal(grove, 1.5, 6, [hx, 0.28, hz], 15);
    // Its light: a flame of the same stuff among the crystals.
    grove.at([hx, 0, hz]);
    for (const [x, z, tall] of [[0.34, 0.2, 1.0], [-0.3, 0.26, 0.8], [0.02, -0.38, 0.9]] as const) grove.lathe([[0.0005, 0.28], [0.13, 0.28 + tall * 0.3], [0.0005, 0.28 + tall]], [x, 0, z], 5, () => ({ glow: 1 }));
    // Its glow, and each lamp's: drawn together, below (`glows`).
    const glowing: [number, number, number, number][] = [[hx, 1.1, hz, 4.2], [hx, 0.4, hz, 2.4]];
    // Five seats in a ring, all facing the hearth, with the side towards the way in left open.
    for (const turn of [65, 125, 180, 235, 295]) {
      const a = (turn * Math.PI) / 180;
      // The kit's bench (docs/plans/seats.md): solid, so nobody walks through it (a thrown thing still goes over it),
      // and a seat for two facing the hearth, which one press sits a visitor on.
      kit.bench([hx + Math.sin(a) * 3.6, 0, hz + Math.cos(a) * 3.6], { facing: turn + 180, says: "Sit on the bench" });
    }
    for (const [x, z] of [[-2.4, 3.2], [2.4, 3.2], [-5.4, -6.4], [5.4, -6.4]] as const) {
      kit.solid(addLamp(grove.at([x, 0, z])).footprint);
      glowing.push([x, 1.64, z, 1.5]);
    }
    kit.scene.add(glows(kit.accent, glowing));
    await kit.pause();
    // Lantern trees: a ring round the clearing, more of them thinning out behind, none in a doorway.
    const clear = (x: number, z: number) => hypot(x, z - 5) > 3 && hypot(x + 3.2, z + 9) > 2.6 && hypot(x - 3.2, z + 9) > 2.6;
    const tree = (i: number, angle: number, out: number) => {
      const [x, z] = [hx + Math.cos(angle) * out, hz + Math.sin(angle) * out];
      if (!clear(x, z)) return;
      grove.at([x, 0, z], (i * 37) % 360, 0.9 + (i % 5) * 0.09);
      addTree(grove, leaf, i + 1, 2.1 + (i % 4) * 0.35);
    };
    for (let i = 0; i < 16; i++) tree(i, (i / 16) * Math.PI * 2 + 0.2, 8.6 + (i % 3) * 0.9);
    await kit.pause();
    for (let i = 0; i < 26; i++) tree(16 + i, (i / 26) * Math.PI * 2, 14 + ((i * 7) % 5) * 2.3);
    addCrystal(grove, 0.7, 9, [-6.2, 0, 1.4], 140);
    addCrystal(grove, 0.55, 2, [6.4, 0, -0.6], 250);

    await kit.pause();
    // A ball to throw, on a low stand by the hearth (the owner, 2026-12-01: "Yes, add the ball"). In a headset it is
    // taken with the grip and leaves with the hand's own speed and way when the hand opens (the kit's throw, no help);
    // at a desk and on a phone it is a ball on a stand. It is this visitor's own: nobody else sees it thrown. Made here,
    // in code: no file, no item.
    grove.at([STAND[0], 0, STAND[1]]);
    grove.lathe([[0.15, 0], [0.15, 0.04], [0.05, 0.09], [0.035, STAND_TOP - 0.06], [0.09, STAND_TOP - 0.02], [0.1, STAND_TOP], [0.0005, STAND_TOP - 0.015]], [0, 0, 0], 10, (row) => (row === 4 ? { glow: 0.6 } : { shade: 1 }));
    const round = new MeshBuilder().at();
    round.tone = kit.soft.clone();
    round.light = kit.accent.clone();
    const sides = 9;
    round.lathe(Array.from({ length: sides }, (_, i) => {
      const a = -Math.PI / 2 + (i / (sides - 1)) * Math.PI;
      return [Math.max(0.0005, Math.cos(a) * BALL), Math.sin(a) * BALL] as [number, number];
    }), [0, 0, 0], 12, (row) => (row === 4 ? { glow: 0.9 } : { shade: 0.9 + (row % 2) * 0.2 }));
    const ball = round.build(kit.alloy({ gloss: 0.8 }));
    ball.name = "grove-ball";
    const home = new THREE.Vector3(STAND[0], STAND_TOP + BALL, STAND[1]);
    ball.position.copy(home);
    kit.scene.add(ball);
    let held = false;
    /** When it came to rest where it is, off its stand, by the clock (seconds), or null while it moves. */
    let restedAt: number | null = null;
    const was = new THREE.Vector3().copy(home);
    const back = () => {
      ball.position.copy(home);
      ball.quaternion.identity();
      was.copy(home);
      restedAt = null;
    };
    kit.grabbable(ball, { release: "throw", reach: 0.15, onGrab: () => void (held = true), onRelease: () => void ((held = false), (restedAt = null)) });
    return {
      // Nobody walks into the stand.
      canStand: (x, z) => hypot(x - STAND[0], z - STAND[1]) > 0.32,
      update(t) {
        if (held || ball.position.distanceToSquared(home) < 1e-8) return;
        const at = ball.position;
        // Off the Grove's ground, or below it: back at once, so it is never lost. (The kit's flight already stops
        // a thrown thing where a visitor couldn't stand and rests it on the floor: this is for anything else.)
        if (hypot(at.x - HEARTH[0], at.z - HEARTH[1]) > REACH || at.y < -0.5) return back();
        // Lying still: back on its stand once it has lain BALL_BACK seconds, by the clock (a slow page's frames are
        // each counted as no more than a tenth of a second, so their steps can't be added up for this).
        if (at.distanceToSquared(was) > 1e-8) {
          was.copy(at);
          restedAt = null;
        } else if (restedAt === null) restedAt = t;
        else if (t - restedAt >= BALL_BACK) back();
      },
    };
  },
});
