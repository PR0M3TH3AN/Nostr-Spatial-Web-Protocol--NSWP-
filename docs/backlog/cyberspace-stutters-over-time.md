# Cyberspace stutters after a while

- **Asked:** 2026-12-03, by the owner: "I noticing that the cyberspace world get stuttering after a while. Is it well
  optimized with all the Nostr features going on?"
- **Who:** BitPortal (Cyberspace's page: a soak trial first); the NSWP builder if the cause is in the kit's hall of
  doors (`createDoorHall`, `followHall`).
- **State:** briefed to BitPortal, first in its queue: measure before fixing.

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
