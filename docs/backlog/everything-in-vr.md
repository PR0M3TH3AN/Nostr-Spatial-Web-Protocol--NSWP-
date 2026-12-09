# Everything a flat screen can do, a headset can do

- **Asked:** 2026-11-25, by the owner: "we need to make sure every tab and
  function that flat screen can do, VR can do too. So this includes,
  files, purchases, sending and receiving bitcoin, etc. That is the entire
  point of this entire app."
- **Who:** the NSWP builder (the headset menu, `outOfVr`); BitLogin (its
  screens, a headset purse); BitPortal (the shell); BitBrowser (a trusted
  panel in VR).
- **State (2026-12-09):** the kit draws BitLogin's Allow in VR (`what: "allow"` in the VR way, NSWP's PR); BitLogin's
  frame sends it (its docs/vr-sign-in.md). Until then (2026-12-08): live: the VR way is a choice at every phone pairing since 2026-11-30 (BitLogin 74, its
  release 4ecaaed; kit 0.99.0), and in BitPortal's own room (BitLogin 75; kit 0.100.0; BitPortal 269). Not tried on a
  real headset and phone (the owner's Quest checks 13 and 14). BitBrowser's trusted panel is its own session's.
  Earlier state: chosen by the owner (below): a choice of 2D (safer) or VR (riskier), BitBrowser's trusted panel in parallel, no purse. 2026-11-30: BitLogin's half is built behind `VR_WAY` (off); the kit draws its questions (`ui/vr-way.ts`, "BitLogin asks"), "Use BitLogin inside VR: on" and "Create an account using Phone". Its wallet and Files tabs too (`ui/vr-wallet.ts`): what the wallet holds, Receive with a code to scan, Pay, Take, the files, and a picture taken in VR saved to them.

## What stands in the way

In immersive VR a browser shows only what the world draws. BitLogin's
screens (the wallet, Files, purchases, sign-in, Allow) hold your keys and
money, so a world must never draw them: whatever a world draws, it could
fake, and whatever you see there, it could read. So in an ordinary
browser such as the Quest's own, those screens can't be in VR itself.

## Ways, and what each gives

1. **Every tab in the headset menu, and every function one press away**
   (being built): the headset menu has every tab the flat menu has
   (`headset-menu-like-the-flat-one`); a press that needs BitLogin goes
   out to its real page and back in one press (`bitlogin-from-a-headset`,
   `outOfVr`). Everything works from a headset; the wallet, Files and
   buying step out of VR for a moment.
2. **A headset purse** (dropped by the owner): a small amount moved from the wallet to
   the headset, with a cap the owner sets, spent in VR with no step out
   for tips, items and small buys. A world could at worst trick away what
   is in the purse, never the wallet. Built on device keys (Way 2).
3. **A trusted panel in BitBrowser** (on BitBrowser's TODO, 2 to 4 weeks,
   the risky piece): our own browser draws BitLogin's real pages in VR as
   its own panel, which no world can draw over, so the wallet, Files,
   buying and sign-in stay in VR safely. Only in BitBrowser.

## The owner's choice (2026-11-25)

"Yes Both in parallel. instead id rather have the option to do it in 2D as
being more secure or VR being more risky. The user should have the option
to choose between safty and convenience. And the menus in VR should look
the same or better than the flat screens. VR is not an additional feature.
It is the entire point. No small in-vr purse thing. I dont like that kinda
stuff"

So:

- **No headset purse** (way 2 is dropped).
- **A choice for the visitor, safety or convenience:**
  - **In 2D, safer** (way 1): BitLogin's real page, one press out of VR
    and one back. The default.
  - **In VR, riskier:** the wallet, Files, purchases, sending and
    receiving drawn in VR by the world from what BitLogin hands it, with
    the approvals made in VR. The visitor turns it on themselves, on
    BitLogin's own page (never from a world), for the worlds they choose,
    told plainly what it risks (a world they let in could show them
    anything and act on their wallet and files), and can turn it off
    there.
- **BitBrowser's trusted panel** (way 3) in parallel: in BitBrowser, the
  VR way is also the safe way.
- **The headset menu looks the same as the flat one, or better**, every
  tab in it; not a lesser menu.

## Only two things leave VR (the owner, 2026-11-25)

"the only thing that should force us out of VR is the initial phone
pairing and the browsers immurrsive VR site to site limitation"

So in a headset, nothing else steps out: the wallet, Files, purchases,
sending and receiving, an Allow and securing a guest are all done in VR.
The safer 2D way stays as the visitor's choice, never forced. The VR way
is offered on BitLogin's own page at that first phone pairing (the one
time they are out of VR anyway), for the family's worlds, with its risk
said plainly, chosen by them there and changeable there. Going through a
door to another site still leaves immersive VR for a moment, as browsers
require (BitBrowser's work can shorten it).

## Buying and post approvals in the VR way (the owner, 2026-11-30)

Asked whether the VR way should also allow buying through BitUnlock (the
signer reaching api.bitunlock.network, beside the person's own mints and
file servers) and a world's post and list approvals drawn in VR: "Yes to
both". So the pairing's words say a world "could show you anything, and
act on your wallet and files and post as you, within your limits". A
wallet connection (NWC) stays on BitLogin's own page; sending a token
waits for the wallet to have it.

## Profile, deletion and relay-list changes in the VR way (the owner, 2026-11-30)

The orchestrator had described "post approvals" too narrowly: what a world
may ask (`propose`) is a change of profile, a deletion, or a change of
relay list. Told that, drawn in VR, a hacked world could use them to
delete wallet or account records or redirect tips, and asked whether they
should stay on BitLogin's own page: "Allow them in VR". So they are drawn
in VR for whoever chose the VR way, with the pairing's words saying so
plainly, a floor in BitLogin's frame (a deletion in VR never names the
wallet's, the account's or the Vault's own records; a profile change
keeps the lightning address and verified name), and a notice on the phone
for each.

