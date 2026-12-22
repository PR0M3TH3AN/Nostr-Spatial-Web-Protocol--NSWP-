# A door answers only from close by, and a press that fires never opens one

- **Asked:** 2026-12-03, by the owner: "cyberspace seems to activate doors
  that the dart gun clicks on at any distance. Lets fix that so dart gun
  and door clicks are not confused and doors cant be clicked on unless
  closer. These things need to be really consistent across all worlds."
- **Who:** the NSWP builder (the kit: one place that decides what a press
  is); BitPortal (Cyberspace and the room use it, and drop their own).
- **State:** **live since kit 0.123.0** (2026-12-04): the kit's one press rule (`pressOf`, NSWP 1061) in every kit world,
  the engine script and Godot, and BitPortal's hall doors answering only within reach (BitPortal 342). Looked at live by
  the orchestrator, a fresh signed-out guest in Cyberspace: from the arrival point a hall door is not lit, a quick click
  doesn't open it, a press held 600 ms doesn't open it. **Since kit 0.125.0** BitPortal's room and Cyberspace ask the
  kit's `pressOf`, `floorFar` and `doorLit` for every click, tap, trigger and use (BitPortal 352; hall doors 44 of 44,
  Cyberspace 33 of 33 in the orchestrator's run), and the template's own order is the kit's since template 199: no
  page of ours keeps an order of its own.

- **One exception, found 2026-12-21: the glowing Cyberspace door in BitPortal's room.** The room registers it as one of
  its own buttons, so the rule never saw it, and a press opens it from any distance. With a mouse that sent visitors
  through by accident, on the click that only takes the mouse: BitPortal 646 gives the mouse the 3 metres. On a phone and
  in a headset one press from anywhere still takes them in, as it is live: such a press is meant, and it is the way to
  Cyberspace from the first screen. That is the orchestrator's choice, told to the owner that evening. A press that fires
  a thing in the hand must never open it, there either.

## What was found (read on 2026-12-03, kit a2247ac2, BitPortal f3f9d8a)

- **The kit's own world page is right.** `sites/shared/world.ts` decides a
  press in one order: a panel, a thing the world gave a meaning, the held
  item's first press, a person, then a door, and a door only within
  `DOOR_REACH` (3.05 m over the floor). A door further off is walked
  towards, never opened. The headset trigger applies the same reach.
- **Cyberspace does not use it.** BitPortal's walk page has its own
  raycast (`under()`) and its own press handler. Its reach check applies
  only to the room's own doors. A hall door in Cyberspace is added as a
  plain thing to press, with no reach, so it opens from any distance.
- **So the fault isn't the dart gun's.** A hall door opens from any
  distance with nothing in hand too. With the dart gun in hand a quick
  click fires and the door stays shut, but a press held past 320 ms, a tap
  on a touch screen, the other hand's trigger in a headset, and "use" in
  the intense way of moving all open the far door. Hall doors also light
  up from any distance.
- **Godot and the engine script** enforce reach as the kit's page does, as
  far as was read. Other engines were not checked.
- **Nothing tries it.** No kit test or trial presses a door from beyond
  reach, or tries an item's press against a door; BitPortal has none
  either.
- **Seen in passing:** `world.ts` line 1182 reads `gates[any]` where `any`
  is an index into every gate, hall gates included. Pressing a hall door
  out of reach may throw. The builder checks it.

## Wanted

- **One rule, in the kit, used by every page that draws doors:**
  - a door is pressed only from within reach, with or without an item in
    hand, by mouse, touch, a headset's trigger and "use";
  - a press that fires an item is never also a door's press;
  - a door out of reach doesn't light as if it could be pressed.
- **The decision is one kit call,** not a page's own. `world.ts`, the
  engine script, BitPortal's room and Cyberspace all ask it. BitPortal
  keeps no raycast order of its own for doors, items and people.
- **Said in the docs** in one place: what a press does with an item in
  hand, and how a door is opened then.
- **Tried:** a kit test for the order, and a trial that presses a door
  from beyond reach, with and without the dart blaster, flat, touch and in
  the made-up headset; BitPortal's Cyberspace trial does the same.

## It must not

Change how far a door's reach is, or make firing harder: "fire" still
works at any distance.
