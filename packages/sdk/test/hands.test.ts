import { sha256 } from "@noble/hashes/sha2.js";
import { utf8ToBytes } from "@noble/hashes/utils.js";
import * as THREE from "three";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { generatedLook, getPublicKey, type HandsClosed } from "@nswp/core";
import { createDocent, docentHandPose, resetDocentFiles, setDocentFile } from "../src/docent.js";
import { createOwnGrips, HAND_READING } from "../src/own-grips.js";
import { docentForTests } from "./docent-file.js";

/** How closed a visitor's hands are (docs/plans/docent-figure.md, phase 2, slice 3): read, said, and drawn. */

const closedHands = (lt: number, ls: number, rt: number, rs: number): HandsClosed => ({ left: { trigger: lt, squeeze: ls }, right: { trigger: rt, squeeze: rs } });

describe("a member's hands, in a room", () => {
  const WORLD = "https://world.example/";
  const key = (n: number) => sha256(utf8ToBytes(`nswp room hands test key ${n}`));
  type Member = import("../src/room.js").Member;
  let RoomSession: typeof import("../src/room.js").RoomSession;
  beforeEach(async () => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "setInterval", "clearInterval", "Date"] });
    vi.stubGlobal("location", { origin: "https://world.example", pathname: "/" });
    vi.stubGlobal("RTCPeerConnection", class {
      connectionState = "connected";
      signalingState = "stable";
      close() {}
      getTransceivers() { return []; }
    });
    ({ RoomSession } = await import("../src/room.js"));
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });
  const room = () => {
    const s = new RoomSession({ world: WORLD, relays: [] });
    const heard: HandsClosed[] = [];
    s.on("hands", (_m: Member, h: HandsClosed) => heard.push(h));
    const internals = s as unknown as { createPeer(pubkey: string): { member: Member }; wirePoseChannel(peer: unknown, ch: unknown): void };
    const arrive = (n: number) => {
      const peer = internals.createPeer(getPublicKey(key(100 + n)));
      const sent: string[] = [];
      const ch: Record<string, unknown> = { readyState: "open", send: (t: string) => void sent.push(t) };
      internals.wirePoseChannel(peer, ch);
      (ch.onopen as () => void)();
      return { member: peer.member, sent, say: (text: string) => (ch.onmessage as (e: { data: string }) => void)({ data: text }) };
    };
    return { s, heard, arrive };
  };

  it("is taken as said, a change no oftener than twice in a tenth of a second; anything unreadable is ignored", () => {
    const r = room();
    const ada = r.arrive(1);
    ada.say("hands:0009");
    expect(ada.member.hands).toEqual(closedHands(0, 0, 0, 0.9));
    ada.say("hands:0099");
    expect(ada.member.hands?.right.trigger).toBe(0);
    vi.advanceTimersByTime(60);
    ada.say("hands:0099");
    expect(ada.member.hands?.right.trigger).toBe(0.9);
    vi.advanceTimersByTime(60);
    ada.say("hands:9");
    expect(ada.member.hands?.right.trigger).toBe(0.9);
    // Both open: none kept.
    ada.say("hands:0000");
    expect([ada.member.hands, r.heard.at(-1)]).toEqual([undefined, closedHands(0, 0, 0, 0)]);
  });

  it("is said on a change, ten times a second at most, again every 2 s while closed, once more when opened, and to anyone who comes in later", () => {
    const r = room();
    const ben = r.arrive(2);
    const said = () => ben.sent.filter((t) => t.startsWith("hands:"));
    // Open from the start: nothing to say.
    r.s.setHands(closedHands(0, 0, 0, 0));
    expect(said()).toEqual([]);
    r.s.setHands(closedHands(0, 0, 0.3, 0));
    r.s.setHands(closedHands(0, 0, 0.6, 0));
    r.s.setHands(closedHands(0, 0, 0.9, 0));
    expect(said()).toEqual(["hands:0030"]);
    vi.advanceTimersByTime(100);
    expect(said()).toEqual(["hands:0030", "hands:0090"]);
    vi.advanceTimersByTime(2000);
    expect(said().at(-1)).toBe("hands:0090");
    expect(said().length).toBe(3);
    const cal = r.arrive(3);
    expect(cal.sent).toContain("hands:0090");
    r.s.setHands(null);
    vi.advanceTimersByTime(100);
    expect(said().at(-1)).toBe("hands:0000");
    // Open again: said once more 2 s on, so that one lost word can't leave a fist drawn; then not again.
    const n = said().length;
    vi.advanceTimersByTime(2000);
    expect(said().slice(n)).toEqual(["hands:0000"]);
    vi.advanceTimersByTime(6000);
    expect(said().length).toBe(n + 1);
  });

  it("told every frame, says just what it says told only on a change, and keeps its own record as it was", async () => {
    // Two visitors' sessions: one told each frame (as presence tells it), one told only when the hands change.
    const each = room();
    const once = room();
    const a = each.arrive(4);
    const b = once.arrive(5);
    const words = (x: { sent: string[] }) => x.sent.filter((t) => t.startsWith("hands:"));
    const frames: [number, HandsClosed | null][] = [
      [30, closedHands(0, 0, 0, 0)],
      [40, closedHands(0, 0, 0.6, 0)],
      [200, closedHands(0, 0, 0.6, 0.3)],
      [20, null],
      [250, null],
    ];
    let last: string | null = null;
    let kept: unknown = undefined;
    for (const [n, hands] of frames) {
      for (let f = 0; f < n; f++) {
        each.s.setHands(hands);
        // Its own record isn't made again for the same hands.
        if (f === 1) kept = each.s.self.hands;
        if (f > 1) expect(each.s.self.hands).toBe(kept);
        const key = JSON.stringify(hands);
        if (key !== last) {
          once.s.setHands(hands);
          last = key;
        }
        vi.advanceTimersByTime(16);
      }
    }
    expect(words(a).length).toBeGreaterThan(3);
    expect(words(a)).toEqual(words(b));
    expect(each.s.self.hands).toEqual(once.s.self.hands);
  });
});

