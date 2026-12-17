# A jukebox newcomer asks only the host's time

- **Asked:** 2026-12-16, by the orchestrator: kit 0.167.0's gate stopped once on music-jukebox's "each member asks
  the host alone…", 38 pings where the bound is 36, at load 8 (it passed 5 of 5 alone). "Find why a busy machine
  gives two extra pings… If it's the code, visitors on slow phones send extra too. Fix whichever side is wrong, with
  the bound unchanged."
- **Who:** the NSWP builder (`packages/sdk/src/music-jukebox.ts`).
- **State:** built, 2026-12-16 (branch `juke-host-answers-first`).

## What was wrong

Not the machine's load, and not the test's clock: the code. Every member answers a newcomer (`came`) a random moment
apart, up to 600 ms. In whatever order those answers came, a newcomer counted each earlier member it heard of as host
in turn, and asked each one's time, three times. Over 400 random orders of the test's room (a host and six joining
together), the joining pings ran from 19 to 38, 6 of them over 36; 18 were enough. A real newcomer to a room of
several did the same, on any phone.

## What was built

The host answers a newcomer at once; the others still answer a moment apart. The newcomer counts the host as host
from its first word and asks only its time: 18 in all 400 orders. It hears the host sooner too, so its music can
begin sooner. The test now also says every joining ping goes to the host. Its bound is unchanged.
