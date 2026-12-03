# Cyberspace stutters after a while

- **Asked:** 2026-12-03, by the owner: "I noticing that the cyberspace world get stuttering after a while. Is it well
  optimized with all the Nostr features going on?"
- **Who:** BitPortal (Cyberspace's page: a soak trial first); the NSWP builder if the cause is in the kit's hall of
  doors (`createDoorHall`, `followHall`).
- **State:** measured (BitPortal's soak trial, its PR 321). The kit's half, the hall of doors, is fixed for the patch
  release 0.115.1 ("The kit's half" below).

## What is known

Cyberspace's trials measure a hall's draw calls and pictures at a moment, not over a long stay. Nobody has measured
what grows in a session of many minutes: frames, geometries and textures, memory, relay sockets and subscriptions,
timers, halls and pictures built.

## Wanted

- **A soak trial** (`trials/cyberspace-soak.mjs` in BitPortal): fifteen minutes or more of walking the halls, with
  stand-in relays and a large pool. It records each minute's frame times, `renderInfo`, heap, sockets, subscriptions,
  timers, and halls and pictures, at a desk, on a phone and in the made-up headset.
- **The causes fixed,** BitPortal's or the kit's, so a long stay draws as smoothly as the first minute.
- **The soak trial runs before each release.**

## Where and when

The owner, asked on which device and after how long: "It was desktop and like 2 min" (2026-12-03), on the live
portal (Cyberspace step 3, kit 0.114.0). So the soak trial also counts long tasks over the first five minutes and what
each is doing: signature checks, parsing relay answers, picture decodes, hall building, text sprites.

## The kit's half (2026-12-03)

BitPortal's soak trial, from CPU profiles while walking the halls, found the kit's hall of doors the biggest cause:

1. **Picture uploads stopped the main thread.** A doorway's 2048x1024 panorama went to three.js as an `<img>`, which
   it flips and colour-converts at upload, so Chrome decoded it again inside `texImage2D`: 60 to 350 ms each, 9 to 16
   a minute while walking. A picture was let go the moment its door left the nearest 8, so walking back and forth
   fetched, hashed (on the main thread), decoded and uploaded the same panorama again.
2. **Canvas churn.** 140 to 1,160 new canvases a minute from the doorways' signs and the tiles beside them, drawn
   afresh for every doorway the hall stood, and the tiles again each time a page told a door its offers.

The orchestrator's fixes, in order of effect, all made in one PR: pictures decoded off the thread with
`createImageBitmap` and uploaded as they are, hashed with the browser's own hashing; kept by their hash, 8 more than
are shown; a hall window at 1024x512; tiles shared by what they show, and doorways kept to stand again. Headset
picture limits are as they were. Measured before and after in the PR, with the soak trial's two checks: no texture
upload over 16 ms after minute 1, and no picture uploaded again after minute 2.

