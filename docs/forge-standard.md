# The Forge's standard: how every world looks

The owner, 29 December 2026, about the light in the guard quarters: "Just get the best and most advanced version of our lighting engine working
everywhere." And: "Ok please make sure this isn't lost again. It should be forges standard."

Read this before you change how the Forge draws anything, and before you release it.

It holds for the Forge's worlds: ours, and those people build with it. The owner, the same evening: "Yes I expect this only in forge worlds".

## The rule

1. **The best we have is what every world gets.** No look belongs to one world, one address or one device, and none starts switched off. Style
   differs from world to world (hour, weather, colors, materials, trees). The way it is drawn doesn't.
2. **The guard quarters (`?tour=guard`) are the measure for light indoors.** Another room of ours, or one that somebody builds, is held against
   them in pictures. If it looks flatter, it isn't finished.
3. **A new look is finished when it is everywhere:** in every world of ours, in a world made new, and in a headset. Until then it stands in the
   table below with what is missing, and the next look waits.
4. **Only three exceptions:** the world has none of it (no water), a hard limit of the graphics chip, or its maker chose otherwise. Speed isn't
   one: it is worked on afterwards.
5. **Falling back is a fault.** Light that is worked out ahead of time belongs to walls and lamps as they stood. When they change and it isn't
   made again, the page quietly draws the simpler light. That is how a look gets lost, so a release stops on it.

## What speed may not take

The owner, the same night, about bullet holes, casings, metal, hands and shadows: "these are the very things that make it feel […] more like a
real place or real objects. And im hoping we can keep as much of the stuff that matters as we optimize and expand."

So the small things are not extras that go first when a picture takes too long. Whoever makes something faster:

1. **Looks for the same picture at a lower price first:** less work for what is far, hidden, behind the viewer or unchanged since the last
   picture, fewer draws, work done ahead of time.
2. **Shows before and after** from the same spot, at 30 cm, 1 m and 3 m and while moving, on the device it is meant for. If somebody can tell
   which is which, it isn't done.
3. **Takes from the far end, never from the near one.** What is in the hand, under the feet or within arm's reach keeps everything it has.
4. **Never drops something quietly.** What a device really can't carry is written into the table below, with its figure, and the owner decides.
5. **Keeps it when the world grows.** A look has to hold in a large, full world too, so it is measured there and not only in one room.

## What the standard has, and where it stands

State of 29 December 2026. Whoever finishes a row changes it in the same pull request.

| Look | Best place to see it | In the code | Where it is today |
| --- | --- | --- | --- |
| Finished light: every lamp at once, soft shadows, light coming back from the walls | Guard quarters | `place-*.ts`, `bake-place.ts`, [how it works](forge-place-light.md) | Guard quarters only. Being brought to all our worlds, then to any world by itself |
| Live light: lamps stop at walls and throw shadows, bounced light, sun shadows | any world | `room-light.ts`, `shade.ts`, `probe-*.ts` | Everywhere with the coming release. It stands in while finished light is being made, never instead of it |
| Light through windows, dust, leaves before a lamp, a failing lamp | Guard quarters | `room-atmosphere.ts` | Guard quarters only, by fixed places. To become a choice of any lamp or window |
| Bare brick, holes, cracks | Guard quarters | `close-room-stop.ts` | Guard quarters only. To become marks for any wall |
| Fine detail on surfaces from close by | Guard quarters | `surface-detail`, `things-choice.ts` | Computers, some rooms. Headsets and the other worlds are missing |

| Water: mirror, ripples, light on the bed | Bellwater (`?tour=bellwater`) | `mirror-plane.ts`, `ripples.ts` | Everywhere with the coming release. The mirror was seen in 19 of 21 worlds with water, not yet in Crowded and Lantern Tarn. Ripples were seen in 6, the others are to be touched and looked at again |
| Real sky with a sun and an hour | Bellwater | `atmosphere.ts`, `solar.ts`, `quest-ground.ts` | Half of our worlds. The others have it on a branch that isn't joined yet, except Crowded, whose map may not change. Published worlds get it when they are published again. A new world still starts under one flat color |
| Soft clouds, clouds that shade the land | none yet | `atmosphere.ts` | In no world. On a branch of its own that isn't joined yet |
| Plants as the library draws them | Fern Falls (`?tour=fern-falls`) | `planting.ts`, `plant-*.ts` | Fern Falls. 30 other worlds still have old kinds; these are being drawn again for all of them |
| Characters and models in the light of a room | The Wayfarer's Lantern (`?tour=lantern`) | `shade.ts`, `room-light.ts` | The Wayfarer's Lantern for characters, models only partly. Expected everywhere with the coming release, not looked at yet |
| Fine detail on the ground and on characters | none yet | `surface-detail` | In no world. Planned, not started |
| One's own hands with gloves and sleeves on what they hold | none yet | | Being made, for every world |

The rows from water on come from the check of every world, on a computer, 29 December 2026, before the live light was joined. No world has been
looked at in a headset with it yet.

## Before every release

- Every world of ours that has a room with lamps or windows has its finished light, made of the walls and lamps it has now.
- The check of every world, `trials/forge-every-level.mjs` (it comes in with the next Forge release), asks the running engine which looks run where, on a computer and in a headset, and
  writes a table. A "no" without one of the three exceptions stops the release. So does finished light that is missing in a room, or was made of
  other walls or lamps than stand there now, and a world that doesn't open. A new world of ours is in the check by itself.
- One picture of the guard quarters and one of another room, from the same distance, looked at side by side.

## Let through once: release 74

The owner allowed release 74 to go out once with these gaps, on 30 December 2026. They were asked for by name, before the release. The release
after it is held to the whole standard again, and a gap that isn't named here was not allowed.

1. Finished light in every room outside the guard quarters.
2. A real sky and sun shadows in the Orchard, Crowded, published worlds, new worlds and older ones without a sky.
3. The finest close-up detail on walls outside the guard room.
4. Fine detail on the ground.
5. Painted steel like the bunk's, and some other metal.
6. Beams of light through windows, dust and failing lamps outside the guard quarters.
7. Bare brick, holes and cracks outside the guard quarters.
8. Soft clouds, and clouds that shade the land.
9. The visitor's own hands with gloves and sleeves.
10. The shadows of lamps on the ground.
11. The Bunker as a second copy of the guard quarters.
12. Fine detail on people.
13. Three ground-floor rooms of Afterlight, darker than before. A page lights four lamps at a time, and which four they are is chosen by
    distance alone. The mend is in that choice, or in finished light for published worlds.
