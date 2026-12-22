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
- **State:** a shape is proposed to BitPortal, not agreed. Nothing is built.

What it should do:

1. A client that keeps the screen can hand its own lines to the world's fault log, when the visitor presses Read. They
   are shown under their own heading below the kit's, and copied and cleared with it.
2. "Keep a fault log" covers both, and is one switch in every world: a setting that travels.
3. Only a report in the log's own shape is shown (`checkSchema`, `checkReport`), and only from a client this page names
   (`namedHere`). Anything else is dropped.
4. The kit and the client send it nowhere. A world's own code can read what it is handed, so a client answers only when
   asked, and hands over fixed words and numbers alone.
5. Under an older kit, or in a world with no fault log, the client's own row stays.
