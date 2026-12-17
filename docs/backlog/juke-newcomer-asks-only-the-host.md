# A jukebox newcomer asks only the host's time

- **Asked:** 2026-12-16, by the orchestrator: kit 0.167.0's gate stopped once on music-jukebox's "each member asks
  the host alone…", 38 pings where the bound is 36, at load 8 (it passed 5 of 5 alone). "Find why a busy machine
  gives two extra pings… If it's the code, visitors on slow phones send extra too. Fix whichever side is wrong, with
  the bound unchanged."
- **Who:** the NSWP builder (`packages/sdk/src/music-jukebox.ts`).
- **State:** merged (NSWP 1877, 2026-12-16). Then a host that leaves as someone joins: built (branch `juke-handover-newcomer`), below.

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

## A host that leaves as someone joins (the orchestrator's question, 2026-12-16)

"When the host itself has just left … a newcomer must still settle on one host. Say which test or trial step covers a
room whose host leaves as someone joins." None did exactly (the unit test "the host leaving hands over…" and the
jukebox trial's step F have no one joining then). The new test, "a host that leaves as someone joins", has the host
leave 0, 1, 50, 150, 400, 700 or 1500 ms after a newcomer joins.

- The newcomer settles on the next host alone at every moment, before 1877 and after.
- It found an older fault: within about 200 ms of joining (before the old host's word reached the newcomer, or before
  its first time readings), the newcomer heard nothing of what plays until the next work, since the new host said
  nothing until then. Now a member that becomes host with a work playing says what plays to everyone, as at a work's
  start; those already following it hear the same word, and nothing changes for them.
