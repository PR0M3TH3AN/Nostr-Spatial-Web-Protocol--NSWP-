# A maker announces their own world: `announce`

The kit side of [forge-per-maker-keys](../backlog/forge-per-maker-keys.md). This is a design for review; nothing is built
yet. It answers the orchestrator's design ask (2026-12-15) on Astra's proposal: a maker publishes from inside the
Forge page with their own BitLogin signer. That signer signs the editable `#forge` post and a scoped kind 37300 door,
and the Forge's showcase key is never a fallback.

Marked **[BitLogin]**: what BitLogin has to build or decide. Everything else is the kit's (core, sdk, protocol text,
vectors) or Astra's (the Forge).

## What is missing today

- The `#forge` post is kind 1 (`sites/forge/src/cloud.ts`, `note()`). `signer.sign` already covers it: kind 1 is
  one of BitLogin's `ORDINARY_KINDS` (`[1, 7]`, `packages/widget/src/embedded/policy.ts`).
- The door is kind 37300. BitLogin's `signClass` puts it in "careful", and `ASKED_KINDS` (what `propose` may put to
  the person) is only `[0, 5, 10002]`. So today no world can have a visitor sign a door, account or guest.
- Widening `sign` or `propose` to 37300 is the wrong fix:
  - `sign` signs whatever note a world writes, with no question asked.
  - `propose` shows a whole note the world wrote, so a world could fill a door with any tags it likes (any `r`, any
    `p`, any `access`).
