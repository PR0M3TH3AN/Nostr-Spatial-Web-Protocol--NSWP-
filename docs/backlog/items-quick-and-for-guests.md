# Items: quick to take and hold, for guests too, kept in hand through a door; and the Arcade's HUD

- **Asked:** 2026-11-30, by the owner, on the live sites as a guest
  (kit 0.100.0), with two pictures of BitPortal's room: "There are too
  many steps to equip an item. And i dont think guests are able to
  consistently access items. And why do some worlds not show the HUD
  correctly? Like the arcade? Also why dont items stay in my hand when i
  move from world to world?" And: "if items are allowed then they should
  be quick to add to my bag/inventory and if its allowed by the world
  then guests should be able to as well. All bitportal worlds should
  allow guests to use items."
  And: "and all worlds should have the same HUD with user pinned items
  traveling across worlds seamlessly. Same for items in hand".
- **Who:** the kit (the Bag, items, what is carried through a door) and
  BitPortal (the room, the shell's menu, every world's settings).
- **State (2026-12-08):** live: one press takes, bags and holds (NSWP 703, 704, 706, kit 0.101.0); held through a door
  and kept on the bar (NSWP 708, 710, kit 0.102.0); a world adding what it offers to the bag (NSWP 874, kit 0.113.0,
  with BitLogin's `bagAdd`); a guest's first bag started where a relay is slow or refuses (NSWP 1253, kit 0.137.0).
  Last written as not yet: The Foundry's engine adding by `bagAdd`.
  Earlier state: live faults, briefed the same day, ahead of new work.

## What his pictures show (a guest in BitPortal's room)

- **You** says Guest 5bb7, with "Secure this account".
- **Bag:** "Items: off. Nothing of anyone's is fetched, drawn or run", so
  every tile is a letter with no picture; "Sign in to keep a bag. Your
  bag is empty."; and after a press on "Put Dart blaster in my bag": "No
  bag of yours was found. If you have none yet, press again to start
  one."
- So for a guest today: items are off until they find the switch; the
  words tell them to sign in though a guest has a bag; a first press
  fails and has to be made again; and then the item is only in the bag,
  with more presses to hold it.

## Wanted

1. **One press.** Where a world allows items, taking a thing offered is
   one press and it is in the hand and in the bag: on its tile in the
   Bag, and on the thing itself where the world shows it. A press on a
   thing already in the bag holds it; a press on the thing held puts it
   away. No "start a bag", no second press, no separate "put in my bag"
   before holding.
2. **Guests the same,** wherever the world and the item's maker allow
   (`"guest_items"`, `["guests","no"]`): a guest's bag is made for them
   without a word, and nothing tells a guest to sign in to keep one.
3. **Items are on unless someone turned them off:** a visitor's switch
   for all items stays theirs, and its starting place is on.
4. **Every BitPortal world allows guests to use items,** and every item
   of ours allows guests: checked site by site and item by item.
5. **What is in the hand stays in the hand through a door,** where the
   next world allows items: carried as settings are, at once and with no
   relay (`state-carried-through-doors` has the wider ask: rounds in the
   clip, health).
6. **The Arcade's HUD.** Not yet reproduced exactly. Seen so far: the
   Arcade's menu has 18 tabs against the 16 a client's menu takes, with
   three of its own against the two a world may add above, so in
   BitPortal's shell some of its tabs are dropped; and in a narrow window
   its first sheet came up as an empty blurred panel. To be reproduced as
   the owner has it (his own Brave, through the portal) and mended.
7. **One HUD in every world, and what is pinned travels:** the same bar,
   the same tabs in the same order in every world, with the things a
   visitor pinned carried from world to world as what is in their hand
   is. BitPortal compares the nine worlds in its shell and lists each
   difference with its cause; the builder says what of a visitor's bar is
   carried today and carries the rest.

## Briefed (2026-11-30)

The NSWP builder, ahead of the Docent's second slice: a guest's bag made
without a word and items on to start with; one press to take and hold;
what is held, and what is pinned, carried through a door. BitPortal:
reproduce as the owner has it, the Arcade's HUD and every world against
the Grove, every world's and item's say on guests, and its own fixes.

## Causes found (BitPortal, on the live site as a fresh guest, 2026-11-30)

- **A guest's bag is never made in BitPortal's room: the room's fault.**
  BitLogin signs a guest's note on the world path and marks it
  `nswp:world`; the room's own check on what comes back allowed only the
  application's mark and threw the signed bag away ("It couldn't be
  signed. No bag was started."), three fresh guests in three. So nothing
  could be put in a bag, and over a world the shell's Bag found none.
  An account is not affected. BitPortal mends it.
- **"Items: off" was not reproduced on a fresh guest:** it starts on. It
  reads off where that browser has the switch kept off for the portal
  from an earlier press, which outlives signing out. The choice stays the
  visitor's; the kit is to make "off" impossible to miss in the Bag.
- **The Arcade's HUD:** no tab is dropped (it has 17 and keeps them).
  The Arcade says it is a `quiet` place, and by the kit's rule a quiet
  world gets no title card, no bar and no "Keep this tab on your bar".
  The shell is to draw them for every world; what `quiet` still means in
  the kit's own menu is with the builder, to be answered before it
  changes.
- **The Starter** (the world template's site) never speaks the menu's
  words to a client, so the shell draws no menu over it and it draws its
  own, without Home. With the builder: every new world starts there.
- **The Foundry** (Godot) offers no Camera and no Panels. Later.
- **Every world and every one of our six items allows guests:** no
  manifest has `guests` or `guest_items`, every listing says items are
  allowed, and no item's note has a `guests` tag.
- **Not caught:** the empty blurred sheet in a narrow window.

## Decisions on the kit's questions (the orchestrator, 2026-11-30)

- **One press:** a press on an offered thing holds it anywhere, and bags
  it in the same press wherever that page can write the bag: in
  BitPortal's shell, the client. In a world opened with no client it is
  held and the bag is unchanged, said in a line.
- **In the hand through a door: NSWP-17's rule stays.** A world takes up
  what a door says only where it is in the visitor's own bag: a link can
  be written by anyone, and a link that puts a stranger's choice in
  someone's hand in front of a room is a prank not to build. With a
  guest's bag mended and a take that bags, what is held is theirs by the
  door.
- **Pinned things:** pinned tabs already travel. Added: a thing in the
  Bag can be kept on the bar as a tab can, held by one press there, and
  travels the same way (the setting `pinnedItems`, 6 coordinates at
  most; name given).
- **Merged so far:** NSWP PR 703 (a first bag started in the same press;
  holding with items off turns them on in that press; nothing says "sign
  in to keep a bag"). Not live.

## A world adding one thing to a bag (BitLogin's design, put to the owner)

For a world opened with no client, which can't write a bag today. A world
never signs a bag whole (it is one list; a world that could write it
could empty it). Instead: a world asks to add one item by its coordinate
(`bagAdd`), and BitLogin fetches the newest bag itself, adds the one
item last, and signs it. Names given: the permission `items` ("Let this
world put things it offers in your bag."), `bagAdd`, `bagAdded`,
`refused` with `why` (`full`, `unread`, `item`, `slow`), and the
manifest's `items_offered` (60 coordinates at most; only what a world's
own file lists is added).

- **Limits:** 3 a minute, 20 an hour, 20 a day for one world; 200 items
  in a bag, never one dropped to make room; an item only where its note
  verifies, and for a guest only where its maker allows guests.
- **Asked or not:** an account is asked once for that world; a guest is
  not asked. That, and building it at all, are the owner's word.
- **What it can't stop:** a world filling a bag with what it offers, up
  to the limits; something unwelcome showing in a public bag; an item
  only one world offers saying where someone has been; and, rarely, a
  newer bag on a relay that was down being replaced (nothing known is
  dropped, since it only adds).
- **Known gap, to close after this is live:** BitLogin signs a guest's
  bag whole for any world today, so a world can already empty or fill a
  guest's bag. Narrowing it now would break the kit's Bag for guests.
- **Later:** a record of what each world added, with "take these out".

## 2026-12-01: a bag that couldn't be looked for isn't looked for again

- **Seen** on the live portal's room (kit 0.104.0), in one of five
  read-only looks as a fresh guest: the Bag said "No bag is kept on this
  visit. Your bag couldn't be looked for just now.", with no tiles, for the
  whole 45 s watched. No relay question was logged in that visit, so the
  relays weren't reached from that browser that time. The other four looks
  had all six tiles pictured.
- **Wanted, not briefed:** the bag looked for again by itself a little
  later (as an item not found now is, `ITEM_ASK_AGAIN`), and the things
  offered here shown meanwhile, so a bad moment on the network isn't an
  empty Bag until the visitor presses "Look again".

## 2026-12-02: the owner's answer

Asked with the orchestrator's recommendation and its reasons beside it, the
owner, 2026-12-02: "I agree to all. Yes".

**A world adding one thing it offers to a bag: yes, as BitLogin designed
it** (above), the account asked once for that world and a guest not
asked. Briefed to BitLogin the same day, to be built on a branch; its
merge deploys, so going live is the owner's word for that commit. Then,
straight after: narrowing what a world may do to a guest's whole bag, so
that it can only add.

## 2026-12-02: what narrowing a guest's bag breaks in the kit: nothing

Read by the NSWP builder: in a world opened without BitPortal's shell, a
world writes nothing to a guest's bag today. Both pages make the bag with
no signer (`bag.canChange()` is false): taking a thing out and putting
one in aren't offered there, colours are kept on the device and said to
the room (`tint:`) without being signed, the starter set is the shell's,
and a relay hint is written only by core's own add. So BitLogin taking a
guest's whole-bag signing from worlds, and keeping it for the shell,
breaks nothing in the kit; the one write a world will have is `bagAdd`.
(The orchestrator's first reading, that a guest there keeps taking out
and colours, was wrong: neither is written today.) Briefed to BitLogin,
to build after its `bagAdd` release is live.


## 2026-12-02: the kit's side of `bagAdd`, briefed

- **Asked:** the orchestrator, with the owner's "Yes" to its list
  (2026-12-02), after kit 0.112.0. BitLogin's half is live on
  bitlogin.network (its `docs/bag-add.md`).
- **Wanted:** in a world opened without BitPortal's shell, a press on a
  thing the world offers puts it in the bag in the same press (Wanted 1,
  "One press"), for an account that allowed `items` and for a guest. The
  sites' and the template's manifests write `items_offered` from what each
  world offers. Under the shell nothing changes: the shell writes the bag
  as it does now.
- **First:** a short proposal to the orchestrator, sent the same day: the
  names on the kit's side (core's `items` permission, `bagAdd` and its
  answers, `isBagAdded`, `items_offered` in world.json and the manifest;
  the SDK's `signer.bagAdd`, `BagOptions.addOne`, `bag.canAdd()`), the
  press in `bagging.ts` (`bagIt`), and the publish in `bag.ts`. Found
  meanwhile: no world of ours offers an item today, so which world offers
  what is asked with it.
- **Then:** built after the release, so the template takes it with the
  next vendor.

## 2026-12-02: the dart blaster offered everywhere

The owner, 2026-12-02: "Ok yes for dart gun everywhere". Every world here
offers the dart blaster in its `items_offered` (its manifest, never its
signed announcement). The Starter Home's world.json says it too, and its
manifest will carry it once the template writes `items_offered`. The
Foundry doesn't yet: its engine's Bag doesn't add by `bagAdd`.

## 2026-12-05: one slow or refusing relay cost a guest their first bag

The orchestrator, 2026-12-05: a guest has no relay list, so the first look
asks three of the four usual relays, and "none" needed all three to
answer to the end. One that was slow, or answered CLOSED asking for a
sign-in, and no bag was started ("Too few of your relays answered to be
sure you have no bag"). The three ways offered: ask one or two more, try
once more a few seconds later, or start the bag anyway and merge later.

- **Chosen:** ask up to two more of the usual relays not yet asked, then
  ask the slow ones once more as before (`RELAY_PICK.lateMs`); a relay
  that refused to be read takes no place in the count (SDK
  `relay-book.ts`, `askOwn`, `ASK_WIDER`).
- **Not chosen: start anyway and merge later.** A bag on a relay that
  wasn't reached would be replaced on every relay that took the new one
  (the newest wins), and the merge could be made only once that relay
  answered again, re-signed by the guest's signer, and only on a device
  that still remembers it started one. Asking more makes the case rare
  without that.
- **Found on the way:** after one look, the relay book passes over relays
  that didn't answer, so the next look (the start's own) could ask only
  two, and "all, where fewer than three could be asked" let two answers
  say "none" with two relays never heard from. Asking more closes it too:
  the two not yet asked are asked before anything is said.
