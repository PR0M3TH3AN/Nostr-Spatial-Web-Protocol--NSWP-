# A microphone that is on stays on in the next world

- **Asked:** 2026-12-04, by the owner, answering the privacy list's row on the microphone
  (`docs/plans/narrowed-for-privacy.md`; the orchestrator had recommended keeping it muted on arrival): "if the user
  turned microphone on, it should carry between worlds. Try to think about the user experience. Not just close it
  down to the most narrow possible option."
- **Who:** the NSWP builder (the protocol's words on what travels, NSWP-02 and NSWP-03 `mic`, and the kit's side of
  an arrival); BitPortal (`src/shared/travel.ts`, the Airlock's box in `src/go/airlock.ts`).
- **State (2026-12-08):** live: the carry in kit 0.130.0 (NSWP 1175: a mic that was on stays on in a client's frame,
  on the client's word), the first press of Mic in a frame not lent it in kit 0.131.0 (NSWP 1188), and BitPortal's
  side, with one switch for strangers' worlds (BitPortal 360, 374, 382, 2026-12-04).
  Earlier state: decided by the owner 2026-12-04. The fault below is closed live in kit 0.127.0 (2026-12-04). The
  carry itself is designed (below) and being built by BitPortal and the NSWP builder; not live.
- **Decided 2026-12-08** (the orchestrator's recommendation of 2026-12-04, on the owner's word below): in a headset, inside a stranger's world, with the microphone switched off, turning it on is leave VR, Mic in the portal's menu, back into VR. Only in that one case; anywhere it is already on, or in our own worlds, it stays on with nothing pressed. The one-press alternative would lend the microphone on any press inside a stranger's world, so any click there could open it. The owner, 2026-12-08: "go with your recommendations on everything so long as they are the best options for the user and developer experience. Leave any that i still need to physically test or something."

## The fault found on the way, closed in kit 0.127.0

Reading the kit to design this, the orchestrator found that the kit already opened a microphone on arrival, on a
link's word alone: an arrival that said `joined` and `mic` joined the open room and called for the microphone with
nothing pressed (core `arrival.ts`; SDK `room-controls.ts`, fed `arrival.read().context` by `sites/shared/world.ts`
and `engine-people.ts`). An arrival is part of an address, and anyone can write one. Where the browser already held
that site's microphone permission there was no prompt, so a link could make someone heard in a room of strangers.
Seen on the live Grove at 0.126.0 by a sealed look (the ask was counted and refused): the page asked for the
microphone 6.5 s in. Nothing shows it used. Since 0.127.0 (NSWP 1124) an arrival's `mic` never opens a microphone:
the visitor joins as before, is told "Your microphone is off here: Mic, beside Leave, turns it on.", and Mic stands
on the bar beside Leave whenever they are in a room. The same look at 0.127.0: no ask. The playground gets it with
its next kit update.

## The design (the orchestrator's ruling, 2026-12-04, with BitPortal and the builder)

- **Nothing in an address vouches for the address.** A world opens a microphone on arrival, unpressed, only on the
  word of a named client above it, said over the port in the client's first word. Being framed is not enough: a
  framed world can send its own frame on to the next world with any fragment.
- **The word:** the client's first word gains `room?: { joined: true; mic: true }`, both literally true, nothing
  else in it, mirrored on the `MenuState.room` a world reports up. The kit believes it only from a named client.
- **The client's record (BitPortal's shell):** the last room state it drew for the frame. Kept when the frame leaves
  only where it showed the room joined and the microphone on and the Airlock's box ("Keep my microphone on between
  worlds", ticked by default, its untick remembered) is ticked; for one arrival, two minutes at most; dropped on a
  reload of the same place, on leaving the room, or on turning the microphone off before the door. No record, no
  word.
- **On arrival with the word:** the kit asks the browser at once, shows the microphone on the bar before the words,
  and says its one line; refused by the browser, it says so and the visitor stays joined, muted. The kit says it,
  in every world and in BitPortal's own room alike.
- **A world opened by itself in its own tab:** one press. There the only word is the address's, so the microphone
  is offered (Mic beside Leave, the line above), not opened. That is the cost, and the owner has been told.
- **Accepted:** a world a visitor is in under a client reports its own room state, so it could claim a microphone
  was on. The next world would then open it and say so on the screen.

## What there is today

- **The protocol and the kit:** a microphone travels to the next world only where the visitor told their own client
  it may, and never without having joined (NSWP-02 254-258; NSWP-03 `mic`). A visitor arrives muted.
- **BitPortal:** `travel.ts` 27 has the microphone's travelling off by default; the Airlock has a box for it
  (`airlock.ts` 846), unticked. "Stay in the room there" is ticked by default (843), so a visitor's place in the room
  travels and their voice doesn't.

## What he wants

A visitor who turned their microphone on, and travels with a room to the next world, is heard there without doing
anything more. A microphone that was off stays off. The visitor turned it on once; that is their choice, and it goes
with them as their place in the room does.

- The default is that the microphone's state travels as it is. The Airlock's box, if it stays, is ticked, and is
  there for the visitor who wants to arrive muted.
- The visitor is told, where they arrive, that their microphone is on: on the bar or in what is said on arrival, so
  nobody is heard without knowing it.
- It still needs the room: no microphone without having joined, as now.
- The browser's own permission is per site, and a world on another site will ask for the microphone the first time.
  That one prompt is the browser's and can't be taken away; say so in the design, and make the arrival ask for it at
  once where the microphone was on, not on a later press.

## It must not

Turn a microphone on that the visitor had off. Leave a visitor heard in a new world with nothing on the screen
saying so.

## The wider point, in his words

"Try to think about the user experience. Not just close it down to the most narrow possible option." This is about
every recommendation put to him, not only this one: a recommendation starts from what the visitor would want to
happen, and narrows only for a reason said plainly.
