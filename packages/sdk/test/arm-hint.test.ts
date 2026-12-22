import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import * as THREE from "three";
import { ARM_HINT, boardRead, createArmHint, overBoard } from "../src/arm-hint.js";
import { FIND_ARM_LINE, FOUND_ARM } from "../src/arm-up.js";
import { createConsole } from "../src/console.js";
import { kitBoard } from "../src/kit-boards.js";
import { createControls } from "../src/ui/model.js";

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

describe("what is being read", () => {
  it("is a board in the middle of the view, or where the hint would hang, no further than 2.5 m", () => {
    const scene = new THREE.Scene();
    const board = lectern(scene);
    // Reading it, standing and seated; and looking level over it, where the hint would still come down on it.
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

describe("the place over a board", () => {
  it("is the middle of its top edge, clear of it", () => {
    const board = lectern(new THREE.Scene());
    const at = overBoard(board, STANDING, new THREE.Vector3());
    expect(at.x).toBeCloseTo(0);
    expect(at.y).toBeCloseTo(1.15 + ARM_HINT.over);
    // Of one turned to a side too.
    board.rotation.set(0, 0.8, 0);
    const turned = overBoard(board, STANDING, new THREE.Vector3());
    expect(turned.distanceTo(new THREE.Vector3(0, board.position.y + 0.35 + ARM_HINT.over, board.position.z))).toBeLessThan(1e-6);
  });

  it("is never out of view over a tall one", () => {
    const wall = new THREE.Mesh(new THREE.PlaneGeometry(4, 5), new THREE.MeshBasicMaterial());
    wall.position.set(0, 2.5, -2);
    new THREE.Scene().add(wall);
    const at = overBoard(wall, STANDING, new THREE.Vector3());
    expect(THREE.MathUtils.radToDeg(Math.atan2(at.y - STANDING.y, 2))).toBeCloseTo(ARM_HINT.high);
  });
});

describe("when the hint is due", () => {
  it("comes half a second after nothing is read any more, or after half a minute, never over another line", () => {
    const hint = createArmHint();
    expect(hint.frame(0, true, false)).toBe(false);
    expect(hint.frame(5, false, false)).toBe(false);
    expect(hint.frame(5.3, true, false)).toBe(false); // read again: the half second begins again
    expect(hint.frame(6, false, false)).toBe(false);
    expect(hint.frame(6.4, false, false)).toBe(false);
    expect(hint.frame(6.6, false, true)).toBe(false); // something else is being said
    expect(hint.frame(7, false, false)).toBe(true);
    expect(hint.frame(8, false, false)).toBe(false); // once
    const kept = createArmHint();
    kept.frame(0, true, false);
    expect(kept.frame(ARM_HINT.waitS - 0.1, true, false)).toBe(false);
    kept.away(); // out of the headset and back: from the beginning
    expect(kept.frame(ARM_HINT.waitS + 1, true, false)).toBe(false);
    expect(kept.frame(ARM_HINT.waitS * 2 + 1, true, false)).toBe(true);
  });
});

describe("in the console", () => {
  let kept: Map<string, string>;
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["performance", "Date"] });
    kept = new Map();
    const context = new Proxy({ measureText: (s: string) => ({ width: s.length * 8 }) } as Record<string | symbol, unknown>, {
      get: (t, k) => (k in t ? t[k] : /^create(Linear|Radial|Conic)Gradient$/.test(String(k)) ? () => ({ addColorStop() {} }) : () => {}),
      set: () => true,
    });
    vi.stubGlobal("document", { createElement: () => ({ getContext: () => context }), documentElement: {}, addEventListener() {} });
    vi.stubGlobal("Path2D", class {});
    vi.stubGlobal("localStorage", { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => void kept.set(k, v), removeItem: (k: string) => void kept.delete(k) });
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  function visit(reading: (scene: THREE.Scene) => THREE.Object3D[], named = true) {
    const scene = new THREE.Scene();
    const rig = new THREE.Group();
    const camera = new THREE.PerspectiveCamera();
    scene.add(rig);
    rig.add(camera);
    const grips = [new THREE.Group(), new THREE.Group()];
    const renderer = { xr: { isPresenting: true, getControllerGrip: (i: number) => grips[i], getSession: () => null } } as unknown as THREE.WebGLRenderer;
    const boards = reading(scene);
    const controls = createControls({ title: "Cyberspace" });
    const con = createConsole(controls, { renderer, rig, ...(named ? { reading: () => boards } : {}) });
    scene.add(con.group);
    const look = (head: THREE.Vector3, to: [number, number, number]) => {
      camera.position.copy(head);
      camera.lookAt(head.clone().add(new THREE.Vector3(...to)));
      camera.updateMatrixWorld(true);
    };
    const pass = (s: number, presenting = true) => {
      for (let t = 0; t < s; t += 0.05) {
        vi.advanceTimersByTime(50);
        con.update(0.05, camera, presenting);
      }
    };
    look(STANDING, [0, -0.5, -0.75]);
    const line = () => scene.getObjectByName("nswp-said")!;
    return { scene, camera, controls, con, boards, look, pass, line };
  }

  it("comes within a second with nothing about, and is said once ever", () => {
    const v = visit(() => []);
    v.pass(1);
    expect(v.con.saying).toBe(FIND_ARM_LINE);
    expect(kept.get(FOUND_ARM)).toBe("1");
    const again = visit(() => []);
    again.pass(3);
    expect(again.con.saying).toBe("");
  });

  it("waits while a board is read, standing or seated, and comes within a second of looking away", () => {
    for (const head of [STANDING, SEATED]) {
      kept.clear();
      const v = visit((s) => [lectern(s)]);
      v.look(head, [0, 0.95 - head.y, -0.75]);
      v.pass(20);
      expect(v.con.saying).toBe("");
      expect(kept.has(FOUND_ARM)).toBe(false); // leaving now, it is heard next time
      v.look(head, [1, 0, 0]);
      v.pass(1);
      expect(v.con.saying).toBe(FIND_ARM_LINE);
      expect(kept.get(FOUND_ARM)).toBe("1");
      // Low ahead of the eyes, as everything said.
      expect(v.line().getWorldPosition(new THREE.Vector3()).x).toBeGreaterThan(0.7);
    }
  });

  it("comes over a board read for half a minute, clear of it, and low ahead again once looked away from", () => {
    const v = visit((s) => [lectern(s)]);
    v.pass(29);
    expect(v.con.saying).toBe("");
    v.pass(1.5);
    expect(v.con.saying).toBe(FIND_ARM_LINE);
    v.scene.updateMatrixWorld(true);
    // The painted part is the top of its plane: its lower edge is over the board's top edge.
    const at = v.line().getWorldPosition(new THREE.Vector3());
    expect(at.z).toBeLessThan(-0.75);
    const mesh = v.line() as THREE.Mesh<THREE.PlaneGeometry>;
    const top = at.y + (mesh.geometry.parameters.height / 2) * mesh.getWorldScale(new THREE.Vector3()).y;
    expect(top).toBeGreaterThan(1.15 + ARM_HINT.over + 0.03);
    v.look(STANDING, [1, 0, 0]);
    v.pass(0.3);
    expect(v.con.saying).toBe(FIND_ARM_LINE);
    expect(v.line().getWorldPosition(new THREE.Vector3()).x).toBeGreaterThan(0.7);
  });

  it("is never said to somebody who opens the menu first, on any visit", () => {
    const v = visit((s) => [lectern(s)]);
    v.pass(2);
    v.con.press("open");
    v.con.setOpen(false);
    v.look(STANDING, [1, 0, 0]);
    v.pass(40);
    expect(v.con.saying).toBe("");
    expect(kept.get(FOUND_ARM)).toBe("1");
  });

  it("lets everything else be said over a board at once, and takes the place of none of it", () => {
    const v = visit((s) => [lectern(s)]);
    v.pass(1);
    v.controls.say("Saved.");
    v.pass(0.1);
    expect(v.con.saying).toBe("Saved.");
    v.look(STANDING, [1, 0, 0]);
    v.pass(2);
    expect(v.con.saying).toBe("Saved.");
    v.pass(3);
    expect(v.con.saying).toBe(FIND_ARM_LINE);
  });
});
