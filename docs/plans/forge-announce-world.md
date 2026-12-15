# A maker announces their own world: `announceWorld`

The kit side of [forge-per-maker-keys](../backlog/forge-per-maker-keys.md). This is a design for review; nothing is
built yet.

- **Who asked:** the orchestrator (2026-12-15), on Astra's proposal. A maker publishes from inside the Forge page with
  their own BitLogin signer, which signs the editable `#forge` post and a scoped kind 37300 door. The Forge's showcase
  key is never a fallback.
- **BitLogin's side is agreed:** its `docs/announce-world.md` (its PR 190, merged 2026-12-15). This plan uses its
  request as written and adds what BitLogin asked NSWP for: fixed names and a shape for the revision tags, with
  vectors from the generator, to pin its builder to (as its `look.ts` is pinned to `looks.json`).

Marked **[BitLogin]**: theirs to build or decide. Everything else is the kit's (core, sdk, protocol text, vectors) or
Astra's (the Forge).

## What is missing today

- The `#forge` post is kind 1 (`sites/forge/src/cloud.ts`, `note()`). `signer.sign` already covers it: kind 1 is
  one of BitLogin's `ORDINARY_KINDS` (`[1, 7]`, `packages/widget/src/embedded/policy.ts`).
- The door is kind 37300. BitLogin's `signClass` puts it in "careful". `ASKED_KINDS` (what `propose` may put to the
  person) is only `[0, 5, 10002]`. An application grant naming 37300 would be a standing licence to announce any
  world under the person's key, and a guest has no application grant. So today no world can have a visitor sign a
  door.
- Widening `sign` or `propose` is the wrong fix: both sign a note the world wrote. A door is a public claim, "this
  key published this world", so it gets its own narrow ask. It is put by its **fields**; the signer writes every tag
  itself, as `look` does (NSWP-10, "Asking the person").

## The request (BitLogin's, as agreed)

```
site   → signer   { nswp: "nswp-signer", v: 1, id, t: "announceWorld", maker, world: { …fields } }
signer → site     { …, t: "asking", id }                 at once
                  { …, t: "signed", id, event }          after the press: signed and published
                  { …, t: "refused", id, why? }          no, nobody answered, or not allowed
```

In VR, `confirm` with `what: "announce"` takes the place of `asking`, after the press guard.

| Field | Written as | Checked by the signer |
| --- | --- | --- |
| `maker` | (none) | 64 hex: the key this frame is signed in as, account or guest, or `refused`, `why: "maker"` |
| `world.d` | `d` | The project's stable name: 1 to 64 of `a-z 0-9 -` |
| `world.route` | `r` | `https` only, and at the asking site's own origin, exactly |
| `world.title` | `title`, `alt` | 1 to 80 characters, no control characters; the signer writes `alt` itself |
| `world.summary` | `summary` | Optional, at most 200 characters |
| `world.preview` | `preview` | NSWP-04's tag: an `https` address, `pano` or `flat`, its SHA-256, an optional `WxH` |
| `world.revision` | `revision` (below) | Four 64-hex values, under the one tag name NSWP fixes |
| others | NSWP-01's closed lists | `mode`, `capability`, `comfort`, `input`, `perf`, `audience`, `category`, `items`, `discovery`, `status`: each value from its list, or `refused`, `why: "fields"` |

- **No other tags:** the site writes no tag of its own, no `content`, no `p` and no `a`, so nothing in the door goes
  unshown on the confirm. `audience: "adult"` makes the signer add `content-warning` itself, as NSWP-01 says.
- **Not in v1:** `access` (a paid world) and co-creators (`p`). They name money and other keys, and would each need
  their own words on the confirm.
- **Replacing:**
  - The signer first reads the maker's current door at that `d`.
  - None: "Announce a new world".
  - One at this same site: "Update your world <old title>".
  - One at another site: `refused`, `why: "elsewhere"`.
- **Limits:** BitLogin's `ASK_LIMITS` (2 a minute, 10 an hour). The door is published to the maker's write relays and
  BitLogin's; the Forge publishes it to its own as well.