describe("a Docent's hands, closed as said", () => {
  afterEach(() => resetDocentFiles());
  it("takes the artist's clip for what each hand does, at how far", () => {
    expect(docentHandPose({ trigger: 0, squeeze: 0 })).toEqual({ pose: "relaxed", amount: 0.5 });
    expect(docentHandPose({ trigger: 0, squeeze: 0.9 })).toEqual({ pose: "point", amount: 1 });
    expect(docentHandPose({ trigger: 0.3, squeeze: 0.9 })).toEqual({ pose: "wrap", amount: 1 });
    expect(docentHandPose({ trigger: 0.45, squeeze: 0 })).toEqual({ pose: "pinch", amount: 0.5 });
    // Holding a thing whose first press is a trigger, in that hand: its index pulls it.
    expect(docentHandPose({ trigger: 0.9, squeeze: 0.9 }, true)).toEqual({ pose: "trigger", amount: 1 });
  });
  it("closes its fingers toward it over a few frames, never at a jump, and opens again at rest", async () => {
    const file = await docentForTests();
    setDocentFile(file.scene, file.animations, undefined, file.extras);
    const d = createDocent(generatedLook("hands test"));
    await d.ready;
    d.head.position.set(0, 1.6, 0);
    for (let i = 0; i < 10; i++) d.step(1 / 60);
    // A finger bone of the right hand: where the closed fist has it, as the artist's clip says.
    const wrapClip = file.animations.find((c) => c.name === "hand-wrap-right")!;
    const track = wrapClip.tracks.find((t) => t.name.endsWith(".quaternion"))!;
    const bone = d.model.getObjectByName(track.name.split(".")[0]!)!;
    const fist = new THREE.Quaternion().fromArray((track as unknown as { createInterpolant(): THREE.Interpolant }).createInterpolant().evaluate(wrapClip.duration) as unknown as number[]);
    const rest = bone.quaternion.clone();
    d.setHands(closedHands(0, 0, 0.5, 0.9));
    d.step(1 / 60);
    expect(d.closing.right).toEqual({ pose: "wrap", amount: 1 });
    const oneFrame = bone.quaternion.angleTo(fist);
    // Part of the way after one frame, not all of it.
    expect(oneFrame).toBeGreaterThan(0.01);
    expect(oneFrame).toBeLessThan(rest.angleTo(fist));
    for (let i = 0; i < 60; i++) d.step(1 / 60);
    expect(bone.quaternion.angleTo(fist)).toBeLessThan(0.01);
    d.setHands(null);
    for (let i = 0; i < 60; i++) d.step(1 / 60);
    expect([d.closing.right, bone.quaternion.angleTo(rest) < 0.01]).toEqual([{ pose: "relaxed", amount: 0.5 }, true]);
  });
});

