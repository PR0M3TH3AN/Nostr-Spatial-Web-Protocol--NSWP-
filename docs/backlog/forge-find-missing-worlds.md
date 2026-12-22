# Forge: a list of saved worlds that went short can be made whole again

- **Asked:** 2026-12-22, by the orchestrator, while reading
  [Forge #2164](https://github.com/PR0M3TH3AN/Nostr-Spatial-Web-Protocol--NSWP-/pull/2164). The fault behind it was found by
  the NSWP builder.
- **Who:** the Forge session.
- **Asked for by Adam too,** 2026-12-22: "fix each of those issues so we can delete and find missing worlds and other
  usability things."
- **State (2026-12-22):** **live** since 16:25, with deleting and bringing back (pull request 2174, Forge build a6ac5dbd). Tried
  with a made-up account only. After 2,000 saves "Keep looking" goes on. Reading less is still open: a full look reads
  about 78 MB per relay for 2,000 saves.
- **BitLogin asks nothing.** It opens and writes a world's own saves without a question, for the site they belong to (read in
  its code at `179f64b`: `packages/widget/src/embedded/signer.ts`). It writes at most 6 a minute; a deletion is 2.

## Why

My Worlds is one encrypted note in the account, replaced whole at each save. Forge #2164 stops slow relays from making it
come up short. A list that is short for any other reason still wins, and one that went short before stays short. The worlds
themselves are still there: each has a save of its own that names its newest version.

## Wanted

1. **A save never leaves a world out by accident.** A deleted world stays in the list with the date it was deleted, so a
   world that is missing without such a mark is known to be lost, not deleted.
2. **"Look for missing worlds" in My Worlds.** It reads the worlds' own saves and puts back what the list lacks.

BitPortal joins its lists of saved doors by the same rule (its pull request 693). Forge takes the rule, not the file.

## What to know before building (read in the code, 2026-12-22)

- Forge has no way to delete a world from the account today, so the deleted mark is new.
- A relay can't say which save belongs to which world: the address is made from the owner's key, and the name is inside
  what is encrypted. The look therefore opens the account's saves one by one through BitLogin. Find out first how many that
  is for a large library, and whether BitLogin asks the owner each time.
- A world's own save holds its newest version only. Name, picture and date come from opening that version. Older versions
  in the history are not found this way.
- The list holds at most 512 versions. Deleted marks must not use that up.

## It works when

- In a test, two browsers save different worlds at the same time and both worlds are in the list afterwards.
- A list with a world taken out gets it back by one press, and a deleted world doesn't come back.

## Left for later

- **Reading less.** Every relay sends every piece of every world, large as they are, only for Forge to find the small ones
  among them. Lantern Tarn takes 3 saves for each version, 116 kB together: 2,000 such saves are 78 MB from each relay. A
  relay that compares lists before it sends (NIP-77), or a mark on the small saves, would make that a few hundred kB.
- Erasing a deleted world's saves from the relays for good.
- "Keep only the newest versions", to make room in a full list.
- Finding older versions of a world, not only its newest.
- An older Forge drops the deleted marks when it saves. The world stays deleted, but no longer shows under Deleted worlds
  on a device that never saw the mark.