## BitPortal's own room in the VR way (decided 2026-11-30)

BitLogin found that the portal, signed in from a phone, is to the signer a
plain site of the family: the hand-off a phone sends at a pairing never
carries an application's permission set. So with the VR way chosen, the
portal's room gets it like any world of the family. Kept, since every
flat function is to work in VR and BitPortal is one place. The rule stays
where it has its purpose: `vr` never together with an application's
permission set.

The other side is open: signed in from a phone, the portal has none of
its application permissions (no `read`, no sealed messages). BitPortal is
reading what its shell does in that state (live since Way 1).

## Things bought elsewhere, shown to a world in VR (open, 2026-11-30)

BitLogin found before the switch-on: in the VR way a world can name any
listing; if the visitor holds it but bought it elsewhere, the "show this
world?" question is drawn by the world itself, which can press its own
yes and take the receipt (what was bought, from whom, when). Outside VR
that question is on BitLogin's own page. A world never gets the list.

Built closed behind one constant until the owner says which way: closed
(the world learns nothing; shown only from BitLogin's own page), or open
(allowed in VR, with a phone notice naming the world and the listing, the
pairing's words saying so, and at most 5 a day per world). Put to the
owner 2026-11-30.

## Live: the VR way is a choice at every phone pairing (2026-11-30)

BitLogin 4ecaaed, released on the owner's "Yes, release 4ecaaed" (its
main 8e03209, the same tree; build `2493316d14f538a4`, checked on the
site). With kit 0.99.0 on every site:

- every pairing on the phone asks "Use BitLogin inside VR" or "Step out
  to BitLogin each time", with no default; Step out is Way 1 as it was;
- inside VR, for a world of the family or a known site: the wallet,
  Files, buying and paying, a proposed profile, relay list or deletion
  within their floors, and a world owner's lists, each at a held press,
  with a phone notice for payments and those changes;
- "Create an account using Phone" on `/headset/#create`.

Still off or closed: a headset's own key (device keys); receipts for
things bought elsewhere (open question above; for files kept for good a
world that checks can still learn "held", which needs BitUnlock to
close); tokens out; listings with shares and tips in VR.

Not tried on a real headset and phone. For BitLogin's next release: the
pairing line to say outright that a world let in can read the person's
files; the pairing hash timed on the owner's Quest and phone.

## The VR way in BitPortal's own room (the owner, 2026-11-30: "Yes, build it")

Found the day the VR way went live: it does not reach the portal's own
room. The room signs through BitLogin's application client, which has no
VR way; the VR way is in BitLogin's signer page, which the kit's world
signer talks to. And once the visitor allows BitPortal's own set ("Sign
in here"), every BitLogin frame at that address is an application and
answers the VR way's asks with "Do this on BitLogin's own page."

BitLogin's written answer (read from its main 8e03209, nothing run):

- **What it would build:** the rule kept per frame, not per address. A
  second frame in the room, the kit's world signer, restores the family's
  grant as a plain family site with the VR way; the application client's
  frame keeps the set and never has `vr`. No session carries both, so
  every floor stands as written. About a day and a half in BitLogin, a
  kit piece (a place hands the menu its signer outright), and the room
  drawing the kit's screens.
- **What it widens:** a page at that address would hold both at once,
  the set's silent powers (signing its kinds, reading sealed notes,
  private messages) and the VR way's self-pressed ones (the wallet, Files,
  buying), where today it has one or the other. For any known application
  in a known family, not only the portal; only where the person chose the
  VR way for the family and allowed the set; turned off for both by "Turn
  off BitLogin inside VR". No screen the person saw says they get both, so
  the Allow's words would have to.
