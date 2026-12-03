# Selling, in its final form: what buying, selling and being paid should feel like

From the orchestrator, 2026-12-03, for the owner. A design, not code: nothing here is built unless a line says
"exists". It is written from the experience backwards, not from what is easiest to build first. It builds on
`docs/plans/paying-for-things.md` (2026-11-21) and changes four of its decisions, listed in section 7. BitUnlock's
session read it against its code on 2026-12-03 and corrected it: section 9, with the body changed where it was wrong.
BitLogin's session has not answered yet, and must before anything is briefed.

The owner, 2026-12-03: "so what is your recommendataion for the best possible user experience? Not just what is easy to
do first. Lets build what its final form should look like." Before it: "do you think there is a better structure?
Where the worlds deal only with bitportal and not with bitunlock? And the playform bitportal pays the fees?" And:
"Bitunlock will be a foundational system we use for access control."

## 0. In one paragraph

A visitor sees a price on the thing itself, tries it first, and buys it with one press without leaving the world. It
is theirs at once, in every world, on every device. A maker types a price where they made the thing and publishes it
as they already do. That is the whole of selling: no second account, no dashboard elsewhere, no bill. They are paid to
their own account at the moment of each sale, and see their sales in the game's menu. The platform takes one published
rate and pays every cost out of it. Underneath, BitUnlock is the one thing that says "this person has this", for
everything paid, gifted or invited, and BitGate stays the one thing that says "not here".

## 1. The visitor who buys

1. **The price is on the thing.** A door's plate, an item on a shelf or in the Bag, a skin in "Your look", a skill an
   agent can learn. One number, in sats, with their own currency beside it. No fee lines.
2. **Try first, always.** Everything paid can be tried free before it is bought: a skin on their own body in the
   look's preview, an item held for a short while, a world's front room. This stands in for refunds (section 6).
3. **One press, in the world.** Press and hold on the thing. Under their own spending limit nothing else is asked.
   Above it, one confirmation in the in-game panel. Flat, phone and headset alike. Never a page, a window or a tab
   (`stay-in-the-3d-world`).
4. **Theirs at once.** The door opens, the item is in their hand, the skin is on them, in under a second.
5. **Theirs everywhere.** A purchase belongs to who they are, not to the device or the world. Every world's kit knows
   it without asking them anything (`bitportal-is-one-place`). There is no "restore purchases". The thing says "You
   have this" wherever it is shown.
6. **One place to see it all.** "Yours" in the menu: what they own, what runs out and when, what they are subscribed
   to, what they have spent. Renewing is one press. Renewing by itself is theirs to switch on, up to a monthly amount
   they set; nothing is ever taken that they didn't set.
7. **A guest can buy.** Guests are made automatically. At a guest's first purchase the panel asks once to keep the
   account (a passkey), because what they buy follows the account.
8. **Who is paid is one press away, never in the way.** "Who gets what" on the buy panel shows every share by name.
9. **A gift** is the same press with a person chosen: the thing is theirs, not the buyer's.

## 2. The maker who sells

1. **Selling is one line where the thing is made.** A price (and, for a thing with a term, how long) in the item's
   description, the skin's, or the world's `world.json`; or "Sell this" on the thing in the game, which writes the same
   line. Signing and publishing it, as they already do, lists it. There is no second step and no second place.
2. **The maker's own signed note is the listing.** Its price and shares are what they signed. The platform sells from
   it and can't change it. They name which platforms may sell it (BitPortal by default), so the thing stays theirs to
   take elsewhere.
3. **Paid to themselves, with nothing to set up.** By default each sale is paid to their own account, the same one
   they sign in with. A lightning address of their own is the advanced choice. One payout setting serves sales, tips
   and, later, ads (`ads-on-billboards`).
4. **Paid at the sale.** Their part goes from the buyer to them when the thing is bought. Nobody holds it in between.
5. **One rate, said before they publish.** "You keep 92%." No other fee, no bill, nothing to pay anywhere, ever.
6. **Sharing with others is a list.** Co-makers by name and percentage (an artist, a scripter).
7. **Shops: a share for the world that sells it.** A maker may offer a share to whichever world the buyer was standing
   in when they bought. A world's owner chooses what their world stocks with the item lists they already have
   (`item-allow-and-block-lists`). So a world earns from being a good shop, and a maker gets shelves in worlds that
   aren't theirs. This is what the owner first asked for: "payment splits that can be set between BitPortal, a
   world's owner, an item's owner and so on" (2026-11-21).
8. **Their sales, in the game.** "Your sales" in the menu: today, this month, each thing, each world it sold in.
   Counts and totals, never who bought.
9. **The same for every kind of thing.** A world, time in a world, an item, an item for a time, a skin, an agent's
   skill, and the AI subscription (`ai-credits-subscription`) are one kind of listing and one loop.

## 3. The platform

1. **BitPortal is the seller account. Makers are payees.** One account with BitUnlock, BitPortal's. A maker never has
   one. BitUnlock's fee comes out of BitPortal's part, at the sale, as its own slice: nobody is ever billed.
