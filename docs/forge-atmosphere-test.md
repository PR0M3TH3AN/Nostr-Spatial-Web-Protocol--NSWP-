# The guard room in the evening: a test

28 December 2026. Branch `claude/forge-atmosphere-demo-4kf7bd`, on top of `claude/project-thread-cfyxal` at `593916123`. Nothing here is
merged or released. The question: which of these effects can a room on a Quest afford?

## What there is

In the tour's guard room only (`?tour=guard`), under **Menu → BitPortal → Travel → Evening atmosphere**. Off when one arrives. Everything is in modules of its own;
no wall shader was changed.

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

## Not done

- **Shadows.** What a tube, spotlight or window throws on a surface goes through things: under the desk it is as bright as on it. The near shadow map of the
  other branch can give one of them a shadow. The desk keeps the shadow of the Forge's own spotlight, which stands in the tube's middle while the tube is on.
- **Flicker in the light thrown back from walls.** It stays steady. The new bake can carry it for each lamp.
- **The window's light isn't the sun's.** Its direction and colour are set by hand.
- **The budget rule** of [forge-lights](backlog/forge-lights.md): the cheaper versions exist, but nothing switches to them by itself yet.
- A builder can't place any of it yet.

## On the laptop

    sh trials/forge-atmosphere.sh

Builds, times each effect against the same dim room without any (`forge-atmosphere.mjs`), writes `.shots/atmosphere/summary.txt` and three pictures, then
opens the room in Chrome to walk round in. `WALK=only` opens the room alone.

## On the Quest

    node scripts/serve-local.mjs --lan --https --site sites/forge/dist

Open the address it prints with `?tour=guard` after it. In VR: Travel, Evening atmosphere, then **Time each effect**. From a local address it says frames a
second and the longest wait. Graphics time comes only from BitBrowser and only on our own sites' addresses.
