# Opened up for visitors: what the owner decided on the privacy list

- **Asked:** 2026-12-04, by the owner. First his standing instruction (docs/fleet.md, rule 18): "in the future do not
  narrow functionality to protect privacy without explicitly asking me and telling me the reality of what that action
  will mean for the usability of the world. If users want privacy they can use a VPN." Then, of the microphone: "if the
  user turned microphone on, it should carry between worlds. Try to think about the user experience. Not just close it
  down to the most narrow possible option." Then, to the orchestrator's picks on every other row: "Take your picks".
- **Who:** each piece below names its sessions. The orchestrator orders them and merges.
- **State (2026-12-08):** building, many pieces live. Live: arriving in the room, seen, with Arrive unseen the
  visitor's switch (NSWP 1203, kit 0.132.0); your look going with you (NSWP 1178, kit 0.130.0; BitPortal 374); door
  pictures shown and strangers' sites checked unasked, up to 300 a visit (NSWP 1141, kit 0.128.0; BitPortal 357);
  people in Cyberspace, step 1 (BitPortal 386, 388); on bitlogin.network, a site stays allowed, applications get the
  profile and the take-back on every load (BitLogin release 92fc9f6, its PR 100, 2026-12-04), then the take-back
  within seconds and what you bought goes with you (release f4b84d3, its PR 107, 2026-12-07); the lab pages' boxes
  (nswp-agents 36). Merged in BitUnlock: a seller sees who bought (its PR 70). The table's own State column below is
  as first written.
  Earlier state: decided 2026-12-04. None built. The full list of what was narrowed, with file and line, and the table of
  what he decided, are in `docs/plans/narrowed-for-privacy.md`.

## The order

His priority stands: close the loop first (`close-the-loop`). So:

1. **Item files from their makers' sites** (`a-strangers-item-in-other-worlds`,
   `docs/plans/item-files-from-their-makers.md`): the stranger's item is drawn. The NSWP builder.
2. **The microphone travels** (`the-microphone-travels`). The NSWP builder and BitPortal. The fault found on the way
   is closed live in kit 0.127.0.
3. **Then these, in the order a visitor would notice them.** Each is its own PR, or pair of PRs, from main; a piece
   that needs a design says so.

## The pieces

| Piece | What a visitor gets | Who | State |
| --- | --- | --- | --- |
| Arrive in the room | In a world, and in their own room, a visitor is in the open room and seen as soon as they arrive, microphone off until they turn it on. One switch, theirs, to arrive unseen instead; it travels with them | NSWP builder (kit, protocol NSWP-06); BitPortal (its own room) | not built |
| Who you follow, read on sign-in | Friends' ratings on doors, friends first on score boards, the Following tab and the Follow state work as soon as they are signed in. Changing who they follow still asks | NSWP builder; BitLogin if its grant must be split in two (say so first) | not built |
| A person's card says more | Opening a card fetches that person's public profile, and their scores and achievements in other worlds | NSWP builder | not built |
| Your look goes with you | A look, a size and a banner are sent to every world a visitor enters, without choosing at the Airlock each trip. The Airlock keeps a way to go plain | NSWP builder (NSWP-03, NSWP-05); BitPortal (the Airlock); BitLogin (the banner in what a world is told) | not built |
| Door pictures shown | A stranger's door shows its picture as the visitor walks, for every world that is shown at all; a listed or saved world's picture comes from its own site where there is no copy. A world with a content warning stays behind a press | NSWP builder (door halls); BitPortal (`preview.ts`, the lobby, the room) | live in kit 0.128.0 (2026-12-04) in BitPortal's lobby and halls (BitPortal 357, 359; the kit's hall fetch with no redirect followed, NSWP 1141); the orchestrator's look at the live doors page: the one stranger's site asked with no press, no "Check their sites" button. The kit's own halls outside BitPortal: not built |
| Strangers checked unasked | The doors page and a hall door's card check a stranger's site by themselves. 12 at once stays; the 48 a visit is now 300 (settled 2026-12-04). And the pool of worlds no list names rises from 60 in all to 300 in all, three a key kept (the owner, 2026-12-04, asked "Raise the 60 … to 300 and keep 3 a key?": "Yes, 300"). Any address taken from an announcement and fetched unasked is held to the item-files bounds: https, a public name, the default port, no redirect followed | NSWP builder (`follow-hall`); BitPortal (`verify.ts`, the lobby) | live in kit 0.128.0 (2026-12-04) in BitPortal's lobby and halls (BitPortal 357, 359; the kit's hall fetch with no redirect followed, NSWP 1141); the orchestrator's look at the live doors page: the one stranger's site asked with no press, no "Check their sites" button. The kit's own halls outside BitPortal: not built |
| Search asks relays | Any world can be found by its name: the device's own list first, then relays that answer searches | BitPortal | not built; say which relays answer a search today |
| A private room travels | A visitor in a private room is in it in the next world too, as with the open room | NSWP builder; BitPortal (the Airlock) | not built; a design note first on what the next world's page is told |
| Guests see ratings | A guest is shown doors' ratings | NSWP builder | not built |
| People in Cyberspace | People see each other in Cyberspace. A design first, for crowds (`agents-at-scale`): how many are drawn, how a hall is shared | BitPortal, then the NSWP builder | step 1 live (BitPortal 386, 2026-12-04): Cyberspace is the kit's room `cyberspace` on the portal's site, and walking in joins it unless the visitor arrives unseen; step 2 waits on the kit (below) |
| A site stays allowed | One press for a new site outside the family, as now; it is not asked again after 7 or 30 days, and stays allowed until taken back on "Sites you allowed" | BitLogin | not built; going live on BitLogin's main is the owner's word |
| Applications get the profile | An application is handed the picture and about, as a world is | BitLogin | not built |
| What you bought goes with you | Purchases made elsewhere are shown in VR as on a screen, and the world a visitor is in is told what they own | BitLogin, with BitUnlock for what a receipt lets a world see | a design note first: what a world is told, and when |
| The take-back check on every load | A sign-in taken back on another device stops working in this browser at its next load, not up to a day later. And within seconds on every page open elsewhere (the owner, 2026-12-04, "Yes to all"; below) | BitLogin | not built |
| A seller sees who bought | The seller, and only the seller, sees the buyer's whole key | BitUnlock | not built; each deploy is the owner's word |
| The lab pages' tick-boxes | On the owner's own agent lab pages, conversation goes to the model and voice services and earlier sessions are remembered without tick-boxes. Asked again before any of it is in a public world | the agents session | not built |

