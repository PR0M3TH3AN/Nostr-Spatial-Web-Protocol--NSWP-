# Cyberspace is the main world, and the first link in every Travel tab

- **Asked:** 2026-12-03, by the owner: "Also, lets make the cyberspace the
  main world. And all travel tab UIs need to have it as the top link. Not
  home."
- **Who:** the NSWP builder (the kit's Travel tab, in the Three.js page,
  the engine script, Godot and the template); BitPortal (the shell's own
  Travel tab, and what "main" changes in the portal).
- **State:** briefed 2026-12-03. Its one question is answered (below).

## What stands already

- `enter-cyberspace` (2026-12-02, live since kit 0.115.0): the landing
  page's button is "Enter Cyberspace" and leads to `/walk/cyberspace/`.
  The owner then: "This should be its own location. Not Home. That is the
  users set home world. This is the default entry and search area."
- Today the Travel tab's first row is Home in every menu: the kit's page
  (`sites/shared/world.ts`, `goHome`), the engine script
  (`engine-menu.ts`, "Home", or "Doors" at home), and the shell's own.

## Wanted

- **Every Travel tab's first row is Cyberspace.** The shell's menu over a
  world, the kit's own menu in a world opened by itself, the engine
  script's, Godot's, and the template's: the same row, in the same place.
- **The kit doesn't name BitPortal.** A client says what its main place
  is (a title and an address), and the kit's Travel tab puts that first.
  BitPortal's is Cyberspace. A world opened with no client above it uses
  its home client's main place, as it uses its home client for Home
  today. The name of that field is the orchestrator's to settle with the
  builder's proposal (rule 11).
- **In Cyberspace itself** the row isn't a link to where they stand: the
  builder and BitPortal say what stands first there.
- **"Main world":** Cyberspace is where the portal sends someone who
  hasn't said otherwise: the landing page (already), the portal's bare
  address, and coming back with nowhere remembered.

## The question, and his answer

Asked the same day: with Cyberspace first, does Home stay as the row below
it? **Answered 2026-12-03:** "We dont need "Home" and "Room"... Make the
"Room" the new home." So Home stays, as one row, second, and it leads to
the Room (`the-room-is-home`). No menu has both a Home and a Room row.

## It must not

Send where someone enters anywhere, or change what a visitor set as their
own home.
