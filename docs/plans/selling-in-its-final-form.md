# Selling, in its final form: what buying, selling and being paid should feel like

From the orchestrator, 2026-12-03, for the owner. A design, not code: nothing here is built unless a line says
"exists". It is written from the experience backwards, not from what is easiest to build first. It builds on
`docs/plans/paying-for-things.md` (2026-11-21) and changes four of its decisions, listed in section 7. BitUnlock's
session read it against its code on 2026-12-03 and corrected it: section 9, with the body changed where it was wrong.
BitLogin's session did the same against its own: section 10. Both read, and ran nothing. Section 11 is the road from
what exists to this. Section 12 is the owner's turn to ecash by default, the same day, which changed that road.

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
3. **Two presses, in the world.** One on the thing, which brings up the sign-in address's own panel beside the world
   with the price, and one on its "Buy". The second press is on something the world can't draw or press for them, which
   is what keeps a world from spending their money. One press, with no panel, only in a world they have themselves
   allowed to charge them up to an amount they set (off to begin). Flat, phone and headset alike. Inside BitPortal this
   is never a page, a window or a tab (`stay-in-the-3d-world`); a world opened by its own address gets the sign-in
   address's window, as it does for signing in.
4. **Theirs at once.** The door opens, the item is in their hand, the skin is on them, while the payment settles
   behind it: a second or two in ecash, several seconds over Lightning. Where it doesn't settle, the thing is taken
   back and they are told. Nobody has measured a purchase on a real mint yet, and that comes first (section 11).
5. **Theirs everywhere.** A purchase belongs to who they are, not to the device or the world. The thing works in every
   world that takes it, with no "restore purchases", and says "You have this" wherever it is shown
   (`bitportal-is-one-place`). A world is told only of what it sells or stocks, and of what the visitor is wearing or
   holding in it. No world is ever handed the list of what someone has bought.
6. **One place to see it all.** "Yours" in the menu: what they own, what runs out and when, what they are subscribed
   to, what they have spent. Renewing is one press, offered at their next visit once a thing is near its end. Nothing
   renews while they are away: the sign-in address moves money only while one of its pages is open, and only at a
   press.
7. **A guest's first purchase is three steps, and they are the least there can be.** Keep the account (a passkey, one
   press), because what is bought follows the account and a guest's key lives only in that browser. Pay one invoice
   from any wallet, for exactly the price (a code to scan, in a headset too). The thing is theirs. Putting money in
   and buying are one step, not two. Someone with no bitcoin at all can't buy: a way to get some is not designed here
   and is the owner's to decide (section 8).
8. **Who is paid is one press away, never in the way.** "Who gets what" on the buy panel shows every share by name.
9. **A gift** is the same press with a person chosen: the thing is theirs, not the buyer's.

## 2. The maker who sells

1. **Selling is one line where the thing is made.** A price (and, for a thing with a term, how long) in the item's
   description, the skin's, or the world's `world.json`; or "Sell this" on the thing in the game, which writes the same
   line. Signing and publishing it, as they already do, lists it. There is no second step and no second place.
2. **The maker's own signed note is the listing.** Its price and shares are what they signed. The platform sells from
   it and can't change it. They name which platforms may sell it (BitPortal by default), so the thing stays theirs to
   take elsewhere.
3. **Paid to themselves, with nothing to set up.** Each sale is paid to their own account, the same one they sign in
   with, and what arrives is collected whenever they next open it. A maker never gives a lightning address, and nothing
   is sold for real until the wallet can do this (section 12). One payout serves sales, tips and, later, ads
   (`ads-on-billboards`).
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

