# The door's card: what a door shows of where it leads, on the browser's Airlock page

- **Asked:** 2026-12-08, by the owner: a door's page in BitBrowser's Airlock with the door's title and the world's
  details, "like a steam store page". Field names settled with BitBrowser on 2026-12-16; the kit's part is this.
- **Who:** the NSWP builder (the kit and our worlds' page); BitBrowser (its Airlock, BitBrowser PR 135 for the check);
  the template's page with the release after this.
- **State (2026-12-16):** merged (NSWP 1799, 456fc074), out with the kit release after 0.163.0. BitBrowser reads the
  third argument (BitBrowser PR 135, chromium 0037, wolvic 0084).

## The card

`window.nswp.navigate(destination, carried, card)`. The destination and `carried` are as before, and a browser that
reads two arguments loses nothing. The kit hands a card only where the page gave one: `portal.go(dest, { card })`,
with `card = doorCard({ … })` from `nswp-sdk`.

| Field | What it is | As the kit cleans it, and BitBrowser reads it |
|---|---|---|
| `title` | what the door is called, its sign | 1 to 60 characters, or no card at all (then the Airlock shows the address alone) |
| `summary?` | one line about the place | cut to 280 characters |
| `image?` | `{ url, sha256 }`, the place's wide picture | https only, no credentials; shown only if the sha256 of its exact bytes matches (BitBrowser: at most 2 MB) |
| `logo?` | `{ url, sha256 }`, a square mark | the same (BitBrowser: at most 256 KB) |
| `announcement?` | the place's signed kind-37300 event, as the page has it | for the browser to verify, never to trust as it stands; left out by the kit past 12 KB of card, by BitBrowser past 16 KiB (the rest kept) |

Text is plain: control characters, zero widths and the marks that turn text round are taken out. Pictures are fetched
only when the Airlock page shows, never in the background.

## Whose words they are

Everything on the card is what the page with the door says: the browser shows it as **"As <that page's host>
describes it"**.

The place's own words, **"As <the place> describes itself"**, only where its announcement is **Verified**
(protocol/01-worlds.md, "Verified"; core `verifyOrigin`), checked by the browser while the Airlock shows:

1. the manifest came from `https://<origin>/.well-known/nswp.json`, the origin of the announcement's `r` address;
2. the announcement's key is under its `publishers`;
3. the announcement's `d` is in that publisher's `worlds`;
4. the announcement's `r` is that world's `entry.url`.

A valid signature alone isn't enough: any key can sign an announcement naming someone else's world (BitBrowser, rightly,
2026-12-16). The browser remembers the key each origin vouched for and tells the visitor when it changes. There is no
badge, "official" or "signed by", for any key: verified means only that whoever controls that origin today vouches
for the key. No yes of the owner's was needed: it is the protocol's own rule, applied in the browser.

## What our worlds' page hands

- **A door of this world's own:** its sign, and the place's picture this site was given (its preview, by its hash).
- **A hall's door:** its sign, the summary of its announcement where the kit checked it names this place
  (`checkHallDoor`), its picture, and the announcement itself.

## The browser's side

BitBrowser (chromium 0037, wolvic 0084, BitBrowser PR 135); `browser/spec.md` section 4 names the third argument.

- It checks the card again by the same rules, and fetches the manifest only for an announcement whose `r` is on the
  door's own origin: no redirects, no cookies, `application/json`, at most 64 KB.
- The keys origins vouched for are kept outside private windows only; Forget answers clears them.
- A door that checks out still opens straight through: the card shows only when the Airlock does. The card at every
  door is a possible setting, off by default (the orchestrator for the owner, 2026-12-16).

## Still to do

- The template's page hands a card at its doors (its `go`), with the template release after the kit release that
  carries `doorCard`.
- The event's own pictures: its `image` tag carries no hash, so it isn't shown. A `preview` tag (with sha256) could be,
  if wanted.
