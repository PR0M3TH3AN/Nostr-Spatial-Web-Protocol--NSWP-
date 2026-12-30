# The guard room in the evening: a test

> 28 December 2026: on this branch the evening stands on [light finished ahead of time](forge-place-light.md), so there is no bake and no wait. The effects are the same. The room fetches one of its two lights as it opens, and the other when somebody first changes the switch.

28 December 2026. Branch `claude/forge-atmosphere-demo-4kf7bd`, joined with `claude/project-thread-cfyxal` at `5b1251ca0`. Nothing here is
merged or released. The question: which of these effects can a room on a Quest afford?

## What there is

In the tour's guard room only (`?tour=guard`), under **Menu → BitPortal → Travel → Evening atmosphere**. On when one arrives, in the cheaper kind in a headset's
browser. `?tour=guard&extras=off` opens the room without. Everything is in modules of its own;
no wall shader was changed. Switching it on also switches on the [new lamp shadows](forge-room-shadow-test.md): half a minute to a minute of baking in the
background the first time, with the simpler light until then.

| Effect | What it does | Cheaper version |
| --- | --- | --- |
| **Flicker** (`flicker.ts`) | Steady, failing, candle, slow pulse, or letters a builder types: a dark, m as built, z twice as bright, ten a second. From the clock, so everybody sees the same. | |
| **Tube light** (`beam.ts`, kind `tube`) | Shines from its whole length, as a wedge that opens to its sides. For any tube, strip or slot: give its middle and half its length. | One look into the air for each pixel, no grille |
| **Spotlight** (kind `cone`) | A round cone with a soft edge and a picture in front: leaves, window bars, blinds, a lamp's grille. | The same, no picture in the air |
| **Window light** (kind `shaft`) | Falls through an opening of any size in one direction. | The same |
| **Dust** | Specks that show only inside a light. 900 a light. | 300 |

- **Light shafts** has a slider: how much of the light one sees in the air, 25% to begin with. What a light throws on walls and floor stays as it is.
- **Flicker for you** is Gentle, Full or Off. Gentle is what a visitor starts with. With the kit's **Motion** off a lamp is steady and dust stands still.
  No pattern flashes more than three times a second, whatever is typed (`flicker.test.ts` tries sixty made-up ones).

## How it is drawn

- **In the air:** one see-through volume for each light. The shader works out where the eye's ray enters and leaves it, and ends it at the room's walls.
  Nothing is read back from the picture. It costs what it covers, so a beam that fills the view is the expensive one.
- **Where it lands** (`light-pool.ts`): the surfaces in its reach are drawn once more with a small shader that multiplies what is there. The walls' own
  shader is at the limit of 16 textures and would pay for every light on every wall. This way a light pays only for the pixels it lights.
- Beams are laid over the picture so that a bright wall gets less of them: nothing burns out to white.
- All of it is on a layer of its own (`LIGHT_LAYER`), so a shadow map that draws the whole scene in one material doesn't see it.

## With the new shadows

- **The tube over the desk** is the room's own lamp there, which the bake takes as a 1.1 m long bulb: soft shadows along it, and the desk, radio and
  drawers stop it. Its extra patch (`light-pool.ts`) and the Forge's spotlight there are off. Only its shine in the air and its dust are drawn on top.
- **The failing bulb** is the one lamp that may change with every frame. Its flicker reaches its share of the baked light, its sharp shadow and the light it
  throws back (`RoomAtmosphere` puts its level in front of `RoomMask.blink`). `rooms.flicker` stays free. A small hook in `room-light.ts` for a level
  instead of letters would be cleaner.
- **Highlights** bend once, in the walls' own shader. The leaf spotlight's and the window's patches go on top of that and can't be bent there, so they are kept
  low: 0.1% of the picture has a channel at its limit in the bunk, desk and room views.
- **Memory:** pictures, dust and patches add about 0.3 MB (counted from their sizes) to the 64 MB that the baked light and shadows take. No wall has another texture: a beam and a patch read one each.
- With live shadows it all works as before the join, with the simpler tube.

## Not done

- **Shadows of the leaf spotlight and the window.** What they throw goes through things.
- **The lamp that doesn't fail can't flicker in its bounced light.** The bake keeps that for one lamp a room.
- **The window's light isn't the sun's.** Its direction and colour are set by hand.
- **The budget rule** of [forge-lights](backlog/forge-lights.md): the cheaper versions exist, but nothing switches to them by itself yet.
- A builder can't place any of it yet.

## On the laptop

    sh trials/forge-atmosphere.sh

Builds, times each effect against the same dim room without any (`forge-atmosphere.mjs`), writes `.shots/atmosphere/summary.txt` and four pictures, then
opens the room in Chrome to walk round in. `WALK=only` opens the room alone. All of it is with the new lamp shadows.

## On the Quest

    node scripts/serve-local.mjs --lan --https --site sites/forge/dist

Open the address it prints with `?tour=guard` after it. In VR: Travel, Evening atmosphere, then **Time each effect**. From a local address it says frames a
second and the longest wait. Graphics time comes only from BitBrowser and only on our own sites' addresses.