> **Changed by the owner on 2026-12-24:** the maker is the named seller of their own work, and BitPortal is the place it is listed and
> bought at. The 8% stays, as the place's share. Point 1 below, and every later line that calls BitPortal the seller, is read that way
> ([section 13](#13-what-the-owner-decided-2026-12-03)).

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

1. **Money that is quick and can be cut small.** Each share is an ecash token locked to its recipient's key, made by
   the buyer's wallet once BitUnlock has quoted the split (the plan's section 9, NIP-61). It has no least amount,
   needs no recipient to be reachable, and takes any number of shares. The tokens go privately, through BitUnlock or
   sealed to each recipient, never as public notes: sent the public way, every purchase would say who paid whom. Where
   the buyer holds none of a recipient's mints, the buyer's own wallet carries that share across into the recipient's
   mint and locks it there: slower, still nothing for the recipient to set up, and still a locked token when it reaches
   BitUnlock. So BitUnlock checks tokens and nothing else (section 12). Lightning alone can't
   give this experience: each share is a separate payment made one after another, none under 10 sats, four people at
   most, and one address being down stops the sale.
2. **BitLogin's wallet out of "Experimental"**, able to send and receive locked tokens. It has never held real sats,
   and it can do neither today: this is new work from end to end, and the largest piece (section 10).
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

**Decided, 2026-12-03.** The owner, to the recommendations below as they then stood: "I accept your recommendations".
Section 13 says each as decided. What follows is kept as it was put to him.

1. The platform's rate (recommended 8%), on every sale.
2. Shops: a share a maker may offer the world it sold in (recommended: yes, 10% suggested, the maker's choice).
3. Try-first in place of refunds.
4. Ecash by default (section 12): the first real sale waits for the wallet's new work, and no real sats are split over
   Lightning first. Its two costs are his to accept: a maker's earnings wait at a mint until they take them out, and a
   mint that fails takes what waits there with it.
5. BitUnlock's fee on the platform's account. Over Lightning it was 1% with 10 sats at least. In ecash the least has
   no reason: recommended a plain 1%, one sat at least, as a rate for the platform's account alone, which is to be
   built. The other way is to lower the one policy every seller has, Satisfied included (section 12.1, 4).
5a. How most buyers and makers come to share a mint: **decided (section 12.3).** BitPortal names the mint it is paid
   at, and it is Minibits. Each person names their own, from the options BitLogin's wallet gives, as today.
6. Buying with no press on the sign-in address's panel: never, or only in a world the visitor has allowed up to an
   amount they set (recommended: the second, off to begin). Today no purchase is ever made without that press.
7. What a world may learn of what someone has bought: only what it sells or stocks, and what they wear or hold in it
   (recommended). With BitPortal as the one seller this must be said outright, or every world would be told of every
   purchase by the back door (section 10).
8. A way for someone with no bitcoin to get some. Not designed. Without it, only people who already have a Lightning
   wallet can buy.
9. Still his, as before: switching on real money, and the lawyer's answer on shares and on being seller of record.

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

## 10. What BitLogin's session corrected (2026-12-03)

Read against BitLogin main d086234. Read, not run, and nothing measured. Its own words: "This is the plan's weakest
point", of the wallet.

1. **The wallet can't send ecash at all today, locked or plain** (`packages/widget/src/ecash/wallet.ts`). It can be
   filled over Lightning, take a plain token at a mint the person added, and pay one Lightning invoice at a time. It
   can't lock a token to a key, can't collect one locked to its own, and publishes nowhere which mints an account
   takes (NIP-61's kind 10019). The library it uses has the pieces. So this is new work from end to end, not something
   switched on.
2. **What worries it about real sats:** the wallet has never held any; getting back from a failed payment has been
   tried only against a pretend mint; two devices on one wallet, and restoring from the seed on a real mint, are
   untried. Locked tokens add: a lost wallet key makes everything not yet collected uncollectable, and every maker
   trusts the mints they name with money that arrives while they are away.
3. **A token nobody collects: settled, no way back.** BitLogin's session first asked for a time after which a locked
   token could go back to the buyer. BitUnlock's would refuse any token with a way back (section 9, 6). BitLogin's
   withdrew it the same day: with a way back, a receipt could be issued, the maker not collect in time, and the buyer
   take the sats back, which breaks "paid at the sale". What the time guarded against is met on the maker's side, and
   these are its conditions:
   - the key tokens are locked to is as recoverable as the account: the wallet's own key, kept sealed to the account,
     never one held on a single device;
   - the wallet collects by itself whenever any page of the sign-in address is open, and says how much is waiting and
     since when;
   - the mints a maker is paid at are the maker's to choose, the ones they already hold to begin;
   - a token that can't be collected (the mint gone, its keys changed) is shown plainly, never retried quietly.
4. **Sent the public way, every purchase would be public** (who paid whom, how much). Tokens must go privately
   (section 5.1, corrected).
5. **Buyers and makers will often share no mint,** so crossing over Lightning will be common, not rare (section 5.1,
   corrected).
6. **No purchase is made without a press on BitLogin's own page today,** and the 1,000-sat limit is for bare payments
   and tips only. Buying under a limit with no press is a new decision (section 8, 6). In a headset the world's kit
   draws the confirmation, which is exactly why a limit there is a risk.
7. **Under a second can't be reached over Lightning.** A purchase today is, in order: receipts read, the service's
   policy and the listing fetched and checked, a quote, then each part paid one after another with the service asked
   each second whether it has settled, then the unlock and the receipt kept. At least two parts in every sale. With
   locked tokens it guesses one to two seconds at best. Under a second only where the thing opens on the buyer's
   signed word and settles behind it, which is BitUnlock's and the kit's to build (section 1.4, corrected). Nobody has
   measured today's on a real mint: "that is the first thing to do."
8. **The place of a sale: the premise was wrong, and the truth is better.** A world never frames the panel. BitPortal's
   shell frames the world and the panel beside it, and the panel knows the world from that world's own signer frame,
   by the browser's word, not the shell's or the world's. So the panel can name both the client and the world, and
   read the world's key to be paid from the world's own site. "Small and near."
9. **A guest can't buy today:** no wallet until the account is kept. The friction the design missed is not the passkey
   but the empty wallet after it (section 1.7, corrected).
10. **"Every world knows what you have" goes against what is built.** A site is told only of receipts for its own
    listings, and the owner kept the switch that would show more closed. With BitPortal as the one seller every
    receipt would become "the site's own" everywhere (section 8, 7).
11. **A maker's note sold under BitPortal's account changes BitLogin too:** it checks that a listing is signed by the
    seller its address names (`pay/listing.ts`). And NSWP-10.
12. **"Your sales" is almost all BitUnlock's.** BitLogin signs only the note that lets a maker see their own.
13. **Renewing by itself is far:** BitLogin never moves money without a press and has nothing running in the
    background. Renewing at the next visit, with a press, is near (section 1.6, corrected). **A gift is near** once
    BitUnlock's quote takes who it is for. **A price in their own currency is near,** shown as "about", with the rate
    best said in BitUnlock's signed policy, not fetched by BitLogin from somewhere new.
14. **"Never a window" holds only inside BitPortal's shell.** Elsewhere the sign-in address is a window, on purpose.

## 11. The road from here

The end is sections 1 to 5. Both sessions gave the order they would build in, and they agree. Each stage leaves
something that works.

1. **Measure.** One purchase as built, timed step by step, against a test mint and BitUnlock's sandbox. No money.
2. **The shape, with pretend sats.** The receipt's second form. A maker's own note as the listing under the
   platform's account, with the platform's terms (BitUnlock, BitLogin's listing check, NSWP-10). The place of a sale,
   named by the panel. The operator's stop and cancel. In the kit: a paid item, a paid skin, try-first, "You have
   this". All against the sandbox. No decision about money, though each of BitUnlock's is a deploy and so his word.
3. **Ecash, with pretend sats.** The wallet collects locked tokens, then sends them, crossing mints by itself;
   BitUnlock checks them; the kit's limits no longer count shares or least amounts. Against a test mint.
4. **Real sats, small, in ecash.** BitPortal's own things first, under about 1,000 sats, then makers he approves.
   **His word,** and where the lawyer's answer matters most. The wallet comes out of "Experimental" only after this
   has run for a while. (Before section 12 this was two stages the other way round: real sats over Lightning first.)
5. **The rest.** Things given and gifts, a price in their own currency, renewing at a visit, a world's allowance.

## 12. Ecash by default (the owner, 2026-12-03)

The owner, having read sections 10 and 11: "If we can make ecash payments the default then we won't need to fiddle with
lightning and the entire thing can be more seamless and Nostr based. With bitlogin and Nostr nip-60."

**The orchestrator's answer: yes, and it makes the design simpler, not only smoother.** Ecash inside, Lightning only
at the two edges where sats come in and go out.

**What it removes:**

- A maker's lightning address, and BitUnlock probing it. Whoever has an account can be paid: the account says which
  mints it takes and the key to lock to (NIP-61's kind 10019), written by the wallet without being asked.
- Paying each share one after another, and a sale stopped half paid because one address was down. All shares are made
  together.
- The four-share limit and the 10-sat least, and with them the 250-sat lowest price.
- A wallet secret kept for BitPortal on BitUnlock's side (section 5.3): BitPortal's part is a token locked to its key,
  like anyone's. So is BitUnlock's fee.
- A second way of checking in BitUnlock. Every share reaches it as a locked token, whether the buyer's wallet made it
  at a mint they share with the recipient or carried it across to the recipient's mint. BitUnlock checks tokens and
  nothing else. The shares over Lightning that are built and switched off stay off.

**What stays Lightning's, at the edges:**

- **Putting sats in.** A wallet is filled by paying an invoice, or by being sent ecash by someone.
- **Crossing mints.** Where buyer and recipient share no mint, the buyer's wallet pays across from its mint into
  theirs. It is Lightning underneath, done by the wallet, and nobody sees an invoice.
- **Taking sats out.** A maker turns what they earned into sats in a wallet of their own.

**All of it is Nostr's:** the wallet (NIP-60), where an account is paid (NIP-61), which mints people recommend
(NIP-87), and each share carried to its recipient as a sealed note only they can read. Not NIP-61's public note for a
purchase, which would say who bought what. A tip can be the public kind, where the tipper wants it seen.

**What it costs, said plainly:**

1. **The first real sale waits for the largest piece of work.** The wallet can't send or collect a locked token today
   and has never held real sats. But a buyer pays from that same wallet in the Lightning design too, so the wallet
   holding real sats was never avoidable. Going by Lightning first would put real money through a way of paying that
   is then set aside.
2. **A maker's earnings wait at a mint.** Ecash is a mint's promise. Until a maker takes it out, it is as good as that
   mint. A mint that fails takes what waits there. So: the mints are the maker's own choice, the wallet says what is
   waiting and since when, and it can be set to send earnings on to a wallet of their own above an amount.
3. **Seamless needs most people to share a mint.** Nobody keeps a list (the owner, 2026-11-21). But where a new
   account starts decides how often a sale crosses mints. Recommended: the mints most recommended by people, shown and
   theirs to change. Never a mint of BitBlocks' own, which would be holding everyone's money.

**To be checked by both sessions before the road is briefed:** that a buyer's wallet can carry a share into a mint it
has never used and lock it there to another's key, so that BitUnlock sees only locked tokens; and what a sealed note
carrying a share should be, so that a wallet other than BitLogin's could collect it too.

### 12.1 What BitUnlock's session said of it (2026-12-03)

Read against its code where it says so; the rest from the Cashu and Nostr specifications, and nothing run.

**Confirmed.** None of the receipt's second form, a listing's author apart from its account, stop and cancel, or
things given needs Lightning. The platform's account then needs no wallet secret, no lightning address and no probe.
A recipient is "ready" where BitUnlock has read their ecash profile (kind 10019) beforehand.

**Corrected:**

1. **Ecash is a new way through BitUnlock beside today's, not a switch.** Every payment record carries a Lightning
   payment hash that can't be empty (migrations 0002, 0026, 0050), the quote makes invoices, and settling looks
   invoices up: 21 source files. It is BitUnlock's largest piece, and comes after the receipt's second form.
2. **"Locked to the recipient's key" means the key in their ecash profile,** not the key they sign in with. NIP-61
   recommends a key apart, and the plan should say so wherever it says "their key".
3. **BitUnlock takes its own fee as a locked token, to a key kept off its server** and collected from now and then. A
   spending key on the server would undo "no key on a server". What waits is as good as its mint.
4. **A plain 1%, one sat at least, is fine in ecash, but the fee is one signed policy for every seller today,**
   Satisfied included. Either the owner lowers it for everyone (a new policy version, a change to production
   settings), or a rate for one account is built, which doesn't exist. His decision 5 must say which. A one-sat token
   can cost about what it is worth in the mint's own fee unless collected many at a time. And a share that falls back
   to Lightning brings the 10-sat least back for that payment, which the panel must say before the buyer pays.
5. **Who carries a share: the wallet, and BitUnlock a second copy.** A token locked to someone else is no use to
   whoever carries it, so carrying isn't holding money. But were BitUnlock the only carrier, a token it failed to pass
   on would reach nobody, with no way back: holding in practice, and one place that can stop every payment. So the
   buyer's wallet sends each token to its recipient sealed, and shows BitUnlock the same token to check; once all
   pass, BitUnlock sends each recipient a copy too. Whichever arrives first is collected, and the other is then
   simply spent.
6. **What makes a sale final:** every share's token passes the six checks (section 9, 6) and is written into the
   order's record in one step, so it can't pay for a second sale. From then the buyer can't take it back. Where a mint
   can't be reached to say a token is unspent, there is no sale: never "probably fine".
7. **What the receipt says:** paid in ecash, with one mark for each share made from its tokens, and no mint, amount or
   token in it. Those stay in BitUnlock's own record.

### 12.2 What BitLogin's session said of it (2026-12-03)

Read against its code and the wallet library's own definitions (cashu-ts 4.13.1). Read, not run; nothing measured.

1. **A buyer's wallet can carry a share into a mint it has never used and lock it there.** The library has every
   piece, the mint's proof it signed included. BitLogin's wallet uses none of them today.
2. **Crossing mints costs more than section 12 said.** For each recipient's mint, one Lightning payment from the
   buyer's mint, with a reserve held for the route (a few sats at least at many mints, or about 1%) and each mint's own
   fee. So "no least amount" is false across mints: a 10-sat share loses a large part of itself. Within one mint there
   is no Lightning at all: one step, well under a second. Shares for the same mint go together, and several mints at
   once.
3. **The dangerous case, and its three rules:** the payment across succeeds and making the tokens fails. The wallet
   keeps the recipient mint's quote before it pays, and tries again until it has them. It keeps what it is about to
   ask the mint to sign before asking, so that an answer lost on the way can be asked for again exactly. And it locks
   the quote to a key where the mint can (NUT-20), so nobody else can take what was paid for.
4. **A token must be good for one order only.** A locked token isn't tied to a purchase: the same one could be shown
   for two orders, or one made for a tip shown for a sale. The buyer's wallet writes the order into the token's lock,
   and BitUnlock keeps each token it has taken and refuses it again. With that, BitLogin's session holds that
   BitUnlock needn't ask a mint whether a token is unspent (once made it is the recipient's, and "spent" only means
   collected), which would also take away "no sale where a mint can't be reached" (section 12.1, 6). **Confirmed by
   BitUnlock's session the same day,** where all of these hold, each a refusal if not: the mint's proof it signed the
   token is there (without the mint's word at the time it is the only evidence); the lock is exactly one key, the
   recipient's ecash-profile key, with nothing that lets the buyer spend it back; what is written into the lock is a
   value BitUnlock gave at the quote, one for each share and not the order's own id (or a mint holding several shares
   of one sale could tell they were one buyer's); and taking the token and checking that value are one step in the
   order's record. Asking a mint whether a token was collected stays, for reporting only. Each mint BitPortal names
   must be tried with test sats first: one that refuses or strips the extra value can't be used.
5. **The sealed note:** NIP-61's own note for a payment, wrapped and sealed to the recipient (NIP-59). Nothing
   standard carries it yet and no other wallet collects it today, so it is ours to write down as an addition to
   NIP-61 and send to its authors. It goes to the recipient directly, and the same tokens to BitUnlock to check, as
   BitUnlock's session said too.
6. **Left alone, people won't come to share a mint.** The wallet chooses none: it lists what people recommend, the
   people you follow first, and the person picks. That is the owner's "nobody keeps a list", and it means most sales
   would cross mints and pay for it. Either a starting mint is named, or the wallet starts where the people being
   paid are. **The owner's decision, and the one that most decides whether this feels seamless** (section 8, 5a).
7. **An account says where it is paid when its owner makes the wallet,** said once in words. Not every account by
   default, and never a guest: it is public, it shows which mints someone uses, and it invites public payments from
   anyone. So "nothing to set up" is one press, at "Sell this", which makes the wallet. The key in it is the wallet's
   own, never the account's.

### 12.3 BitPortal's mint (the owner, 2026-12-03)

Asked whether BitPortal should name the mints it is itself paid at, with a first-time buyer funded where they spend,
the owner: "Yes for the bitportals own payments it should name its mint. I'd recommend minibits".

**So:** BitPortal's ecash profile names Minibits (`https://mint.minibits.cash/Bitcoin`). A first-time buyer's wallet is
filled there where the thing bought is paid there, shown and theirs to change. A maker's wallet starts from it and may
take others. Nobody is held to it, and BitLogin keeps no list.

**What the mint says of itself** (its own `/v1/info` and `/v1/keysets`, read 2026-12-03; it may change, so read it again
before anything is built on it):

- It runs cdk-mintd 0.18.3, and says: "Minibits is an active research project in BETA, use at your own risk."
- It says it supports everything the design needs: locks to a key (NUT-10, NUT-11), its proof that it signed a token
  (NUT-12), a quote locked to a key (NUT-20), asking again for what it signed (NUT-09), and saying whether a token is
  spent (NUT-07).
- Over Lightning it takes and pays out from 1 sat to 1,000,000 sats.
- Its sat keyset in use charges no fee on tokens spent (`input_fee_ppk` 0), so a one-sat token costs nothing to
  collect there today.

**Still to be tried, not known:** that it keeps the extra value BitUnlock writes into a token's lock (section 12.2, 4).
It has no pretend sats, so that trial is a few real sats, and the owner's word.

**What naming one mint means, said plainly:** most of what buyers hold and what makers are waiting to collect will sit
at Minibits, a service that calls itself beta. If it is down, sales through it stop; if it fails, what waits there is
lost. The orchestrator's recommendation: keep what waits small (BitPortal's own part and BitUnlock's fee collected
often, and the first things sold under about 1,000 sats, as already decided), and name a second mint once the first
has run for a while, so that one mint being down doesn't stop every sale.

**The owner, the same day, of how a person comes by their mint:** "Let's users name their own mints with options given
like I think bitlogin already does. We will use minibits." So a wallet's mint is always the person's own choice, from
the options BitLogin's wallet shows today (what people recommend, the people they follow first) or one they type.
Nothing fills a first-time buyer's wallet at a mint they didn't pick: that part of the recommendation above is
withdrawn. Minibits is BitPortal's own. The orchestrator's recommendation within that: where the wallet shows its
options while someone is about to buy, it says which of them the thing is paid at ("no crossing"), so the choice stays
theirs and the cost of it is plain.

## 13. What the owner decided (2026-12-03)

**Changed by the owner on 2026-12-24** ("Yes, every app through BitLogin and BitUnlock.", and yes to the other three):

- **The maker is the named seller of their own work,** on the listing, the purchase and the receipt. BitPortal, BitRoad or another
  portal is named as the place. It stays a field that can be changed.
- **Every app pays through BitLogin and BitUnlock.** BitLogin's wallet pays; BitUnlock divides, checks and gives the receipt, and holds no
  money. No app gets payment code of its own; those that have some move over once a shared sale works from start to end, and only
  mend theirs until then. Paying from another Lightning wallet stays possible where that works.
- **The buyer's wallet keeps the spare copy of what it paid each person,** and sends it again when a piece got lost, while the wallet is open.
  BitUnlock keeps none.
- **18 or older for anything with money, on the person's word.** Asked once, before a wallet opens. Only "18 or over: yes" is
  kept, on the person's device. Looking around is open to everybody, and nobody's sats are ever locked in by an answer.

What it replaces below: "BitPortal as the one seller, makers as payees", as far as the seller's name goes.

"I accept your recommendations", to section 8 as it stood after sections 9 to 12. With his own words where he gave
them. Decided is not built: nothing here is built yet.

1. **The platform's rate:** 8%, on every sale of a thing BitPortal lists.
2. **Shops:** a maker may offer a share to the world a thing was sold in; 10% suggested, the maker's choice, and it
   may be nothing. Paid only where the item is on that world's own list of what it takes.
3. **Refunds:** try first, in their place. No refund from the platform.
4. **Ecash by default.** "If we can make ecash payments the default then we won't need to fiddle with lightning and
   the entire thing can be more seamless and Nostr based. With bitlogin and Nostr nip-60." No real sats are split over
   Lightning first. A maker's earnings wait at a mint until taken out, and that is accepted.
5. **BitUnlock's fee on the platform's account:** a plain 1%, one sat at least, as a rate for that account alone, to
   be built. The policy every other seller has is not changed.
5a. **Mints:** "Yes for the bitportals own payments it should name its mint. I'd recommend minibits". And: "Let's
   users name their own mints with options given like I think bitlogin already does. We will use minibits." Never a
   mint of our own.
6. **Buying with no press on the sign-in address's panel:** only in a world the visitor has themselves allowed, up to
   an amount they set. Off to begin.
7. **What a world may learn of what someone has bought:** only what it sells or stocks, and what they wear or hold
   in it.
8. **A way for someone with no bitcoin to get some:** left until real sats have run for a while (the road's stage 4).
9. **Still his, each at its time:** switching on real money; the lawyer's answer on shares and on being seller of
   record ("Not yet but do it anyway", of building before it comes); each deploy of BitUnlock's; BitLogin's main; a
   few real sats to try Minibits with.

**BitPortal as the one seller, makers as payees, and BitUnlock as the one thing that says "has this"** were his own
proposals: "Where the worlds deal only with bitportal and not with bitunlock? And the playform bitportal pays the
fees?", and "Bitunlock will be a foundational system we use for access control."

**The road** is section 11 as section 12 changed it: measure; the shape with pretend sats; ecash with pretend sats;
real sats, small, in ecash; the rest. Stages 1 and 2 are briefed the same day.

## 14. The names, settled (2026-12-03, rule 11)

BitUnlock's session drafted the shapes of stage 2 as its own `docs/PLATFORM_SELLING_SHAPES.md` (its main 0564df8):
who signs what, each check, and a name for every new piece. The orchestrator settled the names the same day.

**The kit's (NSWP-10), for the builder to write in with vectors.** Changed on 2026-12-24: the maker is the seller, one
note is sold through every platform it names, each platform stands with its rate (`["nswp:platform", <key>, <rate>]`),
its share is written for the word `platform`, and a world's share is labelled `world`. NSWP-10, "Shares", is what holds.

- `nswp:platform <key>` on a maker's own note: a platform that may sell it.
- `place`, a share's recipient word beside `client`: the world the buyer stood in.
- `platform`, `maker`, `shop`: the label words a kit writes on shares.
- An unpaid `client` or `place` share falls to the note's author, not the seller. Nothing changes for any listing that
  exists, where they are the same.
- Still the builder's to propose: where a world says what it stocks (asked: in what a world already signs or serves,
  not a new kind of list), and who keeps what is left after rounding (the orchestrator's lean: the maker).

**BitUnlock's own, as it proposed:** the receipt's second form (`bitunlock:entitlement:v2`: `acquired`, `paidBy`,
`holderPubkey`, `giftFrom`, `grantedBy`, `makerPubkey`, `platformTerms`, `shareMarks`, `feeRate`); the platform's
terms note (`bitunlock:platform-terms:v1`: `br:platform-rate`, `br:makers`, `br:place-max`, and the two it has today);
the delivery mode `access`, where the receipt is the thing; `placeWorld` and `lockTag` on a quote (first `placePubkey`: changed the same day, section 17); its error codes
and its switches, all off.

**Added by the orchestrator: `br:shops`.** A world's own stock list doesn't stop a buyer naming a world of their own,
since the list is signed by the key that profits, and what it takes is the maker's. So the platform's terms also say
which worlds may be shops: the operator's list to begin (as makers are approved to begin), or open. A place is paid
only where the world is let be a shop, stocks the item, and isn't the buyer, the seller or the maker. Otherwise that
share is the maker's, and the sale goes through.

**Who may sell, for building:** BitGate's lists decide for platform listings, against the sandbox. Switching that on
anywhere live would be BitGate deciding something for the first time, and is the owner's word then.

## 15. Measured: one purchase as built (BitLogin's session, 2026-12-03)

The road's stage 1. Run, not read: BitLogin's own buying code, ten purchases of a 600-sat listing in two parts,
against a test mint with pretend sats (testnut.cashu.space), a stand-in for BitUnlock's buyer API on the same machine
and stand-in relays in memory. Not in a browser, and nothing real asked or paid.

| Step | Middle | Worst |
|---|---|---|
| Receipts, policy, listing, the service's receipts, the quote, the unlock, keeping the receipt | under 70 ms together | |
| The wallet opened | 747 ms | 1,061 ms |
| The mint's quote for each part (two) | 307 ms | 432 ms |
| Each part paid, one after another (two melts) | 6,369 ms | 6,623 ms |
| **The whole purchase** | **7,453 ms** | **7,964 ms** |

**What it says:**

- Over 85% of a purchase is paying each part over Lightning, one after another. The test mint pretends each payment
  with a fixed 2.9 s; a real one isn't measured by this, and is seldom quicker.
- The wallet's opening grew with every purchase, from 364 ms at the first to 1,061 ms at the tenth: it asks the mint
  about every record it holds. A fault whatever the rail, to be fixed first.
- Everything else was under 70 ms here, but with the relays and the service on the same machine. Real relays add
  hundreds of milliseconds to each read. Not measured.

**A sale within one mint, as arithmetic from these:** take out both quotes and both melts (about 6.7 s), and add one
step that makes every part's locked token (about 0.3 s) and BitUnlock's check (about 0.14 s). About 1.2 s in all, of
which 0.75 s is the wallet opening, which can be done before the press. With the wallet open already: about half a
second, plus real relays and the real service. So section 1.4's "a second or two in ecash" holds, and "the thing opens
while the payment settles behind it" is what makes it feel at once.

**Also settled that day, and changed that afternoon (section 17):** a world's key to be paid as the place of a sale
was first the manifest's `share`, the field a client uses. It is now the key that signs the world's announcement.

## 16. Stage 2 as it stands (2026-12-03, evening)

All with pretend sats, behind switches that are off. Nothing deployed.

- **The kit (NSWP PR 1005, merged):** NSWP-10's shares under a platform, with vectors. Settled in it:
  - **The maker keeps what rounding leaves.** Everyone else, BitPortal included, is paid exactly their parts rounded
    down, with BitUnlock's charge out of BitPortal's part. A 999-sat hat in a shop: 99 to the shop, 821 to the maker,
    79 to BitPortal of which BitUnlock's 10.
  - **A world says what it stocks in its own announcement:** `stock` in `world.json`, one `["stock", …]` tag for each
    entry, a thing or a maker (everything that maker sells), 64 at most, never what the world refuses. A list of its
    own, so a world that takes every item can be a shop for some without refusing the rest.
  - `placeWorld` on a quote: a key can publish several worlds, so the world is named. (`placePubkey` was beside it
    until that afternoon: section 17.)
- **The kit's three plans (PRs 1002 to 1004, 1006):** a paid item and a paid skin; try-first (`TRY_ITEM_SECONDS` 60,
  `TRY_ITEM_A_DAY` 3); what a world may learn, by the thing and not by the seller. Others' kits refuse a cancelled
  receipt from one signed list BitUnlock publishes, read now and then, never by asking about each receipt.
- **BitUnlock (its PR 36, merged in its repository):** the receipt's second form, with its published examples. Nothing
  issues it yet. Next: a maker's note as a listing under a platform's terms.
- **BitLogin:** a purchase measured (section 15); the place of a sale built and off on a branch; the wallet's road as
  a design (its PR 79). The owner's word ("Yes, fix it") for one thing on its main: the wallet's opening made cheap.

## 17. Changed the same afternoon, and built (2026-12-03)

Each found by a session reading or testing before anything was built on it.

- **The thing's own note is the listing, whatever its kind.** BitUnlock's receipt first named a separate listing note
  (kind 30078). A hat's receipt now names the hat (`37303:<maker>:<name>`), a paid world's the world. Found by the
  kit's builder reading BitUnlock's schema.
- **`br:status`.** A world's announcement has a `status` of its own (live, beta…), and BitUnlock's "for sale" word was
  `status` too: with both, the kit refused the announcement. On a note sold through a platform the word is
  `["br:status", "active"]`. Found by the builder putting the tags on real notes and running both readers.
- **A place is paid at the key that signs its world's announcement**, the key in `placeWorld`. Not a `share` in its
  site's manifest, which isn't signed, and `placePubkey` is dropped. The selling service reads one signed note for who
  a place is and what it stocks. Asked by BitUnlock's session. So a thing sold in one of BitPortal's own worlds pays
  no place (they are signed by the seller's key), and that share is the maker's.
- **A registration holds to one version of the note** (its event id; `listingEventId` and `listingCoordinate` on a
  plan). A maker who signs the thing again for any reason must register it again, in the same press, or it can't be
  sold: a buyer sees "Not for sale right now: its maker changed it".
- **The receipts taken back: one signed list** (`bitunlock:cancelled:v1`), read now and then by every kit, on relays
  too, each entry a mark only a holder can match. Never a question about each receipt, which would say who stands
  with whom.
- **Showing what you hold or wear** takes a press a world can't make: `sold` and `receipt` in a client's menu, with
  the client drawing that row from the thing's own note, never the world's label; `show` on the sign-in address's
  panel elsewhere, once per thing per world.
- **BitGate** names any kind of thing on its lists, and has the list of shop worlds (`bitunlock.shops`), on its `next`.

**Built that day, all switched off or in the sandbox, nothing deployed:**

- **BitUnlock** (its main 13cdb11 and after): the receipt's second form; makers' own notes listed under a platform's
  terms, with BitGate deciding; the sale end to end in its sandbox, over pretend Lightning (for trying stage 2 only,
  never for real money); the operator's stop and cancel; shops. Its local sandbox sells a test hat.
- **The kit** (0.119.0, live, with nothing paying by it): NSWP-10's shares under a platform; both receipt forms read;
  `stock`. Then the template's `stock` checks and the protocol's words for all of the above.
- **BitLogin** (branches, off main): the place of a sale; the wallet's road as a design; the wallet's opening made
  cheap, waiting on one answer before it goes to main at the owner's word.


## 18. Stage 3 read: ecash checking, and what is settled (2026-12-03)

BitUnlock wrote its design for checking locked tokens
(`docs/LOCKED_TOKEN_CHECKING.md`, its main) and BitLogin read it against
its own `docs/locked-tokens.md`. Nothing of stage 3 is built. What the
orchestrator settled, and what is the owner's:

- **Names, as BitUnlock proposed (rule 11):** the switch `ECASH_SHARES`;
  the route `POST /v1/orders/:id/ecash`; the tables `ecash_profiles`,
  `ecash_legs`, `ecash_proofs`, `ecash_taken`; its refusal codes;
  `BITUNLOCK_ECASH_PUBKEY` and `BITUNLOCK_ECASH_MINTS`; 7 days for a shown
  token and for the second copy; at most 16 legs, 64 proofs, 64 KiB.
- **Agreed as written:** the seven checks, each its own refusal (the leg,
  the mint, the keyset, the exact amount, a strict lock with no way back,
  the mint's own proof of signing, never seen before); no asking a mint
  whether a token is spent before a sale; a second sealed copy to each
  recipient, then the proofs dropped.
- **Beside, not first:** the wallet sends each token to its recipient and
  shows the same proofs to BitUnlock side by side. Showing BitUnlock
  first would make delivery depend on it being up.
- **The wallet checks before it signs:** each token's lock is checked
  against BitUnlock's own rule before the swap that makes it, because a
  token made wrong is the one case where money moves and no receipt
  follows. The wallet keeps each token until BitUnlock has taken it, and
  shows it again after any failure, for 7 days.
- **A shown token is taken for 7 days after its quote runs out,** even
  where the listing changed or the maker was stopped: the buyer has
  already paid.
- **The fee's mint:** Minibits alone, as BitPortal's.
- **One exact example shared by both:** BitUnlock's published examples
  include a token made by the wallet's own library with the wallet's own
  settings, so a library's default can't get every real token refused.

**The owner's, not assumed either way:**

1. A real token that was made wrong, so the recipient was paid and the
   buyer has no receipt: does the operator grant one, or nothing? (The
   check above should make it near impossible. BitLogin leans to a grant
   once the recipient confirms what they collected.)
2. Whether Minibits keeps the extra tag a lock carries. It can only be
   tried with a few real sats, at his word.

**Order:** BitUnlock's first five steps may be built now, in its sandbox
with pretend sats and every switch off. Its sixth waits for BitLogin's
wallet sending at one mint, which comes after collecting.
