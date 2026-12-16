# Moving to bitportal.network

- **Asked:** 2026-12-05, by the owner, word for word: "also, i know it might throw a wrench in things but i did purchase
  bitportal.network domain. Id like to move us over to that soon for all our worlds and our main domain. The old one can
  still function the same way."
- **Who:** BitPortal leads the plan, with the NSWP builder (our worlds, the kit, the template's defaults) and BitLogin
  (its family of sites). The orchestrator re-signs every announcement. The owner adds the DNS records, as before.
- **State (2026-12-08):** building; the switch is not made. Done: the DNS records and every new name on Vercel,
  sending on to the old for now (2026-12-05); the kit's parts 1 and 2 in kit 0.138.0 (NSWP 1259, 1262); BitLogin
  knowing bitportal.network and carrying a guest, live in its release f4b84d3 (BitLogin 104, 105, 107, 2026-12-07);
  BitPortal's two names and its carry, off until the switch (BitPortal 397, 399, 403, 404); the template's names
  (template 233). Next: the switch, as one step, by the runbook below; the Foundry and the Godot engine script are
  still to do.
- **Found the same day:** bitportal.network's nameservers are the same Cloudflare ones as bitblocks.network's
  (milan/susan.ns.cloudflare.com); no records yet.

## The names, settled by the owner

To the orchestrator's question ("Shall bitportal.network itself be the portal, with worlds at
<world>.bitportal.network?"), the owner, 2026-12-05: "Yes, that mapping".

- **The main address:** `bitportal.network` itself is the portal: the landing that leads with Cyberspace, and
  everything at portal.bitblocks.network today. `www.` the same.
- **Our worlds:** `<world>.bitportal.network` (gallery, grove, tour, arcade, observatory, workshop, library, cathedral,
  starter, foundry, playground).
- **The old addresses keep working, the same builds**: each Vercel project carries both names.

## What the plan has to answer (BitPortal's design note, before any build)

1. **What a visitor carries that lives per address.** A guest's account, saved doors, settings and keep-sakes are kept
   in the browser per origin, so on bitportal.network a returning visitor would start empty. The move has to carry
   them: the old address hands its records to the new one once, in the visitor's own browser, and nothing is lost.
   This is the move's hardest part, and the reason for the plan first.
2. **Every place an address is written:** world.json urls and previews; each site's manifest; the signed announcements
   (re-signed, their `r` and preview urls on the new names); the shell's list of worlds and its content rules; the
   kit's and the template's defaults (the airlock, the portal's address); BitLogin's family list (its main is the
   owner's word); the trials; the docs.
3. **What the old addresses do:** serve the same, as the owner said; whether a door or link on the old address
   leads on to the new one is the plan's question.
4. **Order:** DNS and Vercel names first (both addresses live, nothing else changed), then the carry, then the
   switch of what is announced, then the docs.

## Done so far (2026-12-05)

- The owner added the DNS records (`@` A 76.76.21.21, `*` CNAME cname.vercel-dns.com, DNS only).
- The orchestrator attached bitportal.network, www.bitportal.network and every world's `<name>.bitportal.network` to
  its Vercel project, each sending visitors on (307) to its old name for now, so nobody lands on a new origin empty
  before the hand-over is built. BitPortal's plan flips them at its switch step.

## Settled with the owner (2026-12-05)

BitPortal's design note (its PR 395) found that rooms are found by their world's address, so old and new addresses
serving in full would split every room in two; and that a guest lives in BitLogin's frame per top site. Put to him:
the old addresses hand over once and send on (recommended), or both in full, apart. His answer, word for word: "well if
we need to get rid of the old domains that is fine. bitportal.network is the main one going forward". So: the old
addresses hand a visitor's things over once and then send on, with path, query and fragment kept; they may be retired
later. A guest stays at the old address until BitLogin's carry exists (the note's recommendation, not overruled).

## The builder's part 1: every list of ours knows both (2026-12-07)

BitPortal's ask, step 1 of its plan, before anyone is sent to the new names. In NSWP:

- **The ICE service** (services/ice/) answers pages of bitportal.network and its own, as well as bitblocks.network.
  Nothing changes live until the owner deploys it again, under his Cloudflare login: `npx wrangler deploy` in
  services/ice, then the two `curl` checks in its README. The orchestrator puts it to him after the merge.
- **`FILE_HOSTS`** names the Grove at both: `https://grove.bitportal.network/items/` beside the old. Core
  `SAME_FILES` says they are one host under two names, so a file is asked at only one of them (`onceEachHost`): a
  missing file isn't asked for again of the same server under its other name.
- **Who may frame our worlds, and whose words they believe:** sites.json's `trustedClients`
  (`https://bitportal.network`, `https://www.bitportal.network`), beside the Airlock's site. Every world's
  `frame-ancestors`, the item box's, the Foundry's, and each world's `configure({ trustedClients })` read it. The
  kit's `itemBoxCsp` takes several clients.
- **Defaults that send someone to one address stay on the old name until the switch:** sites.json's `airlock`,
  `lobby` and `main`; the bridge's `home`; the Godot addon's `DEFAULT_AIRLOCK`. The new names send on to the old ones
  until then, so pointing a default at them now would send visitors to a new name before the carry exists. Each is
  changed at the switch (step 3).
- **Owed in this part:** the template's own `frame-ancestors` and clients (its own PR), and the Godot addon naming the
  new portal as a client (`NSWP.start({ trustedClients })`, with the Foundry's next export).
- **The trial:** trials/bitportal-network-frame.mjs.

## The builder's part 2: each world's own things follow it (2026-12-07)

Settled by the orchestrator (rule 11), on the builder's plan:
- the visitor's own music and pictures are not carried, and are named once at the new address;
- BitPortal's own carry chains through our worlds' carries;
- the switch is one step.

In NSWP, core carry.ts and protocol/02-doors.md, "A world that moves":

- **The carry page.** `/carry/` and its script `/carry/carry.js`, under rules of their own (`CARRY_CSP`: their own
  script, reaching nothing, in no frame). The script also comes first in the world's own page.
- **Turned on per world.** sites.json gives each world a `moved` setting:
  `{ "to": "https://<name>.bitportal.network", "from": ["https://<name>.bitblocks.network"] }`. The build then writes
  the carry page and puts the script in the page. It is left out until the switch, so nothing is built differently now.
- **The hand-over.** The old address hands over once, in three loads, and after that only sends on.
  - It is sealed with the browser's own cryptography (ECDH P-256, HKDF, AES-GCM). The page loads no library, so not
    NIP-44.
  - The cap is 64 KB: settings first, then saves, then the world's own keys.
  - Identity, and what is fetched again (`CARRY_LEAVES`), are never carried.
- **What stayed is said once.** The visitor's own files (`nswp-panels`), and anything over the cap, are said once at
  the new address in the world's own line (sdk carried.ts).
- **BitPortal's chain.** At its own top-level carry it sends the visitor to the first world's
  `https://<name>.bitportal.network/carry/#start=1&then=<other names, comma-separated>&back=<its own path>`.
  - Each world carries and goes to the next, by name, from the list built into it (every world in sites.json with
    `moved`).
  - The last goes back to `trustedClients[0]` plus `back`.
  - A world with nothing to hand over is passed in two loads.
  - The chain goes back after 20 s, whatever is left.
- **For the switch:** the old names must serve their build, not send on at Vercel. The hand-over runs in the old
  address's own page, so an old name that redirects before the page loads carries nothing.
- **Still to do:** the template, with the next kit release; the Foundry's build (scripts/build-godot-example.mjs) and the Godot engine script, together, where a Godot export can be checked. Until then the Foundry gets no `moved`.
- **The trial:** trials/world-carry.mjs.

## The switch, one step (the orchestrator's runbook, 2026-12-07)

The builder found that a browser keeps a cross-site frame's storage apart from the site's own: with the portal at
bitportal.network and worlds still announced at bitblocks.network, a world framed by the portal would start empty, a
guest included. So nothing moves piecemeal. The switch is one step, run by the orchestrator, after these are in:
BitLogin's guest carry on bitlogin.network's main (the owner's word), BitPortal's carry, the kit's per-world carry in a
release, the template's names, and the rooms' connection service redeployed by the owner (`cd services/ice`,
`npx wrangler deploy`).

At the switch, in this order, close together:
1. Each world's site gets its `moved` setting; the kit release that carries it deploys all sites.
2. In Vercel: every new name stops sending on and serves its build; every old name keeps serving its build (no
   Vercel redirect on an old name: the hand-over runs in the old address's own page, and a redirect would skip it,
   leaving the visitor's things behind); www.bitportal.network goes 308 to the apex.
3. Every announcement of ours is re-signed with its new url and pictures (the official key) and published; NSWP's
   stored copies and BitPortal's bundled list are refreshed from them.
4. The live trials against the new names, and a carry tried from the old names at a desk and on a phone.
5. The docs.

Also at the switch: BitPortal's trials move to serving the build as https://bitportal.network in its switch
branch (`switch-moved-to`), run before its PR opens; its bundled list is refreshed from the NSWP commit holding the
re-signed announcements. The Agent Playground moves too ("all our worlds"): the agents session gives it the new
name's frame rules and the kit's carry, and the orchestrator re-signs its announcement with the official key.

What is not carried, said once to the visitor at the new address: their own music and hung pictures (their own files,
still on their device), to be chosen again.

### The Starter Home at the switch (the builder's list, 2026-12-07)

release:all copies NSWP's `sites/template-demo/world.json`, `signed/` and `previews/` over a fresh template, so its move is
one NSWP commit before the switch's release: `world.url` to `https://starter.bitportal.network/`, `"moved": { "from":
["https://starter.bitblocks.network"] }`, `airlock` to `https://bitportal.network/go/` (the template's carry goes back to
its Airlock's site first); `signed/` re-signed for the new url (the official key); `sites/vercel-projects.json`
`templateDemo.url` and `sites/sites.json` `elsewhere.starter.url` on the new name; `sites/announcements/starter.event.json`
refreshed. In Vercel the template's project serves both names, the old never redirected. It is not in our worlds' chain:
BitPortal sends a visitor to `https://starter.bitportal.network/carry/#start=1&back=<its path>` on its own. The Foundry
gets no `moved` until its build and Godot's engine script take the carry; until then a Foundry visitor's things stay at
the old name.

### Each world answers its manifest at the new name itself (BitPortal, 2026-12-16)

Found in BitPortal 525's trials and proved read-only on the live Airlock: the Airlock treats a world as adopted only
if its `/.well-known/nswp.json` can be read, and the kit's fetchManifest refuses redirects. Today
`gallery.bitportal.network` answers 307 to bitblocks, so the Airlock shows "hasn't adopted the protocol" and would
send the visitor there by the whole tab, with nothing carried. No door carries a bitportal.network address yet, so no
visitor is hit. Before any door, announcement or bundled list switches to a `*.bitportal.network` address, every
world must answer `/.well-known/nswp.json` at that name itself: 200, `access-control-allow-origin: *`, no redirect.
Otherwise every crossing leaves the shell unsigned. Make it a check in the switch's live trials (step 4): for each
world, a manifest read at the new name with redirects refused.
