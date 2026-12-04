# What a world may learn of what someone has bought

The NSWP builder, 2026-12-03, for the orchestrator. A plan, not code: nothing here is built. It is the kit's side of the
owner's decision 7 in `selling-in-its-final-form.md`: "only what it sells or stocks, and what they wear or hold in it."
It names no new protocol shape. Where one is needed, it says so, and NSWP-10's words change only once the shapes are
settled. It goes with `selling-a-paid-item-and-skin.md` and `selling-try-first.md`.

## Why it has to be said now

Today a world is told of a visitor's receipt for its own listings, meaning those sold by a key its own manifest names,
and of things bought through it (NSWP-10, "Tips, buying, and receipts"; `signer.ts` `have`). That rule hangs on the
**seller**. With BitPortal as the one seller of everything, every receipt is BitPortal's. So a world that names BitPortal
as a seller (any paid world would) would be told of every purchase the visitor ever made, through the back door
(BitLogin's session, section 10.10). The rule has to hang on the **thing** instead.

## What the kit asks BitLogin today

- **`have(listing)`:** asked by the front room for each listing in the world's manifest `access`. It can be asked by a
  world's own code for any listing (`worldSigner()`), and BitLogin decides whether to answer. It answers from what it
  holds, with no question and no network. A world loaded again may hear `none` until the sign-in address has next been
  shown there.
- **`buy(listing)`:** a purchase, at a press on BitLogin's own panel. Its receipt is the world's to see, since the
  world was where it was bought.
- **Arrival's `receipts`:** a client may hand up to eight receipts to the world it sends someone to (NSWP-03). Nothing in
  the kit reads them.
- **"Your purchases"** (BitLogin's `library` mode): shown on BitLogin's own page, and the world learns nothing from it.

The kit checks every receipt it is given (`readReceipt`) and never takes a "yes" without one. Which receipts are handed
over is BitLogin's to enforce, and is what changes.

## The rule, by the thing

A world is told that a visitor has a thing only where one of these holds:

1. **It sells it.** The thing's coordinate is in the world's own manifest, read from the world's own site: its `access`
   (its paid parts), or what it offers (`items_offered`).
2. **It stocks it.** The thing is on the world's stock list, the same list that decides whether it is paid the share
   for a sale made in it (decision 2). This rule reads the stock list, whatever shape it takes. Proposed in NSWP PR
   1005: `stock` in its world.json and its signed announcement, its own list apart from `items_only`, so a world that
   takes every item isn't put into "only these" to be a shop. A world chooses its shelves, and may know whether a
   visitor has what is on them.
3. **It was bought there.** Bought while the visitor stood in this world (the sale's `place`). As today's "bought
   through it".
4. **They are holding or wearing it there.** At their own press, for that one thing (below).

Nothing else. A world can't ask about a thing by naming it in its own code, since its code isn't its manifest. A world
that names a thousand things in its stock list to learn more is limited by that list's most (64), and is seen doing it
by anyone who reads its announcement.

BitLogin knows which world is asking by the browser's own word (the signer frame's origin, inside BitPortal's shell or
not; section 10.8), and reads that world's manifest from its own site, as it will for the place of a sale. So 1 to 3
need nothing the world says about itself.

## Holding and wearing: the press is the visitor's

A paid thing held or worn must show its receipt to others (the other plan). So the kit needs the receipt at the moment
the visitor holds or wears it, for a thing the world may neither sell nor stock. The difficulty: the kit runs in the
world's own page, so a world's code can call anything the kit can. If BitLogin answered `have` for "the thing they are
holding", a world could claim the visitor was holding anything, and learn of every purchase one by one.

So the receipt for a held or worn thing comes with **a press the world can't make**:

- **Inside BitPortal** (the client's menu, `menus-are-the-clients`): "Hold" and "Wear" are pressed in the client's menu,
  above the world. The client's own signer frame hands the receipt down with the press, for that one thing. The world's
  page never asks for it, and couldn't make the press.
- **Elsewhere** (the kit's own menu, drawn by the world's page): the first time a paid thing is held or worn in a world,
  BitLogin's own panel asks once: "Show that you have this here?" After that it is answered for that thing in that
  world without asking, as a world's signer remembers what it was let do. It is the same rule as `buy`: a press on
  something the world can't draw.

Either way, the world then knows what the whole room sees: that this person holds or wears this thing.

**Decided** (the orchestrator, 2026-12-03): both ways, as written, and **per thing**. A "for everything here" answer
would let a world's page claim the visitor holds anything and learn every purchase one at a time, which is the hole
this closes. The two shapes (the client's word to the world with the press, and BitLogin's answer) are the NSWP
builder's to propose with BitLogin's session, to the orchestrator for names. The alternative set aside was BitLogin
answering for anything in the visitor's bag: the bag is public, but whether each thing in it was bought is not, so
that would tell a world more than decision 7 lets it.

### The two shapes (settled, rule 11, on the NSWP builder's and BitLogin's joint proposal, 2026-12-03)

Under (A) the coordinate a row names is the thing's own, and that is also its listing. So BitLogin looks receipts up
by listing, as it does today.

**Inside BitPortal: the client carries the receipt down with the press.**

- **Up, world to client:** a Hold or Wear row of a paid thing names it, with the row field **`sold`**: the thing's
  coordinate.
- **Down, client to world:** at that row's press, BitPortal's shell calls its own BitLogin client's `have(listing)`.
  Under the platform every receipt is the site's own for BitPortal, so it answers with no question. The shell sends the
  receipt with the press, as the press word's field **`receipt`**: `{nswp:"menu", v, press:<id>, receipt:<signed
  receipt event>}`. Nothing is sent where the visitor has none.
- **The world's kit** checks it (`readReceipt`, the holder being the visitor's key) before holding or wearing.
- **The shell carries it, not BitLogin's frame.** A path between BitLogin's frames chosen by a page's word would be a
  new door. A receipt is signed, so whoever carries it, the kit checks it.
- **A row carrying `sold` is drawn by the client, never by the world.** The world writes the row, so a world could put
  `sold: <any thing>` on a row it labels "Wave" or "Open the door". A visitor's honest press would then hand it a
  receipt they never meant to show: every purchase, one press at a time, by deceit. So:
  - its words come from the thing's own note (its title) and the client's own verb ("Hold", "Wear"), never from the
    world's label;
  - it carries the client's own mark that pressing it shows the room they have it;
  - a `sold` the client can't read a note for is drawn as nothing to press.

  BitPortal's shell is the one client today, so this is its work and the kit's menu model's. The kit's own menu,
  outside BitPortal, has no such row: it uses `show`.

**Since the Bag became the shell's own** (the client's menu, step 2, pull request C), the Hold and Wear rows above are
the client's already, and holding crosses as the `holding` setting, not a press. `selling-in-the-clients-menu.md` is
the plan for BitPortal from here: `paid: {item, proof}` beside `holding` or `wearing`, in place of `sold` and `receipt`.
Settled by the orchestrator (2026-12-03), with its own change: a world under a client is handed the proof, never the
receipt.

**Elsewhere: one question on BitLogin's panel, per thing per world.**

- **The request:** **`show`**, `{t:"show", id, listing}`, beside `have`. Answered with today's `receipt` or `none`.
- **The panel's words:** the thing by its title, the world by its address, then "Show that you have this here? This
  world will see that you bought this."
- **The yes:** kept in BitLogin's worker beside that exact site's grant, never the family, as a list of listing
  coordinates. It ends with the grant or a sign-out. It is listed on "Sites you allowed" ("Shows that you have: …"),
  each one can be taken back, and there is no "for everything here".
- **The Purchases switch** ("Tell a world what I bought from it, without asking me each time") stays as it is: the
  site's own listings only.
- **In a headset, `show` is refused in the VR way for now,** with words: "Show this on BitLogin's page, or from your
  phone." The owner kept receipts bought elsewhere and shown to a world in VR closed (`VR_SHOWS_BOUGHT_ELSEWHERE`)
  until BitLogin's own page can ask in VR, since in the VR way the world's kit draws the confirm. With "step out to
  BitLogin each time" it works as on a flat screen. It opens with `bitlogin-from-a-headset`. Inside BitPortal the
  client's menu does it in a headset, so nothing is lost where it matters.

## What else changes in the kit

- **The world's own code** is given, for each thing, only the kit's answer (free, yours, for sale, not known yet), and
  only for things under the four rules. It is never handed someone's receipts. Others' receipts arrive through the room,
  are checked inside the kit, and the world's code sees only whether a thing is drawn on them (`heldDrawn`, as today).
- **Arrival's `receipts`** stay unread by the kit. NSWP-03 would say a client passes only receipts the world may see by
  these rules, so a client that sends more is breaking a rule written down.
- **The engine script and Godot** take the same answers through the engine script. An engine never holds a receipt.

## What changes for BitLogin, and for BitUnlock

- **BitLogin:** `have` answers by the four rules above in place of "sold by a key the manifest names". It reads the
  world's manifest from its own site (`access`, `items_offered`) and its stock list from its announcement. It answers for a held or worn thing only
  after the visitor's press: the client's menu inside BitPortal, its own panel's one question elsewhere. And it hands
  nothing at arrival but what the rules allow.
- **BitUnlock:** nothing new for this. A receipt names what was bought, by whom, and (in its second form) the maker,
  and the place where the sale's share says it. Who sees a receipt is decided before it leaves the visitor's side.

## What a maker and a world's builder are told

- **A world's builder** (the template, `RULES.md`, the `a-game-with-items` skill): "Your world can know whether a
  visitor has what it sells or keeps on its shelves (`access`, `items_offered`, its stock list), and what they hold or
  wear in it. Never anything else they have bought. Don't try to: the kit won't hand it to you, and BitLogin won't tell
  it."
- **A maker:** nothing to do. Who can see that someone bought their thing is the same for every thing.

## Not here

- **What the maker learns** ("Your sales": counts and totals, never who). That is BitUnlock's, and BitLogin signs only
  the note that lets a maker see their own.
- **Gifts:** a gift's receipt is the recipient's, and the same rules hold for it.
- **NSWP-10's words.** Rewritten from "its own listings (sold by a key its own manifest names)" to these four, once the
  shapes are settled.

## Order

1. Agree the four rules here. They are a sentence for BitLogin, and BitLogin is the one that enforces them.
2. BitLogin's `have` by those rules, against the sandbox, with a trial: a world that names nothing asks about a thing
   the visitor bought, and hears `none`. A world that stocks it hears the receipt.
3. Holding and wearing at the visitor's press: inside BitPortal first (the client's menu), then the kit's own menu with
   BitLogin's one question.
4. NSWP-03 and NSWP-10, once the shapes are settled.
