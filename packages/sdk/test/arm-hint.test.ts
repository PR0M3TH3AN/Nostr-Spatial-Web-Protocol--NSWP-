import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import * as THREE from "three";
import { ARM_HINT, createArmHint } from "../src/arm-hint.js";
import { FIND_ARM_LINE, FOUND_ARM } from "../src/arm-up.js";
import { BOARD_READ } from "../src/board-read.js";
import { createConsole } from "../src/console.js";
import { SAID_LINE } from "../src/said-line.js";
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
const STANDING = new THREE.Vector3(0, 1.65, 0);
const SEATED = new THREE.Vector3(0, 1.2, 0);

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

  function visit(reading: (scene: THREE.Scene) => THREE.Object3D[], named = true, asked = () => {}) {
    const scene = new THREE.Scene();
    const rig = new THREE.Group();
    const camera = new THREE.PerspectiveCamera();
    scene.add(rig);
    rig.add(camera);
    const grips = [new THREE.Group(), new THREE.Group()];
    const renderer = { xr: { isPresenting: true, getControllerGrip: (i: number) => grips[i], getSession: () => null } } as unknown as THREE.WebGLRenderer;
    const boards = reading(scene);
    const controls = createControls({ title: "Cyberspace" });
    const con = createConsole(controls, { renderer, rig, ...(named ? { reading: () => (asked(), boards) } : {}) });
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
    expect(top).toBeGreaterThan(1.15 + BOARD_READ.off + 0.03);
    v.look(STANDING, [1, 0, 0]);
    v.pass(0.7);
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

  it("waits while a menu is open that they didn't open by the arch, and comes soon after it is put away", () => {
    const v = visit(() => []);
    v.controls.signal("show:moving"); // the first note brings the menu up by itself
    expect(v.con.open).toBe(true);
    v.pass(40);
    expect(v.con.saying).toBe("");
    expect(kept.has(FOUND_ARM)).toBe(false); // leaving now, it is heard next time
    v.con.setOpen(false);
    v.pass(0.3);
    expect(v.con.saying).toBe("");
    v.pass(0.7);
    expect(v.con.saying).toBe(FIND_ARM_LINE);
  });

  it("goes as a menu opens, however it opens; another line stays", () => {
    const v = visit(() => []);
    v.pass(1);
    expect(v.con.saying).toBe(FIND_ARM_LINE);
    v.con.setOpen(true);
    expect(v.con.saying).toBe("");
    v.pass(0.1);
    expect(v.line().visible).toBe(false);
    v.con.setOpen(false);
    v.controls.say("Saved.");
    v.con.setOpen(true);
    expect(v.con.saying).toBe("Saved.");
  });

  /** The painted part's upper edge, and how tall the painted part is at most (three rows), in metres. */
  const upper = (line: THREE.Object3D) => {
    const mesh = line as THREE.Mesh<THREE.PlaneGeometry>;
    mesh.updateWorldMatrix(true, false);
    return mesh.getWorldPosition(new THREE.Vector3()).y + (mesh.geometry.parameters.height / 2) * mesh.getWorldScale(new THREE.Vector3()).y;
  };

  it("puts every line over a board being read, from the first frame, and low ahead soon after the eyes leave it", () => {
    for (const head of [STANDING, SEATED]) {
      const v = visit((s) => [lectern(s)]);
      v.look(head, [0, 0.95 - head.y, -0.75]);
      v.pass(1);
      v.controls.say("You are in the room.");
      v.pass(0.05);
      expect(v.con.saying).toBe("You are in the room.");
      // Over the middle of its top edge: 0.95 m ahead, and the painted part up from there.
      expect(v.line().getWorldPosition(new THREE.Vector3()).z).toBeCloseTo(-0.75 - Math.sin(0.6) * 0.35);
      expect(upper(v.line())).toBeGreaterThan(1.15 + BOARD_READ.off + 0.03);
      const first = upper(v.line());
      v.pass(1);
      expect(upper(v.line())).toBeCloseTo(first); // it stays there
      v.look(head, [1, 0, 0]);
      v.pass(0.3);
      expect(v.line().getWorldPosition(new THREE.Vector3()).x).toBeLessThan(0.1); // a glance aside doesn't move it
      v.pass(0.5);
      expect(v.line().getWorldPosition(new THREE.Vector3()).x).toBeGreaterThan(0.7);
    }
  });

  it("puts the line low ahead again when the board is put away, with nothing out of place on the way", () => {
    kept.set(FOUND_ARM, "1");
    const v = visit((s) => [lectern(s)]);
    v.pass(1);
    v.controls.say("Saved.");
    v.pass(0.2);
    expect(v.line().getWorldPosition(new THREE.Vector3()).z).toBeCloseTo(-0.75 - Math.sin(0.6) * 0.35);
    v.boards[0]!.visible = false;
    v.pass(0.05);
    expect(v.con.saying).toBe("Saved.");
    expect(Number.isFinite(upper(v.line()))).toBe(true);
    expect(upper(v.line())).toBeCloseTo(STANDING.y - SAID_LINE.below);
  });

  it("asks a world for its boards only while something is said, once the hint has been", () => {
    kept.set(FOUND_ARM, "1");
    let asked = 0;
    const v = visit((s) => [lectern(s)], true, () => void asked++);
    v.pass(5);
    expect(asked).toBeLessThanOrEqual(1);
    v.controls.say("Saved.");
    v.pass(1);
    expect(asked).toBeGreaterThan(5);
    expect(asked).toBeLessThan(15);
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
