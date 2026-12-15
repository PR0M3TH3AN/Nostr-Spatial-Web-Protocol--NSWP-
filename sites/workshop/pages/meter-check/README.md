# The meter check: can a meter report send itself?

The owner's Quest check 86 (docs/owner-quest-checks.md), served at
https://workshop.bitblocks.network/meter-check/?meterTo=192.168.68.82:4300 because a world is on a public https site
and this has to be too.

A kit world can't reach the laptop's plain-http drop page: its content rules allow https connections only. The local
server takes reports over https (scripts/meter-drop.mjs, `/.well-known/nswp-meter`). This page tries each way a
report could get there and shows what happened to each:

- on the flat page, by itself;
- in VR, by itself;
- on a trigger pull in VR, to the https address;
- on the same pull, by opening the laptop's http drop page (`?dropTo=`, or port 8898 on the same host).

Each sends one `NSWP-METER-CHECK` line (the way, the browser, the time, a made-up run id), and only to the address in
the page's link, which must be on the same network.

The page is ours, so no file is pinned by hash. In VR it shows only a colour: dark blue while it waits, amber with a
buzz when it wants the trigger pulled, green once pulled. `trials/meter-check.mjs` tries it in a made-up headset.
