/** Whether somebody in a headset is reading a board, and where a said line goes by it (board-read.ts). */
import { describe, expect, it } from "vitest";
import * as THREE from "three";
import { BOARD_READ, boardRead, byBoard, clearBoard, readingPlace } from "../src/board-read.js";
import { kitBoard } from "../src/kit-boards.js";

/** A lectern as Cyberspace's search panel: its top edge 1.15 m up, leaning back, `ahead` metres before the visitor. */
function lectern(scene: THREE.Scene, ahead = 0.75): THREE.Group {
  const board = new THREE.Group();
  const face = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 0.7), new THREE.MeshBasicMaterial());
  board.add(face);
  board.rotation.x = -0.6;
  board.position.set(0, 1.15 - Math.cos(0.6) * 0.35, -ahead);
  scene.add(board);
  return board;
}
const looking = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z).normalize();
const STANDING = new THREE.Vector3(0, 1.65, 0);
const SEATED = new THREE.Vector3(0, 1.2, 0);
const over = (board: THREE.Object3D) => {
  const at = new THREE.Vector3();
  expect(byBoard(board, STANDING, at)).toBe(true);
  return at;
};

describe("what is being read", () => {
  it("is a board in the middle of the view, or where a line would hang, no further than 2.5 m", () => {
    const scene = new THREE.Scene();
    const board = lectern(scene);
    // Reading it, standing and seated; and looking level over it, where a line would still come down on it.
    for (const head of [STANDING, SEATED]) {
      expect(boardRead([board], head, looking(0, 0.95 - head.y, -0.75))).toBe(board);
      expect(boardRead([board], head, looking(0, 0, -1))).toBe(board);
      // Turned away to a side, or round.
      expect(boardRead([board], head, looking(1, 0, 0))).toBeNull();
      expect(boardRead([board], head, looking(0, 0, 1))).toBeNull();
    }
    board.position.z = -4;
    expect(boardRead([board], STANDING, looking(0, 0, -1))).toBeNull();
  });

  // A sign of our own worlds (`kit.sign`) is a sprite: a flat piece that turns to the reader and says so to nobody.
  it("is a world's own sign, from the front and from the side, with the line over its top edge", () => {
    const scene = new THREE.Scene();
    const sign = new THREE.Sprite(new THREE.SpriteMaterial());
    sign.scale.set(1.8, 0.6, 1);
    sign.position.set(0, 1.2, 0);
    scene.add(sign);
    for (const [x, z] of [[0, 1.6], [1.2, 1.2], [1.6, 0], [-1.6, 0.2]] as const) {
      const head = new THREE.Vector3(x, 1.65, z);
      expect(boardRead([sign], head, sign.position.clone().sub(head).normalize())).toBe(sign);
      const at = new THREE.Vector3();
      expect(byBoard(sign, head, at)).toBe(true);
      expect(at.y).toBeGreaterThan(1.5);
      expect(boardRead([sign], head, head.clone().sub(sign.position).setY(0).normalize())).toBeNull();
    }
    sign.removeFromParent();
    expect(boardRead([sign], new THREE.Vector3(0, 1.65, 1.6), looking(0, -0.3, -1))).toBeNull();
  });

  // Many boards drawn as one mesh (the Forge's displays): a place for each, which no renderer draws.
  it("is one place of many, where the boards are one mesh as wide as the world", () => {
    const scene = new THREE.Scene();
    const places = [-20, -3, 0, 3, 20].map((x) => {
      const place = readingPlace(1.2, 0.8);
      place.position.set(x, 1.3, -1.2);
      scene.add(place);
      return place;
    });
    expect(places.some((p) => (p as unknown as THREE.Mesh).isMesh)).toBe(false);
    expect(boardRead(places, STANDING, looking(0, -0.3, -1.2))).toBe(places[2]);
    expect(boardRead(places, STANDING, looking(0, 0, 1))).toBeNull();
    const at = new THREE.Vector3();
    expect(byBoard(places[2]!, STANDING, at)).toBe(true);
    expect(at.y).toBeCloseTo(1.7 + BOARD_READ.off);
    // Turned with its board, and moved with what the board stands in.
    const ground = new THREE.Group();
    ground.position.set(3, 0, 0);
    scene.add(ground);
    ground.add(places[2]!);
    places[2]!.rotation.y = 0.6;
    expect(boardRead([places[2]], new THREE.Vector3(3, 1.65, 0), looking(0, -0.3, -1.2))).toBe(places[2]);
    // Taken away as the builder edits.
    places[2]!.removeFromParent();
    expect(boardRead([places[2]], new THREE.Vector3(3, 1.65, 0), looking(0, -0.3, -1.2))).toBeNull();
  });

  it("is none that isn't drawn, and of two the one looked at", () => {
    const scene = new THREE.Scene();
    const board = lectern(scene);
    const wall = new THREE.Mesh(new THREE.PlaneGeometry(0.6, 0.4), new THREE.MeshBasicMaterial());
    wall.position.set(0, 1.65, -1.6);
    scene.add(wall);
    expect(boardRead([board, null, wall], STANDING, looking(0, 0, -1))).toBe(wall);
    expect(boardRead([board, wall], STANDING, looking(0, -0.9, -0.75))).toBe(board);
    wall.visible = false;
    expect(boardRead([board, wall], STANDING, looking(0, 0, -1))).toBe(board);
    board.removeFromParent();
    expect(boardRead([board, wall], STANDING, looking(0, 0, -1))).toBeNull();
  });

  it("is found on a board that is scaled, and in a group that is turned", () => {
    const scene = new THREE.Scene();
    const room = new THREE.Group();
    room.rotation.y = Math.PI / 2;
    room.scale.setScalar(2);
    scene.add(room);
    const board = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial());
    board.scale.set(0.5, 0.3, 1);
    board.position.set(0, 0.8, -0.5); // in the room: 1 m along -x, 1.6 m up
    room.add(board);
    expect(boardRead([board], STANDING, looking(-1, 0, 0))).toBe(board);
    expect(boardRead([board], STANDING, looking(0, 0, -1))).toBeNull();
  });

  it("counts the kit's own boards without being told of them, until they are gone", () => {
    const board = lectern(new THREE.Scene());
    const stop = kitBoard(board);
    expect(boardRead([], STANDING, looking(0, 0, -1))).toBe(board);
    stop();
    expect(boardRead([], STANDING, looking(0, 0, -1))).toBeNull();
  });
});

