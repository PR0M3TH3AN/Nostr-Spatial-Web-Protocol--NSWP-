# Cyberspace stutters after a while

- **Asked:** 2026-12-03, by the owner: "I noticing that the cyberspace world get stuttering after a while. Is it well
  optimized with all the Nostr features going on?"
- **Who:** BitPortal (Cyberspace's page: a soak trial first); the NSWP builder if the cause is in the kit's hall of
  doors (`createDoorHall`, `followHall`).
- **State:** **the cause found and fixed in the kit, live since kit 0.122.0** (2026-12-04; the last section). Earlier:
  the hall of doors' half fixed in 0.115.1. BitPortal's standing-still soak becomes a check before each release, and it
  is to run once against the live portal for the like-for-like numbers.

## What is known

Cyberspace's trials measure a hall's draw calls and pictures at a moment, not over a long stay. Nobody has measured
what grows in a session of many minutes: frames, geometries and textures, memory, relay sockets and subscriptions,
timers, halls and pictures built.

## Wanted

- **A soak trial** (`trials/cyberspace-soak.mjs` in BitPortal): fifteen minutes or more of walking the halls, with
  stand-in relays and a large pool. It records each minute's frame times, `renderInfo`, heap, sockets, subscriptions,
  timers, and halls and pictures, at a desk, on a phone and in the made-up headset.
- **The causes fixed,** BitPortal's or the kit's, so a long stay draws as smoothly as the first minute.
- **The soak trial runs before each release.**

## Where and when

The owner, asked on which device and after how long: "It was desktop and like 2 min" (2026-12-03), on the live
portal (Cyberspace step 3, kit 0.114.0). So the soak trial also counts long tasks over the first five minutes and what
each is doing: signature checks, parsing relay answers, picture decodes, hall building, text sprites.

## The kit's half (2026-12-03)

BitPortal's soak trial, from CPU profiles while walking the halls, found the kit's hall of doors the biggest cause:

1. **Picture uploads stopped the main thread.** A doorway's 2048x1024 panorama went to three.js as an `<img>`, which
   it flips and colour-converts at upload, so Chrome decoded it again inside `texImage2D`: 60 to 350 ms each, 9 to 16
   a minute while walking. A picture was let go the moment its door left the nearest 8, so walking back and forth
   fetched, hashed (on the main thread), decoded and uploaded the same panorama again.
2. **Canvas churn.** 140 to 1,160 new canvases a minute from the doorways' signs and the tiles beside them, drawn
   afresh for every doorway the hall stood, and the tiles again each time a page told a door its offers.

The orchestrator's fixes, in order of effect, all made in one PR: pictures decoded off the thread with
`createImageBitmap` and uploaded as they are, hashed with the browser's own hashing; kept by their hash, 8 more than
are shown; a hall window at 1024x512; tiles shared by what they show, and doorways kept to stand again. Headset
picture limits are as they were. Measured before and after in the PR, with the soak trial's two checks: no texture
upload over 16 ms after minute 1, and no picture uploaded again after minute 2.

## Reported again, standing still (2026-12-03, kit 0.120.0)

The owner: "Also, waiting more than a couple of min in cyberspace makes the entire computer hitch and stutter. I think
we have a memory leak or something still in Cyberspace."

What is new in it:

- **Waiting, not walking.** The soak trial walks the halls. Nothing has measured a visitor who stands still for five
  minutes.
- **The whole computer, not the tab.** That points past frame times: memory of the tab and of the graphics process,
  sockets, timers, and work that goes on while nothing moves.
- **A lead from his own console the same day** (the BitPortal tab, pasted for another fault): many
  "WebSocket is closed before the connection is established" lines and repeated failures to reach wss://nos.lol, from
  a call path that runs through the menu's drawing (`view`, a row's `label`, `hats`, `describe`, then a relay
  socket). If a row's label asks a relay each time the menu is drawn, sockets are opened again and again for as long
  as the page is open. Unproven: BitPortal says whether it is so.

Wanted now: the soak trial gains a standing-still case of ten minutes, on the live relays read-only as well as
stand-ins, recording the tab's memory, the graphics process's memory, sockets opened and closed each minute, timers,
and what the menu asks for; then the causes fixed; then the check kept so it can't come back.

## The cause, the fix, and the live look (2026-12-04, kit 0.122.0)

- **The cause, in the kit, found twice over:** by the NSWP builder reading the code and by BitPortal's ten-minute
  standing-still soak with a wrapped WebSocket naming each caller. For a hat, an item or a person's name that no relay
  answers for, the page asked again without end:
  - the item store forgot a not-found answer, and the menu's rows asked for it again at every draw (the menu redraws
    every 400 ms, and the Bag's rows rebuild with the menu shut too);
  - people's names: an empty answer told the watchers, whose rebuild asked again;
  - relay discovery was asked again each time it found nothing;
  - a relay that refused was the only one asked;
  - each asking left four handlers on its socket.
- **Measured before, at kit 0.120.0:** the builder, in The Gallery with twelve missing hats and every relay refusing:
  4,551 sockets in two minutes with the menu shut, 8,134 with it open on "Your look". BitPortal, a guest standing still
  in Cyberspace with nos.lol refusing: about 180 new sockets every minute without end, about 660 more listeners a
  minute, the heap about 1 MB more a minute; graphics level.
- **The fix (NSWP 1059):** a no-answer is held (30 seconds, doubling, at most ten minutes) for items, people's names and
  relay discovery; nothing asks from inside a draw; "Look again" and opening a person ask afresh; a relay that refused is
  never asked alone; a socket's handlers come off when its asking ends. In the builder's same trial: 52 sockets in two
  minutes, menu shut or open; standing still five minutes: 0, 76, 0, 39, 0, 0 sockets a minute, listeners level.
- **A slip caught before it shipped:** the first PR's built engine script carried seventy comment lines of a path on
  this machine, from a scratch checkout whose modules were linked from elsewhere. The orchestrator's own engine check
  failed on it; it was rebuilt in the repository's own tree, and the build now refuses any path from outside it.
- **The live look, by the orchestrator, after the release:** a fresh signed-out guest standing still in Cyberspace on
  the live portal at 0.122.0, with every relay refused (each socket the page opened was closed at once and never
  reached a relay): 209 sockets in the first minute, then 16, 55 and 16; 296 in four minutes. The 16 a minute is
  BitPortal asking the block lists again each minute, which stops after ten tries. No longer a runaway.
- **Like for like, by BitPortal (its PR 341):** the same ten-minute standing-still soak, a desk, nos.lol refused.
  At kit 0.120.0 on stand-in relays: 156 sockets opened in minute 2 (144 to nos.lol from the item store), 33 to 36
  REQs every minute without end, listeners 973 rising to 7,153, 8 of 10 checks. At kit 0.122.0 on the live portal,
  read only, a guest with no key: 38 sockets in minute 1, then none; no REQs after minute 1 but 12 in minute 6, the
  room's five-minute re-read of the operators' lists; listeners 65 to 65; 10 of 10 checks. The soak is now a check
  before each release, with a live mode that only reads.
- **Not yet seen:** the owner's own machine, where the fault was felt.

