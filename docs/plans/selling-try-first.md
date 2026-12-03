# Try first, in place of refunds

The NSWP builder, 2026-12-03, for the orchestrator. A plan, not code: nothing here is built. It is the kit's part of the
owner's decision 3 in `selling-in-its-final-form.md` ("try first, in their place. No refund from the platform"), stage 2
of its road. It names no new protocol shape: trying happens on the visitor's own device, and nothing about it is said to
anyone. It goes with `selling-a-paid-item-and-skin.md`.

## What it is for

There is no refund from the platform. The maker's part reaches the maker at the sale, so nobody holds money to give
back. So the question "is this what I want?" must be answered before the press on "Buy", not after. Trying is that
answer, for everything paid:

- **A world:** its front room. **Exists** (`front-room.ts`, kit 0.73.0): the paid part is shut, and the front room is
  free to walk round.
- **A skin:** on their own body, in the look's preview. Half exists: the preview draws whatever is chosen, and nothing
  is sold yet.
- **An item:** held for a short while. **Doesn't exist.**

## A skin: on the preview, for as long as they like

- In "Your look", a press on a paid hat puts it on the preview, the turning picture of their body that only they see.
  The row says "Trying it on", and under it "Buy · 1,000 sats".
- In a headset, the body beside the menu wears it too.
- Nothing is said to the room: the look they keep, and the hat they wear for others, are unchanged until they buy it.
  Closing "Your look", or choosing another, takes it off the preview.
- **No time limit.** A preview shows them to themselves and to nobody else, so there is nothing to use up. Trying it on
  as often as they like costs the maker nothing.
- In the engine script and Godot there is no look editor today ("Change how you look" leads to the visitor's own
  client). There, trying a skin is the client's: BitPortal's room has the editor and the preview.

## An item: held for a short while

### What they get

- In the Bag, a paid item they haven't bought has "Try". One press puts it in their hand, as "Hold" would, for **60
  seconds**. The row counts down ("Trying: 0:42") and says "Buy · 1,000 sats" beside it.
- It does what it does: its sounds, its animations, its script (with the same consent as any item's script). A blaster
  fires, a lantern lights.
- At the end it is put away, with a word ("Your minute with it is over"), and "Buy" stays. Buying while trying keeps it
  in the hand: nothing is put away and taken out again.

### What nobody else gets

A tried item is **seen only by the one trying it**, as an unsigned item tried on one's own machine is today (slice 3 of
`items-made-by-strangers`, `isTryingItem`):

- **Never said to the room.** Everyone else sees them holding nothing. A tried item has no receipt, and a held paid
  thing is drawn by others only beside a checked receipt (the other plan), so this holds even against a page that lies.
- **What it sends reaches nobody.** A dart from a tried blaster is drawn for its holder only, takes nothing from anyone,
  and in a world whose items are in play (`"items": "play"`) it doesn't count in the game. Trying is for seeing what a
  thing is like, not for playing with it free.
- **Never in their bag, never in a game's score.**

### What "a short while" is

**Recommended: 60 seconds a try, and three tries of one item a day on one device.** Then the row says "Tried three times
today. Buy to keep it."

- **Why 60 seconds:** long enough to hold it, turn it, fire it a few times and hear it. Short enough that a free minute,
  seen by nobody, is no substitute for owning it.
- **Why a count:** without one, trying again and again would be owning it, alone. The count is kept on the device (the
  page's own storage, as the kit keeps other things there). Clearing it gives more tries. That is acceptable: what is
  got that way is a thing nobody else sees and nothing counts.
- Both numbers are the kit's, the same for every item and every maker: the kit's `kit()` numbers `TRY_ITEM_SECONDS`
  (60) and `TRY_ITEM_A_DAY` (3) (named under rule 11), beside the others. A maker can't turn trying off: "Everything paid can be tried
  free before it is bought" (section 1.2).

**Decided** (the orchestrator, 2026-12-03, as recommended): 60 seconds a try, three tries of one item a day on a
device, the same for every maker, and a maker can't turn trying off. Told to the owner: they are his to change.

### In every mode and every engine

- **Flat, phone and headset:** "Try" is a row of the kit's one menu. In a headset the item goes into the hand that
  would hold it, as "Hold" does.
- **The engine script and Godot:** "Try" is in the engine script's Bag (the kit's own). The engine is told the visitor
  holds it (`NSWP.items()` already hands the held item to the engine), draws it in their hand as it draws any held
  thing, and is told when it is put away. The engine script never sends it to the room, and `nswp_people.gd` never
  draws it on anyone else: it is never in what the people code is handed.

## What it needs from the others

**Nothing.** Trying uses the item's own public description and files, already fetched and checked by their hashes for
anyone who sees the item, on the visitor's own device. No `have`, no `buy`, no BitLogin panel, no BitUnlock call.

A paid item's files are public, as every item's are. What a purchase buys is being seen with it, and its use counting,
in every world. The receipt beside the thing proves that. That is why trying can be free and unlimited in what it shows
the trier, and still sell nothing.

## What a maker is told

- **The template and the `make-an-item` skill:** "Everything you sell can be tried first: an item for a minute, a hat on
  the buyer's own preview, a world's front room. There are no refunds from BitPortal: trying is how a buyer knows. So
  make what a minute shows the best of the thing."
- **For a world:** the template's paid world already has a front room. The skill says: make it worth walking round,
  since it is the try.

## Not here

- **A world's own minute** (a paid world tried inside, not only its front room). Not asked. The front room is the try,
  as `paying-for-things.md` and section 1.2 have it.
- **Trying a skin on the real body others see.** That would show an unbought skin to others. Only the preview shows it.
- **An agent's skill**, and the AI subscription: their try is theirs to design when they are sold.

## Order

1. A skin on the preview, with the paid-item plan's first steps: no new machinery, since the preview draws any hat.
2. An item tried for 60 seconds in the Three.js kit, never said to the room, with its sends reaching nobody.
3. The same through the engine script and Godot.
4. The template and the skills.

A trial of two visitors: one tries a blaster for its minute and fires it at the other. The other sees nothing in their
hand, is reached by nothing, and nothing counts. At the end the blaster is put away, and on a fourth try that day "Try"
says to buy it.
