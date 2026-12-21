# The Forge: a standard BitPortal door to place, and volume doors as plain level transitions

- **Asked:** 2026-12-21, by the owner: "and in forge for adding a door we should have a default bitportal door as seen in
  like the gallery or other levels (not the neon cyberspace ones) that a user can place around. And for the custom doors
  make with volumes they should not show the hyperspace animation. Think of those as loading transitions in like a
  Half-Life game. Sometimes users will want to load a new level or sometimes they might want to make a world long to
  other bitportal worlds."
- **Who:** the Forge session (its gameplay/triggers and ui-vr areas); the NSWP builder if the kit needs a change.
- **State (2026-12-21):** planned (orchestrator approved the order below). After the one-approval publish fix.
- **Related:** [the-cyberspace-door](the-cyberspace-door.md), [doors-clear-again](doors-clear-again.md),
  [forge-one-press-publish](forge-one-press-publish.md).

## Wanted

1. **The standard door, placeable.** The kit's ordinary BitPortal door, as in the gallery and the other kit worlds
   (not the neon Cyberspace door), is an item in the Forge you can place, move and turn anywhere, as many as you like.
   Each one points at a world, a door in a world, or a level of this world.
2. **Volume doors are level transitions.** A door made from a volume (walk into the space and you go) shows no
   hyperspace tunnel. It works like a loading transition in Half-Life: a quick fade or a short, quiet hold, and you
   arrive at the matching spot in the next place, facing the way you were going.
3. **Two uses, one tool:**
   - another level of this world: a world made of several connected maps, loaded in turn;
   - another BitPortal world: one world leading on to others.

   The maker picks the destination; the door's look and the transition follow from the kind of door, not the
   destination.

## Plan (approved 2026-12-21)

The survey, read from the code, is summed up here; Forge's working notes have the file:line detail.

**What exists today:**
- The ordinary door is the kit's `createPortalGate` with the plain `alloy` frame. Only `sites/shared/world.ts` builds
  gates, from `startWorld({doors})`, toward a sites.json world's main entrance.
- Forge's own door and bitportal zones are separate neon panels and volumes.
- Every Forge exit goes `kit.visitWorld` → wormhole → the Airlock card. The hyperspace look belongs to the page, not to
  the door.
- An arrival carries only an entry name, with no facing.

**Steps, in order:**

1. **Levels inside the Forge (Forge only).**
   - A level is another world by the same maker. Crossing to it stays in the page: the existing short black fade
     (`kit.editView`), load the level, land at a named entrance with its facing. No hyperspace, no Airlock.
   - Worlds get several named entrances.
   - A volume door picks either "level of this world" or "another world".
2. **A placeable BitPortal door (Forge plus sites/shared).**
   - A new zone kind draws the kit's `createPortalGate` in its plain frame. Place as many as you like, each with its own
     destination.
   - A small sites/shared hook lets walk-in, aiming and Travel see gates added at run time. That hook is its own PR
     through the NSWP builder.
   - The standard door keeps the wormhole, as in the Gallery.
3. **Fade crossings to other worlds (kit, through the NSWP builder).**
   - A "fade" crossing style, chosen per move, so volume doors to other BitPortal worlds fade instead of showing
     hyperspace.
   - A switch to turn off a surface's approach tunnel.
   - Optionally, facing carried in the arrival.
   - Before any kit PR, the design answers what a direct move loses compared with the Airlock (signer, joined room).
     The design also covers whether BitBrowser's same-site skip still holds when the link asks for the Airlock.
