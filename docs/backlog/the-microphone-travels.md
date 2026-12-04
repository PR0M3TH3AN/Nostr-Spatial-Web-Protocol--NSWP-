# A microphone that is on stays on in the next world

- **Asked:** 2026-12-04, by the owner, answering the privacy list's row on the microphone
  (`docs/plans/narrowed-for-privacy.md`; the orchestrator had recommended keeping it muted on arrival): "if the user
  turned microphone on, it should carry between worlds. Try to think about the user experience. Not just close it
  down to the most narrow possible option."
- **Who:** the NSWP builder (the protocol's words on what travels, NSWP-02 and NSWP-03 `mic`, and the kit's side of
  an arrival); BitPortal (`src/shared/travel.ts`, the Airlock's box in `src/go/airlock.ts`).
- **State:** decided by the owner 2026-12-04. Not built.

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
