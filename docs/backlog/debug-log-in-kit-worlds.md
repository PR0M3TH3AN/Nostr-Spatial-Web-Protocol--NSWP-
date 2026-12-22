# A small debug log in every kit world, kept on the device

- **Asked:** 2026-12-21, by the owner: "add any bitpulse logs you might need to debug." Asked whether its code may be
  public inside the apps that use it: "Yes, that's fine."
- **Who:** NSWP builder (kit, then the template). Forge has its own list, and the two share one copy of the log.
- **State:** built in the kit, from `addViewControls`, so every Three.js world and the template have it with no change of
  their own (`packages/sdk/src/world-log.ts`). Items 1, 2, 4 and 5 below are done; 3 has its switch
  (`worldLog()!.countFrames = false`), which the Forge sets when its own log lands. Still to note: a world's own steps as
  it opens (in `sites/shared/world.ts` and the template's `boot.ts`), files, what relays were asked, and lines to other
  people.

## What it is

The last few minutes of what a world did, in a fixed amount of memory, for finding out why something went wrong. Only
fixed words and capped numbers: never which world, who is in it, a key, an address or an error's text. It has no network
code, so it can't send anything. One row a second for frames.

## Done looks like

1. On by default, with a way to read it, copy it and turn it off in the menu.
2. A before and after showing it costs nothing that can be measured.
3. In a Forge world the kit leaves counting frames to Forge's own log, so no frame is counted twice.
4. One copy of the shared files in this repository, whichever of the kit's and Forge's changes lands first.
5. Two lines in the README on what it holds.

## Next: one log in Help, the page above's lines in it (for 0.174.0)

- **Asked:** 2026-12-22, by the orchestrator: BitPortal's Help shows its own "Debug log, kept on this device" and the kit's
  "Read the fault log", and a visitor can't tell which one to send. The kit's row stays; BitPortal's goes.
- **State:** the kit's half is built (`packages/sdk/src/ui/client-log.ts`, `log-lines.ts`, `world-log.ts`). The client's rows are all its own, Read and
  Copy too, so there is one set of them in every world. BitPortal still has to give `portBelow` its log and take its own row away.

What it should do:

1. At a desk and on a phone, the client that draws the menu puts its own lines under the world's, with their own heading,
   and Copy takes both. Nothing goes down to the world. The client draws the switch and Clear itself, so their presses
   are ones it saw. It tells the world of a Clear, so the world's own lines go too.
2. In a headset the world draws the menu, so it asks the client for its lines when the visitor presses Read. BitPortal
   answers places on its own sites only. A report is shown only if it passes `checkSchema` and `checkReport`, and comes
   from a client this page names (`namedHere`).
3. "Keep a fault log" covers both, and is one switch in every world: a setting that travels. A client takes it from a
   world's report only where that world is on its own sites.
4. The kit and the client send it nowhere.
5. One copy of the log's own file in public code: the kit exports it, and BitPortal uses that.

Known gap: in a headset, in somebody else's world, turning it off stops that world's log and not the client's.
