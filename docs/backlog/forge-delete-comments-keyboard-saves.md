# The Forge: delete what is chosen, comments to agents, notes by voice, the keyboard, and saves in order

- **Asked:** 2026-12-23, by the owner, from the Agents panel:
  - "we need to have a way to delete items selected like walls."
  - "also we need to intigrate bitagents sessions as a destination for the forge spacial comments.. and adding a voice to text or
    text or audio note needs to be much esier. also the keyboard in th forge and bitportal menues needs lots of work."
  - "and saving larg worlds needs to be much more reliable and better organized. each word needs its own subfoled in worlds and maybe
    even version or checkpoint sub sub folders."
- **Who:** the Forge session for 1, 2, 3 and 5. BitAgents for the receiving end of 2. The NSWP builder for 4 (the keyboard is the
  kit's, so BitPortal and every world get it). BitLogin for the folders in 5, if its Files is where they are kept.
- **State (2026-12-23):** 1 is live, one wall out of a room too (Forge f8704bec). For 5, a world can take up to 16 pieces of an account
  where it was four (the same Forge). Older versions make room since 2026-12-24 (Forge 0e7d1bb2), see there. The rest isn't started.
- **Related:** [agents-spatial-comments](agents-spatial-comments.md), [forge-agents-build-too](forge-agents-build-too.md),
  [vr-chat-paste-and-links](vr-chat-paste-and-links.md), [forge-find-missing-worlds](forge-find-missing-worlds.md),
  [forge-what-my-level-is-made-of](forge-what-my-level-is-made-of.md).

## 1. Delete what is chosen

Today (read in the code): an opening in a wall, a sign, a volume, a river rock and a region each have a button to remove them. For a
chosen room or wall no such button was found.

- One **Delete** for whatever is chosen, always in the same place, on a flat screen and in VR. On a keyboard also the Delete key, and
  never while somebody types.
- One Undo brings all of it back.
- To settle: a room is one piece with four walls. Deleting one wall leaves the room open on that side. What hangs on the wall (doors,
  windows, signs) goes with it, is counted before, and comes back with Undo.
- **What was there already (found 2026-12-23):** a chosen piece could be deleted all along, by a row called "Remove selected brush",
  low in the list, without a key. Volumes, signs, effects, lights and rocks each had a row of their own under other names. So the first
  step is one Delete beside Undo, with the thing's plain name, that uses these.
- **The second step** is one wall out of a room. A room is saved as one piece, so this needs a new field in the world format, and a
  Forge that reads it has to be live for a round before any world holds it.

## 2. Comments go to an agent's session

- **Built 2026-12-23, not live yet:** **Send to an agent** on every comment lays it ready in BitAgents, by the form in
  `protocol/19-spatial-comments.md`. The conversation is chosen there, and the words go by a press there. Comments stay with the world.
  Not built: the answer at the same spot, a picture and a sound note with the comment, and the Forge's list of what went where.
- **Send to** in a comment offers the person's BitAgents sessions beside today's ways, and remembers the last one chosen.
- The comment carries its line, the place, the picture and the version of the world, as [planned](agents-spatial-comments.md). The
  answer appears at the same spot.
- **Settled with BitAgents, 2026-12-23** (their half: `docs/plans/bitagents-in-other-apps.md`):
  - A new common form, `spatial-comment` 1, for every world: also a sound note, a picture, and an address other apps can open. The
    Forge writes it and still reads `forge-review` 1.
  - Which thread and message a comment went to is kept in a private list of the Forge's, by comment id, never in the comment, because
    a comment can be exported and sent to a reviewer.
  - Comments stay with the world, not with one version. Today the notebook is kept by world and version, so a comment is out of sight
    after the next save. One from an older version says so.
  - An agent's job names the comment it works on, and the Forge notes the version before and after. This needs the Forge's tools for
    agents. Until then an answer shows only the version it was asked on.
  - Sending again is safe only once BitAgents' helper remembers comment ids. Until then the Forge says "not confirmed" and the person
    decides.
  - It waits for a small permission in BitLogin ("Your agents") and in the kit's signer.
- **Begun, 2026-12-23, late evening,** on the owner's word: "ok use a new swarm and get it done. i want to send spacial comments from
  forge or any bitportal world directly to an agents chat like this one." So it is for every world of the kit, not only the Forge.
  - **Send to an agent** lays the comment ready in BitAgents (words, spot, lines, world and version). The person sees all of it there
    and presses **Send here**. A world can never send by itself. The answer comes in that chat.
  - It needs no new permission: a world inside BitPortal hands it to the page above; one at its own address leaves it in the person's
    own sealed inbox.
  - Later: a picture with it, a sound note, and the answer at the spot.

## 3. A note in one press

Today a voice note depends on the browser's own speech recognition. Where it has none, the Forge tells the person to leave VR and use
the system's microphone. There is no sound recording as a note.

- **Built 2026-12-23, not live yet:** in a headset, A or X held while pointing, on the browser's own speech recognition. The kit's Speak
  key takes its place behind one function (`sites/forge/src/comment-speak.ts`). A sound recording isn't built.
- Point, press, speak, let go: done. Typing is the second choice, never the first step.
- Three kinds from the same button: speech as text, a sound recording, typed text. With no speech recognition the recording is
  kept, so nothing said is lost.
- The microphone is asked for once and carries on, as elsewhere.

## 4. The keyboard

"Needs lots of work", in the Forge's and BitPortal's menus. The owner is asked what goes wrong first (missed keys, size, place,
speed). Until then: list every place in both where one types in VR, and what each one shows.

## 5. Large worlds save reliably, in order

- **Reliable first:** find where a large save fails (which part, which server, how big) from real saves before changing anything. A
  save goes on where it stopped, says plainly what is safe and what is not, and never replaces the good one before the new one is whole.
- **A folder for each world** under Worlds, with the world's name. In it a folder for each version or checkpoint, with its date.
  Unchanged pieces are kept once and shown in each version, so ten versions don't cost ten times the room.
- **A checkpoint** is a version with a name, made by one press, and never cleared away by itself.
- Worlds saved before open unchanged. Moving old saves into folders is offered, not done unasked.
- **What the code says (read 2026-12-23, Forge bc9d3595; `sites/forge/src/cloud.ts`):**
  - **A fixed size limit.** An account save is cut into parts of 30,500 characters, four at most: about 91 KB of packed world. Anything
    larger is refused every time, with "Large world. Use Save to Files for this revision."
  - **All or nothing.** The parts go one after another, and each must be signed, taken by a relay and read back within about 1.3
    seconds and three tries. If one is late, the whole save fails, and the next try sends every part again from the start.
  - **We can't see it.** The Forge has never reported how a save ended, so BitPulse holds no failed save. How often it happens, and how
    large the owner's own worlds are, isn't known.
- **So, in this order:** say plainly in the save panel how large the world is and where it goes; a retry that keeps the parts already
  confirmed; a way for worlds above the limit that needs no second step from the person; and a count of how saves end, by size class and
  step, without names or addresses.
- **Decided by the orchestrator for the owner, 2026-12-23** (told the owner; nothing is built, so it can still change):
  - **A permission of its own in BitLogin,** given once by the person: "Save your worlds in your files, in a folder of their own". A
    site sees only the files it made itself, publishes nothing and pays nothing. It comes after BitLogin's Drive work and before
    Files inside VR.
  - **One folder for each world.** Versions are files in it, and one folder "Checkpoints" holds the named ones. A folder for every
    version would use up the folders an account can have.
  - **20 unnamed versions stay:** the newest 10, and the last one of each of the 10 latest earlier days that have any. One is
    removed only once the new save is stored and read back. A named version, and the one that is open, never go by themselves. The
    list says: "Older versions make room for new ones. Name one to keep it."
  - They don't go through the bin, or it would fill up with them. That is the bin's one exception.
  - Saves go to BitRelay unless the person chose another server, and nobody has to choose one first. When storage runs full, this
    world's oldest unnamed versions go first, down to the newest five. If that isn't enough, the world stays on the device and the page
    says how much is used and by what.
- **Asked again, 2026-12-23, late evening,** from the headset, when the owner's own island was refused: "this is a problem we need to
  permanently fix". In three steps:
  1. **The refusal goes** (NSWP 2354, live the same evening at 23:17, Forge f8704bec): 16 parts instead of four; the largest world tried takes seven. The world is
     safe on the device at once and goes to the account while one builds on, part by part.
  2. **Older versions make room in the account.** Every version stays for good today, about 300 KB for a world of seven parts, and BitRelay
     gives 2 MB for posts and settings, 10 MB once claimed. The plan: a new save is written over a version the rule lets go, so nothing is
     needed from BitLogin or BitRelay. For each world the 5 newest stay, the last one of each of 5 earlier days, and every one marked
     "Keep this version". The first time, in an account that already has saves, the Forge shows how many would go and from which
     worlds, and **deletes nothing until the person presses.** That press is the yes; new saves follow the rule by themselves after it.
     Also: say so when BitRelay was full and only public relays took a save, and tell "full for today" from "full".
     **Live since 2026-12-24, 05:37 UTC** (NSWP 2369, Forge 0e7d1bb2; `sites/forge/src/older.ts` has the rule). Not tried on a Quest:
     - The press is asked once in every account, a new one too, because a version let go doesn't come back.
     - The versions let go stand in a save of their own (`forge-older-v1`), and the named ones in another (`forge-kept-v1`), so that letting
       go never writes over a name: a name always wins. An older Forge writes the main list anew without fields it doesn't know, so they
       couldn't stand there.
     - A new save goes over an old one only when BitRelay itself and most other relays show the list without that version, at least five
       minutes after it was let go. Before the first piece is written, the place leaves the list, so no other device is given it. While
       it writes, the device looks again every minute and a half. If BitRelay doesn't answer, or this device didn't let it go, nothing is
       written over.
     - Two pages of one browser save one after the other (a lock per account).
     - Older versions go only after the new save has arrived. A version open on this device stays. One that is open on another device can
       go: what is on that screen stays there, and its next save works, but it can't be opened from the account again.
     - A world saved by a clock more than an hour ahead lets nothing go until that time has passed.
     - Found on the way: a full account was never recognised, because the answer begins with "rejected:". It said "No relay confirmed the
       save" and tried on. Mended with it.
     - How much fits: a version of a world with seven pieces takes about 290 KB (270 to 310) on BitRelay. An account with 2 MB there holds
       about six such versions of all worlds together. (The 10 MB of a claimed account would hold about 33, but only once worlds sign in
       to BitRelay; until then a claimed account has the same 2 MB for them, see below.) The rule keeps up to ten a world (2.9 MB at this size), so
       a large world saved on several days still fills an account of 2 MB. The Forge then says that only public relays have the save.
     - **While BitRelay is full, the earlier days give way too** (live since 2026-12-24, Forge 222123c6): the oldest that is large enough for the
       next save, one at a time, down to each world's 5 newest. Never a named one or an open one, and only after a yes to words that say
       so: an account that said yes to the words before is asked once more. It counts only when BitRelay says that *this account* is full,
       not when the relay is, nor at the day's limit. Once BitRelay has said it, every save makes room for the next for 6 hours. A later save
       asks again first (live since 2026-12-24, Forge 37bdea70; before, it was 30 days without asking): it is sent as a new one. Refused, it goes
       into the place that waits, in the same save, which costs one signature more, and up to 23 where a part of it had fitted. Taken, no more
       earlier days go. So no more than the saves of six hours can let one go although there is room. Versions of more than 12 pieces
       don't ask: for them nothing goes until BitRelay says "full" again, so every second such save misses it. Deleting a world in the
       Forge frees nothing on BitRelay yet (see below); room comes from deleting at BitRelay, or from the 10 MB.
     - An account full to the last bytes has no room even for the list of older versions. Then one piece of a version already let go is
       written over with nearly nothing first. With less than about 2.5 KB left, some saves still miss BitRelay (at most 14 of 23 in 54
       made-up accounts; none piled up). Letting a second version go in that case was tried and brought nothing.
     - **Claiming 10 MB doesn't help the Forge yet.** BitRelay gives them only to an app that signs in to the relay as the author; every other
       save counts against the 2 MB. The kit's saves don't sign in, and BitLogin has no such signature for a world's saves. Both are to be
       built (see [bitrelay-default-relay](bitrelay-default-relay.md), "Signing in to a relay that asks"). Then the Forge can say "Claim
       10 MB on BitLogin's account page, it's free" and open the page (`bitlogin.network/connect/`).
     - **To do together with the kit that sends saves through BitLogin** (`publishWithRoom`, PR 2372), not after it: BitLogin only passes on what it
       signed in the last ten minutes. A piece kept signed over a longer pause is refused with "auth-required … allowance", and the next,
       fresh one is taken. Today that pair means "the account is full", so an earlier day would go although there is room. Sign such a
       piece anew and send it once more; only a refusal of a fresh one counts. A test for it: a save that pauses for an hour, 10 MB free,
       nothing goes. BitLogin also stops at 800 of the day's 1,000 records, maybe in the middle of a save: that is "today", never "full".
     - **What BitRelay says late counts too** (live since 2026-12-24, Forge 37bdea70): once another relay has a piece, BitRelay is waited for only half
       a second more. Its "full" after that went unread, and the save could say it was in the account. A save now waits up to 4 seconds
       at its end for what BitRelay still has to say.
     - What it doesn't do: versions of a deleted world make no room yet (the next piece, below), and a link to one exact older version stops working once that goes.
     - **Next on saves: a deleted world makes room** (asked by the orchestrator, 2026-12-24; the 30 days and their words are merged, "Delete for good" is built and goes only by the owner's own yes; room by itself comes last, and until then nothing goes by itself). Deleting is the first thing one tries
       when an account is full, and today it frees nothing: the world leaves the list, but its versions stay on BitRelay, and "Deleted
       worlds" can bring it back **without any time limit**. So a limit comes first. Proposed:
       - A deleted world can be brought back for 30 days. The question before deleting says so, and "Deleted worlds" shows the days left.
         Worlds deleted before this change were promised no end: their 30 days begin when an account first sees the new words.
       - After that its versions make room like older ones: at most one save at a time is written over them, by the same rule (BitRelay itself
         shows the list without them, the yes to making room was given). They go before any earlier day of a world that is still there.
       - Whoever is full now needn't wait: a deleted world gets "Delete for good", with how much it frees, and its own question that it can't
         be undone. It empties the pieces, about 290 KB for a version of seven pieces, at most six pieces a minute.
       - A named version never goes with its world by itself. It needs its own yes, by name. Until then it stays, and so does the way back to it.
       - A world saved again after it was deleted is a living one, on every device. That is looked up on BitRelay, in the world's own save, right
         before the first piece goes. An older Forge drops the deleted marks when it saves, so a missing mark alone decides nothing.
       - Tests: day 29 and day 31; brought back on another device in between; saved again after deleting; a named version; a clock that is wrong;
         an account full to the last bytes; a removal that breaks off in the middle.
  3. **The folder of its own,** as above, is the lasting home. There the 20 versions hold.
- **Until then:** the page waits by itself where a second save within a minute is refused today, and says early, while somebody is
  building, that a world is getting too large for the account.

## Order

1 is small and comes first of these. 5 starts with finding the fault, because losing work is the worst of them. 3 and 2 go together:
one comment window, made anew once. 4 runs beside them in the kit.
