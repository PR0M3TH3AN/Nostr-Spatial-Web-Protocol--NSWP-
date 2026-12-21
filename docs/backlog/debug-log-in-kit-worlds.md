# A small debug log in every kit world, kept on the device

- **Asked:** 2026-12-21, by the owner: "add any bitpulse logs you might need to debug." Asked whether its code may be
  public inside the apps that use it: "Yes, that's fine."
- **Who:** NSWP builder (kit, then the template). Forge has its own list, and the two share one copy of the log.
- **State:** asked. After the failed door's words.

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