2. **One published rate, on every sale of a thing BitPortal lists.** It pays for the checkout, the receipts,
   BitUnlock's fee and being found. Recommended: 8%, which keeps the plan's promise that a maker gives up under a tenth
   to the platform. Over Lightning, with BitUnlock's fee at 10 sats at least and no payment under 10 sats, 8% makes
   the lowest price 250 sats (section 9). What a maker offers to shops is their own choice on top, and may be nothing.
3. **Who may sell is the operator's lists.** BitGate's lists of makers and items, which the portal already reads. To
   begin, makers the owner approves; in the end, anyone not blocked.
4. **Open to others.** "Platform" is a role, not BitPortal's privilege: another portal can hold a platform account
   and sell what a maker lets it sell. A maker can still sell straight through BitUnlock with an account of their own.
   A receipt is checked the same way by every kit, whoever sold it.

**A 1,000-sat hat, bought by a visitor standing in someone's world, with a 10% share offered to shops:** the buyer
pays 1,000 once. The maker is paid 820, the world 100, BitPortal 80, and BitUnlock's 10 comes out of BitPortal's 80.

## 4. One rule for access: BitUnlock says yes, BitGate says no

- **BitUnlock** answers one question for the kit, the same in every engine: does this person have this thing, and
  until when? Paid, given, invited, subscribed or the maker's own: all are the same answer, a receipt. A world by
  invitation (`private-worlds-by-invitation`) is a thing with no price that its owner gives.
- **BitGate** answers the other: is this person, world, item or maker kept out here? An operator's or a world's
  lists.
- A thing is open to someone where BitUnlock says yes and BitGate doesn't say no. No world writes either check.

## 5. What has to be true underneath

1. **Money that is instant and can be cut small.** Each share is an ecash token locked to its recipient's key, all
   made in one step by the buyer's wallet (the plan's section 9, NIP-61). It is instant, has no least amount, needs no
   recipient to be reachable, and takes any number of shares. Lightning, one payment to each, stays as the fallback
   where a recipient's mints and the buyer's don't meet. Lightning alone can't give this experience: each share is a
   separate payment, none under 10 sats, four people at most, and one address being down stops the sale.
2. **BitLogin's wallet out of "Experimental"**, able to send and receive locked tokens. It has never held real sats.
   This is the largest piece.
3. **A platform account in BitUnlock.** A maker's signed note, naming BitPortal as a platform that may sell it, is
   taken as a listing under BitPortal's account where the maker is allowed by the operator's lists and the shares
   carry the platform's published rate. No server of BitPortal's and no key of BitPortal's on a server: BitPortal's
   key signs its terms once (its rate, and which lists decide its makers), and each maker signs their own note and the
   request that registers it. BitUnlock refuses this today: a listing must be signed by the account's own key (section
   9). There is no by-hand way meanwhile that keeps the maker's note as the listing, so until it is built only
   BitPortal's own things can be sold. BitPortal's own part also needs somewhere to be paid: a wallet connection or a
   lightning address kept for its account on BitUnlock's side, as any seller's is.
4. **The place of a sale, said by the panel.** Not by the world, which would name itself: BitLogin's panel knows which
   page is showing it and reads that world's key from the world's own site, as it does for a client today. It is a
   share word of its own (`place`, a name to be settled under rule 11), beside `client`, which keeps its meaning. A
   buyer's own panel says it, so a buyer could name a world of their own and take the share back. So the place is paid
   only where it has registered to be paid and the item is on that world's own list of items it takes. Otherwise that
   share is the maker's.
5. **Trying.** A skin in the look's preview and a world's front room exist. Holding a paid item for a short while
   before buying does not.
