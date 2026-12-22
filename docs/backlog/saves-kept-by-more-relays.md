# A save is never put over a newer one, and one relay is only the start

- **Asked:** 2026-12-21, by the orchestrator through Worlds: a save that only one relay took counts as saved, and the kit
  quietly goes on trying for more. The first half below was found while answering that.
- **Who:** the NSWP builder, in the kit (`packages/sdk/src/saves.ts`, `relay-book.ts`). COMBATRIG takes it up (Worlds).

## First: an old save must not replace a newer one

Seen on main at 41f3b3c0, with stand-in relays. Someone plays on device A, then further on device B. They open the world
on A again while the network, or the only relay that has B's save, is away. `load` finds nothing, takes A's own old copy
to be the newest, and signs it again with the time now. Once the network is back it replaces B's. Nothing need be played
or saved on A for this.

- The signed save is kept on the device with the save itself, and sent again as it is, with its own time.
- A save that was already signed is never signed again by a load.
- What was never signed (a guest's, taken up after sign-in) waits until enough relays answered to say there is none newer.

## Then: more than one relay

- `sendWell` says which relays took it, and can be told which have it already.
- Where fewer than three took a save (`RELAY_PICK.took`), or fewer than can take one, the same signed save goes to the
  others after a minute, after five, when the browser is online again, at the next load, and as they leave. It is never
  signed again for this. As they leave it isn't waited for: a door is held up by nothing new.
- It stops when enough have it, when a newer save has been taken, or when every relay left has refused.
- `SaveResult` gains `relays` and `more` (still trying). `kept` is "account" from the first relay on, and the words stay
  "Saved to your account."
- `saves.onSent((slot, { relays, more }) => …)` tells a world as the count changes, also for saves that go later by
  themselves.

**Done looks like:** tests for each of these: a newer save on another device survives an old device opened with the network
away; one of four relays takes it, then a second opens; a newer save replaces a thin one; a reload in between; a save as
they leave, with the door not held up; a relay that refuses is left alone; one relay is never reported as a failure.
Protocol 12 ("What a world does") says the first half too.

**What it must not do:** sign more often (a relay gives each person only so many records a day), or say "failed" to a
visitor whose save is with their account.

- **State:** asked 2026-12-21; the shape is settled with Worlds' proposal. The first half is in review, for a release of its
  own, 0.173.1 (the orchestrator, the same evening). It also sends a save too few relays took again when the world is next
  opened. The rest of the second half follows.
