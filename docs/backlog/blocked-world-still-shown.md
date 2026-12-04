# The blocked test world still shows in Cyberspace, and its door still leads there

- **Asked:** 2026-12-03, by the owner, with three pictures (the test
  world's door in a hall of Cyberspace, the portal's door page offering
  "Continue to block-list-test-world.vercel.app", and the world open):
  "oh also the blocked world is still showing in the feed and is still
  accessible."
- **Who:** BitPortal (Cyberspace's halls, the door page); BitFeed if the
  ranking's own lists stage lets it through; BitGate if the list is read
  wrongly.
- **State:** briefed 2026-12-03, first in BitPortal's queue: a live fault
  in the one thing that keeps a bad world out.

## What is known (read 2026-12-03)

- **The block is still published.** The official key's list
  (`bitportal:governance:address-deny:v1`, event `513708a7`, made
  2026-12-03 04:47 UTC) is on nos.lol and relay.primal.net and names the
  test world's key. Nobody removed it.
- **It passed once, on another page.** The live test
  (`worlds-by-block-list`, 2026-12-03) looked at the lobby's doors page
  (`/doors/`) before and after the block. Cyberspace's halls and the door
  page (`/go/`) were not looked at.
- **In his pictures he is a guest, signed out,** standing in Cyberspace:
  the door says "From someone you don't follow. See where it leads", and
  the door page says "Verified for this site" with a button to continue.
- **Cyberspace means to apply the lists** (`src/walk/cyberspace.ts`:
  "never what the operators block"; `main.ts` `strangersThrough(…,
  roomAccess())`). So either the lists were not in hand when the hall was
  filled (a guest's fresh device, relays slow, nothing kept yet) and it
  let everything through, or this hall takes another road, or the list is
  read and not matched. The door page was not found applying the
  operators' world block at all.

## Wanted

- **The cause, on his exact page first:** a guest, signed out, in
  Cyberspace, by a read-only look at the live site.
- **A blocked world is in no hall, on no wall, in no search and in no
  list of doors,** for a guest and for someone signed in, on a first
  visit with nothing kept as well as later.
- **Not knowing is not "allowed".** Where the operators' lists have not
  been read yet, strangers' worlds wait; they are not shown and then
  taken away. The starter set and a visitor's own saved doors don't wait.
- **The door page refuses a blocked world** ("This door is blocked"),
  whatever door or link led there.
- **A trial that would have caught it:** a blocked world's announcement on
  stand-in relays, a fresh guest, every place a door can appear, and the
  door page by a link; then the same with the list arriving late.
- **The live test done again, on every page,** and written into
  `worlds-by-block-list` with what was looked at.

## What a block can't do

The test world is a site of its own. A block keeps it out of BitPortal
and stops BitPortal leading to it; it can't stop someone typing its
address into a browser. The owner is told so plainly.
