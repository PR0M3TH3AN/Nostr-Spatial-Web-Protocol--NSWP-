# Billboards: paid ads in worlds that want them, through AdZap

- **Asked:** 2026-11-23. The owner: "another future possibility to use
  bitpotal to drive income. I have a project called AdZap that i think could
  be used to sell in game ads across all worlds that want to support it.
  Think billboards in game."
- **Who:** a written design first; the kit (a billboard a world can place),
  AdZap (the owner's own service, a private repository of its own) and
  BitPortal. Not briefed.
- **State:** asked; **next after revenue splits** (the owner, 2026-12-03: "And then after that i want to also bring in
  AdZap for in-game advertising and supporting adzap as a platform as well." See `bitunlock-revenue-splits`). "As a
  platform" reads as: worlds built with the kit can carry AdZap's ads as easily as any other kit feature, with the kit
  supporting AdZap's slots the way it supports items, not as a one-off in our own worlds. Not briefed.

## What AdZap is today (from its own README, read 2026-11-23)

The owner's service, live at adzaps.net. An ad is one permanent embed code:
a picture address (`/a/<slot>`) and a click address (`/c/<slot>`). What the
slot shows can change without the publisher touching anything. Advertisers
pay in bitcoin (ecash or a Lightning invoice); a click moves sats from the
advertiser to the publisher, less a fee; a Nostr key is the account. It
holds balances itself (it says so: custodial). No script, no frame, no
tracking pixel.

## The idea

A world that wants ads puts up billboards. Each billboard shows an AdZap
slot's picture; a visitor who presses it is taken to what is advertised;
the world's owner is the publisher and is paid for the click. A world that
doesn't want ads has none.

## For the design to settle

- **A billboard as a thing in a world:** part of the kit, so any world, the
  template and another engine can have one. It can be built into a world or,
  once things can be placed (`books-and-shelves`), placed by its keeper.
- **A press leaves the world.** Where it goes is somebody else's site, so it
  is a crossing like any other: the visitor is shown where they are going
  before they go, and can come back. An ad never opens anything by itself.
- **Always marked as an ad,** by the kit and not by the ad, so a billboard
  can't pass for part of the world or for the client's own menu.
- **What may be shown where.** A world has a rating; ads have to fit it. A
  keeper chooses what kinds of ad their world takes; a visitor can block an
  advertiser, and curated lists (BitGate's) can too. A billboard that is
  blocked or doesn't fit is drawn blank.
- **Honest clicks.** A world's owner is paid per click and controls the
  page a visitor is on, so the design says what counts as a visitor's own
  press, and what AdZap does about presses that aren't.
- **What a visitor's device tells AdZap:** showing a billboard fetches its
  picture from adzaps.net, which then knows that device was there. The owner
  has said of pictures in books that a visitor who wants more privacy uses a
  VPN; whether a visitor can also turn billboards off for themselves is for
  the owner.
- **Money:** AdZap holds balances and moves bitcoin, and BitPortal earning
  from ads in other people's worlds is a share of a payment. Both belong
  with the questions already waiting for a lawyer (`the-lawyer` on the
  owner's page: shares, and a service that touches payments).
- **In a headset,** and on a phone: how a billboard is pressed, and that
  leaving the world from a headset ends the session.

## Must not

- Put an ad in a world whose owner didn't choose to have them.
- Let an ad run anything, or draw outside its billboard.
- Tell an advertiser who a visitor is.

## Asked again, and what was found in AdZap (2026-12-03)

The owner: "Is AdZap something we could support in games? Rotating through
ad listings and recording impressions or clicks in game? That record
aspect is the part im not sure about. Also populating spaces with
relevant ads based on tags or world info for categories and sending the
world creator revenue as a result. I think AdZap would be not connected
to bitunlock or bitportal selling splits. Since AdZap is my own ad
platform. Also we could start with our current image based or nostr
based artstr sudio based images."

Read at AdZap 18e1826 (its README, `docs/EMBED_GUIDE.md`, `TAG_POLICY.md`,
`ARTSTR_CREATIVES.md`, `worker/src/click.ts`, `ads/serve.ts`):

- **The record is AdZap's own, and a world never writes it.** A view is
  the visitor's own browser fetching the slot's picture (`/a/<slot>`):
  AdZap notes a single-use serve for that slot and that viewer (a salted
  hash of address and browser). A click is the same browser going to
  `/c/<slot>`: it pays only where that viewer was served that ad, once;
  bots and repeats are sent on unpaid and uncharged; earnings wait 24
  hours in review. So a billboard needs no reporting of its own: showing
  the picture and following the click address is the whole record.
- **Rotation is AdZap's too:** the slot's address never changes and what
  it shows is chosen at each fetch. Slots on one page are given different
  advertisers. A billboard fetches again on arrival and now and then,
  never every frame: each fetch is a view on AdZap's books.
- **Paid by the click, not the view.** Views are counted and not paid.
  That is right for a world: the one being paid controls the page, so a
  view a world reports ("it was on screen for five seconds") can't be
  believed for money. Views in a world stay figures, not payments.
- **Relevance by tags exists:** a slot is given category tags and gets
  campaigns tagged alike (matched by exact word; AdZap's own note says a
  tag is not moderation, and what is shown is kept fit by reviewing
  creatives and where they lead).
- **The world's maker is paid by AdZap directly:** the publisher is a
  Nostr key, paid in sats to a Lightning address or as ecash locked to
  their key, less AdZap's own fee. No part of it goes through BitUnlock
  or BitPortal's shares: by his word, and it is how AdZap already works.
- **Starting from pictures works:** a slot serves a picture today (800 by
  150), and its creatives can already be Artstr Studio designs kept as
  Nostr notes and drawn to a picture by AdZap.

What a world adds that a web page doesn't:

- **AdZap must allow its pictures to be drawn in a world** (the
  permission header on `/a/<slot>` and on where it redirects to). It
  sends none today. A small change in AdZap, the owner's own.
- **A billboard's shape:** a banner of 800 by 150 is a strip; a billboard
  wants its own sizes.
- **A press leaves the world,** through the crossing that says where it
  leads; in a headset that ends the session, so the design says what a
  press does there (kept for later, or opened on leaving).
- **Pressed by the visitor, not by the world.** A world's page can open a
  click address by itself on any press. AdZap's one-paid-click-per-view,
  its review and its blocking of a publisher are the defence, as on the
  web; under BitPortal the crossing page is the client's and is a press
  the world can't make. The design says how much AdZap leans on that.
- **Which slot is whose:** a slot made by the same key that signs the
  world, so AdZap can tell a world's own billboards and take its tags
  from the world's announcement.
- **What a visitor's device tells AdZap** and whether a visitor can turn
  billboards off: still the owner's, as above.

State unchanged: asked; next after revenue splits; a design first.

**An outside review (Astra 6.3, 2026-12-11)** read AdZap's serving and click code and agrees: AdZap kept apart from
BitUnlock, pay by click (as AdZap does today, 5% fee, 3% for publishers who join in), never by a world's own report of
what was seen, since a world's code can say anything. Its list for the kit's billboard: images that can be WebGL
textures (cross-origin), several shapes of board, each shown ad tied to its own click so rotation can't send a visitor
to the wrong advertiser, ads fetched only near the visitor, a visitor's switch to turn sponsored boards off, nothing of
gaze, head movement, identity or purchases in any ad profile, and "save the sponsor for later" in VR, unpaid until
they visit. Its best idea: boards that advertise BitPortal's own worlds, events and items (step 6 of the order in
`bitunlock-revenue-splits`). State unchanged: asked; after revenue splits; a design first.
