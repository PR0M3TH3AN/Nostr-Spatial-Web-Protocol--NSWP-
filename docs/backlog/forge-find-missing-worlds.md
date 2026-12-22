# Forge: a list of saved worlds that went short can be made whole again

- **Asked:** 2026-12-22, by the orchestrator, while reading
  [Forge #2164](https://github.com/PR0M3TH3AN/Nostr-Spatial-Web-Protocol--NSWP-/pull/2164). The fault behind it was found by
  the NSWP builder.
- **Who:** the Forge session.
- **State (2026-12-22):** asked, not started. It waits for the release after kit 0.175.0.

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
