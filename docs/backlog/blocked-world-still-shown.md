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

## The rule, and the empty people list (2026-12-03)

- **The rule for the fix,** settled with BitFeed so BitPortal's own fix and
  BitFeed's coming switch (`holdWhileUnread`, merged to its `next`) are the
  same: a stranger's world is held while any deny list that can hide it is
  unread. For a world that is both the worlds block and the people block.
  Read means a copy was found and it is readable, even if empty.
- **So the official key needed a people block list,** or every stranger
  would be held for good. The owner, asked: "Yes, publish it".
- **Published empty:** kind 30078, d `bitportal:governance:user-deny:v1`,
  event `5a818ad0…`, signed by the official key through
  `sign-as … bitgate-list new people-blocked --yes`, accepted by all four
  of the tool's relays and read back from each with no entries.
- **How, and what was refused first.** The list tool could only start a
  list with an entry in it. Starting it with a stand-in entry and taking
  it out again would have published a list naming someone as blocked,
  which he had not approved; that was stopped. BitGate added
  `bitgate lists new <list>` (its PR 30) and `sign-as` passes it through
  (NSWP 1045).
- **Still to do:** relay.snort.social holds the people list and not the
  worlds block (it timed out when the block was made). Re-sending the
  signed worlds block to it was tried and failed: the relays were timing
  out for this machine. In that try an unchecked pipe made `nak` post its
  own default test note to that relay (kind 1, "hello from the nostr army
  knife", by nak's built-in test key, id `e8fdd462…`). Nothing of the
  owner's was in it. The owner was told.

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
