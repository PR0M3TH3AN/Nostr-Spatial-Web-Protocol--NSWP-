/**
 * Somebody crouched at a desk, as others see them. The room is told only where a head is, so their figure used to sink
 * into the floor by as much as the head came down. A world that says where its floor is keeps their feet on it.
 */
import { afterEach, beforeAll, beforeEach, expect, it, vi } from "vitest";
import * as THREE from "three";
import { createPresence } from "../src/presence.js";
import { RoomSession } from "../src/room.js";
import { resetDocentFiles, setDocentFile } from "../src/docent.js";
import { docentForTests } from "./docent-file.js";

const canvas = () => ({ width: 0, height: 0, style: {}, getContext: () => new Proxy({}, { get: (_t, k) => (k === "measureText" ? () => ({ width: 10 }) : () => ({ addColorStop() {}, data: new Uint8ClampedArray(4) })), set: () => true }) });
let file: Awaited<ReturnType<typeof docentForTests>>;
beforeAll(async () => void (file = await docentForTests()));
beforeEach(() => {
  setDocentFile(file.scene, file.animations, undefined, file.extras);
  vi.useFakeTimers();
  vi.stubGlobal("location", { origin: "https://world.example", pathname: "/" });
  vi.stubGlobal("addEventListener", () => {});
  vi.stubGlobal("removeEventListener", () => {});
  vi.stubGlobal("document", { createElement: canvas });
  vi.stubGlobal("RTCPeerConnection", class {});
  vi.stubGlobal("WebSocket", class { close() {} });
  vi.spyOn(THREE.AudioContext, "getContext").mockReturnValue({ state: "running", resume: async () => {}, createGain: () => ({ connect() {} }) } as unknown as AudioContext);
  vi.spyOn(RoomSession.prototype, "askForIce").mockResolvedValue(undefined);
  vi.spyOn(RoomSession.prototype, "start").mockImplementation(() => {});
});
afterEach(() => {
  resetDocentFiles();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

/** How high somebody's head is drawn, whose head the room says is at `y`. */
async function drawnAt(y: number, o: { floor?: () => number; seatAt?: () => number | null; left?: boolean; size?: object } = {}) {
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(), rig = new THREE.Group();
  rig.add(camera);
  camera.position.y = 1.6;
  const p = createPresence({ scene, camera, rig, renderer: { xr: { isPresenting: false, getSession: () => null } }, controllers: [], ...(o.floor ? { floor: o.floor } : {}), ...(o.seatAt ? { seatAt: o.seatAt } : {}) } as unknown as Parameters<typeof createPresence>[0]);
  await p.join(null);
  const session = p.session as unknown as { emit(event: string, ...args: unknown[]): void };
  const member = { pubkey: "1".padStart(64, "0"), guest: true, name: "Guest", color: "#88aaff", look: { mark: "", color: "#88aaff" }, recording: false, ...(o.size ? { size: o.size } : {}) };
  session.emit("member", member);
  const at = (position: number[]) => ({ position, quaternion: [0, 0, 0, 1] });
  session.emit("pose", member, { head: at([3, y, -4]), ...(o.left ? { left: at([3, y - 0.4, -4.3]) } : {}) });
  const root = scene.children.find((c) => c.userData.nswpNoHit)!;
  let head: THREE.Object3D | undefined;
  for (let i = 0; i < 20; i++) {
    try {
      p.update(0.05);
    } catch {
      // The rest of a frame needs a real page.
    }
  }
  root.updateWorldMatrix(true, true);
  root.traverse((c) => {
    const w = c.getWorldPosition(new THREE.Vector3());
    if (!head && c !== root && Math.abs(w.x - 3) < 1e-6 && Math.abs(w.z + 4) < 1e-6 && w.y > 0.3) head = c;
  });
  expect(head).toBeDefined();
  const high = head!.getWorldPosition(new THREE.Vector3()).y;
  p.leave();
  return high;
}

it("keeps the feet of somebody crouched on the floor the world says, and lets a jump be a jump", async () => {
  expect(await drawnAt(0.75, { floor: () => 0 })).toBeCloseTo(1.6, 3);
  expect(await drawnAt(2.75, { floor: () => 2 })).toBeCloseTo(3.6, 3);
  expect(await drawnAt(1.6, { floor: () => 0 })).toBeCloseTo(1.6, 3);
  expect(await drawnAt(2.3, { floor: () => 0 })).toBeCloseTo(2.3, 3);
});

it("leaves everyone else as they were: no floor said, a seat, a headset", async () => {
  expect(await drawnAt(0.75)).toBeCloseTo(0.75, 3);
  expect(await drawnAt(1.1, { floor: () => 0, seatAt: () => 0.45 })).toBeCloseTo(1.1, 3);
  expect(await drawnAt(0.75, { floor: () => 0, left: true })).toBeCloseTo(0.75, 3);
  expect(await drawnAt(0.75, { floor: () => 0, size: { eye: 1.6, sitting: false } })).toBeCloseTo(0.75, 3);
});
