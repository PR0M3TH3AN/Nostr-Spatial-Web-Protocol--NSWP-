# The blocked test world still shows in Cyberspace, and its door still leads there

- **Asked:** 2026-12-03, by the owner, with three pictures (the test
  world's door in a hall of Cyberspace, the portal's door page offering
  "Continue to block-list-test-world.vercel.app", and the world open):
  "oh also the blocked world is still showing in the feed and is still
  accessible."
- **Who:** BitPortal (Cyberspace's halls, the door page); BitFeed if the
  ranking's own lists stage lets it through; BitGate if the list is read
  wrongly.
- **State (2026-12-08):** live since kit 0.121.0 (2026-12-04, BitPortal 336), looked at live (the last section), and
  both follow-ups are live too (BitPortal 338, merged 2026-12-04): a list with a copy dated ahead holds, and the door
  page asks the relays for fresh lists every time.
  Earlier state: **live since kit 0.121.0** (2026-12-04, BitPortal 336), and looked at live (the last section). Two
  follow-ups are with BitPortal: a list with a copy dated ahead holds, as BitFeed's rule has it; and the door page
  waits a moment for fresh lists even where a kept copy reads, with a slow refresh during a visit.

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

## Fixed, released, and looked at live (2026-12-04)

- **The cause, confirmed by BitPortal in the code:** every hall, search and the Feed asked the lists once, with a
  four-second limit, and never again; with nothing read, block-only mode let every stranger through. The door page
  never asked at all.
- **The fix (BitPortal 336):** a stranger's world is held until the operators' worlds block and people block are both
  read; the lists are asked of the visitor's relays and the kit's defaults, again after 5, 10, 20 and 40 seconds and
  then each minute; every hall, wall and search is made again when they arrive; the door page says "This door is
  blocked" for a blocked world and "Waiting for this copy's block list" for a stranger's while unread, neither with a
  way on. Its trial, 19 of 19, uses the real lists on stand-in relays: at once, twenty seconds late, and relays that
  connect and say nothing.
- **Released as kit 0.121.0.** The first try stopped before deploying anything: one BitPortal timing test ran out of
  its five seconds with the machine at load 22. Run again, alone on the machine's heavy lock, with the same tests: all
  ten sites deployed, the live trial and both shell trials passed.
- **The live look, by the orchestrator, a fresh signed-out guest, nothing published:**
  - Cyberspace, watched for 90 seconds: the lists unread at first and said so ("Worlds from people you don't follow
    are shown once this copy's block list is read"); the people block read at 13 s and the worlds block at 22 s;
    fourteen titles seen in the Feed, search, hall and walls, all the starter set's; **the blocked world never seen.**
  - The lobby's doors page: doesn't name it.
  - The door page by the world's own link, and by its bare address: "This door is blocked", no Continue.
  - Not seen live: a stranger's world coming through once the lists are read, because the blocked test world is the
    only stranger's world there is. The trial shows it with a stand-in.

