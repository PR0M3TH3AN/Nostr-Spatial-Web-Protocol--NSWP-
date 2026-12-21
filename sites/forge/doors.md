# Public worlds in The Forge

The editor lives at https://forge.bitblocks.network/. Each listed project gets a stable path there, for example /emberwick. Its level comes from an exact signed Forge post. Visitors arrive in Explore and can edit a copy. Visiting alone leaves their last editing session intact.

## Live alpha releases

While Forge is in alpha the owner wants tested editor and first-party example changes shipped to the existing live doors. The editor always opens blank. The panorama shows the blank gray grid in a tilted overview. No user draft, private save or community submission is included in this release scope. Keep the existing publisher, coordinates and routes. Keep the BitPortal starter list unchanged.

Build the kit, run typechecking and Forge tests, and build the standalone site. For the operator's existing live alpha release use `node --import tsx sites/forge/build.mjs --with-runner` from the configured desktop. Check the encrypted forge-runner.json alongside app.js. Do not commit the generated file. Other deployments omit this flag. See [desktop setup](README.md#private-reviews-and-agent-delivery). Run the headset crossing regression from the repository root.

```sh
WORLD_DIST="$PWD/sites/forge/dist" WORLD_ORIGIN=https://forge.bitblocks.network FORGE_EDITOR=1 npm run trial -- trials/airlock-doors-vr.mjs
npm run trial -- trials/forge-visitor.mjs
npm run trial -- trials/forge-release.mjs --checkpoint
node --import tsx trials/forge-hud.mjs --runner
```

Deploy only the checked Forge dist to nswp-forge. All seven example routes use that same runtime. For editor metadata changes update door/world.json, capture the blank editor with `sh scripts/heavy.sh node --import tsx sites/forge/preview.mjs` if the image changed. Review both images, then prepare just the editor announcement offline with `node --import tsx sites/forge/sign-editor.mjs`. Only pass its new event ID to the publication step. Use the example procedure below for changed example recipes or listings. Check live bytes and the origin manifest before publishing changed events. Read back the editor and all example doors. Do not reissue unchanged posts or announcements on code-only deployments. Check the movement and trigger behavior on physical hardware separately.

**Woodland Dive** uses its own signed post and the coordinate `forge-woodland-dive` at `/woodland-dive`. The editor playtest and public game use the same Woodland base and expedition settings. Keep `/woodland` available for visitors who want the original walk. The visitor trial covers the game wrist, Field journal and local Chimera playback in a simulated headset, plus desktop and phone entry.

## Connect two worlds

In **Entities**, choose **Place BitPortal door** for a framed, solid opening that a visitor uses explicitly. Choose **Place level transition** to draw a passable, invisible volume instead. Drag out the opening or volume. In **Volumes** select a placed item to change its dimensions, rotation, signal or destination. Ordinary doors and water portals remain available.

Pick a Forge level or signed BitPortal world from **Destination**, or paste another world’s Nostr naddr. A switch on the same signal can activate a level transition. A player who spawns inside one must leave before re-entering to trigger it. Crossings still go through the Airlock.

## Publish a door with media

1. Sign in and open **Worlds → Publish or update a door** or **Entities → Player spawn → 360° spawn preview & door**. Check that all eight arrivals are clear. Set the door name, summary and optional longer description.
2. Choose **Capture 360° at spawn**. This renders the first arrival at eye height, with the forward centre of the panorama facing world −Z. The 2048 × 1024 WebP and soft 256 × 128 copy stay local until you publish.
3. On desktop add up to 12 images and clips. Cycle through the gallery to add descriptions, move an item to the front or remove it. Pictures are converted to WebP. MP4 and WebM clips up to 1080p and 25 MiB keep their original audio and metadata.
4. Review visitor options. The previews and gallery are uploaded to Blossom by the publish press, after the world's own files. Anyone can copy these files, including files uploaded before you stop. Removing a gallery item does not erase it from Blossom. The review draft is in memory until you go back, change accounts or reload.
5. Choose **Upload N files and post for door review** (just **Publish public post for door review** when everything is already uploaded). One press uploads the world's files, the previews and gallery, then the region indexes, and signs the post last. BitLogin asks once for the files and once for the indexes and post where it can save many at one press, and about each file where it can't. If it stops, **Continue** resumes from the first file not yet confirmed. The public post includes the editable map or its verified file references, visitor settings and media references. Send its nevent to the host for review. The publisher signs the separate door announcement after approval.
6. To update a listing, open your own latest revision from **My published worlds**. Keep the same project and host slug. The description and gallery can be reused. Recapture after changing the map. Saving a new copy gives it a different project identity.

