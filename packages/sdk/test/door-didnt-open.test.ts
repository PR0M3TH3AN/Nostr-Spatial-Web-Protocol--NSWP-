/**
 * A door that didn't open (docs/backlog/door-didnt-open.md): a browser that takes doors itself is asked just after the
 * frame, its no is heard, and where it gives no answer the page lets the visitor go on after `GO_UNANSWERED_S` seconds
 * in view. The world puts them a step back out of the arch (`stepOutOfDoor`).
 */
import * as THREE from "three";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { GO_UNANSWERED_S, portal } from "../src/index.js";
import { DOOR_STAYED, fromDoorway, stepOutOfDoor } from "../src/door-stayed.js";
import { stayedLine, whyStayed } from "../src/why-stayed.js";

const DEST = { naddr: "naddr1qqtxuumhwqkhyetxv4ex2mnrv5khwmmjd3jz6cspp4mhxue69uhkummn9ekx7mqpzemhxue69uhhyetvv9ujuurjd9kkzmpwdejhgq3q23he77g6hgycgams28vnvpdkd6ruurwg37cq20a7s367asv65qxqxpqqqzgmg4ngj4g" };

describe("portal.go with a browser that takes doors itself", () => {
  let page: EventTarget;
  let shown: { visibilityState: string };
  let navigate: ReturnType<typeof vi.fn>;
  beforeEach(() => {
    vi.useFakeTimers();
    page = new EventTarget();
    shown = { visibilityState: "visible" };
    navigate = vi.fn();
    vi.stubGlobal("window", { nswp: { navigate } });
    vi.stubGlobal("document", shown);
    vi.stubGlobal("addEventListener", page.addEventListener.bind(page));
    vi.stubGlobal("removeEventListener", page.removeEventListener.bind(page));
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });
  const go = (stayed: (why: string) => void, xrSession: XRSession | null = null) => {
    const going = portal.go(DEST, { stayed, xrSession, immersive: true });
    return going;
  };

  it("is asked just after the frame, not inside it, and handed the door", async () => {
    const going = go(() => {});
    expect(navigate).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(0);
    await going;
    expect(navigate).toHaveBeenCalledTimes(1);
    expect(navigate.mock.calls[0]![0]).toEqual(DEST);
    expect(navigate.mock.calls[0]![1]).toMatchObject({ immersive: true });
  });

  it("permits walking away only for a legacy request which returned no answer", async () => {
    const unanswered = vi.fn();
    navigate.mockReturnValueOnce(Promise.resolve(false)).mockReturnValueOnce(undefined);
    for (let i=0;i<2;i++) {
      const pending = portal.go(DEST,{unanswered});
      await vi.advanceTimersByTimeAsync(0);
      await pending;
      expect(unanswered).toHaveBeenCalledTimes(i);
    }
  });

  it("hears its no: a Promise settling false lets them go on, at once", async () => {
    navigate.mockReturnValue(Promise.resolve(false));
    const stayed = vi.fn();
    const going = go(stayed);
    await vi.advanceTimersByTimeAsync(0);
    await going;
    await Promise.resolve();
    expect(stayed).toHaveBeenCalledWith("refused");
  });

  it("waits as long as its Airlock takes when it answers with a Promise: no timer", async () => {
    navigate.mockReturnValue(new Promise(() => {}));
    const stayed = vi.fn();
    const going = go(stayed);
    await vi.advanceTimersByTimeAsync(0);
    await going;
    await vi.advanceTimersByTimeAsync(GO_UNANSWERED_S * 4000);
    expect(stayed).not.toHaveBeenCalled();
  });

  it("with no answer, lets them go on after the time in view, counting only time in view", async () => {
    const session = Object.assign(new EventTarget(), { visibilityState: "visible" }) as unknown as XRSession;
    const stayed = vi.fn();
    const going = go(stayed, session);
    await vi.advanceTimersByTimeAsync(0);
    await going;
    // Something of the browser's own over it, said as the spec means ("visible-blurred"): not counted.
    (session as unknown as { visibilityState: string }).visibilityState = "visible-blurred";
    await vi.advanceTimersByTimeAsync(GO_UNANSWERED_S * 2000);
    expect(stayed).not.toHaveBeenCalled();
    (session as unknown as { visibilityState: string }).visibilityState = "visible";
    await vi.advanceTimersByTimeAsync(GO_UNANSWERED_S * 1000 - 500);
    expect(stayed).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1000);
    expect(stayed).toHaveBeenCalledTimes(1);
    expect(stayed).toHaveBeenCalledWith("unanswered");
    await vi.advanceTimersByTimeAsync(GO_UNANSWERED_S * 2000);
    expect(stayed).toHaveBeenCalledTimes(1);
  });

  it("says nothing once the page is going", async () => {
    const stayed = vi.fn();
    const going = go(stayed);
    await vi.advanceTimersByTimeAsync(0);
    await going;
    page.dispatchEvent(new Event("pagehide"));
    await vi.advanceTimersByTimeAsync(GO_UNANSWERED_S * 2000);
    expect(stayed).not.toHaveBeenCalled();
  });

  it("takes a browser that throws as a no", async () => {
    navigate.mockImplementation(() => {
      throw new Error("no");
    });
    const stayed = vi.fn();
    const going = go(stayed);
    await vi.advanceTimersByTimeAsync(0);
    await going;
    expect(stayed).toHaveBeenCalledWith("failed");
  });

  it("keeps a chosen stay apart from a door that failed, once the browser says it does", async () => {
    const heard = async (answer: () => unknown, can?: (name: string) => boolean) => {
      vi.stubGlobal("window", { nswp: { navigate, ...(can ? { can } : {}) } });
      navigate.mockImplementationOnce(answer);
      const stayed = vi.fn();
      const going = go(stayed);
      await vi.advanceTimersByTimeAsync(0);
      await going;
      expect(stayed).toHaveBeenCalledTimes(1);
      return stayed.mock.calls[0]![0] as string;
    };
    const says = (name: string) => name === "navigateReason";
    const unreached = Object.assign(new Error("no route"), { name: "NetworkError" });
    expect(await heard(() => Promise.resolve(false), says)).toBe("dealt");
    expect(await heard(() => false, says)).toBe("dealt");
    // An older browser's false may be either, so it is never taken for a choice.
    expect(await heard(() => Promise.resolve(false))).toBe("refused");
    expect(await heard(() => Promise.resolve(false), () => { throw new Error("no"); })).toBe("refused");
    for (const can of [says, undefined]) {
      expect(await heard(() => Promise.reject(unreached), can)).toBe("unreachable");
      expect(await heard(() => Promise.reject(new Error("broke")), can)).toBe("failed");
    }
  });
});

