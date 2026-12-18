import { afterEach, beforeEach, expect, it, vi } from "vitest";
import * as THREE from "three";
import { createPresence, type Presence } from "../src/presence.js";
import { RoomSession } from "../src/room.js";

const cyber = { open: true };
const ice: (() => void)[] = [];
let p: Presence;
let redirects = 0;
beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal("location", { origin: "https://world.example", pathname: "/" });
  vi.stubGlobal("addEventListener", () => {});
  vi.stubGlobal("removeEventListener", () => {});
  vi.stubGlobal("RTCPeerConnection", class {});
  vi.stubGlobal("WebSocket", class { close() {} });
  vi.spyOn(THREE.AudioContext, "getContext").mockReturnValue({
    state: "running", resume: async () => {}, createGain: () => ({ connect() {} }),
  } as unknown as AudioContext);
  vi.spyOn(RoomSession.prototype, "askForIce").mockImplementation(() => new Promise<void>(done => ice.push(done)));
  redirects = 0;
  p = createPresence({
    scene: new THREE.Scene(), camera: new THREE.PerspectiveCamera(), rig: new THREE.Group(),
    renderer: { xr: { isPresenting: false, getSession: () => null } }, controllers: [],
    onChange() {
      // BitPortal sends a default Join in Cyberspace into its named open room.
      if (p?.session && p.roomName !== "cyberspace") {
        redirects++;
        void p.join("cyberspace", cyber);
      }
    },
  });
});
afterEach(() => {
  p?.leave();
  ice.length = 0;
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});
const flush = () => vi.advanceTimersByTimeAsync(0);

it("redirects the lobby once even though closing it reports a status change", async () => {
  const joined = p.join(null);
  await flush();
  ice.shift()!();
  await joined;
  await flush();
  expect(redirects).toBe(1);
  expect(ice).toHaveLength(1);
  ice.shift()!();
  await flush();
  expect(p.session?.name).toBe("cyberspace");
  expect(p.roomPrivate).toBe(false);
});

it("only starts the latest join and cannot resurrect a room after Leave", async () => {
  const start = vi.spyOn(RoomSession.prototype, "start");
  const first = p.join(null);
  await flush();
  const second = p.join("cyberspace", cyber);
  await flush();
  ice.pop()!();
  await second;
  const current = p.session;
  ice.shift()!();
  await first;
  expect(p.session).toBe(current);
  expect(start).toHaveBeenCalledTimes(1);
  const next = p.join("cyberspace", cyber);
  await flush();
  p.leave();
  ice.shift()!();
  await next;
  expect(p.session).toBeNull();
  expect(start).toHaveBeenCalledTimes(1);
});

it("does not install a pose sender after Leave while the microphone is attaching", async () => {
  let finish!: () => void;
  const mic = vi.spyOn(RoomSession.prototype, "setMicrophone").mockImplementation(() => new Promise<void>(done => { finish = done; }));
  const pose = vi.spyOn(RoomSession.prototype, "sendPose");
  await p.setMicrophone({ stop: vi.fn() } as unknown as MediaStreamTrack);
  const joined = p.join("cyberspace", cyber);
  await flush();
  ice.shift()!();
  await flush();
  expect(mic).toHaveBeenCalledOnce();
  p.leave();
  finish();
  await joined;
  await vi.advanceTimersByTimeAsync(250);
  expect(pose).not.toHaveBeenCalled();
  expect(p.session).toBeNull();
});
