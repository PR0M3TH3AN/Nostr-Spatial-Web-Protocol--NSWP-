# A door's glow from its own picture: the design

**Status:** built in the kit, 2026-12-05, for a hall's doors and our worlds' own (the owner asked again that day): core
`doorGlowOf`, SDK `pictureAverage` and `PortalGate.setGlow`, from each door's soft picture rather than a 32 × 16 copy
of its full one (the soft one is already small and already there; every hall door has it since soft by default). The
stronger glow (picture 3, 1.8 ×) is the kit's default since 2026-12-07, the owner's choice ("Make it stronger"):
`DOOR_GLOW_STRENGTH`, for every door's light. Other engines since 2026-12-07 (engine version 27): the script's
`NSWP.doorGlow` and its `glow` event, and Godot's `NswpGate` taking it (`docs/backlog/game-worlds-kit-gaps.md`, item 8).
In the template: world.json's `doorGlow` (`"picture"` or `"accent"`) and its hall doors' `setGlow` were already
there; the stronger glow came with the kit it vendors in its PR 235 (2026-12-07).
**Written by:** the NSWP builder, 2026-12-03.
**Pictures:** made with the kit's own doors, its environment and real 360° pictures from `sites/previews/`, on a scratch
page. They are sent to the owner by the orchestrator, not committed (see "The pictures", below).

## In one paragraph

When a door's picture is decoded, the kit also takes a 32 × 16 copy of it and averages the middle band (the far room,
not its sky or its floor) in linear light. That average is lifted to a light colour, and the door's glow (the light
round its arch, and the pool on the floor in front of it) is drawn in it. The far room's light then seems to fall round
the door. The frame, the veil, the sign and the offer tiles keep the world's own accent, so a world still looks like
itself, and a door without a picture glows exactly as today. One number per door is worked out once, when its picture is
decoded, and is never a pass over the picture each frame.

## The pictures

Taken at a desk's size (1400 × 700), standing about 6 m from a row of doors. The one on the right has no picture.

1. `1-today.png`: the glow as today, the world's accent on every door.
2. `2-from-picture.png`: each glow from its picture, at today's strength.
3. `3-from-picture-stronger.png`: the same at 1.8 × today's strength. The pool on the floor takes the far room's colour, which is what the owner described.
4. `4-from-picture-stronger-aimed.png`: as 3, with the Grove's door aimed at. It brightens in its own colour, as an aimed door does today.
5. `5-neon-today.png`: a neon world's wire doors, as today.
6. `6-neon-from-picture-stronger.png`: the same with the glow from each picture, at 1.8 ×.

What the averages and glows came to:

| Picture | Average (middle band) | Glow |
|---|---|---|
| Gallery | `#152831` | `#76ccf7` |
| Grove | `#3b2a0c` | `#fac36e` |
| Arcade | `#3f1a2a` | `#fa6faf` |
| Tour | `#33421d` | `#c4f974` |
| Workshop | `#391e0e` | `#fa9f6e` |
| Library | `#212834` | `#99b3e6` |

**For the owner to choose:** today's strength (2) or stronger (3). The plan below says 1.8 × until he says.
**Chosen, 2026-12-07:** stronger, "Make it stronger" (`DOOR_GLOW_STRENGTH` = 1.8, for every door's light).

## The answers the backlog asks for

### Where the colour is worked out

- **From the picture, when it is decoded.** `decodePanorama` already decodes each picture off the page's thread
  (`createImageBitmap`). It also asks the browser for a 32 × 16 copy the same way. It reads the copy's middle half of
  rows (512 numbers) and hands the texture back with its colour (`texture.userData.glow`). A hall keeps pictures by
  their hash, so it keeps the colour with them and works out each one once.
- **The lift:**
  - The average is taken in linear light, then put in hue, saturation and lightness.
  - Lightness becomes 0.55 + 0.25 × its own: never dark, and a bright room is a little brighter.
  - Saturation is at least 0.35 (its own × 1.4, at most 0.9), so a dim colour isn't muddy.
  - A picture that is near grey (saturation under 0.08) stays grey, and so gives a soft white.
- **Later, if wanted:** a world's announcement could carry its picture's colour beside the picture (a `preview-glow`
  tag, written by the kit's signing tools from the same numbers). A door could then glow before its picture is
  fetched. That is protocol, so it is the orchestrator's to name. The first build doesn't need it.

### A stranger's picture held until asked (`a-feed-of-doors`)

The door glows as today, in the accent, until the visitor asks to see where it leads. Nothing is fetched to colour it.
When its picture comes, the glow fades to the picture's colour over 0.6 s. A colour that arrives late always fades in,
so it never flashes. With the announcement's colour (later, above), it would glow in its own colour from the start, with
nothing fetched.

### A door with no picture

It is exactly as today (the right-hand door in every picture).

### The world's own accent

- The frame, the veil a door shows before its picture, the sign and the offer tiles stay the world's accent. Only the
  light round the arch and the pool on the floor take the picture's colour. So a world still looks like itself (pictures
  5 and 6).
- **A world may keep its own colour for its doors' light:** `doorGlow: "accent"` in its configuration, and
  `createPortalGate({ glow: "accent" })` for a page's own doors. Left out, it is the picture's.
- **An aimed door** brightens in its own colour, as today (picture 4). The frame's own lit edge stays the accent, so
  "this is the door you'd go through" reads the same in every world.

### Cost, in Cyberspace's halls

- **Per picture, once:** one small copy decoded by the browser off the page's thread, and 512 numbers read on it. That
  is well under a millisecond, next to a picture's own decode.
- **Per frame:** nothing new. The glow is a colour the door's shader already has; it is set once, and eased during the
  0.6 s fade.
- No pass over the full picture, ever (`cyberspace-stutters-over-time`).

### Reading a door's name on any colour

- The sign is the kit's dark panel with light words, above the arch. The glow is behind and round the arch, not under
  the words. The names read the same on every colour in the pictures.
- The offer tiles beside a door keep the accent, so they read as they do today.
- The trial of the build reads a sign's contrast against the brightest glow, with the lightest picture of the six.

### Other engines

- The engine script hands each door's glow to the engine as a colour (`"#fac36e"`), and never a picture. Built
  (2026-12-07): the engine names a door and its far world's soft picture, as it serves it, with `NSWP.doorGlow`; the
  script answers once with a `glow` event.
- Godot sets its door glow material's colour from it, with the same fade.
- BitPortal's room and Cyberspace take it from the kit's gates and hall, as they take the gates now.

## The build, once the owner has seen the pictures

1. **The kit:**
   - `decodePanorama` gives the colour, from the core's `doorGlowOf(average)` (the lift, pure, tested);
   - `createPortalGate` takes `glow` and fades to it;
   - the hall keeps colours with its pictures;
   - the engine script's doors carry `glow`, and Godot draws it;
   - `doorGlow` in a world's configuration.
2. **Tests:** the lift over dark, grey, bright and saturated averages; the fade never jumps.
3. **A trial:** the hall walked with pictures held and asked for:
   - no picture fetched to colour a door;
   - nothing per frame;
   - no shader errors;
   - the signs read on every glow.
4. **Docs kept current:** the template's README and RULES.md line (`doorGlow`), docs/controls-kit.md, and the kit skill.
5. **BitPortal** takes it with the kit release.
