# A door that didn't open lets the visitor go on

- **Asked:** 2026-12-09, a live fault from the owner's Quest, passed on by the orchestrator: in the Starter Home
  (kit 0.145.0, BitBrowser) he walked into the Grove's door, "nothing happened: no crossing, and he ended up standing
  past the doorway inside the arch, looking at the Grove's preview. The Quest's loading ring showed briefly in the arch."
- **Who:** NSWP builder (kit: `portal.go` in the SDK, the world page `sites/shared/world.ts`; the template's page in
  its next step). BitBrowser for its side.
- **State:** built (2026-12-09), on branch door-didnt-open. Quest check 70.

## What happened

In the made-up headset on the Starter Home's own build (`trials/walk-into-door.mjs`, `TPL_DIST`), the kit's door
crossed: the head entering the doorway called `go(door, "walked")`, and the kit asked the browser,
`window.nswp.navigate({ naddr }, { immersive: true, … })`, once, from inside the headset frame. A 603 ms stall just
before the doorway didn't stop it: movement per frame is capped, so a dropped frame can't step over the doorway.

BitBrowser dropped it, for two reasons of its own (fixed on its side): its `navigate` wanted a press, which a door
walked into has none of, and it had no way to look up a door named only by its Nostr address. Its ring was its own work
inside our frame.

What made it the kit's too: once asked, the page waited on the browser for good. Nothing turned `leaving` off again, so
every door in that world stayed dead for the rest of the visit, and the stick walked him on into the arch.

## Done looks like

1. The browser is asked just after the frame, never inside it, so nothing it does can hold up a frame in a headset.
2. A browser that takes doors itself may answer with a Promise that settles false when the door won't open (BitBrowser:
   the visitor chose Stay or Menu at its Airlock, or the destination failed its checks). The page then lets them go
   on at once: a step back out of the arch (a metre, along the door's forward, on the side they are), "That door
   didn't open. Walk in or press it to try again." (in a headset, the said line), and the door works again. Walking in
   or pressing it is the Try again. A Promise that never settles is someone leaving: nothing happens.
3. A browser that gives no answer (BitBrowser's builds before its Promise) can't be timed, since it draws its own Airlock
   over a page it leaves "visible". So a door walked into is let go of, with nothing said, once the visitor is a metre
   out of its doorway: they walked away from it. A door chosen from afar has its chamber shut round them, so they
   can't walk away: there, after 10 seconds with the page and its headset session "visible" (`GO_UNANSWERED_S`),
   they are let go, the room opens, and they are told. "visible-blurred" isn't counted, and BitBrowser marks the
   session so while its panels are up (its door-answer build, 2026-12-09), so the limit came down from the first
   30 seconds to 10.
4. The template's page takes the same in its next step (`stayed` on its `portal.go`, `fromDoorway` in its frame).

## How it is done

- `portal.go` (SDK `index.ts`): `GoOptions.stayed(why)` is called with "refused" (the browser's false, a throw, or a
  plain false) or "unanswered" (the time limit); never after `pagehide`. `navigate` is typed `void | Promise<boolean>`.
- `door-stayed.ts` (from `nswp-sdk/three`): `DOOR_STAYED` (`back`, `words`), `fromDoorway(door, point)` and
  `stepOutOfDoor(door, rig, camera)`.
- `world.ts`: the door waited on (`waitingOn`), `letGo` (leaving off, the stage undimmed, the chamber opened if it was
  shut, the step and the words), and the metre rule in the frame beside the doorway check.

## Checks

- `packages/sdk/test/door-didnt-open.test.ts`: asked after the frame; the browser's no heard at once; a Promise that
  never settles never timed out; the limit counting only "visible" time; nothing after `pagehide`; a throw is a no;
  the step out, in front and behind, with the rig's parent turned, and nobody moved who is already out.
- `trials/walk-into-door.mjs`: A to C on the Starter Home's build and on ours; D and E (the no, and no answer) on ours.

## Also found

- Frames in the made-up headset were about 40% slower within a metre of a door than further off (software drawing, so
  only relative): the door's water window filling the view. Its own perf item, in docs/todo/performance.md.
