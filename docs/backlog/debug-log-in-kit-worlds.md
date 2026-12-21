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
