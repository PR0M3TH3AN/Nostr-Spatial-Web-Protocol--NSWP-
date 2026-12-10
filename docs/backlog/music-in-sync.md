# The Cathedral's players, and music in general, in sync

- **Asked:** 2026-12-09, by the owner, word for word: "Also there is a delay and sync issues with audio from the
  players in the cathedral and music playing in general. Can we get that synced better?"
- **Who:** Performance (measure: where the delay comes from, across the stack); Worlds (the Cathedral's choir, players
  and organ); the NSWP builder for anything in the kit's music.
- **State:** four fixes in review or merged (NSWP 1466–1470, 2026-12-10); the sound-delay nudge below is next.

## To find out first

Measure on the live Cathedral, at a desk and in a made-up headset, before changing anything:
- the instrumental players against the singers (the parts against each other);
- the sound against the figures that make it (the mouths, the hands, the words);
- two devices in one room against each other (check 53 asks the owner this too);
- the music tab's own songs: when one starts against the press, and against other visitors.

## Done looks like

- Parts start and stay together to within what the ear can't hear (a few tens of milliseconds), the figures move with
  their sound, and two devices in one room hear the same bar together.

## Bluetooth, and a nudge for the visitor (2026-12-10)

- The owner uses Bluetooth headphones (asked 2026-12-10). Bluetooth adds about 100–300 ms between the browser and the
  ear. The kit already allows for what the browser reports (`outputLatency`, read every frame, so headphones connected
  mid-visit are taken up), and 1468's trial passes with a reported 250 ms.
- When a browser under-reports it, mouths and hands come early by what it leaves out, and the kit can't see that.
  Browsers commonly under-report Bluetooth.
- **Decided (the orchestrator, for the visitor):** a "Sound comes late? Nudge" control on the menu's Sound row, from
  −100 to +400 ms in steps, kept per device, added on top of `outputLatency`, with a one-line hint. Built by
  Performance as its own PR from main (branch perf-sound-nudge): `sound-nudge`, a step of 50 ms a press, with the line
  "Mouths and hands move before you hear them? Nudge until they match." under it. It travels with the visitor's
  volumes (`sound.nudge`), so it stays the device's in every world, and like them it is the visitor's own row, drawn
  by their client above a world.
- The owner's Quest check (with and without the headphones, reading "Sound reaches you after" and watching a singer's
  mouth in a front pew) goes on docs/owner-quest-checks.md once 1468 is live.
