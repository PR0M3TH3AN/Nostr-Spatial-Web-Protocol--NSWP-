# Every world's VR hands current, a held thing taken in the other hand, and Reload on the buttons

- **Asked:** 2026-12-09, by the owner: "the agent playground dont seem to have the correct VR hands. Its still using
  the old pose from the wrong positioning. lets check all our worlds to make sure we are using the correct pose in
  every place." Then: "Also lets make sure that users can take an item like the dart gun and move it to the other
  hand by grabbing it with the other hand. The dart guns reload also seems missing from the buttons."
- **Who:** the agents session (the Agent Playground's kit); the NSWP builder (the kit: the other hand's grab, Reload
  shown, and the kit check that missed the playground); the orchestrator (the playground's deploy).
- **State (2026-12-09):** checked by the orchestrator the same day, live, against the kit's hands (the owner's pose,
  kit 0.132.0, NSWP 1199): ten worlds, the Foundry's engine script and the portal are current. The Agent Playground
  (playground.bitblocks.network) is on kit 0.130.0, from before the pose, so its hands and its held things' grip are
  the old ones. It is deployed from nswp-agents, outside the kit's release, and the kit's `npm run kits` doesn't list
  it, so nothing said it was behind. Not live: old local copies only (bitportal-panel at kit 0.126.0, trial folders).
- **Builds on:** `vr-hands-finger-placement`, `how-things-are-held`, `intent-in-every-mode` (B or Y on the holding
  hand reloads, the owner, 2026-12-01).

## What is wanted

1. **The playground on the current kit**, then deployed, and the kit's check (`npm run kits`) listing the playground,
   so a world we serve can't fall behind unseen again.
2. **Taken in the other hand.** In a headset, the free hand's grab on a thing the other hand holds takes it into the
   free hand, with that hand's grip (the blaster's grip, mirrored), and the first hand is free. Nothing is dropped
   between. The same at a desk and on a phone as a "swap hands" press, where a world shows hands.
3. **Reload on the buttons.** A held blaster's Reload is shown where the visitor looks for it: on the see-through
   controller's B or Y of the holding hand in a headset, on the bar at a desk, on the touch controls on a phone. The
   builder first finds, in each mode on the current kit, whether it is bound but not shown, or not bound.

## Where each stands (2026-12-09)

- **1:** `npm run kits` lists the playground (NSWP 1359, merged). The playground's deploy on the current kit is the
  orchestrator's, after the agents session's kit update.
- **2:** merged (NSWP 1364): the free hand's grip on the held item takes it (within 6 cm), and at a desk and on a phone
  the Bag tab's "Swap hands" draws it on the left. `holdInHand` and the grip helpers are exported for a world's own
  held things (the agents session's ask, the same day).
- **3:** merged (NSWP 1362): the tag over the holding hand, and Fire and Reload leading the headset's bar.

## Follow-ups, decided by the orchestrator on 2026-12-09 (after NSWP 1364)

4. **Others see the hand it is in.** Presence says which hand holds (left or right), and others draw the held thing
   there. Today a remote held thing is drawn at the holder's right whatever hand holds it. A protocol word, small and
   its own PR, after `scene-sees-room-heads` and `client-bar-in-the-worlds-colours`. **Done** (2026-12-09, NSWP 1369): the
   room word `hand:left` / `hand:right` (NSWP-06), the Docent's `hold(thing, how, side)`, `trials/hand-word.mjs`.
5. **A tracked hand's pinch swaps too.** A pinch by the free tracked hand on the held thing takes it, within the same
   6 cm. Today only a controller's grip does. After 4. **Done** (2026-12-09, NSWP 1375): `ownGrips.pinchAt`, presence's
   pinch take (measured from where it pinches), pinch-taken.ts so the pinch that took it is no press
   (`input.claimed`), `trials/pinch-swap.mjs`.
6. **A message the visitor needs to read is never covered.** At a desk, the room's joining message ("You are in the
   room…") sits bottom-left, over a thing held in the left hand; it counts as something the held thing keeps clear of.
   Folded into 4 or 5, whichever touches that code, or its own small PR. **Done** (2026-12-09, NSWP 1370; the orchestrator:
   "the thing stays put and the lines stand on the right while something is held in the left, mirrored, still above
   Fire and Reload"): `controls.setHeldSide`, the menu word `state.heldSide`, `trials/says-clear-of-a-left-hold.mjs`.
   On an upright phone what is held is near the middle in either hand: the lines clear it by standing above Fire and
   Reload. Not cleared: a held thing with no buttons there, where a line can still lie across its top.
