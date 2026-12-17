# The room's key on the bar says "room"

- **Asked:** 2026-12-16, through the orchestrator, from BitPortal's stranger walk (the owner's ask that day: "look for
  bugs or User Experience improvements"). Inside a world, the bar's "Leave" read as leaving the world: a stranger
  pressed it to go home, stayed put, and then saw "Join".
- **Who:** the NSWP builder (`packages/sdk/src/room-controls.ts`, the `room-join` key).
- **State:** built, in its PR (2026-12-16); for kit 0.167.0.

## The change

The key's short words on the bar are now "Join room" and "Leave room" ("Joining…" while a join is on its way). Its
full words in the menu were already "Join the room" and "Leave the room". Home already comes before it on the bar
(`BAR_FIRST`: the main place, Home, then the room's keys), so nothing moves. At a desk and in a headset "Leave room"
is one line on its key; on a phone's narrower keys (54 px) it wraps to "Leave / room", within the bar, which grows by
that line (`trials/bar-scrolls.mjs` at 320 and 390 wide: within the screen, the arrows beside the keys).
