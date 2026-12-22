# Sealed things: sell a file, an article, a world or a door that only buyers can open

- **Asked:** 2026-12-21, by the owner: "is there a way for bitunlock to decrytp a blossom file or nostr note so that a buyer
  can get a download or something like an encrypted longform nostr note or whateveer?" And: "like a paid forge world blobs or
  nostr doors or whatever we end up wanting to sell".
- **Who:** BitUnlock leads. BitLogin (keeps the key with the receipt, and the upload), BitRoad (the same form in its shop),
  then Forge and the kit for worlds and doors.
- **State (2026-12-22):** the design is written. **Step 1 is approved:** one file, bought once, built and tested with pretend
  sats only, and not live. The owner, asked exactly that: "Yes, build it". Going live, real sats, articles, worlds and
  subscriptions are each a yes of their own.
- **Related:** [bitunlock-revenue-splits](bitunlock-revenue-splits.md) (the `sealed` gate),
  [bitroad-and-bitportal-one-shop](bitroad-and-bitportal-one-shop.md), [standing-payments](standing-payments.md).

## How it works

- The seller's browser seals the thing before it leaves. Anybody may hold the sealed copy; without the key it can't be read.
- The sealed pieces go to at least two file servers. A public note signed by the seller says where they are. It shows sizes, but
  no names.
- BitUnlock hands the key to a buyer who has paid. The listing form says who can open it.
- Big files are cut into pieces of 8 MB, so a phone or a headset never has to hold the whole file.
- One form for everything: a world is a sealed list of files.

An older form, for one file and without any screens, has existed in BitUnlock and BitRoad since the summer. It stays valid.

## What a buyer sees

- **A file:** "Download". **An article:** it is there on the page, text and pictures only. **A world:** "Enter".
- Whoever has bought it never sees "Buy" again. The purchase stays with their account.
- Before paying, the checkout asks the servers whether the pieces are there. If one is on no server, it can't be bought, and
  nothing is charged.

## Said plainly to sellers

- "Buyers can keep what they open, and pass it on. Nothing can prevent that."
- A key can't be taken back. When a subscription ends, the buyer keeps what they could open and can't open the next version.
- A world that was published openly stays open. Only a new version can be sealed.

## Order

Every sealed sale needs BitLogin to keep the key with the receipt, so that comes first. Then:

1. One file, bought once (approved, as above).
2. Several files, and new versions.
3. Articles: the title, picture and a free beginning stay an ordinary Nostr article that every app shows; the rest is sealed.
4. Worlds and doors.
5. Subscriptions with new versions. That needs a change to the live database, and its own question to the owner.

## Decided

New versions are included unless the seller chooses "This version only". Two servers must hold a thing before it can be listed.

For a paid world, the seller chooses whether a buyer may keep a copy, and whether they may bring people in to edit it. Both are
off at first (the owner, 2026-12-22). Nothing to build for it yet: worlds are step 4.

## Not tried

The seller's form for one file is built in BitUnlock and switched off (22 December). It ran in Chrome with pretend file servers
and a 20 MB file. The check before paying and the download aren't built. Saving a large file has to be tried on a real Quest and in Safari before anything goes live. Opening a
sealed world took about 3 ms on the laptop, in Forge's own measurement, and hasn't been measured on a Quest.