describe("what a visitor is told", () => {
  it("nothing where it was dealt with, what to do where it wasn't, and never the same for a world out of reach", () => {
    for (const what of ["door", "link", "row"] as const) {
      expect(stayedLine("dealt", what)).toBeNull();
      expect(stayedLine("unreachable", what)).toBe("That world couldn't be reached. Try again in a moment.");
      for (const why of ["failed", "refused", "unanswered"] as const) expect(stayedLine(why, what)).toMatch(/didn't open\..*(again|try)/);
    }
    expect(stayedLine("failed")).toBe(DOOR_STAYED.words);
    // A row of the menu has no doorway to walk into.
    expect(stayedLine("failed", "row")).not.toMatch(/Walk/);
  });

  it("reads anything thrown, an Error or not", () => {
    for (const thrown of [undefined, null, "NetworkError", 4, {}, new Error("x"), { get name() { throw new Error("trap"); } }]) expect(whyStayed(thrown)).toBe("failed");
    expect(whyStayed({ name: "NetworkError" })).toBe("unreachable");
  });
});

describe("stepOutOfDoor", () => {
  /** A door 5 m ahead, turned -20 degrees as the Starter Home's Grove door, and a visitor whose head stands in it. */
  const place = (rigTurn = 0) => {
    const scene = new THREE.Scene();
    const door = new THREE.Group();
    door.position.set(3.4, 0, -5);
    door.rotation.y = THREE.MathUtils.degToRad(-20);
    scene.add(door);
    const world = new THREE.Group();
    world.rotation.y = rigTurn;
    scene.add(world);
    const rig = new THREE.Group();
    world.add(rig);
    const camera = new THREE.PerspectiveCamera();
    camera.position.set(0.2, 1.6, 0.1);
    rig.add(camera);
    scene.updateMatrixWorld(true);
    const headAt = () => camera.getWorldPosition(new THREE.Vector3());
    const putHead = (x: number, z: number) => {
      const want = new THREE.Vector3(x, 1.6, z);
      const now = headAt();
      const move = want.sub(now).applyQuaternion(world.getWorldQuaternion(new THREE.Quaternion()).invert());
      rig.position.add(move);
      scene.updateMatrixWorld(true);
    };
    return { door, rig, camera, headAt, putHead };
  };

  for (const rigTurn of [0, 1.1]) {
    it(`puts a head just in front of the doorway a metre out in front, along the door's own forward (rig's parent turned ${rigTurn})`, () => {
      const p = place(rigTurn);
      p.putHead(3.4 + 0.05, -5 + 0.1);
      const before = p.headAt();
      expect(stepOutOfDoor(p.door, p.rig, p.camera)).toBe(true);
      const after = p.headAt();
      expect(fromDoorway(p.door, after)).toBeCloseTo(DOOR_STAYED.back, 5);
      // Straight out: along the door's forward, not sideways, and the head's height is kept.
      const moved = after.clone().sub(before);
      const forward = new THREE.Vector3(0, 0, 1).applyQuaternion(p.door.quaternion);
      expect(moved.clone().normalize().dot(forward)).toBeCloseTo(1, 5);
      expect(after.y).toBeCloseTo(before.y, 6);
    });
  }

  it("puts a head just past the doorway a metre out behind it, on the side it is", () => {
    const p = place();
    p.putHead(3.4, -5 - 0.2);
    expect(stepOutOfDoor(p.door, p.rig, p.camera)).toBe(true);
    expect(fromDoorway(p.door, p.headAt())).toBeCloseTo(-DOOR_STAYED.back, 5);
  });

  it("puts them back on the side they came from, though the walk carried them on past the doorway's plane", () => {
    const p = place();
    p.putHead(3.4, -5 - 0.3);
    expect(stepOutOfDoor(p.door, p.rig, p.camera, 0.2)).toBe(true);
    expect(fromDoorway(p.door, p.headAt())).toBeCloseTo(DOOR_STAYED.back, 5);
  });

  it("moves nobody already out of it", () => {
    const p = place();
    p.putHead(0, 0);
    const before = p.rig.position.clone();
    expect(stepOutOfDoor(p.door, p.rig, p.camera)).toBe(false);
    expect(p.rig.position.equals(before)).toBe(true);
  });
});