## How two of the pieces are to be built (the orchestrator's rulings, 2026-12-04)

**Your look goes with you.** BitPortal read its side: the Airlock already sends the look on every crossing unless the
visitor chose Plain. What drops it is the kit: a look reaches a world only in an arrival's fragment, and an arrival
without one clears the kept one, so a reload or a link inside a world shows the visitor plain. Ruled, in the shape
of the microphone's carry (`the-microphone-travels`), and asked of the builder for right after it:

- The client's first word over the port may carry `look`, in the arrival's inline form and through the same cleaning.
  It is believed only from a named client above the page, never from anything a link writes.
- Under a client the word rules: a look in it is worn on every load; plain is said explicitly (`look: null`), so an
  older client that says nothing changes nothing; an arrival's fragment never overrides the word.
- At the top of a tab an Airlock arrival sets or clears the look as today, and a reload or a link inside the world
  keeps what the tab has.
- The banner rides the same word if the room pass carries it as plain data; if the pass's signature vouches for it,
  it stays on the pass. The builder says which after reading it.
- BitPortal wires its shell after the kit's piece is vendored. A world learns the same look it would have had through
  the Airlock, on every visit under a client; not the visitor's name. Plain stays the visitor's switch.

**People in Cyberspace.** BitPortal's plan is written (its `docs/plans/cyberspace-company.md`): Cyberspace gets a room
of its own in place of leaving the room at its doorway; the crossing is shared, and a person in a hall is drawn by
which arm they are in and how far along, in each viewer's own hall; what anyone searched for is never sent. Those two
steps need no server and are BitPortal's. Past the kit's 8 a lobby, a crowd needs a crowd mode for rooms, which is
every world's and so the builder's to design, and a server to carry it. What that would cost to run is put to the
owner as a question for later (a relay of our own, or a forwarding server that also carries voice but hears what it
forwards; BitPortal's figures are estimates, not measured). Nothing is bought and no relay of ours is made without
his word.

**What the kit owes for people in Cyberspace** (BitPortal's asks after 386, 2026-12-04, word for word; the NSWP
builder's):
1. "A named room shows `private: true` in the room's state: join(name) is treated as a private room, which doesn't
   travel through doors. Cyberspace's room is for everyone in Cyberspace. Is there an open named room, or should
   there be?" First, if a visitor sees anything wrong for it.
2. "'Left for Cyberspace' and a way to follow: the room says nothing when someone moves to another room on the same
   site. A member could say 'moved to <room>' as it leaves, and the others could offer 'Follow'."
3. "Step 2's clamp: a hook for the page to place a member itself (e.g. presence `placeOf(member) → [x, z]`), so a
   friend past the end of your hall is drawn at its far end, marked further on." Step 2 waits on it.

**Answered by the owner, 2026-12-04.** The orchestrator put two of these to him with a recommendation each, and he
said, word for word: "Yes to all".
- *Crowds in Cyberspace.* The recommendation: "A relay of our own first (about $5 to 20 a month): everyone is seen,
  voice stays among the nearest 8, nothing hears anyone. A forwarding server only if voice to a whole crowd is
  wanted." So past the kit's 8 a lobby, crowds go through a relay of our own. Prices are checked again before
  anything is bought, and the buying is still his word. The first piece needs no server and stays first.
- *A sign-in taken back, within seconds.* The recommendation: "Yes, by listening on your own write relays while a
  page is visible, and letting go when it is hidden. A take-back is for a lost or borrowed device: seconds matter."
  The cost was put to him in the same message: up to 4 connections for each open sign-in frame while it is
  visible, a little battery on a phone, and his own relays can tell a page of his is open. BitLogin builds it; its
  main is his word each time.

## Kept, by his decision

Receipts readable only by the buyer; who reported or muted shown as counts on public pages; a plain guest new each
visit; a world can't change a visitor's own picture, model, chat or look settings; switching accounts asks each site
again; nothing published says where a visitor has been; relays can't link the vault to the everyday key.

## It must not

Open one of these by taking away the visitor's own switch: where a visitor could say no before, they still can, and
their no travels with them. Turn on anything a visitor had turned off. Be built by loosening a check that guards a
key, sats or a sign-in: those were listed apart and were not put to him.
