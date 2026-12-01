# An item's picture in the menu at once, kept on the device, and fresh when the item changes

- **Asked:** 2026-11-30, by the owner, on the live sites (kit 0.102.0):
  "the models for the items in the menu dont load in. Or they load in
  very slowly. Can we fix that so inventory items can be seen in the UI
  menu really fast without duplicating the item to more than its original
  location? Cache maybe but it should be updated when the item gets
  updated".
- **Who:** the kit (the Bag's tiles, the items' fetching); BitPortal's
  shell by vendoring. Briefed the same day, ahead of the Docent's next
  slice.
- **State:** live (2026-12-01): A, B and C in kit 0.103.0 (PRs 733, 736,
  737; BitPortal PR 283), and two faults found on the live sites mended in
  0.103.1.
  - The owner, on 0.103.0, with a picture of his own room's Bag, every tile
    a letter: "the items are still not loading", "This is what it looks
    like after a hard refresh and waiting for 30 sec." Cause: a page of its
    client's own origin said its Bag's rows up to the client's menu and
    never its pictures (`picturesOf` skipped the visitor's tabs;
    `describeWorld` didn't), so no model was ever fetched. Older than A, B
    and C. PR 740 (`leftOutAbove`).
  - One tile in two first visits stayed unnamed: a relay's time to answer
    was counted from its connection, not from its being asked. PR 741
    (`RELAY_ANSWER_MS`, `ITEM_ASK_AGAIN`).
  - Measured by the builder. Under a client, until all six tiles are
    pictured: first visit about 2.3 s, second about 0.3 s (4 to 5 s on both
    before). An own page under its client: none in a minute before; 3.4 s
    first, 1.4 s second after. C, a held thing with the browser's cache
    cleared: 902 ms before, 137 ms after, no model fetched again.
  - Seen on the live room after 0.103.1 (three read-only looks as a fresh
    guest): all six pictured on both visits in two; in one, a single tile
    stayed a letter for 45 s though its model had been fetched. With the
    builder; cause not known.
  - No starter item or hat has a `thumb`.

## How it is today (read from the kit)

A tile's picture is drawn on the device from the item's whole model, every
time: the item's note is asked of relays, the model fetched from where the
note says (up to 2 MB), read, and a still drawn from it (`previews.still`).
Nothing is kept between visits. An item's note may already name a small
picture of it by its hash (`thumb`, NSWP-17), which the Bag doesn't use.

## Wanted

1. **A picture at once.** On a second visit, from the device, before any
   network answers. On a first, the item's own small picture (`thumb`)
   where its maker gave one, long before its model is in.
2. **Nothing duplicated.** No mirror and no second host: only what the
   visitor's own browser keeps of what it fetched from the item's own
   place.
3. **Fresh when the item changes.** Files are named by their hash, so a
   kept file can never be an old one: a changed item has a new hash. What
   can go stale is the note that says which hash is current, so the kept
   note is shown at once and asked for again in the background, and the
   tile changes when a newer note comes.
4. **Bounded:** a size for what is kept and the least recently used
   dropped first; nothing kept where the visitor has items off; cleared
   with the site's data.

## To find out first

Where the time goes today for a fresh guest opening the Bag in
BitPortal's shell and in a world alone: the note from relays, the model's
fetch, reading it, drawing the still. And whether some tiles never get a
picture at all, and why.

## Measured (the builder, 2026-11-30; `trials/bag-timing.mjs`, stand-in relays and host, the six starter items as signed)

All six pictures took 4.2 to 5.7 s on a first visit and 3.4 to 5.0 s on a
second, on a machine that draws in software. Where it goes:

- **A tile waits for the slowest relay.** The note is asked of every
  relay and all are waited for, each up to 4 s, though the fastest had
  it in 0.2 s. With one relay that never answers it is the full 4 s, on
  every visit. The largest part.
- **Setting up to draw, and the first still:** 0.8 to 1.7 s on every
  page load; nothing drawn is kept.
- **The model files are not the problem on a second visit:** the host
  already has the browser keep them, for each site by itself.
- **BitPortal's shell** (read, not run) makes a hidden frame to draw in
  at each opening of the Bag and asks the relays again each time, so it
  likely pays both of those at every opening.
- **No tile went without a picture** in the trial; by the code one does
  where items are off, a model is over budget or kept off the visitor's
  file hosts, or a fetch failed five times.
- **No starter item and none of the twelve hats has a `thumb`,** so a
  first visit waits for a whole model. Adding one is the publisher's
  step.

## Agreed (the orchestrator, the same day)

Kept on the device only, in the site's own IndexedDB (`nswp-items`:
`notes`, `stills`, `files`), least recently used first (32 MB of files,
400 stills, 600 notes), nothing kept or read while items are off:

- **A, the kept note:** shown at once and asked for again in the
  background; with none kept, the first valid note is taken as it comes
  and the rest heard out for a newer one. A note is checked each time it
  is read.
- **B, the kept still:** by the model's hash and the tints, shown before
  anything is fetched or drawn, and only for the hash the current note
  names. A `thumb` first where there is one and no kept still.
- **C, the kept files:** by hash, after they matched it, so a held, worn
  or pinned thing is there at once on a second visit.

BitPortal's shell takes the same store after the kit's B.
