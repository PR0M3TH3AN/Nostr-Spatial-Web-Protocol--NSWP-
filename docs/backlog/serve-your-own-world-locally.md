# A builder's own world, on their phone and headset, before it is online

- **Asked:** 2026-12-01, by the owner, as part of `kit-plugin-on-tessera`
  ("ok lets document each gap in the back log"). Found while the plugin's
  first cut was written.
- **Who:** the NSWP builder (`scripts/serve-local.mjs`,
  `docs/local-server.md`); then the plugin's checking skill (the
  orchestrator).
- **State (2026-12-08):** released in kit 0.117.0 (`serve-local.mjs --site`, `npm run serve:local`,
  `docs/local-server.md`), and the template's README points to it (template 184, merged 2026-12-03).
  Earlier state: built in NSWP, 2026-12-03 (`serve-local.mjs --site`, `npm run serve:local`, `docs/local-server.md`);
  the template's README pointer is to come, in its own PR.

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

## A plan (the NSWP builder, 2026-12-03)

**What `serve-local.mjs` already does that this keeps:**
- one port a site, from `PORT` (4300) up;
- `--lan --https` for one https address a site at this machine's network address, with its own certificate in
  `~/.config/nswp/dev-https/` and its fingerprint printed;
- a site's content rules from its own build (`dist/vercel.json`, `scripts/site-headers.mjs`);
- nothing outside the folder;
- the local map (`/.well-known/nswp-local.json`), so links among the served copies stay local.

**What is added:**
- `--site <folder>`, given once for each of the builder's worlds: a built `dist/`, with its `world.json` beside it (the
  template's layout).
  - Its name is that world's title, and its real address is its `url`, read from either shape: the template's
    `{ "world": { "url" } }` or a site's top-level `url`. Its address goes into the local map, so its own doors to
    each other lead to the copies served here.
  - It refuses, saying why: a folder with no `index.html`; or no `vercel.json` (no content rules to serve it under),
    with `npm run build` named as the cure. A world is never served under rules looser than its own build's.
- **With `--site`, only those sites are served**, from `PORT` up, and the fixed list of our worlds is left out: a
  builder hasn't them, and nine "not built" lines are noise. `--all` serves both.
- While at it, the template entry in the fixed list reads `world.url` too (today its real address reads as none,
  because the template's `url` is nested).
- `npm run serve:local` for `node scripts/serve-local.mjs`, so the docs give one line:

  ```sh
  npm run serve:local -- --lan --https --site ../my-world/dist
  ```

**Its parts:**
- the site list as a function of its own (`servedSites(argv, …)`), tested in Node: the argument read, both
  `world.json` shapes, the refusals, ports in order, `--all`;
- a test that starts it on 127.0.0.1 with plain http on a made-up `dist/`, never `--lan` or `--https`, so no
  certificate is made and nothing leaves the machine. The test fetches its page, its content rules and its local map,
  and gets a 403 for a path outside the folder.

  The first real run, which makes the certificate, stays the owner's own, and no session runs it with `--lan` or
  `--https` for him.

**Docs:**
- `docs/local-server.md`: "Your own world, on your phone and headset";
- the template's README: a short section pointing there;
- the kit plugin's `check-in-every-mode` skill, which today stops at "until it is online";
- `docs/fleet.md`: the names.

**Names proposed:** `--site <folder>`, `--all`, `npm run serve:local`, `servedSites`.

**PRs:** one in NSWP (the script, its tests, `docs/local-server.md`, the skill), then one in the template (its
README's pointer).

**Later, not here:** a command in the template that does the same without a checkout of the kit, since a builder
from the template has none.

