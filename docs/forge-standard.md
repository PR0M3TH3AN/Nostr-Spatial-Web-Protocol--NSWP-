# The Forge's standard: how every world looks

The owner, 29 December 2026, about the light in the guard quarters: "Just get the best and most advanced version of our lighting engine working
everywhere." And: "Ok please make sure this isn't lost again. It should be forges standard."

Read this before you change how the Forge draws anything, and before you release it.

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

## What the standard has, and where it stands

State of 29 December 2026. Whoever finishes a row changes it in the same pull request.

| Look | Best place to see it | In the code | Where it is today |
| --- | --- | --- | --- |
| Finished light: every lamp at once, soft shadows, light coming back from the walls | Guard quarters | `place-*.ts`, `bake-place.ts`, [how it works](forge-place-light.md) | Guard quarters only. Being brought to all our worlds, then to any world by itself |
| Live light: lamps stop at walls and throw shadows, bounced light, sun shadows | any world | `room-light.ts`, `shade.ts`, `probe-*.ts` | Everywhere with the coming release. It stands in while finished light is being made, never instead of it |
| Light through windows, dust, leaves before a lamp, a failing lamp | Guard quarters | `room-atmosphere.ts` | Guard quarters only, by fixed places. To become a choice of any lamp or window |
| Bare brick, holes, cracks | Guard quarters | `close-room-stop.ts` | Guard quarters only. To become marks for any wall |
| Fine detail on surfaces from close by | Guard quarters | `surface-detail`, `things-choice.ts` | Computers, some rooms. Headsets and the other worlds are missing |

Water, sky, plants and characters get their rows from the check of every world that runs before a release.

## Before every release

- Every world of ours that has a room with lamps or windows has its finished light, made of the walls and lamps it has now.
- The check of every world prints which looks run where. A "no" without one of the three exceptions stops the release.
- One picture of the guard quarters and one of another room, from the same distance, looked at side by side.