- **The alternative:** leave it, and have the room say "In this room,
  your wallet and files open on BitLogin's own page."

**Decided, 2026-11-30.** The owner, asked "Give the portal's own room the
in-VR way?" with the widening above said to him: "Yes, build it". So:

- **BitLogin:** the rule kept per frame. A signer frame whose page
  declares no set skips the address's own application grant and restores
  the family's; the application client's frame never has `vr`. The Allow
  screen says outright that the application will have both where the
  person chose the VR way for the family. Turning the VR way off, and
  signing out, reach both frames. Its own gate, and a release on the
  owner's word by commit.
- **The kit:** a place hands the menu its signer outright
  (`useWorldSigner`), and the VR way's tabs and actions can be added
  outside the identity block (`addVrWayControls`).
- **BitPortal:** the second frame in the room, and the kit's screens in
  its menu, shown only where the visitor chose the VR way.

## Live: the VR way in BitPortal's own room (2026-11-30)

BitLogin 9153e1d (its main c53a0e6, build `f920f8eb29534200`, the owner's
"Yes, release 9153e1d") and kit 0.100.0 (his "Yes, release 0.100.0").
BitLogin ran its two-frame case with BitPortal's real room in a made-up
headset: every step passed. Found on the way and mended before the kit's
release: the room showed a guest after a phone sign-in; "Sign in here"
refused inside a headset (it now leaves VR and opens BitLogin's window in
the same press); the VR way's tab ids were too long for a client's menu
(`bl-asks`, `bl-wallet`, `bl-files` now); and above a world only the
question goes up, first, the wallet and Files staying the visitor's own.

Open: on a flat screen in the shell the question can be missed (BitPortal,
in work); a tip still goes to BitLogin's own page; nothing tried with a
real headset and phone (the owner's Quest checks 13 and 14).

## Must not

- Draw BitLogin's wallet, Files or approvals in a world's page unless the
  visitor turned the VR way on for that world on BitLogin's own page.

## 2026-12-02: the owner's answer

Asked with the orchestrator's recommendation and its reasons beside it, the
owner, 2026-12-02: "I agree to all. Yes".

**Things bought elsewhere, shown to a world in VR: closed.** It stays
behind its constant until BitLogin's own page can draw that question in
VR, where a world cannot press it.
