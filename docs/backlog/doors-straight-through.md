# Doors straight through: every world part of the same place

- **Asked:** 2026-12-09, by the owner, in the BitBrowser session after his Quest test, word for word: "treating every
  world like its all a part of the same place. Not different domains."
- **His choice there** (BitBrowser PR 42): in VR, a door that checks out opens straight through, with no Airlock. The
  first door shows the Airlock once, with a note. Settings > Privacy > "Ask at each door" brings it back. A door that
  fails its checks still gets the Airlock. The visitor's settings are carried, and the microphone to the world they
  walked into.
- **Who:** BitBrowser (done in its build); BitPortal (`/go/` and the room's doors); the NSWP builder (the kit's
  crossing chamber in our worlds).
- **State:** briefed (2026-12-09). The kit's part in review (2026-12-09): `doors` and `doorsNoted` travel; core
  `atTheDoor`, `doorsSetting` and `DOORS_NOTE` are the one rule for every Airlock; the reference Airlock follows it.
  The kit's chamber needs nothing more: a kit world's chosen door plays it and hands the visitor's settings to their
  Airlock, which decides.

- **2026-12-24, the first card's words.** To somebody who has never met a door, "Doors that check out now take you
  straight through" says nothing (user experience audit, "The card at the first door speaks to somebody else"). The card
  now says where the door goes, with its address, and who they go as, with "Go in"; the rest is under "More" (core
  `firstDoorWords`, NSWP-02). The reference Airlock draws it so. **Still to do:** BitPortal's `/go/` and its card in VR,
  and BitBrowser's own, take the words from the core with the kit release that has them.

## One rule in every part

A visitor should meet the same thing at a door wherever they are: BitBrowser, the portal's room, a kit world in any
browser.

- A door that assesses clean (no fatal, no warning) goes straight through by default.
- The first crossing shows the card once, with a short note on what straight through means and where to turn it off.
- A door with anything off still stops at the card, as today.
- "Ask at each door" is the one setting, the same one everywhere, synced with the visitor's other settings. The lobby's
  "Go straight through doors to places I've been before" becomes this setting, on by default for clean doors.

## The gap BitBrowser found: doors known only by their Nostr address

BitBrowser talks to no relays, so it sends an `naddr`-only door (the Grove door in the Starter Home) to the portal's
`/go/#to=<naddr>&xr=1`, and `/go/` draws its own chamber: a second Airlock after BitBrowser's choice.

The fix, decided by the orchestrator: when `/go/` runs inside a shell that can navigate (`nswp.can("navigate")`), it
resolves the address and, if the door assesses clean, hands the resolved destination to `nswp.navigate`. The shell's
own setting then decides whether its Airlock shows. If anything is off, `/go/` draws the chamber as today.

No `through=1` in the address. Anyone can write a link to `/go/`, so a flag in it would let any page claim the
visitor's choice. The choice already lives in the shell, which applies it at `navigate`.

## Done looks like

- In BitBrowser, the Starter Home's Grove door goes straight through with no card at all.
- In the portal's room and in a kit world, a clean door goes straight through after the first one; a door with a
  warning stops at the card.
- "Ask at each door" set in any one place holds in all of them.
