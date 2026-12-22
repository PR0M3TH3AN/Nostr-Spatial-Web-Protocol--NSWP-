# The Cyberspace door: hyperspace inside, warm neon art deco round it

- **Asked:** 2026-12-08, by the owner, with a picture
  ([`../plans/pictures/cyberspace-door-owner.webp`](../plans/pictures/cyberspace-door-owner.webp)): "Id like for the
  door to Cyberspace to look unique and different that the other doors. This one should look like going into
  hyperspace inside it and it should adjust based on the angle its being seen from. And i want it a bit taller by
  default than the other doors. And this door should look consistent from the home or any other world that links to
  it. Like a cyber art-deco hyperspace door." Then: "with the warm neon".
- **Who:** the NSWP builder (the kit's door to the main place, in every engine); BitPortal takes it in the Room.
- **Design:** [`docs/plans/the-cyberspace-door.md`](../plans/the-cyberspace-door.md), settled by the orchestrator the
  same day: the door to a client's main place, 1.25 times as tall, a tunnel drawn as depth along the eye's line,
  warm neon edges, outside `DOOR_LOOK`.
- **State:** merged (2026-12-11, NSWP 1581, after the owner's "It looks right"); goes out with the next kit release, then
  BitPortal takes it in the Room and the template gets its line. Earlier: State (2026-12-08):** written down. With the builder after the kit release, beside `DOOR_LOOK`.
- **State (2026-12-11):** building, by the builder. The kit draws it for any door to the main place
  (`createPortalGate`, packages/sdk/src/main-door.ts), the engine script says which door it is (`NSWP.mainDoor`,
  version 31), and Godot's `NswpGate` draws the same door, its hyperspace a live shader rather than a still picture.
  `DOOR_LOOK` is not in the kit yet, so nothing has to keep this door out of it. Trials: `trials/main-door.mjs` (desk,
  phone, made-up headset, frame budget) and `trials/godot-main-door.mjs`.
- **State (2026-12-15): in the kit, but placed nowhere.** The owner asked "What is the status of the new CyberSpace door?
  and when will we see it in game? Like in the home area or other places that want to link to Cyberspace?" The kit has
  drawn it since 1581 for any door whose address is the main place, but no one sees it:
  - BitPortal's Room has no door to Cyberspace in the scene, only the menu's "Go to Cyberspace" row; it never took the
    door in (this item's "BitPortal takes it in the Room" was dropped after the release).
  - None of our worlds places a door to Cyberspace, and the kit's door hall adds none by itself.
  - **The orchestrator's decision, on the owner's standing word to decide UX choices:**
    1. **The kit (builder, next):** a world that knows a main place (`arrival.mainPlace()`) gets the Cyberspace door in
       its door hall (`door-hall.ts`) by itself, first and tallest, unless the world says `mainDoor: false`. Godot's hall
       the same. Our worlds and the template show it with no change of their own.
    2. **BitPortal (after way 3):** the Room gets the door in the scene, where the visitor faces on arriving, using the
       kit's `createPortalGate` to the main place, so it is the same door as in every world.
    3. Then a kit release, and the worlds take it up.
  - **Built (2026-12-15), the builder, with one change to item 1:** only the Cathedral and the Library stand a door hall
    (`createDoorHall`), each fed other worlds' doors; our other worlds place their doors by hand, the template from its
    `world.json`, Godot from its scene. So the door isn't put in a hall: the kit stands it near where the visitor arrives,
    in sight, on the first of the spots within 45° of the way they face whose floor, room in front and way back are clear,
    which keeps clear of the world's own doors and hides none of them from the arrival (`mainDoorSpot`, `packages/sdk/src/main-door-spot.ts`). Our worlds' page
    and Godot's `NswpVisitor` (`Nswp.place_main_door`, through `NSWP.mainDoorPlaces`, engine script version 32) do it
    by themselves; `mainDoor: false` (Godot: `main_door`) for none. The template takes it in its page after the kit
    release. Since 2026-12-16 (the orchestrator, after the Gallery's picture showed it behind an exhibit's plinth):
    nothing a visitor can't stand in, and no sign, stands between the arrival and its opening (lines to its middle, the
    opening's sides and halfway, every quarter metre: "in the way"), our worlds' plinths, lamps, tables and plant are solids, and the trial's rays
    from the eyes to nine points across its opening meet nothing first. Where no spot is clear (a builder's full front
    room), it still stands, on the least blocked spot, with one console warning saying where and why: a world with no
    main door is worse than one beside a sign (the orchestrator, 2026-12-16). Trials: `trials/main-door-placed.mjs` (every world of ours, a press in the Grove, none without a main place,
    draw calls) and `trials/godot-main-door.mjs`. Since 2026-12-21 (the orchestrator, after a builder's walk found it in
    front of the Observatory's orrery): it keeps off the line from the arrival to the middle, with wider spots (to 60°)
    tried before that line and the line itself only where no side is clear; a sign over its own floor moves it; and a
    world may say exactly where (`mainDoor: { at: [x, z], facing }`), and name its centrepiece in one setting
    (`centrepiece: { at: [x, z], half }`), which the door never covers (the orchestrator, 2026-12-21). The template takes the setting after the release.
- **The owner on the look (2026-12-11):** shown the trial's pictures (desk straight on, at an angle and close; the
  made-up headset and a phone straight on), and asked through the orchestrator whether the inside should be darker,
  as in his picture: "It looks right". The look stays as it is.
