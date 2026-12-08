# Cyberspace is the main world, and the first link in every Travel tab

- **Asked:** 2026-12-03, by the owner: "Also, lets make the cyberspace the
  main world. And all travel tab UIs need to have it as the top link. Not
  home."
- **Who:** the NSWP builder (the kit's Travel tab, in the Three.js page,
  the engine script, Godot and the template); BitPortal (the shell's own
  Travel tab, and what "main" changes in the portal).
- **State (2026-12-08):** live everywhere since kit 0.125.0 (NSWP 1069, 1092; BitPortal 350, merged 2026-12-04), and
  the Room as home is live too (BitPortal 378, `the-room-is-home`). Not recorded as done: BitPortal dropping its
  unused `worldHasMain()`.
- **Live everywhere since kit 0.125.0** (2026-12-04): under BitPortal's shell, in the room, and in a world opened
  by itself, "Go to Cyberspace" is the first row of Travel and the first key on the bar, with Home second; a
  world under a client leaves out its own `main` row (NSWP 1092), so the client's stands first, once. Looked at
  live by the orchestrator, read only: The Grove reached through BitPortal's own Airlock under the shell reads
  "Go to Cyberspace", Home, then the world's doors; the bar Cyberspace, Home, Join. Left: BitPortal drops its
  `worldHasMain()` hiding, now unused, and the Room as home (`the-room-is-home`).
- **BitPortal's part merged 2026-12-04** (BitPortal 350): its Airlock names Cyberspace as `main` in every
  arrival it writes; the shell has its own "Go to Cyberspace" row and the room has it first; in Cyberspace itself
  nothing links to where they stand and Home is first. The orchestrator's run: its trial 10 of 10; the bar under
  the shell reads Cyberspace, Home, Join. One thing left, settled and with the builder for the same release: in
  the tab, a world under a client leaves out its own `main` row (as it does its Home), so the client's row stands
  first; until then Home sits above the world's "Go to Cyberspace" in the tab.
- **Kit part live since kit 0.124.0** (2026-12-04): a world opened by itself shows "Go to Cyberspace" first in
  Travel and first on the bar, then Home. Under BitPortal's shell it is not there yet: the shell passing `main`
  is BitPortal's next PR. Since NSWP 1082 a main place is offered only from an Airlock on a site the page
  names (protocol/03-arrival.md, "What a page believes of an arrival").
- **Merged 2026-12-04** (NSWP 1069, main 37aa94f4; rides the next kit
  release). A client says its main place as `main: { title, url }` in arrival; the kit's Travel tab puts
  that row first and Home second, in the Three.js page, the engine script (`NSWP.main()`, VERSION 24),
  Godot and the template; a world opened with no client above it reads `main` from sites.json
  (Cyberspace). The row's icon is the door icon. Still to come: BitPortal's shell passing `main` and
  its own Travel tab's first row (after that release is vendored), and what stands first in
  Cyberspace itself. Its one question is answered (below).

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