The sealed browser check is `npm run trial -- trials/forge-release.mjs --door`. It uses a disposable account and intercepted file and relay traffic.

## Share from the editor

1. In My Worlds choose **Share current landscape publicly…**. A public post includes the editable landscape. Keep confidential work in local or private account saves.
2. For a Cyberspace listing choose **Post only · Configure a door**. Review portable items, player models, local guide and local companion. Portable items start allowed. Creators can turn them off. Player models, the guide and the companion start off. Confirm the public post with your signer.
3. Give the Forge operator the public nevent to review. Anyone can open the post directly. A door also requires approval from the host that owns its address.

Every new public landscape carries the visible hashtag **#forge** and Nostr topic `["t","forge"]`. So does every landscape door. Search Cyberspace for **#forge** or filter relay queries by `"#t":["forge"]` and kind 1 for editable posts or 37300 for doors. Private saves never enter this flow.

## Prepare a listing

Run from the repository root with the packages built. Review the author, content, general audience suitability, spawn points, performance and requested options before approving any listing. Only use a new slug or the same project and author that already own that slug.

```sh
node --import tsx sites/forge/review-post.mjs SLUG NEVENT_OR_HEX_ID KIT "Short description"
```

For a post with creator-supplied media, omit the summary and optionally the kit. Staging verifies the public files against the signed hashes. Inspect the actual panoramas, images and clips before approval. The signed creator previews take precedence over local showcase captures. The build checks them against the approved announcement and the release check reads the public files again.

This stages a signed candidate in door/catalog.json and door/posts. The original author retains their signature. For the first-party examples, edit showcase.mjs and door/policies.json instead. Run `node --import tsx sites/forge/prepare-showcase.mjs posts --update-live` for a revision of a live example. Check the diff before proceeding. Both signing commands use the Forge publisher at ~/.config/nswp/forge.key locally. Never copy it into the checkout or deployment.

Each kind 1 post has an immutable ID. The author's project identifier stays stable across revisions. The door uses the Forge publisher and a stable d tag of forge-SLUG. Its e tag pins the reviewed post, x pins the recipe hash and forge-door repeats the creator's choices. An author's newer post needs a fresh review to change the public door. The app verifies the signed post from /posts/ID.json and falls back to relays for that exact event.

## Preview, verify and publish

```sh
node sites/forge/build.mjs --before-pictures
sh scripts/heavy.sh node --import tsx sites/forge/showcase-preview.mjs --doors --pictures
```

Review the screenshots in .shots/showcase and both panoramas. Check that each proposed route opens the intended level. ONLY=slug limits captures. Once approved, prepare and verify the listings offline.

```sh
node --import tsx sites/forge/prepare-showcase.mjs doors
node sites/forge/build.mjs
npm run test:forge
sh scripts/heavy.sh node --import tsx sites/forge/showcase-preview.mjs --doors
node --import tsx sites/forge/release-doors.mjs list
```

With release authorization deploy only sites/forge/dist to nswp-forge. Verify the site, then pass the exact approved door event IDs from the list. The release command checks the live app, routes, origin manifest, post signatures and both preview hashes. It verifies post readback before advertising the doors. The publisher never signs on behalf of a creator.

```sh
node --import tsx sites/forge/release-doors.mjs --publish DOOR_ID ...
node --import tsx sites/forge/release-doors.mjs --readback DOOR_ID ...
```

## Visitor features and limits

The kit handles rooms, voice, saves, allowed portable items and optional VRM or GLB player models. Recipes contain data only. An enabled guide greets visitors. **Visit → Call local companion** starts a follower on this device. Its walkable map covers the nearly level central 20 m square of the demos. Check that area on every new candidate. Woodland uses the dry shore beside the entrance for both agents. Actors pause in editing, overview and co-editing. They have no shared simulation, personal cross-world identity or remote AI service.

The optional agent code uses the NSWP Agents playground rules. Run `node sites/forge/refresh-rules.mjs /path/to/nswp-agents` to regenerate src/rules.mjs from the pinned commit in that script. Three.js stays external to that bundle.
