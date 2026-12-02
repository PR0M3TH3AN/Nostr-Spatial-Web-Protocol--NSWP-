# A builder's own world, on their phone and headset, before it is online

- **Asked:** 2026-12-01, by the owner, as part of `kit-plugin-on-tessera`
  ("ok lets document each gap in the back log"). Found while the plugin's
  first cut was written.
- **Who:** the NSWP builder (`scripts/serve-local.mjs`,
  `docs/local-server.md`); then the plugin's checking skill (the
  orchestrator).
- **State:** asked. A way is chosen (below); not briefed as work yet.

## The gap

A headset session, the microphone and signing in all need a secure
address. The template's `npm run dev` answers on `127.0.0.1` over plain
http, so no other device can reach it. The kit's own server
(`serve-local.mjs --lan --https`) gives each site an https address on the
network, but its sites are one fixed list, and the only world of a
builder's it serves is a folder named `nswp-world-template` beside the
kit's checkout. So a builder cannot try their own world on their own
phone or headset until it is online, which is exactly when a fault costs
most. VR is the point; this is the way to it for everyone who is not us.

## The way chosen (the builder's reading, the orchestrator's answer)

- `serve-local.mjs --site <path to a built dist folder>`, given once for
  each world: the world is served on the next port, over the network's
  https, with the real address read from the `world.json` beside it.
- It serves that folder and nothing outside it, with the content rules
  that world's own build wrote (fleet rule 17).
- It prints each address, and the certificate's fingerprint as now.
- Running it stays the owner's own step: its first run makes a
  certificate and its key on their machine.
- `docs/local-server.md` says how, and the template's README points
  there. Later, perhaps, a command in the template that does the same
  without a checkout of the kit.

## It must not

Serve anything to the internet, weaken a content rule to make a world
load, or be run by an agent on the owner's behalf.
