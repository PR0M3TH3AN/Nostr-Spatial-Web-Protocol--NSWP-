# Moving our worlds to the BitPortal key

> **Called off on 2026-12-02.** The owner ran `save-key` with his official key's nsec, and it showed
> `npub123he77g6hgycgams28vnvpdkd6ruurwg37cq20a7s367asv65qxqlm2xat` (`546f9f79…`): the publisher that already signs
> every world and item. His words: "I guess i entered the wrong npub there. Lets just use that one". So the key that
> signs everything today **is** his official key, and nothing has to move: no `next` or `former`, no announcements
> signed again for the move, no new coordinates. Steps 2 to 10 below won't happen. `npub1f0uz…` stays what it was, the
> key that signs BitPortal's starter list. (The six starter items are still to be signed again, under the publisher
> key, from their current inputs. That was planned before this move.)
>
> **Kept as the start of `docs/backlog/moving-to-a-new-key.md`.** The owner: "it would be a good idea to have a
> migration process in place for when an account is compromised. For ourselves and for other users. So i dont think
> the idea of migration is bad. Just not needed right now." The rest of this page is the record of a planned move:
> - **The `next`-then-`former` order is written in (steps 3, 5 and 7).** Name the new key as `next` first, so its
>   announcements verify the moment they are out. Switch to it (the old key becoming `former`) only with the signed
>   files. Publish before releasing that switch, so no door leads to a world not yet announced.
> - **The work is on the branch `former-publisher`** (closed PR 897): `next` and `former` in `sites.json`,
>   `movingKeys` and `manifestPublishers` in `sites/shared/moving-keys.js`, ratings counted across both coordinates
>   (`tallyRatings`'s `also`, `doors[].also`) with tests, and `trials/manifest-keys.mjs`. Those names are held for
>   that branch and aren't given on main.
> - **A compromised key needs more than this plan.** This plan moves between two keys the owner still trusts, so the
>   old key's announcements keep verifying until the end. After a compromise, what the old key signs can't be trusted
>   from the moment it was taken. The site must stop naming it at once, not at the end, and must say which of its old
>   announcements are its own. That is the backlog entry's to work out.

From the NSWP builder, 2026-12-02, for the orchestrator; approved in this order the same day. The owner's words:
"I want to make sure we use the official operator key to sign all our real worlds", and of the move, "yes a migration
is fine". He later clarified that this is **the BitPortal key**: the official operator for BitPortal's own worlds and
items, not a general BitBlocks key.

The keys:

- **The BitPortal key:** `npub1f0uz4yu689s4tenw20kf0qu3py7w0pghpnaa5w9dwalaumj9x7sq6gtw7j`
  (`4bf82a939a396155e66e53ec978391093ce785170cfbda38ad777fde6e4537a0`). It already signs BitPortal's starter list.
- **The old publisher:** `546f9f791aba0984777051d93605b66e87ce0dc88fb0053fbe8475eec19aa00c`. It signs every world
  and item today.
- The owner's personal key (`a4a6b584…`) is BitPortal's operator today; the BitPortal key takes its place there.

A world's address includes its signer (`37300:<key>:<d>`), so moving changes every coordinate. This is a transition,
not a cut: for a while each site names both keys, and the old announcements stay where they are.

## What names the old key today

Read on 2026-12-02, each repository's main.

- **NSWP**
  - `sites/sites.json` `publisher`. Our pages and the build derive everything from it: each world's coordinate and
    naddr, the doors between our worlds, ratings, the Arcade's boards and achievements, the manifest's `publishers`,
    and `access`. One field moves all of that.
  - `sites/announcements/*.event.json`: the nine worlds, the Starter Home and the Foundry among them.
  - `sites/template-demo/signed/world.event.json` and `layout.event.json`, and its `world.json` (`items_offered`).
  - `sites/items/*.event.json`: the six starter items.
  - `items_offered` (the dart blaster) in seven `world.json` files: arcade, gallery, grove, library, observatory,
    tour and workshop. Also `itemsOffered` in the same seven `src/main.ts` files.
  - `packages/core/test/avatar.test.ts`: only a constant in a test. The kit's own source names no key.
- **BitPortal:** `src/starter/starter-set.json`, `src/starter/items.json`, `src/starter/checked.json`, and
  `src/shared/instance.ts` `operators` (today the owner's personal key).
- **The world template:** `home.json` (two portals to the reference worlds), `doors/index.json` and `AGENTS.md` (the
  dart blaster's coordinate).
- **None** in BitLogin, bitportal-art, nswp-agents, BitUnlock or BitBrowser.

## What visitors notice, and how the transition covers it

- **Saved places, others' lists, links and naddrs** name the old coordinates. They keep working while the old
  announcements stay on relays and each site's manifest names both keys, so either announcement verifies against its
  site. An addressable event is replaced only by the same key and `d`, so publishing under the BitPortal key never
  removes an old one.
- **Ratings** (kind 37305) are by coordinate. During the transition a world's tally is its old coordinate's plus its
  new one's. It counts the same raters, each rater's newest rating only, across the two. Counting both stops when
  `former` is dropped.
- **The Arcade's boards and achievements** are keyed to the world's coordinate, so the new boards start empty. They
  are kept on the device and posted at the visitor's press, so nothing is lost; it is a fresh board.
- **Items:** a bag holding `37303:546f…:dart-blaster` keeps it, and it resolves while the old item events stay.
  Worlds offer only the new coordinate after the move, so someone who added the blaster before can add the new one as
  a second item. Both may be held.
- **Room presence and docents** follow the page, so they switch at deploy, all at once.

## The order

Who does each step: **owner** means his word or his own hands, and every signing, publishing and release is his. **Builder**
means a PR from this session. **BitPortal** means its session, on the orchestrator's brief.

1. **Builder:** `scripts/sign-as.mjs` (PR 894) signs as one of the owner's keys, named by its npub, through the kit's
   own `sign-world`, `sign-list` and `sign-item`. It never publishes. `scripts/save-key.mjs` (PR 895) saves a key
   from its nsec where sign-as finds it.
2. **Owner:** saves the BitPortal key, in his own terminal:

   ```bash
   node scripts/save-key.mjs
   ```

   He pastes the nsec when it asks; nothing shows as it is pasted. It shows only the npub and asks before saving. The
   key is then kept **unencrypted** on this machine, in `~/.config/bitblocks/keys/<npub>.key` (mode 600, in a
   folder only his user can open), and named in `~/.config/bitblocks/keys.json`. No session writes either file. A
   key kept under a passphrase (NIP-49's `ncryptsec`) could come later.
3. **Builder** (PR 897): `sites/sites.json` gains `next`, the BitPortal key, named before anything is announced
   under it. Every manifest names `publisher` and then `next`, so the new announcements will verify the moment they
   are out. Our worlds' coordinates, doors and boards stay the old key's for now, so a release before step 7 sends
   nobody to a world not yet announced. The kit counts ratings under both coordinates (a test holds the tally). Nothing
   is signed yet. `trials/manifest-keys.mjs` checks the built manifests.

   The first version of this plan made the BitPortal key `publisher` here. That would have pointed our doors at the
   new coordinates as soon as any release went out, before the new announcements existed.
4. **Owner** (or the orchestrator for him, with sign-as, at his word): signs everything again with the BitPortal key,
   each from its unchanged input with the same `d`:
   - the nine announcements;
   - template-demo's world and layout;
   - the six starter items, from their current inputs (with the grips, the rounds and the newer script).

   This replaces the earlier step of signing the six items again with the old key: they are signed once, under the
   BitPortal key.
5. **Builder:** commits those signed files. `publisher` becomes the BitPortal key and `former` the old one, with
   `next` gone, so our coordinates, doors and boards are the new key's. `items_offered` and `itemsOffered` move to the
   new item coordinate in the seven worlds and template-demo, and the gate runs.
6. **Owner:** a release that carries step 3 (any release after it will do), so the live manifests name both keys
   before any new announcement is out.
7. **Owner:** `nswp publish` of the new announcements and items to the four relays in `sites/sites.json`, on his
   word. **Then** a release of step 5, so our doors lead to the new coordinates only once those are announced.
8. **BitPortal:** `INSTANCE.operators` becomes the BitPortal key. `starter-set.json`, `items.json` and `checked.json`
   move to the new coordinates, and the starter list is signed again by the BitPortal key (the owner signs). BitPortal
   then makes its release.
9. **Builder:** moves the template's `home.json` portals, `doors/index.json` (`npm run doors`, after step 7) and
   `AGENTS.md`, in a template PR.
10. After the new announcements have spread (`nswp worlds --verify` finds each on at least three of the four relays):
    **builder**, a PR dropping `former` from `sites.json`, so manifests name only the BitPortal key and ratings count
    the new coordinate alone; then **owner**, a release.
11. **The template's half** (with step 9): the Starter Home's and template-demo's manifests come from the template's
    build. They need the same `next`/`former` naming before the new announcements for those two are published.

## At the end

The old announcements stay on the relays: no deletions. Once `former` is gone, an old naddr's Airlock says "Not
verified for this site". That is true, and enough.

## Kept

- Nothing is signed, published or deployed by a session on its own. No session reads or writes the owner's keys.
- `RECEIPT_ISSUERS` is not part of this move.
