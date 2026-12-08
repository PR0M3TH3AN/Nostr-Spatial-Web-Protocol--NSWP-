# Cyberspace's search hall is empty until something is searched for, then its doors appear

- **Asked:** 2026-12-04, by the owner: "for cyberspace, can we have the search hall be empty until the user searches
  for something? The have them materialize in? the feed and the saved doors kinda already cover favorites and a
  social feed algo. The empty door frame at the end can be up close to the user until they search and it moves back
  to allow the hall to expand and fill with results."
- **Who:** BitPortal (Cyberspace's scene, `src/walk/cyberspace.ts`). The NSWP builder only if the kit's hall of doors
  has to learn to change its length while it stands.
- **State (2026-12-08):** live: the search hall is empty until something is searched (BitPortal 370, merged
  2026-12-04), and its doors arrive by the kit's hall (`arriving`, `again()`, `endWords`; NSWP 1228, kit 0.135.0)
  since BitPortal 390 (2026-12-05).
  Earlier state: asked. It waits behind the door pictures' live fault of the same day (below), which is BitPortal's and
  the builder's first.
  Planned 2026-12-04, agreed with the orchestrator: [doors-come-to-be-seen](../plans/doors-come-to-be-seen.md) §9, PR 3 (`arriving`, `again()`, `endWords`).
  **Built 2026-12-04, the kit's half:** `createDoorHall({ arriving: true, endWords })`, `hall.again()` and `info().settled` (doors-come-to-be-seen PR 3). BitPortal builds its search hall on them.

## Wanted

- **With nothing searched for, the search hall holds no doors.** Today it shows the worlds there are before a word
  is typed. The Feed and Saved Doors already do that job, so the search hall is for what was searched and nothing
  else.
- **The empty door frame that ends the hall stands up close,** just past the search box, while the hall is empty.
- **On a search the frame moves back** as far as the results need, and **the doors appear along the hall** as it
  opens, nearest first.
- **Clearing the search** empties the hall again and brings the frame back up close.

## What follows from it (the orchestrator's reading, 2026-12-04)

- A hashtag chosen counts as a search, as it does today.
- Results that come later (a stranger's site vouching, a page from further back) take their place as they come, and
  the frame moves back again for them; nothing already standing jumps.
- How the doors appear is BitPortal's to show him in pictures or a clip from where a visitor stands: at a desk, on an
  upright phone and at a headset's eye height. A visitor who turned motion down (the kit's motion setting) gets the
  doors and the frame in their places at once.
- The same in a headset: every flat function works there.
- The panel's words say what an empty hall is for ("Search, and what is found stands along this hall"), so an empty
  hall is not read as nothing found.

## It must not

Show a default list in the search hall under another name. Move the floor or the visitor: the frame and the doors
move, the visitor stands still. Send anything typed off the device.