6. **A paid thing others can see is proved to them.** A skin or held item that is paid shows its receipt beside the
   wearer (the plan's decision 14), or anyone could copy the look.
7. **The pages in the game.** "Yours" and "Your sales" as in-game panels (the plan's section 11.6).

## 6. What it gives up, said plainly

- **No refunds from the platform.** The maker's part goes straight to the maker, so the platform never holds money to
  give back. That is the same property that keeps it from holding anyone's money at all. Try-first is the answer to
  "I bought the wrong thing". A maker may give money back themselves, and the operator can cancel a receipt and stop
  a maker selling.
- **BitPortal is the seller of record.** Complaints, and probably tax, are BitPortal's to answer for, not each
  maker's. A receipt today names only the seller. Once it also names the maker (section 9, the receipt's second
  form), whether it reads "sold by BitPortal" or "sold by its maker, through BitPortal" is wording that can follow the
  lawyer's answer.
- **The platform is paid on every sale it lists,** not only when it brought the buyer.

## 7. What changes from `paying-for-things.md`

| Its decision | There | Here |
|---|---|---|
| 5, 7 | Shares paid over Lightning, one payment each, none under 10 sats | Locked ecash first, Lightning as the fallback |
| 6 | The client's share: the seller's choice, 5% suggested, paid only to the client that brought the buyer | One platform rate on every sale; "brought the buyer" becomes the share for the world it sold in |
| 12 | Each maker is a BitUnlock seller, by invitation | Makers are payees under BitPortal's account; who may sell is the operator's lists |
| 13 | The seller gives refunds | Try first; no refund from the platform |

Everything else stands: the receipt, the one loop, a world never touching money or keys, tips with no share taken, and
nothing switched on for real money without the owner's word.

## 8. The owner's to decide

1. The platform's rate (recommended 8%), on every sale.
2. Shops: a share a maker may offer the world it sold in (recommended: yes, 10% suggested, the maker's choice).
3. Try-first in place of refunds.
4. Makers paid to their own account by default, which waits on BitLogin's wallet.
5. BitUnlock's fee on the platform's account: 1% with 10 sats at least, as for every seller, or a plain 1% (asked by
   BitUnlock's session; it sets the lowest price a thing can have).
6. Still his, as before: switching on real money, and the lawyer's answer on shares and on being seller of record.

## 9. What BitUnlock's session corrected (2026-12-03)

Read against BitUnlock main 440fa0e. Read, not run; the sums worked by hand.

**What it confirmed.** The money is right as written: BitUnlock's own rule (`src/protocol/shares.ts`, `splitPrice`)
pays every share first and takes its charge from the seller's part. With BitPortal as the seller the hat comes out as
section 3 says: 820, 100, and 80 of which BitUnlock's 10.

**What was wrong, or missing:**

1. **A maker's note can't be a listing under BitPortal's account today.** BitUnlock takes only a listing signed by the
   account itself (`src/api/product.ts:463`, `src/nostr/product.ts:67-69`). Missing: a listing whose author isn't the
   account; a standing word from the platform that such notes may be listed for it; a check of the maker against an
   operator's list at listing time (the only list check is BitGate's shadow, which is off and decides nothing); a
   check that the shares carry the platform's rate. Its shape: the platform signs one terms note, once; the maker
   signs their note and the request; BitUnlock checks and records it under the platform's account; BitUnlock signs
   the receipt. Signing by hand meanwhile doesn't do it (section 5.3, corrected).
2. **A maker paid with no lightning address has nothing to land on** until locked ecash exists: a payee must give an
   address BitUnlock can probe.
3. **The platform's account must be the kind that splits at the sale** (`direct-split`). The other kind
   (`single-recipient`) takes no fee at the sale and bills the account afterwards.
4. **The lowest price.** The fee's 10 sats at least, and the rule that no payment is under 10 sats (the seller's own
   part included), mean BitPortal's 8% must cover 20 sats: 250 sats at the least. `WORLD_LISTING_RULES`' 500-sat least
   price would catch every listing with shares; under this design its reason moves from the maker's margin to
   BitPortal's, and it recommends dropping it for the platform's listings and letting the rate set the least price.
   Ecash takes away the least per share, not the fee's.
5. **Four shares, ten sats.** Both limits are the kit's own (NSWP-10, `vectors/shares.json`) and both are Lightning's
   reasons. They change in the kit first, by rail: ecash any number and no least; Lightning stays at four and ten.
6. **What a locked token must pass,** checked without being able to spend it: the mint's own proof it signed it
   (NUT-12; a mint reports a made-up token as unspent, so "unspent" alone proves nothing); locked to the recipient's
   key alone, with no key or time that lets it go back (NUT-11); the amount, saying whether a share is before or after
   the mint's fee; unspent at that mint (NUT-07); from a mint the recipient named (NIP-61), read beforehand and never
   during the purchase; and never used before, so the same token can't pay for two sales. BitUnlock only checks; it
   never redeems.
7. **"Made in one step by the buyer's wallet" needs a quote first:** the rate and the least amounts are BitUnlock's to
   say.
8. **A receipt must change before any of this.** Today's requires a payment hash and names only the seller. A second
   form beside it: how the thing was come by (paid over Lightning, paid in ecash, given, a gift), the payment hash
   optional, and the maker named beside the seller.
9. **Nothing exists for a thing with no price, or a gift.** A price is at least 1 everywhere, and a receipt can be
   bought only for the key that asked. Each needs a way of its own, and an invitation needs a third signer the design
   didn't name: the world's owner.
10. **The operator can't cancel a receipt or stop a maker today.** Only the seller can cancel one, which would be
    BitPortal, whose key is on no server. And the only stops are suspending a whole account, which here is all of
    BitPortal, or a payee withdrawing themselves. Both need a way of their own; BitGate's lists would be the natural
    stop once they decide and no longer only shadow. A block should stop new sales only: what was bought stays bought.
11. **"Knows it without asking" is a receipt read and a check that it hasn't been cancelled,** which is a call for
    each receipt. True, and to be said so.

**The order it would build in:** the receipt's second form; a listing's author apart from its account, with the
platform's terms, still over Lightning; the operator's stop and cancel; the place's share with its stock-list check;
things given and gifts; then checking locked tokens and the kit's limits by rail, which waits on BitLogin's wallet. The
first three need no decision about money, but each is a change to its database and a deploy, so each is the owner's
word when it comes.
