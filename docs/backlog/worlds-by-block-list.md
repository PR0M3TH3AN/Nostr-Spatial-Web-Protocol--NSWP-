# The portal shows every world unless it is blocked, and a "bad" world to try the block list on

- **Asked:** 2026-12-02, by the owner: "for now lets make it not a white
  list. It can be black list based. So we see new worlds populate. Then we
  can test our black list on a demo "bad" world/creator."
- **Who:** BitPortal (what the portal shows); the NSWP builder (the test
  world, and a way for the owner to make a test key); the owner (keys,
  signing, hosting, publishing, the block).
- **State:** **live since kit 0.115.0** (2026-12-03), and the block test passed live (below).

## What changes

Today the portal shows only worlds on its operators' allow lists
(`INSTANCE.allowListOnly: true`) and the shipped starter set; strangers'
worlds were planned behind a switch, off by default.

Now:

- **Every announced world is shown unless it is blocked**
  (`allowListOnly: false`), in the lobby, the room's wall and Cyberspace.
  This is "for now", by the owner's word.
- **What stays, from his earlier answers:**
  - worlds for adults are not shown;
  - a stranger's pictures are held until the visitor comes near or presses;
  - doors say "Not checked" until the kit's check;
  - a world whose own site doesn't confirm its announcement (the vouch)
    is not shown.

  The vouch is not an allow list: any site vouches for itself. It stops
  someone announcing a world in another site's name.