- A door is a public claim, "this key published this world", so it gets its own narrow ask. It is put by its
  **fields**, never as a note: the signer writes every tag itself. That is how `look` already works (NSWP-10, "Asking
  the person").

## The request

From the kit: `signer.announceWorld(door)`, which resolves to the signed event, or to `{ refused, why }`.

On the wire (NSWP-10), with every field named:

```json
{
  "t": "announce",
  "id": "an7",
  "door": {
    "d": "forge-6c1f…",
    "url": "https://forge.bitblocks.network/w/6c1f…/",
    "title": "Ember Hollow",
    "summary": "A small valley lit by lava.",
    "image": "https://forge.bitblocks.network/w/6c1f…/look.png",
    "modes": ["immersive-vr", "inline-3d"],
    "comfort": { "locomotion": "teleport", "intensity": "low", "seated": "yes" },
    "inputs": ["controllers", "hands", "keyboard-mouse"],
    "topics": ["forge", "landscape"],
    "languages": ["en"],
    "audience": "general",
    "contentWarning": null,
    "manifest": "https://forge.bitblocks.network/.well-known/nswp.json",
    "pins": { "post": "<64 hex>", "root": "<64 hex>", "policy": "<64 hex>", "preview": "<64 hex>" }
  }
}
```

- **What comes back:**
  - First, `asking`: the question is on BitLogin's own page or panel, as for `propose`.
  - In VR, `confirm` with `what: "announce"` instead (see "In VR").
  - Then, under the same `id`: `signed` with the whole event, or `refused` with `why` where something true can be
    said.
- **How the signer writes the event:**
  - The tags come from the fields alone, in the order `buildWorldEvent` in `@nswp/core` writes them.
  - It adds the site mark (`nswp:world`, the asking origin), as on everything it signs for a site.
  - The pins become four tags from a closed list: `["e", post]`, `["x", root]`, `["forge-policy", policy]`,
    `["forge-preview", preview]`. Readers that don't know the last two ignore them (§7.3, "Validation").
  - Pin values are 64 lowercase hex only.
- **[BitLogin] Who publishes it:** the signer publishes the signed door to the maker's own relays at their press,
  as `look` does, and the Forge publishes it to its own as well. A door only one side holds is easy to lose.
- **Not in v1, refused with `why: "fields"`:** `access` and `stock` (a paid world), `p` co-creators (naming other
  people in a stranger's door), `by-invitation`, and any field not named above.
- **Limits:** the ask limits BitLogin already has (`ASK_LIMITS`: 2 a minute, 10 an hour), one question at a time,
  five minutes at most.

## The checks, against verifyOrigin's §7.3

A door the signer signs should verify the moment it is published. So the four §7.3 rules are checked before
anyone is asked, twice:

- by the kit in the Forge page, which can read its own manifest;
- by the signer, which trusts nothing the page says.

| §7.3 rule (`verifyOrigin` check) | The kit, before sending | The signer, before asking |
| --- | --- | --- |
| 1. The manifest is from the entry's origin (`same_origin`) | `manifest` must be `<origin of url>/.well-known/nswp.json`; it fetches it from there, same origin | **The core of the scope:** the origin of `url` and of `manifest` must equal the asking origin (the browser's `event.origin`, never a field). https only, no user or password, no fragment in `url`. Refused with `why: "origin"` |
| 2. The event's key is a listed publisher (`publisher_listed`) | `manifest.publishers[<signed-in key>]` exists | The key it signs with is the one signed in for this site: the account, or the guest key made for this site. Never chosen by the page |
| 3. Its `d` is listed for that key (`world_listed`) | `publishers[key].worlds` includes `d` | **[BitLogin] decide:** fetch the manifest itself and refuse with `why: "unlisted"`, or leave this to the kit (recommended: fetch it, so a page can't ask for a door that won't verify) |
| 4. Its `r` equals the world's `entry.url` (`entry_url_matches`) | `normalizeUrl(manifest.worlds[d].entry.url) === normalizeUrl(url)` | **[BitLogin]** as for 3 |

In the kit, these run as one call, `verifyOrigin(draftWorld, manifest, manifestUrl)` from `@nswp/core`, on the door
as it would be signed. Any failed check is refused locally with that check's name, before the signer is bothered.
Astra's order (stage the files, release the index, routes and publisher grants together, then announce) makes all
four hold at announce time.

The field checks are the same on both sides:

- `d`, `title`, `summary`, `topics`, `languages`, `modes`, `inputs`, `comfort`, `audience` and `contentWarning`
  follow `parseWorldEvent`'s own rules and ceilings. A value it would drop is refused, not dropped: the maker must
  see exactly what is signed.
- `image` must be on the same origin, so the confirm and the door fetch nothing from elsewhere.
- **The shared rules:** BitLogin doesn't use `@nswp/core`, so the rules go out as vectors from
  `scripts/generate-vectors.ts` (`vectors/announce.json`): requests, and whether each is refused and why. Both sides
  test against them, as `vr-way.json` and the score vectors are used today.
- **Checking what comes back:** `isAnnounceAsked(event, { pubkey, door, origin })` in the core, on the pattern of
  `isScoreAsked`. It must be really signed, by the signed-in key, kind 37300, carrying exactly the tags built from the
  door plus this site's mark. Then `verifyOrigin` runs on it, parsed, as a visitor's client will.

## Updating and taking down

- **Updating:** the same `d` signed again by the same maker replaces the door (it is addressable). The question says
  "Update" where the signer has signed that `d` for this site before, and "Publish" otherwise
  **[BitLogin: it keeps a list of what it signed for each site]**.
- **Unhosting** needs no signature: the Forge drops the grant and the route, and the door stops verifying (rule 2
  or 3 fails). The maker can also take their door down themselves with `propose` kind 5, which already exists.

## The question, on a page and in VR

The same words in both places, written by the signer and never by the world:

- **Heading:** "Publish a world as you" (or "Update your world").
- **Who:** the account as the Allow shows accounts (name, short key, picture or colour), or "Guest" and the guest's
  short key. A guest reads one more line: "It will name your guest key. Sign in later to keep it."
- **What:** the title, large; the address (host and path, in full); the summary's first 140 characters; the
  audience, and a content warning if there is one, as a warning line.
- **What it means**, one line each:
  - "Anyone can find this world. Its door will say you made it."
  - "<host> hosts it, and can stop hosting it."
  - "You can take your door down later."
- **Yes and No:** "Publish" and "Not now", drawn alike, neither the default. Running out counts as Not now.
- **Not shown:** the pins (four hashes mean nothing to a person), and no picture. The world's own picture would
  need a fetch or a data address from the page that asked, and the door's look is the Forge's preview anyway.

**In VR** (the kit's half: `ui/vr-way.ts`, a new `what: "announce"` in `VrConfirmWhat`):

- The signer answers with `confirm`: `what: "announce"`, `title`, `words` (the lines above, in order), `warning`
  (the content warning) and `accounts`/`chosen` as for the Allow.
- The kit draws them on the same sheet as the other VR-way questions: the heading, the account row, the title, the
  address in the monospace face, the lines, and two equal buttons at the bottom.
- The trigger presses; the wrist menu stays reachable behind it (the arrival trial now checks that).

**[BitLogin] decide: who gets it in VR.** Today the VR way is opt-in at the phone pairing, and it is off
(`VR_WAY`). A guest never pairs, so as it stands a guest in a headset would have to take it off to publish.

- **Recommended:** draw `announce` in VR for everyone signed in, guests included, without the VR-way opt-in.
- **Why that is safe enough:** what it can sign is this narrow door, bound to the asking origin, which already
  controls whether the door verifies. A page faking the panel gains nothing it couldn't get by asking.
- The visitor's experience comes first (the owner's first rule). The owner should hear this choice before it ships
  (rule 18): it narrows nothing, but it does change who may be asked in VR.

## The pieces, in order

1. **Kit, protocol text:** NSWP-10, a new `announce` row and its section beside `look`. NSWP-01 gets the four pin
   tags and what each means. The spec's §7.3 is unchanged.
2. **Kit, core:** the door's field rules, `buildAnnounceEvent` (built on `buildWorldEvent`), `isAnnounceAsked`, and
   `vectors/announce.json` from the generator.
3. **Kit, sdk:**
   - `signer.announceWorld(door)` with the `verifyOrigin` pre-check;
   - `what: "announce"` in the VR way;
   - the docs (controls-kit.md, signing), the plugin skill, and the template's README where it covers publishing.
4. **[BitLogin]:**
   - `announce` in the widget's policy: a careful ask, never `sign` or `propose`;
   - the origin binding and the field and manifest checks against the vectors;
   - its page's question, and the `confirm` in VR;
   - the list of what it signed for "Update";
   - publishing to the maker's relays.
5. **Astra (the Forge):**
   - the Publish review;
   - the manifest made from the reviewed hosted inventory (no duplicate ids or routes, no author mismatch);
   - stage, then release atomically, then `announceWorld`;
   - unhosting drops the grant and the route.
6. **BitPortal:** "Made in the Forge by <maker>" kept apart from curation marks; the "publisher changed" warning per
   maker. This is BitPortal's wording, as in the backlog item.

Done looks like the backlog item's list. The kit's own check is a sealed trial in which a made-up signer answers
`announce`, run at the Forge page:

- the door comes back;
- it verifies against the Forge's own manifest;
- a door for another origin, an unlisted `d`, or a paid field is refused before anyone is asked.
