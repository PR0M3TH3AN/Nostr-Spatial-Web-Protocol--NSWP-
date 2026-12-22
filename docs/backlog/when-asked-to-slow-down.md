# When BitLogin asks a site to slow down

- **Asked:** 2026-12-22, by the orchestrator, for kit 0.174.0 if it is ready by itself.
- **Who:** NSWP builder (kit). BitLogin for its half, and it says when that is live.
- **State:** building (2026-12-22), on branch when-asked-to-slow-down.

## What was wrong

A sign-in address gives a site only so many signatures in a minute and in an hour. A room pass refused for that reason
wasn't asked for again until the page was loaded again, so somebody signed in stayed a guest. A post refused for it said
only that the sign-in said no, and the words had to be typed again.

## Done looks like

1. BitLogin says `why: "slow"` on `refused`, for a note and for a room pass. An older kit ignores it.
2. A pass refused so is asked for again by itself: after a minute, never twice in a minute, a few times only, with
   nothing said. When it comes, they are known, in the menu and in the room.
3. A note or a reaction refused so: "One moment, then try again.", and what they wrote stays.
4. No `why`, or another one: as before.

## How the kit does it

The waits are 1, 2, 5, 15 and 40 minutes (`PASS_WAITS_MIN`): 63 in all, so a site that used up its hour still gets its
pass. A private message, a follow and a score say the same sentence if they are ever refused so; only a post's words go
back in the box.
