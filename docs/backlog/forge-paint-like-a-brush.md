# Forge: paint ground and textures like a Photoshop brush, and a fine detail layer up close

- **Asked:** 2026-12-24, by the owner: "Can we add to the TODO list for sometime soon, the more Photoshop brush feeling
  painter for terrain and world textures? We still have that spline based feeling in the editor. And btw, what are our
  limitations for up close details on textures and stuff? I really like how Unreal Engine 3 has like a fine detail layer on
  top of various other layers of variable quality. The details layers gave everything a coherent and consistent level of
  detail because each were unique. Kinda like a texture LOD system."
- **Who:** the Forge session.
- **State (2026-12-24):** asked, for soon. Nothing is built. The way to build it below is Forge's proposal.
- **Related:** the same wish for forests is in [forge-engine-areas](forge-engine-areas.md) ("a photoshop brush feeling",
  2026-12-21) and shares this brush. [forge-pbr-materials](forge-pbr-materials.md),
  [forge-walk-brush](forge-walk-brush.md), [forge-smaller-worlds](forge-smaller-worlds.md),
  [forge-parallax-depth](forge-parallax-depth.md) (builds on the fine detail layer).

## 1. The brush

**Why it feels like a spline today.** A stroke is saved as a path with one radius, and each spot gets its strength from how
near the path passes. So going over a spot again in the same stroke adds nothing: `region-paint.ts` does that on purpose.
Points are taken some way apart, so quick or curly movements turn into straight pieces. Broad ground regions are also kept
coarse, 50 cm a cell on a 64 m map and 1 m on larger ones.

**Wanted**
- The brush sets down soft dabs close together, and paint shows under the brush as it moves.
- **Flow and opacity:** going over a spot again builds it up, to a limit you set. Holding still builds it up too, if you
  want that.
- **Tips:** soft, hard, and rough ones with a pattern, turned and scattered a little so that no repeat shows.
- **Pressure:** the trigger in VR and the pen on a computer set the strength.
- **One brush for all:** raising, lowering and smoothing ground, ground textures, and later forests. An eraser that takes
  away the same way.
- The size, softness and strength show at the brush itself, before the first press.

**To settle first**
- **How it is saved.** Dabs are many more than path points. Either the stroke stays a path that every device turns into
  exactly the same dabs, or the painted result is saved in pieces like the ground. Compare size and time on the largest map.
- Old worlds keep looking as they do. A new kind of stroke needs a Forge that can read it live one release before any
  Forge writes it.
- Painting must stay as quick as sculpting is now on the largest map, measured before and after.

**Order:** ground textures first (nothing has to be reshaped), then height, then forests.

## 2. The fine detail layer

**What limits it today** (read from the code)
- A layered material is one picture of 128 × 128 pixels laid over 4 m at its normal scale. One of its pixels is about 3 cm
  wide, so it turns soft when you stand at a wall or kneel on the ground.
- Under it lies a small calculated pattern with grain. It hides some of that, but the same grain serves every material.
- Pictures you bring in yourself are 32 × 32 pixels.
- World size isn't the limit: materials are saved as recipes and drawn on the device. Headset memory and the
  time for each pixel are.

**Proposed: three sizes on everything**
1. **Large:** slow changes of color over many metres, so repeats don't show.
2. **Middle:** the material itself, as today, sharper where it pays.
3. **Fine:** a small, sharp picture for each kind of material (bark, rock, concrete, metal, sand, soil), repeating about
   every half metre, with its own bumps and shine. At 512 pixels that is about 1 mm a pixel. It fades out a few metres
   away, where nobody could see it.

Each kind has its own fine picture, and all of them have the same number of pixels for each metre. That is what gives one
even level of detail, as in Unreal Engine 3. The device makes them itself, so worlds don't grow.

**What Unreal Engine 3 did** (looked up on 2026-12-24, at the owner's wish: "research unreal engine 3 textures and material
with that detail pass for things very close to the user"). Epic's own UE3 pages refuse automated reading, so this comes
from what a web search shows of them, and from the other pages named.
- A detail texture is a small picture laid over the main one and repeated many times across it. It shows only close up. The
  default is 8 times, and Epic suggests 8 to 64 for detail bumps ([UE3][ue3-detail], [UE3 bumps][ue3-normal]).
- **It fades by itself.** A setting at import turns its smaller, far-away versions grey, and grey changes nothing. So
  nothing has to measure the distance ([UE3][ue3-detail]).
- **The bumps get their own fine layer,** added to the main ones. Epic calls it most useful where the main bump picture is
  small, such as 512 pixels ([UE3 bumps][ue3-normal]). Ours has 128, so it should help more here.
- **Far away, terrain changes over to larger pictures,** which hides repeats ([UE3 landscape][ue3-land]).
- Half-Life 2's engine has the same idea: grey detail that lightens or darkens the main picture, 4 times across it by
  default ([Valve][valve]).
- **The price:** today's Unreal guide counts two or more extra picture reads and warns about phones ([Epic][ue-now]). Meta
  names picture reads as a common limit on Quest, and says to prefer bump pictures to more triangles
  ([Meta][meta-web], [Meta for Unreal][meta-ue]).

**What that means for Forge** (our conclusion, not tried)
- **One read, not two:** light and dark, two bump directions and roughness fit in the four channels of one picture.
- **No distance check:** the smaller versions fade to neutral, as in Unreal Engine 3.
- **One stack of pictures for all kinds,** so the ground needs one more texture slot, not one for each material.
- **Bumps by simple adding first.** Finer ways of blending exist, and the simple one is hard to tell from them in the test
  case of the best-known comparison ([Blending in Detail][blend]).
- Forge already has the large layer in small: a grain that varies the ground's color. It would become wider and separate.

[ue3-detail]: https://docs.unrealengine.com/udk/Two/DetailTexture.html
[ue3-normal]: https://docs.unrealengine.com/udk/Three/CreatingNormalMaps.html
[ue3-land]: https://docs.unrealengine.com/udk/Three/LandscapeMaterials.html
[valve]: https://developer.valvesoftware.com/wiki/$detail
[ue-now]: https://dev.epicgames.com/documentation/en-us/unreal-engine/adding-detail-textures-to-unreal-engine-materials
[meta-web]: https://developers.meta.com/horizon/documentation/web/webxr-perf-bp/
[meta-ue]: https://developers.meta.com/horizon/documentation/unreal/gpu-impaired-algorithms/
[blend]: https://blog.selfshadow.com/publications/blending-in-detail

**Judge it by**
- Pictures at 30 cm, 1 m, 3 m and 10 m, before and after, on ground, rock, bark, concrete and metal.
- The time for a frame on the laptop and then on a Quest, before and after. One more picture read for near pixels
  is the likely cost, and it isn't measured. "What costs what" shows first how much room there is.
- No flicker while walking, and no visible line where it fades.
