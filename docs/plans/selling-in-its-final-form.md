# Selling, in its final form: what buying, selling and being paid should feel like

From the orchestrator, 2026-12-03, for the owner. A design, not code: nothing here is built unless a line says
"exists". It is written from the experience backwards, not from what is easiest to build first. It builds on
`docs/plans/paying-for-things.md` (2026-11-21) and changes four of its decisions, listed in section 7. BitUnlock's and
BitLogin's own sessions have not yet read it against their code, and must before anything is briefed.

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
   to the platform. What a maker offers to shops is their own choice on top, and may be nothing.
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
   carry the platform's published rate. No server of BitPortal's and no key of BitPortal's on a server. Until it is
   built, the orchestrator signs each listing by hand.
4. **The place of a sale, said by the panel.** Not by the world, which would name itself: BitLogin's panel knows which
   page is showing it and reads that world's key from the world's own site, as it does for a client today.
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
  maker's. The plumbing is the same whether a receipt says "sold by BitPortal" or "sold by its maker, through
  BitPortal", so the wording can follow the lawyer's answer without rebuilding.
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
5. Still his, as before: switching on real money, and the lawyer's answer on shares and on being seller of record.
