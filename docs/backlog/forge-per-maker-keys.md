# Forge worlds are signed by their makers, and the Forge vouches only for what it hosts

- **Asked:** 2026-12-15, by the owner: "now that is kinda a special case because forge is a door that publishes
  doors. So how will that work? Not every door made with forge should get a blanket pass i think." He chose
  per-maker keys ("Yes, per-maker keys") on the orchestrator's recommendation.
- **Who:** Astra (the Forge: its publish flow and its manifest). BitPortal for the door's wording. The kit only if
  the manifest's publisher list needs more than it has today.
- **Today:** the Forge's own key (1ebcbe55…) signs the Forge and Astra's showcase worlds (forge, emberwick,
  switchyard, woodland announced; signal-nine, afterlight, court-of-the-sun listed only), and the live manifest at
  forge.bitblocks.network lists them for that key. All four announced ones verify. No visitor publishes yet.

- **Publishing from VR, and a login (2026-12-15).** Asked "In VR, should publishing a Forge world be open to
  everyone signed in, guests included (recommended), or only to people who paired their phone?", the owner answered:
  "Yes everyone but some limits apply like for publishing the world. That should require a login." So BitLogin's
  confirm for publishing a world is drawn in VR for everyone, with no phone pairing needed, and publishing a world
  needs a logged-in account, not a guest key. This replaces the earlier reading that guests publish (BitLogin PR 190,
  docs/plans/forge-announce-world.md): a guest who presses Publish is offered "Secure this account" or sign-in first,
  in the same panel and in VR, and the world is published once they have.

## The rule

A verified door means provenance, not endorsement: this site really hosts this world, and this key really
published it (spec §7.3). So:

1. **A world made by a visitor is signed by the visitor's own key**: their BitPortal identity. Publishing a world
   needs a login (the owner, 2026-12-15, below): a guest is offered signing in or securing their guest account first,
   on the same screen, and publishes once they have. The Forge's key signs only the Forge and the Forge's own worlds, never anyone else's.
2. **The Forge's manifest lists each maker's key with the worlds that maker published through it**, at their Forge
   addresses, and nothing else. It's made from what the Forge hosts, so it changes as people publish. A world the
   Forge stops hosting, or a maker it drops, leaves the manifest at once, and their doors stop verifying.
3. **The door says who made it**: "Made in the Forge by <maker>", never "official". The existing "publisher
   changed" warning works per maker.
4. **Trust comes from curation, as now.** A Forge world reaches the starter set or Cyberspace only when a curator
   lists it, normally the official key picking the good ones; ratings from people a visitor follows add to it.

## Why not one key for everything

One Forge key signing every stranger's world would make a griefer's world look exactly as trusted as an official
one, and one leaked key would put every Forge door in doubt.

## The kit's side

A narrow ask, `announceWorld`, agreed with BitLogin (its `docs/announce-world.md`, PR 190). The site names fields,
and the signer writes every tag of the kind 37300 door itself, bound to the asking origin. It never widens `sign` or
`propose`. NSWP's part, which BitLogin waits on: the `revision` tag's name and shape in NSWP-01, with vectors from
the generator. Also the kit's §7.3 pre-check and the confirm drawn in VR. All in
[docs/plans/forge-announce-world.md](../plans/forge-announce-world.md). Design for review; nothing is built yet.

## Done looks like

- A visitor publishes a world from the Forge, signed by their own key with no key prompt beyond their sign-in.
- Its door verifies in BitPortal's airlock, names its maker, and carries no official mark.
- Unhosting it makes its door stop verifying.
- A world signed by one maker can't be listed under another's key in the manifest.