## The revision tag: what NSWP fixes

BitLogin signs no tag that exists only in one application's code. So the revision gets one name and one shape in
NSWP-01, as an optional tag any world may carry. The Forge is the first, but any world built from a signed recipe
can use it.

```
["revision", <root>, <source>, <policy>, <preview>]
```

| Position | Name in `world.revision` | What it is |
| --- | --- | --- |
| 1 | `root` | The hash its builder gives this revision of the world's content (the Forge's recipe root) |
| 2 | `source` | The id of the event that holds its editable source (the Forge's `#forge` post) |
| 3 | `policy` | The hash of the hosting policy the maker agreed to when publishing |
| 4 | `preview` | The hash of the preview the maker reviewed before publishing |

- **Its shape:** exactly five strings. Each value is 64 lowercase hex. At most one `revision` tag in an announcement.
  Any other shape is refused by the builder and ignored by a reader.
- **What it means to a reader:** nothing is checked against it; it says which revision the maker announced. A client
  may show the root short ("Revision 3f9a…"), and may find the source by its id. It changes no rule of §7.3, and it
  is not a permission (§7.3, "Validation").
- **One tag, not four:** the four values belong together, a revision is one thing, and one fixed name is easier to
  pin than four. No `e` or `x`: single letters are indexed by relays and read by other clients as references and file
  hashes, which these are not.
- **For Astra:** the preview hash may be the same SHA-256 as the `preview` tag's, which is the picture itself. If the
  Forge's preview hash is something else (a hash of the preview's recipe), NSWP-01 says so in its words. That needs an
  answer before the text is written.

**The vectors** come from `scripts/generate-vectors.ts`, as `vectors/announce-world.json`:

- Each case gives the request (`maker`, `world`), the asking origin and the signed-in key.
- What comes out is the unsigned event's tags in order, `alt` and `content-warning` included, or `refused` with its
  `why`.
- The cases:
  - one whole door;
  - one with each optional field left out;
  - `audience: "adult"`;
  - a route at another origin, a route over `http`;
  - a `d` out of shape, a title too long or with a control character;
  - a value off each closed list;
  - a revision value that isn't 64 hex, and a revision with three values;
  - a maker that isn't the signed-in key;
  - a field the request doesn't name.
- BitLogin's builder is pinned to the file. The kit's own builder (`buildAnnouncedWorld` in the core) is generated
  against it, so the two can't drift.

## The checks, against verifyOrigin's §7.3

A door should verify the moment it is published, so the four §7.3 rules are checked before anyone is asked:

- by the kit in the Forge page, which reads its own manifest;
- by the signer, which trusts nothing the page says.

| §7.3 rule (`verifyOrigin` check) | The kit, before sending | The signer, before asking |
| --- | --- | --- |
| 1. The manifest is from the entry's origin (`same_origin`) | It fetches `<origin of route>/.well-known/nswp.json` from its own origin | **The core of the scope:** `route` at the asking origin (the browser's `event.origin`, never a field), https, no user or password |
| 2. The event's key is a listed publisher (`publisher_listed`) | `manifest.publishers[maker]` exists | `maker` is the key signed in for this site; the page can't choose another |
| 3. Its `d` is listed for that key (`world_listed`) | `publishers[maker].worlds` includes `d` | Not checked (BitLogin doesn't fetch the manifest). Its "elsewhere" rule stops a site taking over a `d` announced at another site |
| 4. Its `r` equals the world's `entry.url` (`entry_url_matches`) | `normalizeUrl(manifest.worlds[d].entry.url) === normalizeUrl(route)` | Not checked, as 3 |

- **In the kit:** one call, `verifyOrigin(draftWorld, manifest, manifestUrl)` from `@nswp/core`, on the door as it
  would be signed. A failed check is refused locally, by its name, before the signer is bothered.
- **Astra's order** makes all four hold at announce time: stage the files, release the index, routes and publisher
  grants together, then announce.
- **What comes back** is checked with `isAnnounceAsked(event, { maker, world, origin })` in the core, on the pattern
  of `isScoreAsked`. It must be:
  - really signed, by `maker`, kind 37300;
  - carrying exactly the tags the vectors' builder makes from the request, plus this site's mark.

  Then `verifyOrigin` runs on it, parsed, as a visitor's client will.

## Taking down

Unhosting needs no signature: the Forge drops the grant and the route, and the door stops verifying (rule 2 or 3
fails). A maker can take their own door down with `propose` kind 5, which exists today.

## The confirm, on a page and in VR

The signer's words (BitLogin's doc), drawn by the kit in VR exactly as sent:

