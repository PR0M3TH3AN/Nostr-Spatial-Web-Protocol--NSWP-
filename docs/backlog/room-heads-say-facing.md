# The room's heads say where they face, and whether they are a headset's (RoomHead.yaw, RoomHead.headset)

- **Asked:** 2026-12-10, by the orchestrator, from the agents work (nswp-agents' docs/plans/agents-lessons.md, 1,
  after its D288 and D289). A visitor's own keeper keeps out of their forward view in a headset, but a keeper in
  another visitor's tab was told only where that visitor's head is (`presence.roomHeads()`: `{ id, at }`), so it
  could keep their room and not keep out of their view. In D287's trial, Ada's keeper stood 0.88 m from Ben's head as
  he walked by in his headset; Ada's tab could not know whether that was in his view.
- **Who:** the NSWP builder (the kit). The template's `ctx.presence.heads()` passes `roomHeads()` straight on, so it
  needs only a README line once a kit release carries this.
- **State (2026-12-10):** building, branch roomhead-yaw-headset.

## What it is

- Nothing new on the wire. The pose packet already carries the head's rotation (floats 3 to 6, a quaternion) and
  which hands are tracked (float 21) (protocol/06-rooms.md, "What travels on the channel").
- `RoomHead.yaw`: where the drawn head faces, its turn about up in radians, as three.js turns things (the kit's
  `headYaw`: 0 looking along -z, π/2 along -x).
- `RoomHead.headset`: whether the member's pose packets carry a hand. Only a headset's do; at a desk or on a phone
  float 21 is 0. In a headset with neither hand seen it is false until one is.

## Done looks like

- `packages/sdk/test/room-heads.test.ts`: the yaw through a packed and read packet, for six turns each level, looking
  down and looking up; `headset` for each value of float 21.
- `trials/room-heads.mjs`: two visitors in the Gallery. At a desk each is told the other's yaw as they were turned,
  with `headset` false. Ben enters a made-up headset by a real click: Ada is told `headset` true, and a quarter turn
  of his head as a quarter turn of his yaw.
- The cost at scale, from the agents' measures: the view test is 0.11 µs a head per agent; tested only against the
  heads near each agent (the room bodies' "within r"), 200 agents is about 0.09 ms a tick.