- **The operators' block lists apply everywhere:** worlds, people and
  their worlds, hashtags and words (from BitFeed's next version), and items
  once those lists are in.

## The "bad" world test

1. A test creator key, made by the owner himself; no session writes a key.
2. A harmless demo world from the template, plainly named as a block-list
   test, signed with that key.
3. Hosted at an address of its own, published by the owner.
4. Seen in the portal, then blocked with `bitgate lists add worlds-blocked`
   (or `people-blocked` for its creator) signed by the operator key, and
   seen gone.

The keys, the host and every signing and publishing step are the owner's
word.

### As approved (2026-12-02)

1. **BitPortal's operator becomes the official key** (`546f…`, npub123he77…)
   in place of the personal key. The block is signed by it.
2. **The test key:** `node scripts/save-key.mjs --new`, run by the owner
   himself, in his own terminal. It makes a fresh key from the machine's own
   randomness, shows only its npub, and saves it once he says yes: the key in
   `~/.config/bitblocks/keys/<npub>.key` (hex, mode 600, in a folder at 700)
   and its entry in `~/.config/bitblocks/keys.json` (600), where `sign-as`
   finds it. The key is never shown, and it refuses to run from a pipe or a
   script. He gives the orchestrator the npub it shows: that is the test
   npub for step 4. **Done (2026-12-03):** the test npub is
   `npub1yckkcknsfsdk55a0wm0yzqv424ld92x2mj8cf3uqx80qetrvnd9sa22xnz` (hex `262d6c5a…`).
3. **The world:** `demos/block-test-world/` in NSWP, made with the
   template's own create step, titled "Block-list test world". It is never
   in our sites.json, starter set or lists
   (`packages/core/test/demos-kept-out.test.ts` holds sites.json to that).
   The folder keeps only what changed in a fresh copy of the template at
   689b287 (`world.json`, `home.json`), as `sites/template-demo/` does, and
   its README gives every step.
4. **Signed** by the orchestrator through `sign-as` with the test npub, at
   the owner's word; **served** on a new Vercel project at a `.vercel.app`
   address, at the owner's word; **published** by the owner. In order
   (`demos/block-test-world/README.md`, "Making it"):
   1. a fresh clone of the template at 689b287, with the folder's two files
      put in;
   2. the owner's `.vercel.app` address set as `url`, then `npm run preview`;
   3. `sign-as npub1yckkcknsfsdk55a0wm0yzqv424ld92x2mj8cf3uqx80qetrvnd9sa22xnz sign-world` on the copy's world, then the
      template's own `npm run check` (its exit said) and `npm run build`;
   4. the owner deploys `dist/` and publishes with `nswp publish`;
   5. `world.json`, `signed/` and `previews/` copied back.

   Only the announcement is signed: the home layout is left unsigned on
   purpose, since the listing and the block read only the announcement. That
   is not how a real world is made. Walked in a scratch copy on 2026-12-03
   with a throwaway key: the template's check exited 0 and its manifest named
   only that key.

   **Where it stands (2026-12-03):**
   - **Signed and served: done.** The orchestrator signed it with the test
     key (`262d6c5a…`), at the owner's word. The template's check and build
     both exited 0. It is deployed and live at
     <https://block-list-test-world.vercel.app/> (the owner: "Yes, deploy
     it"). `world.json`, `signed/` and `previews/` were copied back in PR
     920, with a "For real" record in the folder's README.
   - **Published:** the owner's step, with `nswp publish`, and still to come.
     Then step 5, after the release.
5. **After the release** carrying the block-list portal, it is seen in the
   portal. It is then blocked by the orchestrator, at the owner's word
   ("ok run the block command too when your ready"), signed by the official
   key through `sign-as`, which runs BitGate's own `bitgate lists`
   (BitGate's docs/operator-lists.md, "Trying it on a test world"). From
   NSWP, first the dry run, which signs and sends nothing:

   ```bash
   node scripts/sign-as.mjs npub123he77g6hgycgams28vnvpdkd6ruurwg37cq20a7s367asv65qxqlm2xat bitgate-list add worlds-blocked 37300:262d6c5a704c1b6a53af76de410195557ed2a8cadc8f84c78031de0cac6c9b4b:block-list-test-world
   ```

   It is the owner's first list, so the dry run says no copy of
   `worlds-blocked` was found and asks for `--new`, which starts it. Then the
   dry run again with `--new`, and at the owner's word the same with
   `--new --yes`, which signs and publishes the new list:

   ```bash
   node scripts/sign-as.mjs npub123he77g6hgycgams28vnvpdkd6ruurwg37cq20a7s367asv65qxqlm2xat bitgate-list add worlds-blocked 37300:262d6c5a704c1b6a53af76de410195557ed2a8cadc8f84c78031de0cac6c9b4b:block-list-test-world --new --yes
   ```

   It is then seen gone. `bitgate-list remove … --yes` undoes it (`--new`
   goes only with `add`; once the list exists it isn't needed).

## The test, done live (2026-12-03)

- **Before:** a read-only look at https://portal.bitblocks.network/doors/ (relay reads only; nothing the page would
  publish was sent) showed "1 new world from people you don't follow, not checked yet". After "Check their sites" it
  showed "Block-list test world … Verified".
- **The block:** at the owner's word ("ok run the block command too when your ready"), the orchestrator ran
  `sign-as … bitgate-list add worlds-blocked 37300:262d6c5a…:block-list-test-world --new --yes`, signed by the official
  key (546f…). It made event 513708a7…, and nos.lol, relay.primal.net and nostr.mom accepted it; relay.snort.social
  timed out. `bitgate lists show` reads it back.
- **After:** the same look shows no count line and no test world.
- `remove` undoes it, as a dry run first.

## In BitBrowser's Airlock (2026-12-16)

BitBrowser warns at its Airlock of a world the operators have blocked, or whose maker they have (BitBrowser PR 139,
wolvic 0086; the orchestrator's answers of 2026-12-16).

- **Read over https, never from relays:** from BitPortal's static file `https://portal.bitblocks.network/lists/blocked.json`,
  the operator's signed kind-30078 lists (`bitportal:governance:address-deny:v1`, `user-deny:v1`) as BitPortal reads them.
  Each is checked against the operator key pinned in the browser; the newest per `d`, entries from its own tags. The
  file's unsigned conveniences are not used, so a server can serve a stale list but can't add a block.
- **Matched as BitPortal's Airlock matches:** by the blocked world's own announcement, which the file carries
  (`worldEvents`, each as its maker signed it, checked, its coordinate on the worlds list): the origin its `url` names.
  A site can't dodge that by dropping its manifest. And through the world's own manifest: every publisher key and
  world on the door's origin gives `37300:key:d`, or its maker if the key is on the makers list. An operator's own
  world is never blocked.
- **A warning, not a stop:** "BitPortal's operators have blocked this world" (or its maker), Go back and Go anyway. A
  blocked world never goes straight through; no door waits for the read. Lists not read yet are said so; a file over a
  week old is said to be out of date and still applies.