> **Announce a world as <maker's name or short key>?**
> <title>, at <route's origin and path>
> Made in <the asking site>. Anyone can see it, and its door will name you as its maker.
> Revision <short root>. [Announce] [Not now]

- **An update** says "Update your world <old title>", and shows the old and new title and address where they differ.
- **A guest is asked to log in first** (the owner, 2026-12-15: "Yes everyone but some limits apply like for
  publishing the world. That should require a login."). Publishing a world needs a logged-in account; a guest key never
  signs a door.
  - A guest who presses Publish is offered, in the same panel and in VR: "Publishing a world needs a login. Secure
    this account, or sign in." Securing keeps the same key, so the world is theirs with nothing to redo.
  - Once logged in, the publish goes on from where it was; nothing the maker set is lost.
  - Refused for a guest with `why: "login"`. This replaces the earlier "guests publish" reading.
- **In VR, for everyone (the owner, 2026-12-15, "Yes everyone"):** the signer sends `what: "announce"` to every
  logged-in maker in a headset, with no phone pairing needed, and to a guest the login offer above.
  - The kit draws `what: "announce"` for anyone the signer sends it to.
  - The ask is bound to the asking origin, which already decides whether the door verifies. A page faking the panel
    gains nothing it couldn't get by asking.
- **In the kit (`ui/vr-way.ts`):**
  - a new `what: "announce"` in `VrConfirmWhat`;
  - drawn on the VR-way sheet: the heading, the account row, the title, the address in the monospace face, the
    signer's lines, and the guest's two buttons in the order sent;
  - Announce and Not now drawn alike, pressed with the trigger. The wrist menu stays reachable behind it
    (`trials/arrive-immersive.mjs` checks that now).

## The pieces, in order

1. **NSWP, protocol text and vectors (the first PR, what BitLogin waits on):**
   - NSWP-01: the `revision` tag, its shape and meaning;
   - NSWP-10: the `announceWorld` row and its section beside `look`;
   - the core's `buildAnnouncedWorld` and `isAnnounceAsked`;
   - `vectors/announce-world.json` from the generator.

   §7.3 is unchanged.
2. **NSWP, the sdk:**
   - `signer.announceWorld({ maker, world })`, with the `verifyOrigin` pre-check;
   - `what: "announce"` in the VR way;
   - the docs (controls-kit.md, signing), the plugin skill, and the template's README where it covers publishing.
3. **[BitLogin]:**
   - `announceWorld` in the widget's policy, pinned to the vectors;
   - the "elsewhere" read;
   - its page's question with the guest's lines, and `confirm` in VR;
   - publishing to the maker's relays and its own.
4. **Astra (the Forge):**
   - the Publish review;
   - the manifest made from the reviewed hosted inventory (no duplicate ids or routes, no author mismatch);
   - stage, then release atomically, then `announceWorld`;
   - unhosting drops the grant and the route.
5. **BitPortal:** "Made in the Forge by <maker>", kept apart from curation marks, and the "publisher changed" warning
   per maker.

**Done** looks like the backlog item's list. The kit's own check is a sealed trial at the Forge page, with a made-up
signer answering `announceWorld`:

- the door comes back, matches the vectors and verifies against the Forge's own manifest;
- a door for another origin, an unlisted `d`, or a paid field is refused before anyone is asked.