describe("how closed the visitor's own hands are", () => {
  const frameWith = (joints: Record<string, [number, number, number]>) =>
    ({
      session: { visibilityState: "visible" },
      getPose: () => null,
      getJointPose: (joint: { jointName: string }) => {
        const p = joints[joint.jointName];
        return p ? { transform: { position: { x: p[0], y: p[1], z: p[2] } } } : null;
      },
    }) as unknown as XRFrame;
  /** A slot whose grip is shown, with an input in it. */
  const grips = (source: Record<string, unknown>, frame: XRFrame) => {
    const grip = new THREE.Group();
    grip.visible = true;
    const ray = new THREE.Group();
    const g = createOwnGrips({ renderer: { xr: { getControllerGrip: () => grip, getFrame: () => frame, getReferenceSpace: () => ({}) as XRReferenceSpace } }, controllers: [ray], rig: new THREE.Group() });
    grip.dispatchEvent({ type: "connected", data: source } as never);
    g.tend();
    return g;
  };
  it("is a controller's trigger and squeeze", () => {
    const g = grips({ handedness: "right", gamepad: { buttons: [{ value: 0.7 }, { value: 0.2 }] } }, frameWith({}));
    expect(g.closed("right")).toEqual({ trigger: 0.7, squeeze: 0.2 });
    expect(g.closed("left")).toBeNull();
  });
  it("is a tracked hand's pinch and the curl of its other three fingers", () => {
    // A finger along +x from its knuckle at the palm, straight or curled back toward it.
    const finger = (name: string, z: number, curled: boolean) => {
      const out: Record<string, [number, number, number]> = {};
      const parts = ["metacarpal", "phalanx-proximal", "phalanx-intermediate", "phalanx-distal", "tip"];
      parts.forEach((part, i) => {
        out[`${name}-${part}`] = curled ? [[0, 0, z], [0.06, 0, z], [0.09, -0.02, z], [0.08, -0.045, z], [0.06, -0.05, z]][i] as [number, number, number] : [i * 0.03, 0, z];
      });
      return out;
    };
    const hand = (pinched: boolean, curled: boolean) => {
      const joints = { ...finger("middle-finger", 0, curled), ...finger("ring-finger", 0.02, curled), ...finger("pinky-finger", 0.04, curled), "thumb-tip": [0.1, 0.02, -0.03] as [number, number, number], "index-finger-tip": pinched ? ([0.105, 0.02, -0.03] as [number, number, number]) : ([0.12, 0.02, -0.12] as [number, number, number]) };
      const names = Object.keys(joints);
      return { frame: frameWith(joints), source: { handedness: "left", gripSpace: {}, hand: new Map(names.map((jointName) => [jointName, { jointName }])) } };
    };
    const open = hand(false, false);
    expect(grips(open.source, open.frame).closed("left")).toEqual({ trigger: 0, squeeze: 0 });
    const fist = hand(true, true);
    const c = grips(fist.source, fist.frame).closed("left")!;
    expect(c.trigger).toBe(1);
    expect(c.squeeze).toBeGreaterThan(0.9);
    expect(HAND_READING.pinchClosed).toBeLessThan(HAND_READING.pinchOpen);
  });
});
