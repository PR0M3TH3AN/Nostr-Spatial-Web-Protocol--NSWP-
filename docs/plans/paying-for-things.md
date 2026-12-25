# Paying for things: BitPortal, BitLogin and BitUnlock together

**Status:** a proposal, written for the owner on 2026-11-21. Nothing in it
is built unless a line says "exists". It is to be argued with, and the
open questions at the end are the owner's to answer before any of it is
started. Section 10 (why a world would sell this way and not its own) was
added the same day, at the owner's asking. The questions it ended with
were answered the same day too ("Yes to all of these", to the answers
recommended): section 13 is what was decided, and section 14 what is
still open. **Decided is not built: nothing here is built yet.** Section
10.6 (how this pays for development) is an assessment the owner asked to
have written down, and is not one of the things decided. Section 11 was
rewritten after reading the code of all three projects at each place this
touches them: it found nine things the first draft had wrong, which are
listed there and corrected where they stood. BitUnlock's own session then
read it against its source and corrected nine more (section 11.1a). BitLogin's own session then
read section 11.3 and corrected three more points, which are in. Section
11.6 (BitUnlock's own pages inside the game) was added at the owner's
asking and is not decided.

**What was asked for** (the owner, 2026-11-21): one-time paid access to a
world; subscription or time-limited access to a world; paid items, in a
game or BitPortal's own; time-limited items; tips to people; tips to
worlds; and payment splits that can be set between BitPortal, a world's
owner, an item's owner and so on, "different from the bitunlock fee it
charges. That more of a flat fee for records keeping." And: "We may want
more features later."

**In one paragraph.** BitUnlock sells a thing and signs a receipt saying
who bought it. BitLogin holds the visitor's key and wallet, runs the
purchase on its own page inside the game, and keeps the receipts. A world
never touches money or keys: it asks for a purchase, is handed a receipt,
and checks it. The Airlock tells a visitor a door costs something before
they walk through it. Everything on the list is that one loop, except
tips, which are simpler and need no receipt.

---

## 1. Who does what

| | Does | Never does |
|---|---|---|
| **BitUnlock** (`api.bitunlock.network`) | Holds a seller's listing, quotes a price, makes sure every share was really paid, releases what was bought, signs the receipt, keeps the records | Hold anyone's money; decide what a world does with a receipt |
| **BitLogin** (`bitlogin.network`) | Holds the visitor's key and wallet; shows the visitor what they are about to buy, on its own page; pays; keeps their receipts with their account and hands the right one to the world that asks | Sell anything; trust a world's word for a price |
| **A world** | Says what it sells; asks for a purchase or a receipt; checks the receipt; decides what it opens | Hold a key, a wallet or a token; sign as the visitor; draw the "pay" question itself |
| **BitPortal** (the visitor's client: Airlock, room, the page that keeps the screen) | Shows a paid door for what it is, before the crossing; draws BitLogin's panel over the world; is named as the client that brought the buyer | See the visitor's wallet, receipts or key |
| **The kit** (NSWP's library) | Gives a world the few calls it needs, and checks receipts the same way everywhere | Anything a world couldn't do itself |

## 2. Rules everything else follows from

1. **A receipt is the only proof of a purchase.** It is signed by
   BitUnlock, names the buyer's key and the thing bought, may carry an end
   date, and can be checked by anyone with no call to BitUnlock. A world
   believes a receipt and nothing else: never a flag in an address, never
   the visitor's say-so.
2. **Nobody in the middle holds the money.** Every share of a payment goes
   straight from the buyer's wallet to the person it is for. This is
   BitUnlock's rule today and it stays.
3. **The visitor is asked on BitLogin's page, every time.** What is being
   bought, from whom, for how much, who gets what share, and for how long,
   are read by BitLogin from the seller's signed listing, not from the
   world. Each payment is one press. No world is ever given a standing
   allowance.
4. **A world never signs as the buyer.** BitUnlock needs requests signed
   by the buyer (NIP-98). A world's signer refuses that kind and always
   will. So the purchase is run by BitLogin's own page, which holds the
   visitor's full session.
5. **Paid things fail closed, and nothing else changes.** If a receipt
   can't be had or checked, the paid thing stays shut and says why. A
   world with nothing for sale behaves exactly as it does today.
6. **Nothing here claims to stop copying.** A receipt says who paid. What
   a determined person does with files once they have them is outside what
   this can promise, and BitUnlock's own rules say the same.
7. **BitUnlock's fee is separate from the shares.** It is a flat charge
   for keeping the records (today, for sellers of small things, 1% with a
   10-sat floor, added up and billed to the seller). The shares in section
   8 are how the price itself is divided, and are the seller's to set.

## 3. What exists today

**BitUnlock** (live as a limited mainnet beta):

- Seller listings as signed Nostr events (kind 30078), checked before
  BitUnlock will hold what is being sold.
- A quote gives a payment plan of one or two Lightning invoices: the
  seller's, and BitUnlock's own where its fee is taken that way. Each pays
  its recipient directly. The code does not assume how many there are (its
  checkout helper handles up to 16), but the service, its database and its
  rules allow only those two roles.
- Receiving by a wallet connection (NWC) or by a plain lightning address,
  which stores nothing that could spend.
- Receipts ("entitlements"): signed, permanent or with an end date,
  renewable, revocable by the seller, and a helper any third party can use
  to check one offline plus a live check for revocation.
- Delivery of something secret to the buyer's key ("Pattern X": the goods
  are encrypted somewhere public, and the receipt's delivery carries the
  key).
- Free vouchers, a sandbox with pretend sats, seller and operator pages.
- A written, unbuilt plan for ecash (`docs/CASHU_MICROPAYMENTS_PLAN.md`).

**BitLogin** (live):

- The panel drawn inside the game, and five things a world can put to its
  visitor there: a careful note, a wallet connection, a payment of one
  Lightning invoice, saving a file, picking a file.
- An ecash wallet kept with the account (NIP-60), marked Experimental,
  never yet used with real sats. It pays a Lightning invoice through the
  mint. It can't yet send a token to a person.
- A design for keeping purchases with the account
  (`docs/portable-entitlements.md`): not built.

**The kit and BitPortal** (live, kit 0.68.0):

- `signer.pay(invoice)` and the rest of "Asking the person" (NSWP-10).
- Items a visitor carries from world to world (NSWP-17), and a bag.
- World announcements with a door plate the Airlock shows before a
  crossing.

So a world could already charge through BitUnlock today in the crudest
way: BitUnlock issues Lightning invoices, and `signer.pay` pays one. What
is missing is everything that makes it a product: BitLogin running the
purchase, receipts being kept and handed over, a world checking them, a
door saying it is paid, and shares.

## 4. What can be sold: the listing

A thing for sale is a BitUnlock product listing, signed by its seller,
with a few more tags that say what it means inside NSWP. The tags below
are proposed; their exact names are BitUnlock's and NSWP's to settle
together.

| Says | Proposed tag | Example |
|---|---|---|
| What buying it gives | `nswp:for` | A world (`37300:<pubkey>:<name>`) or an item (`37303:<pubkey>:<name>`) |
| For how long | `nswp:term`, in seconds (decided: section 13, 34), agreeing with BitUnlock's own access policy | Forever, or a number of days |
| The price | (BitUnlock's own) | 500 sats |
| Who gets what | `nswp:share`, one per recipient | section 8 |
| How it is gated | `nswp:gate` | `soft` or `sealed` (section 6.1) |

And the thing itself points at its listing, so a client can tell before
anyone pays:

- **A world's announcement** gains `access`: `paid`, with the listing (or
  listings: a day pass and a season pass, say) it is sold by. A world with
  no such tag is free, as now.
- **An item's description** gains `sold-by`: its listing. An item with no
  such tag is free, as now.

One listing sells one thing. Two prices for one thing (a day, a year) are
two listings. A bundle is not in this version (section 12).

**Who may sell what.** A listing for a world must be signed by the key
that signed the world's announcement, and a listing for an item by the key
that signed the item, or it is ignored. Nobody can put a price on
something that isn't theirs. This is checked by whoever reads the receipt,
and needs nothing from BitUnlock: a receipt names its listing, a listing's
coordinate carries its seller's key, and that key is compared with the
key that signed the world or the item.

## 5. The purchase: one loop for everything sold

A new thing a world can put to its visitor, beside `propose`, `pay` and
the others (NSWP-10, "Asking the person"). Proposed names:

| The world sends its signer | The signer answers at once | And later, under the same id |
|---|---|---|
| `buy`, with the listing's coordinate | `asking` | `bought`, with the receipt (and what was delivered, where the listing delivers something); or `refused` |
| `have`, with the listing's coordinate | `receipt`, with the visitor's receipt if they hold a good one; or `none` | |

**`buy`,** step by step. All of it happens on BitLogin's page, in the
panel:

1. BitLogin fetches the listing and checks it: really signed, by the key
   that owns the thing, naming a BitUnlock service BitLogin knows.
2. It asks BitUnlock for a quote, signed as the buyer.
3. It shows the visitor: what this is and whose it is; the price; each
   share and who it goes to; how long it lasts; what it will cost to send
   (routing, the mint's fee); and which world asked.
4. On **Pay**, it pays every part of the plan from the visitor's wallet,
   asks BitUnlock to confirm, and unlocks.
5. It files the receipt with the account, and hands it to the world.

If anything stops half way (the page closes, a payment is slow), nothing
is lost: BitUnlock's orders are made to be picked up again, and the next
`buy` for the same thing resumes the same order and never charges twice.

**`have`** is how a world finds out, with no question put to the visitor,
whether they already own something. It is answered only for a listing that
belongs to the world asking (the listing's `nswp:for` is this world, or an
item this world's own publisher sells). A world can't go through a
visitor's purchases elsewhere. A visitor who would rather not say can turn
this off, and is then asked each time.

It is answered from what that world's signer has been handed, and not by
asking BitUnlock then and there: the signer inside a world may reach
relays and nothing else, and can't sign the kind of request BitUnlock
needs (section 11.1). BitLogin's own page hands a world's signer the
receipts for that world's own listings, and no others, when the visitor
signs in there and after every purchase: the same way it hands over the
session, and for the same reason (a browser keeps a framed page's storage
apart, so the two can't simply share a store). A world's signer therefore
never holds what a person bought elsewhere. Something bought on another
device shows up here once BitLogin's page has next been open for this
world; and `buy` for something already owned finds the receipt and
charges nothing.

**Buying is not the same as paying.** `pay` (which exists) pays one
invoice a world made, and that is all: nothing is signed, nothing is kept,
nothing is owned afterwards. It stays, because a tip needs it and because
a world is free to sell its own way. But BitLogin's page says which of the
two is happening, in words (section 10.2): a purchase names what will be
yours and who vouches for it; a bare payment says that nothing will be
recorded as yours.

**In a headset.** The panel can't be seen from inside the headset view. A
world says so, as it does for signing in: step out for a moment, buy, step
back in.

## 6. Checking a receipt

One function in the kit, used by every world and by the Airlock, so it is
done the same way everywhere. A receipt is good only if all of these hold:

- it is really signed, by a BitUnlock service key the world trusts (a
  short list in the kit, with `api.bitunlock.network`'s on it);
- it is for this listing, and the listing is for this thing;
- its buyer is the key signed in here (for the visitor's own), or the key
  the other person's room pass names (for somebody else's);
- it has not run out;
- it has not been taken back. This is the one check that needs BitUnlock,
  so it is asked at most every few minutes and remembered. If BitUnlock
  can't be reached, a receipt that was last found good within a day stays
  good; after that the door is shut until BitUnlock answers (decided:
  someone who paid isn't locked out by a short outage).

### 6.1 How shut is a paid door

A world is a static website. Its files are public, so a check made by the
page can be got round by someone who means to. Three strengths, chosen per
listing. Decided: `soft` and `sealed` are both in the design, and `soft`
is built first.

- **`soft`.** The world and every honest client enforce it. Right for
  anything whose worth is in being there with others or being seen to own
  it: a members' room, a season pass, a look, an item.
- **`sealed`.** What is behind the door is encrypted where it is stored,
  and the key comes with the purchase (BitUnlock's "Pattern X", which
  exists). Someone who hasn't paid has nothing to look at. Someone who has
  paid could pass the key on, and rule 6 says so plainly.
- **Checked by a server.** Something in front of the world looks at the
  receipt before serving anything. The strongest, and the world is then no
  longer a plain static site. Not in this version.

## 7. The features, one by one

### 7.1 One-time access to a world

- The world's announcement says `access: paid` and names its listing. The
  listing lasts forever.
- **At the door.** The Airlock shows it on the plate before the crossing:
  "Paid: 500 sats, once" or, for someone who holds a receipt, "You have
  this". The Airlock asks nobody for this: its own rule is that it never
  waits on another site, so it reads a note BitPortal's room keeps in this
  browser of what the visitor holds (section 11.1). Decided: a world can
  be bought wherever it is shown: from the plate, in BitPortal's room, and
  inside the world. Always the same `buy`, on BitLogin's page.
- **On arrival.** The world asks `have`. With a good receipt it opens.
  Without one it shows a small front room (the kit's, the same in every
  world) with what it costs and two ways on: buy, or go home.
- **A taste first, if the world wants.** Decided: a paid world may have a
  part anyone can walk into before being asked. It is the world's choice,
  and a world with none goes straight to the front room.
- **Coming back** on another device: sign in, and BitLogin finds the
  receipt again from BitUnlock or from the account's own copy.

### 7.2 A world for a time, or by subscription

- The same, with a listing that lasts a number of days. The receipt
  carries its end date, and any client can read it offline.
- **Renewing is buying again.** Decided: it runs on from the old one's
  end if bought before that end, and from the day it is bought otherwise,
  and the new receipt names the one it renews. BitUnlock does neither
  today (section 11.1a, 2): it counts from the first unlock and loses any
  overlap, so this needs building there, for products that ask for it.
  In
  this version nothing renews by itself: every payment is a press (rule
  3). The world may remind someone whose time is nearly up.
- **Running out mid-visit.** Checked on arrival and every few minutes. On
  running out the visitor is told, given a couple of minutes, and shown
  the front room again (decided). Nobody is thrown out mid-sentence.

### 7.3 A paid item

- The item's description says `sold-by` and names its listing.
- **Owning it is holding the receipt.** A bag shows a paid item its owner
  hasn't bought as locked, with its price and a way to buy it.
- **Other people see it only if it is really owned.** When someone holds
  an item, their client shows the others their receipt beside it. Every
  client checks it (section 6) before drawing the item in that person's
  hand. No receipt, no item, however their own client is behaving. This is
  what makes a soft gate enough for items. Decided: showing the receipt is
  the ordinary way, and a person may turn it off for themselves, in which
  case they are not seen holding the item.
- **Where it is sold.** Anywhere the item is shown: a stall in a world, a
  shelf in BitPortal's room, the bag itself. The same `buy` in each.
- A world still has the last word on items (NSWP-17): one that has none,
  has none, paid or not, and its door already says so.

### 7.4 An item for a time

The same, with a listing that lasts a number of days. When the receipt
runs out the item is put away and shows as locked again.

### 7.5 A tip to a person

No BitUnlock, no listing, no receipt: a tip is a payment and nothing is
unlocked by it.

1. From a person's card: "Send a tip", and an amount.
2. The world sends its signer `tip`, with the person's key and the amount
   (a new request, proposed: section 11.1 says why a bare `pay` won't do).
3. BitLogin's page reads that person's own Nostr profile, finds their
   lightning address, and asks it for an invoice of that amount. The
   invoice must be for exactly that amount, or nothing is shown. It shows
   the visitor who it is for, by the name in that profile and by the
   lightning address itself beside it, since a name is anyone's to claim;
   and pays at a press.
4. The tipper is told it went. The other person is told privately, and
   nobody else is (decided): by a note that goes with the payment, where
   their lightning address takes one, saying who and in which world. The
   tipper may leave their name off (section 13, 35). Not built yet.

A tip is one sat at least. No share of a tip goes to anyone but the
person tipped (decided).

The limit on a bare payment (section 10.2) applies to a tip too, since
nothing is owned afterwards: a tip over the visitor's own limit is turned
down by BitLogin with the reason, and they may raise the limit there.

Someone with no lightning address in their profile can't be tipped yet,
and the row says so. Ecash straight from one person's wallet to another's
is better for small tips and is not built in BitLogin yet (section 12).

### 7.6 A tip to a world

The same, to an address the world's announcement names (`tip`), or its
publisher's profile where it names none. BitLogin reads that address from
the world's signed announcement itself, never from what the world says
when it asks. Offered in the world's menu and on its door plate.

No share is taken from a tip (decided).

## 8. Shares: who gets what

(What holds today is NSWP-10, "Shares": the words `platform` and `place` came later.)

**What the seller writes.** One `nswp:share` on the listing for each
recipient: who (a key), what for (a short label shown to the buyer:
"world", "maker", "client"), and how much (parts in ten thousand of the
price). They must add up to the whole price. A listing with no shares
pays its seller everything, as today.

A share for **the client** is the one that pays BitPortal, or any other
client: it names no key, and goes to whichever client brought the buyer.
The client says who it is when the purchase starts. The seller agrees to
it by signing it into the listing, so nothing is ever taken that the
seller didn't offer. Decided: each seller chooses the number, and
BitPortal publishes the rate it suggests (5%); any client may claim it, so
this stays open to other clients; and where no client brought the buyer
(a world opened by its own address), that share goes to the seller.

**What the buyer sees.** Every share, by label and name, before paying.

**How each share is paid.** This is the part that needs deciding, because
BitUnlock today pays two parties and says in its own code that a
marketplace's cut is not its business. Three ways:

- **A. BitUnlock makes one payment leg per recipient.** Each recipient
  gives a lightning address (BitUnlock can already check payment to one
  without holding any credential) or, later, a key for ecash. Every share
  is paid directly and BitUnlock releases nothing until all have settled.
  The cleanest, and it needs BitUnlock to allow more than two roles, which
  its own notes mark as a legal question.
- **B. BitLogin pays the shares itself.** BitUnlock is paid the seller's
  part as now; BitLogin's page pays the others at the same press. Nothing
  changes in BitUnlock, but nothing outside the buyer's own wallet proves
  the others were paid.
- **C. The seller is paid everything and pays the others on.** Nothing new
  is needed, the seller holds other people's money for a while, and the
  others must trust the seller.

Decided: A. And decided with it: a lawyer is asked about shares between
several parties, and about the client's share, before either is built.
Until then, sales to a single seller only. Nothing else waits on it.

**Small shares.** Over Lightning each share is its own payment, with its
own cost and its own least amount. A 2% share of a 100-sat item is 2 sats
and may cost more than that to send. So either small shares are added up
and paid later (which is holding money, and so is out), or they need
ecash, where a payment can be cut into pieces of any size, each locked to
its recipient's key. That is the real case for BitUnlock taking ecash
(section 9). Decided: over Lightning no share may be under about 10 sats,
and a listing whose shares would be smaller can't be sold until ecash is
in.

### 8.1 Shares as built: tried, and switched off

The owner, 2026-11-21: "go ahead an build and test adjustable splits and
leave it disabled for now." So shares are built in all three projects
and switched on in none. Switching them on is the owner's word, and
still waits on the lawyer (section 13, 16 and 37).

**The rule, fixed in one place.** The kit's core holds it (`readShares`,
`splitPrice`, kit 0.70.0) and `vectors/shares.json` holds the examples.
BitUnlock's and BitLogin's own code is each run against that file, as
BitLogin's receipt reading is run against BitUnlock's examples. The rule
is NSWP-10, "Shares":

- One `["nswp:share", <key or "client">, <parts in 10000>, <a word>]` for
  each person, the seller included. Four at most, nobody twice, adding up
  to exactly 10000, or the listing has no shares it can be sold with.
- Each other person is paid their parts of the price, rounded down. The
  seller is paid what is left. BitUnlock's charge comes out of the
  seller's part only, as it does today.
- No payment under 10 sats. Paid smallest first, the seller last.
- The client's share goes to the client that brought the buyer, and to
  the seller where none did.

**Who says who the client is.** Not the world: it would name itself.
BitLogin's page knows which page is showing its panel. It reads that
client's key from the client's own `/.well-known/nswp.json` (`share`),
fetched from the client's own address, and names it when it asks
BitUnlock for a quote. Where the panel is not shown by a client (its own
window, a world opened by its own address), there is no client.

**What each project builds, each behind a switch that is off:**

| Project | Builds |
|---|---|
| **The kit** | The rule and its examples (done, 0.70.0). Nothing in the kit pays or shows a share. |
| **BitUnlock** | A listing's shares read and checked when it is registered, by the same rule, and again when a price is quoted. Everyone named must have told BitUnlock where to be paid (below), so nobody is sent money they didn't agree to take. A quote takes the client's key, and makes one payment for each person, with BitUnlock's own. Nothing is handed over until every one is paid. Tried in the sandbox. |
| **BitLogin** | The buy screen shows every share, by its word and who it is for. It works the split out itself from the listing it read, by the same rule, and refuses a plan that differs. It names the client from the page showing its panel. Pays smallest first, the seller last. Not open anywhere but a local copy. |
| **BitPortal** | Its `/.well-known/nswp.json` names a `share` key only when shares are switched on. Until then it names none, and so is no client anyone pays. |

**What BitUnlock's session corrected** (2026-11-21, before anything was
built), and what was answered:

- **Being paid a share is not being a seller.** A maker or a client
  shouldn't have to be invited as a seller and accept a seller's terms.
  So there is a small registration of its own for being paid: signed by
  the key itself, naming one lightning address that can confirm a
  payment by itself. The signature is the agreement; taking it away
  withdraws it. BitUnlock keeps the least and the most that address will
  take, and a listing whose share for that person falls outside them
  can't be registered. Answered: yes.
- **Nothing that holds a payment today is rebuilt.** BitUnlock's record
  of payments allows three roles and one of each. Shares go in new
  tables beside it, so no existing row changes and an order with no
  shares takes exactly today's path. Its published form for a payment
  plan is widened, not replaced: a plan with no shares is byte for byte
  what it was. Answered: yes.
- **Naming a client is, unguarded, a discount for anyone.** BitUnlock
  can't know who brought a buyer. Whoever can ask for a quote can name
  any key that can be paid, a second key of their own included. The
  seller loses nothing by it (the share was offered to any client), but
  it isn't what the share is for. So who may register to be paid as a
  client is a setting, and it begins as: those the operator approves.
  Recommended by BitUnlock's session and by this one; the owner's to
  confirm before shares are switched on (section 14).
- **Four at most, to begin,** where this said six: the seller and three
  others. Every share is a payment fetched from that person's own
  address, any one of them being down stops the sale, and what a payment
  cut short can leave astray grows with each. Changed in the kit
  (0.70.1) and its examples.
- **Two right plans.** Whether the client is paid depends on whether
  BitUnlock can pay them, which BitLogin can't know. BitLogin takes
  either plan, the client paid or the seller paid that part, and no
  other.
- **What BitLogin's check proves, and what it doesn't** (BitLogin's
  session, 2026-11-21). It holds the service's plan to its own working
  out of the listing: how many payments, how much each, which key each is
  said to be for, and its word. That stops a wrong amount, a share left
  out or added, and a share said to be for someone the seller didn't
  write. It does not prove where the money went: an invoice doesn't say
  whose it is, so a service could hand over an invoice of its own under
  the right name. That is as true of the seller's payment today, and it
  rests on BitUnlock being the one service believed. Proof would mean
  BitLogin fetching each share's invoice itself from that person's own
  address, as it does for a tip. Not in this version; named so nobody
  claims more than is so.
- **A cost to know of:** the wallet's mint holds back a small reserve
  for each payment it sends (two sats or so), so a sale in five parts
  costs the buyer about five of them, and a 10-sat share costs a fifth of
  itself to send.
- **With shares switched off, a listing that carries them is registered
  as it would be today,** its seller paid whole. BitUnlock won't begin
  refusing listings on the live service for a tag it doesn't act on.
  BitLogin, with shares off, doesn't show such a listing for sale.

**What has been tried** (2026-11-21, BitUnlock's sandbox on one machine,
throwaway keys, pretend sats, shares switched on there only):

- BitUnlock's own port of the rule passes every one of the kit's
  examples.
- By this session's script, a listing divided 85 / 10 / 5 between a
  seller, a maker and the client, at 2,100 sats. Before the maker had
  agreed to be paid, it could not be registered, and the refusal said
  who. With a client that had: the seller 1,764, the maker 210, the
  client 105, and BitUnlock's 21, which is the kit's own working out to
  the sat. With no client, or one who had never agreed to be paid: the
  seller 1,869 and the maker 210, and no third answer. Nothing was
  handed over until the last payment; then a receipt the kit believed.
  Once the maker took their agreement back, no new sale: refused, with
  the reason.
- An ordinary sale with no shares, on the same build: exactly as before.
- BitLogin's own side (its session's report): its port of the rule
  passes the kit's examples; its buyer code and then its real screen
  bought that listing from the sandbox, the plan held to the listing and
  to the service's signed fee, paid in the order 21, 105, 210, 1,764; and
  four dishonest plans from a pretend service (a wrong amount, a wrong
  key, a share dropped, a person added) were each refused.
- All three together: a world built on the kit, in the local page that
  keeps the screen, asks BitLogin's real screen for that listing. Every
  share is on the screen before the press ("for the world", "for the
  client", "for the maker", with BitUnlock's fee); one press; the kit
  believes the receipt for that listing and that buyer; asked again, it
  is held. Run by BitLogin's session with this session's sealed set-up,
  in which the page that keeps the screen names a client's key in the
  scripted browser only. This session read the record.
- BitUnlock's reporting: what was paid to others in a seller's totals,
  and everyone an order paid in its order list, so that an order doesn't
  read as settled while a share is unpaid (its session's report).
- Not yet: the daily figures and the two screens in BitUnlock;
  anything real. Shares are switched off everywhere but that sandbox and
  BitLogin's local copy.

**What is left out on purpose:** shares in ecash (needed for anything
under 10 sats, section 9); a share that changes after a listing is
registered (a new listing, as for a new price); a refund divided back
between several people.

## 9. Wallets: what pays and what is paid

**Paying.** In this version, BitLogin's ecash wallet, which pays any
Lightning invoice through its mint. Later, a wallet connection (NWC) kept
in BitLogin's vault could pay the same way. BitUnlock does not care which.

**Being paid, today.** A seller connects a wallet (NWC) or gives a
lightning address.

**Being paid in ecash, proposed.** BitUnlock's own plan has it redeem the
buyer's tokens itself, which would make it hold the seller's money for a
moment and breaks rule 2. The alternative proposed here:

- the buyer's wallet makes each share as a token **locked to that
  recipient's key**, so only they can ever spend it;
- BitUnlock checks each token without being able to spend it: that the
  mint really signed it, that it is locked to the right key with no way
  back to the buyer, that it is for the right amount, and that the mint
  says it is still unspent;
- it records the token so the same one can't pay for two orders, and
  releases;
- the recipient collects it whenever they like.

A token is only worth what its mint is good for, so whoever is paid in
ecash has to be willing to trust the mint it comes from. Nobody keeps a
list for this. It is done the way Nostr already does it (the owner,
2026-11-21, of the first answer, which had the owner approving a short
list: "Don't we display a ranked list of mints? And let the user
choose?" and "It's a Nostr nip"):

- **Choosing a mint** is the buyer's, from the mints people recommend
  (NIP-87), ranked with the people they follow first. BitLogin's wallet
  does this today.
- **Saying which mints one will be paid from** is each recipient's own,
  published by them with the key a token is to be locked to (NIP-61).
  BitLogin's wallet record already carries that key.
- **BitUnlock checks,** for each share paid in ecash, that the token is
  from a mint that recipient named. It names none itself.
- **Where the buyer's mint is not one the recipient named,** that share
  is paid over Lightning through the buyer's mint, as every share is
  today. So a payment never fails for the choice of a mint.

It also needs BitLogin's wallet to be able to send a locked token, which
it can't yet.

Decided for the first real sale: BitLogin's wallet is marked Experimental
and has never held real sats, so the first thing sold for real costs
under about 1,000 sats.

## 10. Why a world would sell this way, and not its own

**The plain fact first.** Nothing here can stop a world selling its own
things its own way, and nothing here tries to. A world is a website: it
can show its own invoice, and with `pay` it can have a visitor pay it from
their BitLogin wallet at one press, with no BitUnlock, no receipt and no
share for anyone. That is left open on purpose. So the reason to sell this
way has to be that it is worth more and costs less than the alternative,
and that it is worth more the more worlds and people there are.

### 10.1 What a world can't make by itself

1. **Ownership nobody can forge.** A static world can take a payment, but
   it can't keep a record of who bought what that a visitor can't fake:
   everything a world keeps for a visitor is the visitor's own to write
   (their saves, their browser). A purchase that lasts needs someone
   independent to sign it. That is the receipt (rule 1).
2. **Things that come with you.** A receipt is in the buyer's library on
   every device and is honoured in every world. Something bought privately
   inside one world stays in that world.
3. **Being seen to own it.** Other people's clients draw a paid item in
   someone's hand only when their receipt checks out (section 7.3). An
   item sold outside can't be shown as owned anywhere else.
4. **A wallet with something in it.** The visitor's balance and the one
   press are BitLogin's. Selling outside means asking people to fund
   something else, or to scan a code, which in a headset is close to
   impossible.
5. **Being found.** BitPortal's doors, shelves and lists are where buyers
   come from, and a paid door there says what it costs before anyone
   crosses. The client's share (section 8) is what a seller offers for
   that, by choice.
6. **Being trusted.** A rating from someone who really bought the thing; a
   record of refunds given; a seller's history. None of these can exist
   without receipts. (A "bought it" mark on a rating, NSWP-13, is wanted
   and decided for later, not for the first version.)
7. **A maker's share that follows the item.** Whoever sells an item, in
   whatever world, the maker's share is in its listing, and no world can
   list an item without its maker's signature (section 4).

Every one of these but the fourth is worth more with each world and each
person added. That is what makes it a position worth holding, and not a
wall.

### 10.2 Making it the easy way

- **A few lines to sell.** A world needs no server, no wallet of its own,
  no records and no checkout page:

  ```js
  const receipt = (await signer.have(listing)) ?? (await signer.buy(listing));
  if (receipt && (await checkReceipt(receipt, listing)).ok) open();
  ```

- **A small take.** What a seller gives up in all (BitUnlock's fee, and
  the client's share where they offer one) has to stay well under what it
  would cost them to build and run their own. Decided: the aim is under a
  tenth of the price all in, far under what an app store takes; and
  BitUnlock's own fee stays as it is, so that two prices aren't changed
  at once. These two pull against each other for cheap things: the fee is
  1% but never under 10 sats, so on a 100-sat item it is a tenth by
  itself, and on a 200-sat item a twentieth. Decided since: nothing is
  sold under 500 sats to begin, which keeps the fee at 2% (section 13,
  28).
- **Say what is true, and block nothing.**
  - On BitLogin's page, a bare payment reads: "A payment to this world. No
    receipt: nothing will be recorded as yours." A purchase reads what
    will be yours, for how long, and that BitUnlock vouches for it.
  - On a door, a world that sells through receipts is marked "Sells with
    receipts". A world that doesn't is not marked down: it simply has no
    mark it hasn't earned.
  - In a bag and in a hand, nothing is ever shown as owned without a
    receipt from an issuer the client trusts.
- **A limit on bare payments.** By default, BitLogin pays no more than a
  set amount in one bare payment a world asks for, and the visitor can
  raise it for themselves on BitLogin's page. A purchase has no such
  limit, because the visitor has been shown a signed listing and gets a
  receipt. The reason is safety (a world that asks for a great deal, for
  nothing), and it also sends anything of worth the receipted way.
  Decided: 1,000 sats by default, one limit for tips and everything else.
- **Nothing is "paid" without a receipt.** Decided: the kit gives a world
  no way to treat a bare payment as a purchase. A world that wants to
  sell its own way can still build that itself; the kit doesn't help.
- **What BitPortal puts forward is the owner's.** Its shelves, its starter
  set and its lists show what the owner chooses, as they do now. Decided:
  worlds that sell with receipts are put first, and the others are not
  left out.

### 10.3 Staying open

- The receipt, the listing's tags, and `buy` and `have` are written down
  and anyone may implement them.
- The issuers a client trusts are a list. Another service that signs
  receipts the same way can be added to it, by a client or by a visitor
  for themselves. Decided: a visitor may add an issuer for themselves; a
  world may not name its own; and the list BitPortal ships with is short
  and the owner's. BitUnlock is first on it because it is there, not
  because the list is closed.
- `pay` stays. Nothing in the kit refuses to run in a world that sells its
  own way, and nothing hides such a world.

### 10.4 What is not done, and why

- **Nothing blocks a payment made outside.** It can't work on the open
  web, and world makers would rightly stop trusting a client that tried.
- **BitPortal does not hold people's balances.** Running the mint that
  everyone's wallet uses would be the strongest hold of all, and it means
  holding other people's money, with everything that follows in law. If it
  is ever wanted it is its own decision, not a step toward this.
- **No world is marked down for selling its own way.** It goes without the
  marks, the travel and the trust above, and that is all.

### 10.5 The limit of this

A large world with its own crowd can do without all of it and lose
little. This doesn't have to stop that. It has to make it uncommon, and
not worth the trouble for nearly everyone.

### 10.6 How this pays for development

Written down at the owner's asking (2026-11-21: "Is this the right
business model for bitportal?"). It is an assessment, not a decision.

**The share is the right shape, and it is not income yet.**

- It is the right shape because nothing on the open web can be made to
  pay a toll. A small share that a seller offers by choice, for a wallet,
  receipts and buyers they couldn't have had alone, is the only kind that
  lasts; it is worth more with every world and person added; and a world
  maker who can leave is one the client has to go on being useful to.
- It is not income yet because the sums are small until there are a great
  many of them. A 500-sat item is about half a dollar, and under a tenth
  of that is a few cents. The share is the seller's to offer, any client
  may claim it, and a world opened by its own address pays none. And it
  waits on a lawyer (section 13, 16).
- Of the three projects, the client is the easiest to replace: that is
  what being open means. What people keep is their identity and wallet
  (BitLogin) and the record of what they bought (BitUnlock). BitPortal is
  where the buyers come from more than where the money stays.

**So the business is the three together:** BitPortal brings people,
BitLogin holds who they are and what they can spend, and BitUnlock keeps
the records and takes its fee.

**What can pay sooner,** in the order it could start:

1. **BitPortal's own things, sold at full margin.** Items, looks, passes,
   things for a home. This is how most virtual worlds earn, it needs no
   shares and no outside sellers, and it is already the first real sale
   chosen (section 13, 18).
2. **Charging the people who make worlds, for convenience.** Publishing
   and hosting a world from the template at one press, an address of
   their own, more room for files. People pay for that by the month long
   before a marketplace has any volume. Nothing of this is designed yet.
3. **BitUnlock's fee, across everything that uses it.** It is taken on
   sales in the owner's other applications already, whatever happens in
   worlds.

The client's share is then what grows with the whole, and not what
development depends on.

**What this can't say** is whether enough people will come. That rests on
there being worlds worth visiting, which no way of charging provides. The
cheapest thing that would show it is the one already planned: one item,
at a low price, and whether anyone buys it.

## 11. Where the three projects meet, checked against their code

Read on 2026-11-21 in each project's own code: BitUnlock at `2218ee0`
with uncommitted work in its checkout (read, not touched), BitLogin at
`1dd171d`, the kit at 0.68.0 and BitPortal at `c1e2170`. Each line says
whether something is there already, has to change, or is new.

### 11.1 What the first draft had wrong

1. **`have` can't be answered by asking BitUnlock.** The signer inside a
   world is served with rules that let it reach relays only
   (`connect-src 'self' wss:`), and a session handed to it can never sign
   a request to a server (kind 27235 is on its never list). So it answers
   from what BitLogin's own page has handed it. (A second draft said "a
   store in the same browser". BitLogin's session corrected that: a
   framed page's storage is kept apart by the site it is framed in, so a
   world opened by itself shares none with BitLogin's window. Receipts
   are handed to a world's signer the way the session is.) Corrected in
   section 5.
2. **The Airlock can't ask BitLogin anything.** BitPortal pins that the
   Airlock "loads nothing from the sign-in address" and reads only this
   browser's own note. So "You have this" on a plate comes from a note the
   room keeps. Corrected in section 7.1.
3. **BitUnlock needn't check who owns what is sold.** The receipt names
   the listing, and the listing's coordinate carries the seller's key, so
   whoever checks the receipt compares keys. `nswp:for` is for BitLogin to
   show and to decide which world may ask `have`. BitUnlock's check of a
   listing looks at the tags it needs and ignores others, so the new tags
   need no change there. Corrected in section 4.
4. **A tip through a bare `pay` is a weak tip.** BitLogin sees an invoice
   and the world that asked, and can't say who is being tipped: a world
   could call a payment to itself a tip to someone. And a world that
   draws no items may reach nothing but relays, so it couldn't ask a
   lightning address for an invoice at all. So a tip is its own request,
   `tip`, which BitLogin fulfils itself. "Tips need nothing new from
   BitLogin" was wrong. Corrected in section 7.5.
5. **"Under a tenth" and "the fee stays as it is" pull apart** for cheap
   things: BitUnlock's fee is 1% and never under 10 sats
   (`BITUNLOCK_FEE_MIN_SATS`). Noted in section 10.2; to settle in 14.
6. **There is no sandbox to try against.** BitUnlock's pretend-sats
   service exists as code and "is not publicly hosted". Decided since:
   BitUnlock hosts one, and BitLogin's page can be pointed at it only on
   a local copy or its beta address (section 13, 30).
7. **A listing must deliver something.** BitUnlock won't register a
   product with nothing to release (`sellerCiphertext` is required). A
   `soft` listing delivers a small fixed note and nobody needs it.
8. **The first sale can be simpler than described.** BitUnlock has a mode
   for its own operator's products: one invoice to the seller and no fee
   part (`single-recipient`, switched on per seller by the operator
   only). Noted in section 13, 18.
9. **A receipt shown to a room shows more than "bought it".** It carries
   the order's number and the payment's hashes, and BitUnlock's own design
   keeps receipts private (wrapped, on relays). Showing one beside a held
   item is a new exposure, small but real; decision 14 lets a person turn
   it off. A receipt can't be cut down, because its signature covers all
   of it.

### 11.1a What BitUnlock's own session corrected

BitUnlock's session read sections 11.1 and 11.2 and the kit's receipt
check against its source (`main` at `2a7758d`, not the deployed service)
on 2026-11-21. The receipt check it confirmed field for field. These it
corrected:

1. **A lightning address is not enough to sell with, today.** A seller is
   only ready to sell once a wallet connection (NWC) is stored; an address
   can be added to a seller who already is, and doesn't make one ready.
   An address is also refused unless it can confirm a payment by itself
   (LUD-21), and that path has never taken a real order. So "paid from
   inside the game by lightning address" (section 13, 27) needs a change
   in BitUnlock first. The first sale can use a wallet connection as
   things are.
2. **A renewal doesn't work as decided** (section 13, 29). Today the time
   runs from the moment something is first unlocked, for the listing's
   length, whatever was held before: buying again early simply loses the
   overlap, and a receipt never names the one it renews. Changing it
   changes how existing sellers' timed products behave, so BitUnlock
   won't without the owner, and would make it something a product opts
   into.
3. **A price is read once.** BitUnlock reads a listing's price when the
   listing is registered, and keeps it. Changing the tag afterwards
   changes nothing, and the same listing can't be registered twice. For
   now a new price is a new listing with a new name.
4. **The fee comes out of the price, in two invoices.** At 500 sats the
   buyer pays 490 to the seller and 10 to BitUnlock. Whatever pays must
   pay every part it is given. Only the mode for the operator's own
   products is one invoice for the whole price.
5. **Selling is by invitation in BitUnlock already:** a key must be on its
   list, or be its operator, to register as a seller at all. The mode for
   the operator's own products is two more steps, both the operator's.
6. **A listing's name may be 256 characters,** not 200. Corrected in the
   kit (0.69.1).
7. **Someone can hold several receipts for one timed listing,** one for
   each time they bought it. Any that hasn't run out is enough.
8. **Something given away has a receipt too** (a voucher: not live yet).
   It names no payment, and reads as a receipt everywhere. Section 14.
9. **One key is pinned, and keys get changed.** If BitUnlock's signing key
   is ever replaced, every copy that pins the old one stops believing
   new receipts. The kit's list can hold both for a while, which is what
   it is a list for.
10. **A name with a space could be paid for and never handed over.**
    Found on 2026-11-21 by this session's walk of a pretend purchase,
    whose test listing happened to be named with a space. Registering,
    quoting and paying all took the name; the last step, which wraps what
    was bought for the buyer, held names to a stricter rule and failed
    every time. BitUnlock's session fixed it on its branch, with a test
    that every name that can be registered can be handed over. Deployed
    to the live service the same day, on the owner's word in BitUnlock's
    own session, as the commit that was live plus only this fix
    (581d674), and merged to its main. Nobody was caught by it: with the
    owner's leave, BitUnlock's session read the live service's records
    the same day (reading only) and found 43 listings, none with a space
    in its name, and 432 orders, none on such a listing. The same family
    of fault turned up once more that day, in the order reports' filter
    (reading only; nobody lost anything), and was fixed too: the rule
    for a listing's name had been written out separately in several
    places.
11. **Collecting BitUnlock's fee from a seller later has never run with
    real money.** Fees are recorded on the live service for sellers
    billed that way; the invoice that collects them had not been issued
    and paid when BitUnlock's notes were last written. And "one invoice"
    and "billed later" are two separate settings: the first is the mode
    for a seller the operator grants it to, the second is how the fee is
    then collected. This bears on decision 46.

### 11.2 BitUnlock

**There already, nothing to change:**

- Calls from any website: the API answers any origin, because every call
  is signed and none rides on a cookie (`src/cors.ts`). BitLogin's page
  and a world can both call it.
- Buying as the buyer: quote, order, refresh, unlock, each signed by the
  buyer (`docs/NIP98_AUTHORIZATION.md`), and safe to repeat.
- A time limit on what is sold: `accessTermSeconds` on a product.
- Receipts, a list of a buyer's own (`GET /v1/access-entitlements`), and a
  public "is this one still good" answer for the taken-back check.
- The price, read from the signed listing (`["price", "<sats>", "SAT"]`).
- Being paid at a lightning address with nothing stored that could spend,
  but only for a seller who already has a wallet connection (11.1a, 1).
- A checkout helper that takes whatever wallet and signer it is given
  (`runBitUnlockCheckout`).

**What a listing must be, to be registered** (as BitUnlock's session set
it out): found on one of three relays at that moment
(`wss://relay.damus.io`, `wss://nos.lol`, `wss://relay.primal.net`);
signed by the seller; exactly one each of `d`, `br:delivery`
(`seller-unlock-service-v1`), `br:delivery-mode`, `br:unlock-service`
(its address), `br:unlock-service-pubkey`, `br:unlock-policy`,
`br:claim-epoch` and `status` (`active`); exactly one
`["price", "<digits>", "SAT"]`. A second of any of those fails. Any other
tag is ignored, so `nswp:for` and `nswp:term` can sit on one today.

**To check a receipt was not taken back:**
`GET <its address>/entitlements/<the receipt's fulfillment>/status`,
with no signature, from any site, a few a minute for each caller. It
answers `revokedAt`, or nothing where it wasn't.

**To build against,** since its code is private and has no licence yet
(so whether anyone may copy it is the owner's to say): its
`openapi/bitunlock-v1.json`, its `schemas/`, and its `test-vectors/`
(receipts, payment plans, listings, what is delivered, fees, the states
of an order, its own policy). BitLogin's and the kit's own versions
should be run against those.

**Has to be done before a first sale:**

- A seller's account for BitPortal (the key put on BitUnlock's list), a
  wallet connection to be paid at, and a listing for the first item.
  Nothing to build: it is setting up.
- A sandbox that can be reached (11.1, 6). Today it is only code: it is
  paid by a call of its own and not over Lightning, so a wallet can't pay
  it. There is also a staging copy on real payment rails, which can't be
  deployed just now because it shares the live service's lightning
  address.
- A way for BitLogin and the kit to take BitUnlock's code: its `sdk` and
  `protocol` packages are private and unpublished. BitLogin would vendor
  the checkout; the kit would rather have the receipt's exact form and
  some examples to test against than a dependency.
- Its service key written where the kit can pin it.
- Renewals changed to what was decided, for products that ask for it
  (11.1a, 2).
- The least price, and the check that `nswp:term` agrees with the
  product's own length, for listings that carry `nswp:` tags and no
  others, so that no other seller sees a change.
- A seller made ready by a lightning address alone (11.1a, 1).

**Has to change, later:**

- More than two parties to a payment: the roles are fixed at two
  (`PAYMENT_ROLES`), and its database and its published form allow at
  most two parts, though its checkout helper already takes up to sixteen.
- Saying which client brought the buyer, on a quote. No field for it.
- Ecash received as tokens locked to each recipient (section 9), checked
  against the mints that recipient has named for themselves (NIP-61).
  No list of BitUnlock's own.

### 11.3 BitLogin

**There already:** the panel, and the family of things put to the person
(`asking`, then an answer); `pay`; the wallet that pays an invoice through
its mint; the panel's page may reach any `https:` address, so it can call
BitUnlock and a lightning address.

**New, for tips:** `tip`, with a person's key and an amount: read their
profile, find their lightning address, get an invoice, check its amount,
show who it is for, pay. The same for a world's own address.

**New, for anything sold:**

- Receipts kept with the account by its own page, fetched from BitUnlock
  at sign-in and after a purchase; and handed to each world's signer, for
  that world's own listings only, by the sealed message that hands over
  the session.
- The calls to BitUnlock and to a lightning address made by the page
  itself, as its wallet and files code do: its crypto worker is served
  the stricter rule (`'self' wss:`) even when the panel started it, so
  the worker only signs. The buyer's signed request to BitUnlock is one
  worker action of its own, which signs that kind for a named BitUnlock
  address and nothing else. Kind 27235 stays on the never list for worlds
  and applications.
- `buy`: BitUnlock's checkout, with this wallet and this session; the
  page that shows what, whose, how much, each part and how long. Two
  parts to a payment are two payments through the mint, each with its own
  cost.
- `have`, answered by the signer from the store, only for the world's
  own listings.
- The same three for an application (BitPortal's room), on its client, as
  `propose` and `pay` were added.
- A place to see what one owns, in the panel. Its ordinary account page
  can't reach BitUnlock as it is served today (`connect-src 'self' wss:`).

**Has to change:** `pay` gains its words ("no receipt") and the visitor's
limit, 1,000 sats to begin (section 10.2): one setting, for `pay` and
`tip` together.

**Later:** sending a token locked to someone's key; paying from a wallet
connection; the list of issuers a visitor may add to.

### 11.4 The kit (NSWP)

**There already:** the family of requests in `signer.ts` and the page
being shown at `asking`; items, bags, and "I am holding this" told to a
room (`hold:` on the room's own channel).

**New:**

- In the core: the three requests and their answers (`signing.ts`); a
  receipt read and checked (its own file, with the issuers trusted);
  `access` and `tip` on a world's announcement and `sold-by` on an item,
  read without ever failing a world that has none (the Airlock's quick
  path depends on that).
- In the kit: `signer.buy`, `signer.have`, `signer.tip`; the front room;
  a locked item in the bag; a receipt sent beside `hold:` and checked
  before an item is drawn in someone's hand; tip rows on a person's card
  and in a world's menu; the marks on a plate.
- For worlds made with Godot: the same calls through the engine build and
  the add-on.
- In the rules a world is served with: a world that sells must be able to
  reach BitUnlock for the taken-back check. A world that draws no items
  may reach only relays today (`build-sites.mjs`, and the template's
  build). BitUnlock's address is added by name, not "any https".
- Written down: NSWP-01 (the announcement's tags), NSWP-10 (the
  requests), NSWP-17 (a paid item), and a section of its own for the
  rest.

**Has to change:** nothing that exists. `pay` stays as it is; the kit
simply never treats it as a purchase (decided, 24).

### 11.5 BitPortal

**There already:** the plate on a door and its marks (`plate.ts`); the
page that draws BitLogin's panel, which needs nothing new for any of
this; its room as an application of BitLogin's.

**New:**

- A mark on a plate for a paid world, and "Sells with receipts".
- A note in this browser of what the visitor holds, kept by the room,
  for the Airlock to read (11.1, 2).
- The room buying and asking through BitLogin's client, and a shelf for
  BitPortal's own things.

**Not possible as things are, and to decide:**

- **BitPortal can't write a listing.** It may sign application data only
  under its own name (`bitportal/`), and a BitUnlock listing is not that.
  Decided: a listing is made in BitUnlock's own panel, and BitPortal
  doesn't ask to be let sign one.
- **Marking a world as paid is signing its announcement again,** and
  publishing it, which is the owner's word each time. The reference
  worlds are free and stay so unless the owner says.

**Later:** saying which client it is, at a purchase.

### 11.6 BitUnlock's own pages, inside the game

Asked for by the owner on 2026-11-21: "I'd like for bitunlock to have
some nice in-game framed UI as well so anyone can sign up and use and
sell or see their owned items inside of bitportal like we have for
bitlogin." Proposed here; nothing of it is built, and three decisions it
needs are in section 14.

**Two different things were asked for, and they live in two places.**

- **Seeing what you own** is the buyer's side, and it is already in this
  proposal as BitLogin's: the receipts are kept with the account, and its
  panel shows them (the "library" mode, section 11.3). BitUnlock is where
  they were issued, not where a person looks for them.
- **Signing up to sell, and selling,** is BitUnlock's. It has seller pages
  today at `bitunlock.network/portal` (an overview, orders, connections),
  which no other site may frame (`frame-ancestors 'none'`), and which sign
  a seller in with BitLogin's widget on BitUnlock's own address.

**The same shape as BitLogin's panel.** A second panel, BitUnlock's own
page, drawn by the page that keeps the screen over the world, where the
menu is:

- BitUnlock serves a page made for it (say `/panel/`) that only a client
  it names may frame, as BitLogin does. Never a world: a page that frames
  a seller's pages could cover them or slide them under a press.
- It speaks the same few words to the client that BitLogin's panel does
  (who asked, ready, the size it would like, close), so the client's
  panel code is one thing with a short list of whose panel it is, and not
  two things.
- What it opens at is named by the client: selling in general; or selling
  one named thing, from "Sell this" on an item its maker is holding or
  "Charge for this world" in a world its maker is standing in.
- The kit's menu gains a row for it beside "Your account" and "Your
  files", in every world and in BitPortal's room.

**What it shows,** for a first version: signing up as a seller; where to
be paid; making a listing for a world or an item (the price, how long it
lasts, and later its shares); what has been sold; taking a receipt back.
It is BitUnlock's seller pages, made to fit a panel.

**Signing in is the hard part.** Decided by the owner on 2026-11-21: A,
through BitLogin, as the best experience (already signed in, one identity
for playing and selling, one place to take it back), and "We can show a
warning if needed for extra awareness". So: when BitLogin first asks
whether BitUnlock may act as the person for selling, it says plainly what
that lets BitUnlock do (make and change listings, see what was sold, say
where to be paid), that it is for BitUnlock's own service and nowhere
else, and where it can be taken back. The wording is BitLogin's. The
three ways that were weighed:

Every call a seller makes to BitUnlock is signed as them (NIP-98). Inside
a frame there are three ways to get that signature:

- **A. Through BitLogin, as an application.** BitUnlock's page embeds
  BitLogin's signer and asks it. Today that kind of signature (27235) is
  on BitLogin's never list for worlds and applications. It would need one
  narrow new permission: a named application may have a request signed
  that is addressed to its own service and nowhere else. No second
  sign-in, no password typed in BitUnlock's frame. Recommended.
- **B. BitLogin's widget on BitUnlock's address, as now.** A browser keeps
  a framed page's storage apart, so the seller would sign in again inside
  BitUnlock's panel, typing a password or using a passkey there. It works
  with nothing new, and it is one more place a password is asked for
  with no address bar.
- **C. BitLogin's page does the selling too.** No second panel: BitLogin
  shows BitUnlock's seller pages itself. Nothing new to trust, and the
  two projects are then tied together in a way they aren't now.

**Being paid, from inside the game.** Decided (section 13, 27). A
lightning address only: it is
public, and typing it gives nothing away. A wallet connection is a secret
that can spend, a world can draw a copy of any panel, and so connecting
one stays at BitUnlock's own address, with its address bar. Later, being
paid straight into BitLogin's own wallet (section 9) would need no
address at all.

**"Anyone can sign up" and "by invitation first".** The owner decided
that selling opens in stages (section 13, 12). The panel is built so that
anyone can use it; who may register is a switch BitUnlock already has
the means for, and is opened when the owner says.

**What each project adds for it:**

| Project | Adds |
|---|---|
| **BitUnlock** | A page made for a panel, framed only by named clients; the panel's few words; its seller pages laid out for that space; a way to open at "sell this thing". |
| **BitLogin** | For A: the narrow permission for a named application to have requests to its own service signed. For B and C: see above. |
| **BitPortal** | Its page that keeps the screen may frame BitUnlock's panel as well as BitLogin's (decided: section 13, 26). Today its rule is that it frames the sign-in address and the worlds it names and nothing else, so this is a change to that rule, by name, for one more address, and its pinned tests change with it. |
| **The kit** | A row to open it; "Sell this" on an item its maker holds and "Charge for this world" where its maker stands; a new mode for the client to pass on. |

### 11.7 What this does to the order of work

- **Tips** wait on BitLogin's `tip`. A lesser tip could be built today
  with `pay`, for worlds that may reach a lightning address, and would
  have to say "this world says it is for…". Not recommended.
- **Receipts, `buy` and `have`** wait on a sandbox someone runs, and on
  BitUnlock's checkout being something BitLogin can take.
- **The first real sale** needs no new code in BitUnlock at all.

## 12. Left out on purpose, and how more is added later

Not in this version:

- anything that pays by itself: a subscription that renews, a spending
  allowance for a world, pay-per-use;
- giving, lending, reselling or transferring something bought;
- bundles, discounts, sales, and vouchers in the game (BitUnlock has
  vouchers already, so this one is near);
- refunds from inside the game (BitUnlock's refund records exist and are
  not finished);
- a gate checked by a server;
- ecash from person to person, and public tip notices;
- a share to someone who resells or recommends;
- buying from inside the headset view;
- sellers of record other than through BitUnlock.

So that more can be added without starting again:

- **Receipts are general.** One names a thing by its coordinate, whatever
  kind of thing it is. A new kind of thing for sale needs no new kind of
  receipt.
- **The list of trusted issuers is a list.** Another service that signs
  receipts the same way is one more line.
- **Listings and requests carry a version,** and a client that meets a
  tag or a share label it doesn't know shows it plainly and never guesses.
- **`buy` and `have` say nothing about how the money moved.** A new way to
  pay is BitLogin's and BitUnlock's to add, and no world changes.
- **Everything closed is written down as closed** (which kinds of thing
  can be sold, which gates there are), so widening one is a decision
  someone makes and not an accident.

## 13. What the owner decided

On 2026-11-21 the owner was given a recommended answer to each of the
twenty-four questions this proposal first ended with, and said: "Yes to
all of these." These are those answers. Each is also written into the
section it belongs to.

**Gates and access**

1. **How shut a paid world is:** `soft` and `sealed` both designed, `soft`
   built first.
2. **A subscription that runs out mid-visit:** a notice and a couple of
   minutes, then the front room.
3. **A taste before paying:** allowed, the world's choice.
4. **Where a world is bought:** wherever it is shown: the door's plate,
   BitPortal's room, and inside the world.

**Money**

5. **How shares are paid:** by BitUnlock, one payment to each recipient.
   A single seller only until question 16 is answered.
6. **The client's share:** each seller chooses it, BitPortal publishes a
   suggested rate, any client may claim it, and with no client it goes to
   the seller.
7. **Small shares:** none under about 10 sats over Lightning; smaller
   waits for ecash.
8. **Mints:** changed by the owner the same day. First answered as "a
   short list the owner approves"; then: "Don't we display a ranked list
   of mints? And let the user choose?" and "It's a Nostr nip". So: nobody
   keeps a list. A buyer chooses their mint from the ones people
   recommend (NIP-87), each recipient says which mints they will be paid
   from (NIP-61), and where the two don't meet the share goes over
   Lightning (section 9). The first real sale stays under about 1,000
   sats while the wallet is Experimental.
9. **BitUnlock out of reach:** a receipt found good within the last day
   stays good; after that the door is shut.
10. **Tips:** no share taken. One sat at least; at most, the limit on a
    bare payment.
11. **The person tipped is told,** privately. Nobody else is.

**Selling**

12. **Who can sell:** BitPortal's own things first; then a few world
    makers by invitation; then anyone.
13. **Refunds:** the seller gives them, as BitUnlock records now; a
    refunded receipt stops at the next check. No refund screen in the
    game yet.
14. **A receipt beside a held item:** the ordinary way, and a person may
    turn it off, and is then not seen holding it.
15. **BitUnlock's fee:** unchanged.
16. **Law:** the owner asks a lawyer about shares between several parties
    and about the client's share, before either is built. Everything else
    goes ahead.

**Order of work**

17. Tips. Then receipts, `buy` and `have`, against BitUnlock's sandbox
    with pretend sats. Then a paid world. Then paid items. Then shares and
    ecash. (Found since: BitUnlock has no sandbox anyone can reach, only
    one that can be run; and a proper tip needs one new request from
    BitLogin. Section 11.7.)
18. **The first thing sold for real:** one of BitPortal's own items, at a
    low price. The owner is then seller, maker and client at once, so
    nothing waits on shares or on anyone else. (Found since: because the
    owner also runs BitUnlock, that sale can be one invoice with no fee
    part at all, by a setting BitUnlock already has for its own
    operator's things.)

**Keeping worlds inside**

19. **The limit on a bare payment:** 1,000 sats by default, one limit for
    everything, the visitor's to raise.
20. **A "bought it" mark on ratings:** later.
21. **Other issuers:** a visitor may add one for themselves; a world may
    not name its own; BitPortal's own list is short and the owner's.
22. **What a seller gives up in all:** aimed under a tenth of the price.
23. **What BitPortal puts forward:** worlds that sell with receipts first;
    the others not left out.
24. **A bare payment opens nothing:** the kit treats nothing as paid
    without a receipt.

**Decided after the first twenty-four**

25. **A seller signs in to BitUnlock's panel through BitLogin** (section
    11.6, A), with a plain warning the first time it is allowed. The
    owner, asked which was the best experience and told it was this one:
    "We can show a warning if needed for extra awareness." It needs one
    narrow new permission in BitLogin, which is not built.

26. **BitPortal's page that keeps the screen may frame BitUnlock's panel,**
    by name, as it frames BitLogin's. The owner, on the points left open
    about that panel: "Ok go with your rec for the best user experience."
    It frames that one page of BitUnlock's and nothing else of it.
27. **Being paid from inside the game is by lightning address.** A wallet
    connection, which is a secret that can spend, is connected only at
    BitUnlock's own address. (BitUnlock can't do this yet: a seller needs
    a wallet connection to be ready at all. Section 11.1a, 1.) The best experience of all, later: paid
    straight into the wallet BitLogin already holds, with nothing to type
    (section 9).

28. **Nothing is sold under 500 sats, to begin.** BitUnlock's fee is 1%
    and never under 10 sats, so at 500 it is 2%. This is what settles the
    pull between "under a tenth" and "the fee stays as it is" for cheap
    things (section 10.2).
29. **A renewal runs on** from the old receipt's end if it is bought
    before that end, and from the day it is bought otherwise. What
    BitUnlock does today has still to be checked against this, and
    changed if it differs.
30. **BitUnlock hosts a sandbox with pretend sats,** at an address of its
    own. BitLogin's page can be pointed at it only on a local copy or on
    its beta address, never on bitlogin.network.
31. **A listing is made in BitUnlock's own panel** (section 11.6).
    BitPortal doesn't ask BitLogin to let it sign one.
32. **BitPortal suggests 5%** as the client's share. It is a suggestion to
    sellers, who choose their own number (6), and it waits on the lawyer
    like everything about shares (16).

The owner, to these five as recommended: "Yes I agree with those last 5".

**Decided after tips and buying were built** (the owner, 2026-11-21, to
the recommended answer to each: "Yes to all your recommended decisions.")

33. **A world remembers a visitor's receipts across a reload.** BitLogin
    built `have` to answer from memory only, because keeping them is one
    more thing a handed-over session may ask of its worker, and that list
    is the owner's to widen. Widened, by that one thing: receipts for that
    world's own listings, kept beside the world's grant. Otherwise a paid
    world would show its front room again at every reload.
34. **A listing says how long it lasts, where anyone can read it:**
    `nswp:term`, in seconds, left out for something bought for good. It is
    shown before paying. What BitUnlock holds for the product is still
    what counts; the two must agree, and BitUnlock is the one to check
    that they do when a listing is registered.
35. **The person tipped is told by a note that goes with the payment,**
    where their lightning address takes one: who, and in which world. The
    tipper may leave their name off. No Nostr message in this version.
36. **A room is shown the whole receipt** beside a held item, since a
    receipt can't be cut down, and a person may switch that off for
    themselves (14). Later, something smaller that BitUnlock signs for
    showing.
37. **What the lawyer is asked** (16): whether a service that checks
    payments and never holds them is moving money; whether a share for
    the client that brought the buyer changes that; and whose law applies
    to the owner. Sales to a single seller go on meanwhile, and every
    share stays paid straight from the buyer's wallet.
38. **Section 10.6 is the plan.** BitPortal's own things are sold first.
    Charging the people who make worlds is not designed until the first
    sale has shown whether anyone pays.
39. **The least price (28) is held in both places:** BitUnlock won't
    register a listing under it, and BitLogin won't show a purchase under
    it.
40. **A paid world's taste is the world's to choose.** The kit offers one
    plain way: a gate the world puts where it likes, with everything
    before it free. No time limits.
41. **"Under a tenth" is a guide, not a rule.** BitUnlock shows a seller
    what they give up in all; nothing is refused for it.
42. **The first makers invited** are three to five people the owner
    knows, who have a world or will build one from the template. They are
    told it is an experiment, that sums are small, and that shares aren't
    there yet.
43. **BitLogin's new permission** (25) is taken as BitLogin proposes it,
    so long as BitLogin itself pins which application goes with which
    service, builds the signed request itself, and never gives it to a
    world.
44. **Renewals** (29): BitUnlock's session checks what it does today
    against what was decided, and changes it if they differ.

**Decided once buying had been walked through** (the owner, 2026-11-21:
"1. yes release to main bitlogin.network and go with your rec on the
other. Prioritize user experience")

45. **BitLogin's tips, limit, receipts and purchases are released to
    bitlogin.network.** Buying stays switched off there, as the owner was
    told when asked: it opens by a separate word, once BitLogin's screen
    has bought from the sandbox and BitUnlock's fix for a name with a
    space (section 11.1a, 10) is live.
46. **One invoice for things sold in worlds is decided after the first
    sale,** as recommended. The first sale is one invoice either way.
    Where a choice is open, the better experience for the person paying
    comes first, which leans this towards one invoice when it is decided.
47. **Shares are built and tried, and left switched off** (section 8.1).
    The owner: "go ahead an build and test adjustable splits and leave it
    disabled for now."

### 13.1 Answered for the owner, by this session

On 2026-11-21 the owner made this session the go-between for the three:
"im going to rely on you to kinda be the session coordinator between
bitlogin and yourself and bitunlock until we have everything working
well." BitLogin's and BitUnlock's sessions each then put questions, and
the owner said here: "they have both asked me a question. can you answer
them?" These are the answers given. They are this session's judgement
where no numbered decision above already settles them, and the owner may
overturn any of them.

What a go-between does not answer: anything that pushes, releases,
deploys, makes something new at a host, changes a setting of the live
service, or picks a licence. Those are still the owner's own word, each
time.

**To BitLogin**

- Its work on tips, buying and `have` is committed to its `beta` branch.
  Pushing it, and the beta address being built from it, waits for the
  owner.
- A release to bitlogin.network comes only after beta has been tried.
  `buy` stays switched off there until it has been tried end to end
  against BitUnlock's sandbox. The release itself waits for the owner.
- Built before that release: a purchase under 500 sats is not shown (39);
  a world's signer is handed that world's receipts whenever the panel is
  shown for it (33); and "You already have this" comes before a held
  receipt is returned. The last two together are what stop anyone paying
  twice.
- Built after it: the note that goes with a tip, with a tick to leave the
  name off (35); and the payment limit as steps (1,000, 10,000, 100,000,
  no limit) kept with the account. Until then a purchase is 500 to 1,000
  sats.
- The selling permission (43) waits for BitUnlock's session to name the
  addresses and paths to pin.
- `have` answers with any receipt that hasn't run out, and where there
  are several, the one that ends last.

**To BitUnlock**

- The sandbox is built locally first. BitLogin's test copy may call the
  sandbox's own route that settles a pretend payment. That route does not
  exist in the live service at all; the sandbox has its own database and
  signs receipts with its own key, never the live one, so a sandbox
  receipt is believed nowhere real. `sandbox.bitunlock.network` is the
  address recommended; making it, and anything at the host, waits for the
  owner.
- A renewal (29, 44) is something a product opts into when it is
  registered, off unless asked, so nothing sold today changes. When on,
  the new end is the later of now and the buyer's latest end for that
  listing, plus the term, and the new receipt names the one it renews. A
  listing with an `nswp:` tag and a term has it on. "Now" stays the
  moment of unlock, as today.
- A seller with a lightning address that can confirm a payment by itself,
  and no wallet connection, becomes ready to sell (27). Sellers are still
  by invitation. It is tried in the sandbox first.
- The least price (28, 39) and the check that `nswp:term` agrees with
  what BitUnlock holds (34) are made when a listing is registered, only
  for a listing carrying a tag whose name starts with `nswp:`, and behind
  a switch that is off until the owner says.
- Whether BitUnlock's code may be copied by the other two is left with
  the owner. Until then its published examples and descriptions are what
  the others build against.
- Order: the local sandbox, the least price and term check, renewals,
  then ready by lightning address.

**What has been tried, and what has not** (2026-11-21, all on one
machine, with throwaway keys and pretend sats):

- BitUnlock's sandbox and the kit, by script: a seller signs up; a world
  listing under 500 sats is refused; one at 500 is registered and its
  time runs on without being asked; with only BitUnlock's part paid
  nothing is handed over; with both paid a receipt comes back; the kit's
  own check reads it when told to believe the sandbox and refuses it as
  shipped; bought again before its end, the time runs on from that end
  and the new receipt names the old; and the buyer is handed both again
  when they ask.
- BitPortal's room and a tip to a person, with a stand-in for BitLogin's
  client and two throwaway visitors: the row, the three amounts, exactly
  a key and an amount handed over, and what the room says after.
- BitLogin's own screen, in its own browser test (a throwaway account on
  a local copy, its own stand-in relays): a world asks to buy the test
  listing; the screen shows the price, "To the seller 490 sats", the
  service's fee of 10, and that the sats are pretend; a press pays both;
  the world is handed a receipt; asked again, it is held, and a second
  purchase returns the same receipt with no second order. Reported by
  BitLogin's session; not run from here.
- **All three together** (2026-11-21): a world built on the kit, in the
  local page that keeps the screen, asks BitLogin's real screen to buy
  the test listing from BitUnlock's sandbox. The screen shows 500 sats,
  490 to the seller, the fee of 10, and that the sats are pretend; one
  press pays both; the kit, told to believe the sandbox, is handed a
  receipt and believes it, for that listing and that buyer; asked again,
  the world is told it is held. Run by BitLogin's session with this
  session's sealed set-up (nothing but this machine reached, every relay a
  stand-in) and its own throwaway account; this session checked the
  record. The first run looked like a failure and was two mistakes in
  this session's own script.
- What the runs found and had fixed: the live service taking payment for
  a name with a space and never handing it over (section 11.1a, 10);
  BitLogin's screen taking 53 seconds to appear, from waiting on the
  slowest relay for every question; "It lasts 1 day" for an hour.
- Not tried by anyone: a tip or a purchase with real sats; anything in a
  headset.

Two things BitLogin's "finish it later" rests on, which BitUnlock's
session has pinned with tests: an unpaid part is given a new invoice
however long after, and only that part; and nothing on BitUnlock's side
ever cancels an order that is part paid. There is no way for a buyer to
list their orders, so BitLogin keeps each order itself.

**One invoice paid and the other not.** BitUnlock's fee is a second
invoice (section 11.1a, 4). BitUnlock's session traced what its service
does, on 2026-11-21:

- Nothing is handed over until every invoice is paid. With one paid, the
  order waits, and nothing ever cancels it. An invoice lasts ten minutes;
  after that the buyer's side asks again and is given a new invoice for
  the unpaid part only. A paid part is never asked for twice.
- Nothing watches. A payment is seen only when the buyer's side asks, so
  it is the buyer's side that must remember the order and come back.
- So a buyer can have paid and hold no receipt if they pay one part and
  never the other, if their side forgets the order, or if the seller
  takes the listing back while it is half paid (it can't then be
  finished). BitUnlock never holds the money and can't return it.

What BitLogin was asked to do about it (this session's judgement):

- Keep the order with the account before paying anything.
- Pay BitUnlock's part first and the seller's last, so that a payment cut
  short leaves 10 sats astray and not 490. With more parts (shares):
  smallest first, the seller last.
- Call nothing bought until every part is paid and the receipt has come
  back and been checked.
- Show an unfinished purchase as unfinished, with one press to finish it,
  and never start a second order for the same thing.
- Say so plainly if it can no longer be finished, with what was paid and
  to whom.

This has to exist whatever else is decided, since shares mean several
invoices by design (section 8).

## 14. Still open

Not decided by the above, and each needed before the part it belongs to:

- **The lawyer's answer** (16, 37). Shares and the client's share wait
  for it.
- **The names** of the new tags and requests not yet built, which
  BitUnlock's, BitLogin's and NSWP's sessions settle between them. Those
  built are settled: `tip`, `buy`, `have`, `bought`, `receipt`, `none`,
  and the `library` mode.
- **The owner's own word, when each is reached:** making the sandbox at
  BitUnlock's host, and its address (30); turning on BitUnlock's switch for the least price and the
  term check; and whether BitUnlock's code may be copied by the other
  two, or only its published examples built against.
- **One invoice for things sold in worlds** (46): decided after the first
  sale.
- **Switching shares on** (section 8.1): the owner's word, after the
  lawyer's answer. And the key BitPortal names for its own share.
- **Who may be paid a share** (section 8.1): anyone who registers, or
  only those the owner approves. Recommended: approved, to begin, as
  selling itself is by invitation (12). Built as a setting either way.
- **Opening buying at bitlogin.network** (45): the owner's word, in
  BitLogin's session. Both things it waited on are done: the kit and
  BitLogin's real screen have bought together, and BitUnlock's fix is
  live. Recommended all the same: not until something is for sale.
  Nothing in the kit asks to buy yet (the paid front room is next), and
  nothing is listed, so opening it now adds a live path nobody is
  watching and gives a visitor nothing.
- **Does something given away count as a receipt?** (A voucher.) The kit
  reads it as one today. Recommended: yes.
- **Changing a price.** A new listing under a new name, as things are;
  or BitUnlock lets a listing be registered again.
- **Which of BitPortal's own things is sold first** (18, 38).
- **A lightning address for each world that is to take tips.** None of the
  reference worlds names one, so "Tip this world" shows nowhere yet.
- **Who the three to five makers are** (42).