describe("the place by a board", () => {
  it("is the middle of its top edge, clear of it", () => {
    const board = lectern(new THREE.Scene());
    const at = over(board);
    expect(at.x).toBeCloseTo(0);
    expect(at.y).toBeCloseTo(1.15 + BOARD_READ.off);
    // Of one turned to a side too.
    board.rotation.set(0, 0.8, 0);
    const turned = over(board);
    expect(turned.distanceTo(new THREE.Vector3(0, board.position.y + 0.35 + BOARD_READ.off, board.position.z))).toBeLessThan(1e-6);
  });

  it("is under a board whose top is too high to look up to, and in view on one that is out of view both ways", () => {
    const wall = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.MeshBasicMaterial());
    wall.position.set(0, 2, -1);
    new THREE.Scene().add(wall); // from 1 m up to 3 m up
    const at = new THREE.Vector3();
    expect(byBoard(wall, STANDING, at)).toBe(false);
    expect(at.y).toBeCloseTo(1 - BOARD_READ.off);
    wall.scale.y = 3;
    expect(byBoard(wall, STANDING, at)).toBe(true);
    expect(THREE.MathUtils.radToDeg(Math.atan2(at.y - STANDING.y, 1))).toBeCloseTo(BOARD_READ.high);
  });

  it("is none for a board that isn't drawn any more", () => {
    const board = lectern(new THREE.Scene());
    board.visible = false;
    expect(byBoard(board, STANDING, new THREE.Vector3())).toBeNull();
  });

  it("is over the panel behind a keyboard, not on it", () => {
    const scene = new THREE.Scene();
    const keys = lectern(scene, 0.6);
    keys.position.y -= 0.25;
    const panel = new THREE.Mesh(new THREE.PlaneGeometry(1, 0.7), new THREE.MeshBasicMaterial());
    panel.position.set(0, 1.2, -0.9);
    scene.add(panel);
    expect(boardRead([keys, panel], STANDING, looking(0, -1, -0.6))).toBe(keys);
    expect(clearBoard([keys, panel], keys, STANDING)).toBe(panel);
    panel.visible = false;
    expect(clearBoard([keys, panel], keys, STANDING)).toBe(keys);
  });

  it("stays with the board it went by, of two looked at alike", () => {
    const scene = new THREE.Scene();
    const two = [-0.35, 0.35].map((x) => {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(0.6, 0.4), new THREE.MeshBasicMaterial());
      m.position.set(x, 1.6, -1.2);
      scene.add(m);
      return m;
    });
    for (const was of two) for (const x of [-0.05, 0.05]) expect(boardRead(two, STANDING, looking(x, 0, -1), was)).toBe(was);
  });
});
