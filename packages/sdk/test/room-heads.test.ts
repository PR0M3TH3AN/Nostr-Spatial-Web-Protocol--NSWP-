// Where the room's others are, for a world's own scene (docs/backlog/scene-sees-room-heads.md): this page's own id for
// each, never their key.
import { packPose, unpackPose, type Pose } from "@nswp/core";
import * as THREE from "three";
import { describe, expect, it } from "vitest";
import { createRoomIds, inHeadset } from "../src/presence.js";
import { headYaw } from "../src/turn.js";

describe("this page's own names for the room's members", () => {
  it("are m1, m2, ... in the order first seen, the same each time, and nothing of the key", () => {
    const idOf = createRoomIds();
    const ada = "a".repeat(64);
    const ben = "b".repeat(64);
    expect(idOf(ada)).toBe("m1");
    expect(idOf(ben)).toBe("m2");
    // Asked again, or after leaving and coming back: the same.
    expect(idOf(ada)).toBe("m1");
    expect(idOf(ben)).toBe("m2");
    for (const id of [idOf(ada), idOf(ben)]) expect(id).not.toMatch(/[ab]{4}/);
  });

  it("are each page's own: another page names the same people by when it met them", () => {
    const here = createRoomIds();
    const there = createRoomIds();
    here("x");
    expect(here("y")).toBe("m2");
    expect(there("y")).toBe("m1");
  });
});

// Where they face and whether they're in a headset (`RoomHead.yaw`, `RoomHead.headset`; nswp-agents'
// docs/plans/agents-lessons.md, 1): read from the pose packet the room already sends, floats 3 to 6 and 21.
describe("where a head in the room faces, and whether it is a headset's, from its pose packet", () => {
  // A head at a desk turned by `yaw` about up, then tipped by `pitch` (looking down is negative), as a camera is.
  const head = (yaw: number, pitch = 0) => {
    const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(pitch, yaw, 0, "YXZ"));
    return { position: [1, 1.6, 2] as [number, number, number], quaternion: [q.x, q.y, q.z, q.w] as [number, number, number, number] };
  };
  const sent = (pose: Pose) => {
    const back = unpackPose(packPose(pose));
    if (!back) throw new Error("the packet didn't read");
    return back;
  };
  const yawOf = (pose: Pose) => headYaw(new THREE.Quaternion(...pose.head.quaternion));
  it("faces as the head was turned, through the packet: along -z, -x, +z and +x, and looking down or up the same", () => {
    for (const yaw of [0, Math.PI / 2, Math.PI - 0.01, -Math.PI / 2, 0.7, -2.4]) {
      for (const pitch of [0, -0.6, 0.5]) expect(yawOf(sent({ head: head(yaw, pitch) }))).toBeCloseTo(yaw, 4);
    }
    // Forward on the floor, as RoomHead.yaw's note says: a quarter turn looks along -x.
    const y = yawOf(sent({ head: head(Math.PI / 2) }));
    expect([-Math.sin(y), -Math.cos(y)].map((n) => Math.round(n * 1000) / 1000)).toEqual([-1, -0]);
  });
  it("is a headset's where the packet carries a hand (float 21: 1, 2 or 3), never at a desk or on a phone (0)", () => {
    const hand = head(0);
    expect(inHeadset(sent({ head: head(0) }))).toBe(false);
    expect(inHeadset(sent({ head: head(0), left: hand }))).toBe(true);
    expect(inHeadset(sent({ head: head(0), right: hand }))).toBe(true);
    expect(inHeadset(sent({ head: head(0), left: hand, right: hand }))).toBe(true);
    // No packet yet: not a headset.
    expect(inHeadset(null)).toBe(false);
    // The flag itself, as the protocol says it: float 21.
    expect(new Float32Array(packPose({ head: head(0), right: hand }))[21]).toBe(2);
  });
});
