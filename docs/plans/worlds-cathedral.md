# The Cathedral (working name): a cyber cathedral for the choir and orchestra

**Asked:** 2026-12-04, by the owner, through the orchestrator, three messages in a row:

1. "Lets have the world agent build a cyber cathedral interior inspired by a Gaudi's Sagrada Familia. With a place in
   the front for our docent choir and orchestra."
2. "use fractals and natural patenrs in the geometry"
3. "have it snowing outside. With Christmas trees out some of the windows. The hall should have lots of gloss shine,
   reflections, glass and echo/reverb for any sounds"

With a picture, told to me in words: a long nave seen down its middle to a tall pointed window, a rose window above;
near-black with a wet mirror gloss; side windows glowing magenta, red and orange; piers with cyan lamps and light
tubes; a polished black floor with glowing magenta lines down the middle that reflects the windows; blue haze above,
magenta below. The picture is for colour, gloss and mood; the Sagrada Família is for form.

**By:** the worlds session. **State:** a design, with a graybox to follow on the branch `worlds-cathedral-graybox`.
It goes ahead of the Fair, which stays on its branch as it stands. The name, the address and a host are the owner's
word once there is something to stand in. Names here are working names.

## What a visitor does there

Arrives inside the shut south door and walks down a nave of black glass trees, toward a lit stage in the apse where
a choir stands. Picks any seat on any pew, or stands, alone or with whoever is in the room, and listens: each voice comes from where its
singer stands, and the hall answers every sound with a long tail. Between performances it is a place to be: to walk
the aisles, look up, look out at the snow and the trees, and hear your own steps come back.

Nothing needs a press to be seen. It is walked on a phone, at a desk and in a headset alike.

## The plan of the hall, in metres

x is east, z is south, y is up; the crossing of the nave's middle and the hall's middle is (0, 0). The way in is at
the south, the stage at the north.

| Part | Where | Size |
|---|---|---|
| **The hall** | x from -15 to 15, z from -30 to 30 | 30 wide, 60 long: a nave of 12 with an aisle of 9 each side |
| **Nave columns** | two rows at x = ±6, at z = 21, 14, 7, 0, -7, -14 | twelve trees, each a trunk of 0.55 radius branching at 9 and again at 15 |
| **Aisle columns** | half-trees against the walls at x = ±15, between the windows | twelve, slimmer, one branching at 7 |
| **The vault** | the nave at 24 high, the aisles at 15 | a canopy of branch tips; over each tree a star-shaped opening of light |
| **Side windows** | one a bay in each wall, between the aisle columns, six a side | 3.6 wide, 13 high, pointed as a parabola, sill at 1.2 |
| **The apse** | a half-round at the north, centred (0, -21), radius 9 | the stage; a tall window of 5 by 15 behind it, a rose of 4.5 radius above |
| **The door** | south wall, middle | shut, and it stays shut: nobody goes outside. A tree of light grows across its leaves. Beside it, inside, the doors to other worlds |
| **Pews** | the nave from z = 16 to z = -6, either side of a middle aisle 3 wide | eleven rows, room to stand in both side aisles |
| **Outside** | a snowfield 25 beyond every wall | snow falling; fir trees with lights beyond four windows a side |

A visitor may stand anywhere inside the walls, off the stage's risers and out of the pews' own wood. Arriving is
just inside the south door, facing the stage 45 m off: the whole hall is seen at once.

## The rules that generate it

One system, made by code from a few numbers, so every device gets the same hall with more or fewer levels.

- **A tree** (a column): a trunk with a slight lean, then at each of its heights it splits into `n` branches that
  lean out by an angle, turn round the trunk by the golden angle (137.5°) from the split before, and are each 0.62
  the radius and 0.7 the length of what bore them. `levels` is how often it splits: **three at a desk** (1, 4, 16, 48
  branches), **two on a phone and in a headset** (1, 4, 16). At each split is a boss, an ellipsoid with a glowing
  seam. A thin tube of light runs up each trunk on four sides and follows the first branches.
- **The vault:** where branch tips end, a star opening: a ring of 5 to 8 points, the count taken from the tree's
  place in the row, lit from above. Between them the canopy is the dark between leaves.
- **A window's tracery,** by one rule: a pointed arch divides into two lancets and an eye above them; each lancet
  divides the same way, three times down. The eye is filled as a sunflower head is: cells on a spiral, the n-th at
  the golden angle times n and the square root of n out. The glass between the bars is lit.
- **The rose** over the apse is that sunflower rule alone, 233 cells.
- **The floor:** black, with lines of light down the nave's middle that branch as leaf veins do toward each tree's
  foot, and rings round each foot.
- **Colour runs across the hall** as the Sagrada Família's does: the west windows warm (magenta through red to
  orange, south to north), the east windows cool (cyan through blue to violet), the apse window violet and pink.
  The trees' tubes and lamps are cyan. Magenta sits low and blue high.

## Gloss, reflections and glass, on every device

The kit forbids post-processing and shadows (a headset's frame time), so the look is made from geometry and
surfaces. Every device gets the gloss; a device with less gets fewer levels of branching, never a matte hall.

| What | How | Phone | Desk | Headset |
|---|---|---|---|---|
| **Wet black surfaces** | the kit's own alloy at full gloss, which mirrors a band of light at the horizon | yes | yes | yes |
| **A mirror floor** | everything that glows (windows, tubes, lamps, stars, the stage's light) drawn a second time upside down under a part-clear black floor, fading with depth. The black trees need no copy: black mirrors as black | yes | yes | yes |
| **Glow round lights** | soft halos (the kit's `halo`) and a faint lit fan under each window, in place of bloom | fewer | yes | yes |
| **Glass** | lit cells, a little see-through where a window looks out on trees | yes | yes | yes |
| **Haze** | the kit's own drifting dust, and two veils of faint light across the nave | dust only | yes | dust only |
| **Branch levels** | | 2 | 3 | 2 |

Budget: the kit's own (about 100,000 triangles, 50 draw calls). The hall is one mesh in the world's alloy, one of
lit glass, one mirrored copy of the lit things, one of snow, one of trees: a handful of draw calls.

**The hall cut in two at z −12 (2026-12-11).** Those three big meshes (the alloy, the lit things and their mirror:
50,294 triangles drawn) are each cut across the hall at z −12 (`HALL_CUT`, `sites/shared/cut-across.ts`). No
triangle is cut: each goes whole to one piece, so the pieces meet exactly as before. The piece beyond the line
(38,577 triangles) is drawn only while some of its box is in view (`kit.cullByBox`, both eyes at once in a headset).
A visitor near the stage, facing it, has it behind them.

| stand (cathedral-stands) | before: triangles, calls | after |
|---|---|---|
| desk z 12 | 73,106, 27 | 73,106, 30 |
| desk z −14 | 86,281, 34 | 47,704, 34 |
| desk z −18 | 123,844, 59 | 85,267, 59 |
| desk z −21 | 123,380, 58 | 84,803, 58 |
| phone z −18 | 109,434, 44 | 70,857, 44 |

The calls at the stage end come from the Docents (NSWP 1516 takes them to one each).

## The front: a stage for a choir and an orchestra

To the agents session's stage format (`docs/plans/live-music.md` in its repository: a `stage.json` of named rows,
each with how far back and how high, a span across for each part, a conductor's spot; the stage's own frame, +z
toward the audience). The hall places that frame at (0, -15) facing south.

- **Rows for the choir:** four risers on the apse's curve, each 1.1 deep and 0.3 higher than the one before, 14 wide
  at the front and 16 at the back. Twelve singers stand on the first two; sixty performers fill all four with the
  orchestra before them.
- **The orchestra's ground:** 14 wide and 6 deep in front of the risers, flat.
- **The conductor's stand:** at the stage's front middle, a step up, facing the choir.
- **A programme board** by the stage on the west, and a credits board on the east (the plan says a work's credits
  and licences are shown by the stage).
- **Near the stage is a place,** from the first pew forward: coming into it is when a performance's parts begin to
  be fetched or made.
- **Sightlines:** the risers lift each row over the one in front; the front pew is 9 m from the conductor; the
  middle aisle is clear to the door, so the stage is seen from where a visitor arrives. Seated in a headset, eyes
  are at about 1.2 m: the first riser's singers stand above the conductor's head from every pew.
- **The stage's shape is part of the sound:** the apse is a half-round behind the choir, as a shell.
- **No performers until the owner answers** whether the agents' code may be put into a world in this repository.
  The stage is built to the format and marked with places.

### Where the choir stands, and where sixty would

Asked by the orchestrator, 2026-12-04, so the owner can see where his choir goes before it exists. In the hall's own
metres; the stage's frame (+z toward the audience) is the same turned about, with its origin at the conductor.

| Who | Where | Marked in the hall as |
|---|---|---|
| **The conductor** | a stand a step up at (0, -17.4), facing north to the choir, back to the nave | the stand, lit at its edge |
| **Twelve singers** (the Doxology) | two rows of six on the first two risers, 1.76 m apart across, from x = -4.4 to 4.4; the front row 0.3 m up at z = -24.9, the second 0.6 m up at z = -26.0. Sopranos and altos in front (sopranos to the audience's left), tenors and basses behind | twelve gold rings |
| **A choir of forty** | all four risers, 9, 10, 10 and 11 across, the back row 1.2 m up at z = -28.2; about 1.4 m a singer | forty small violet marks |
| **An orchestra of nineteen** | on the flat between the risers and the conductor, in three arcs about the conductor at 2.3, 3.5 and 4.7 m: five, six and eight chairs | nineteen cyan marks |

Sixty is the forty, the nineteen and the conductor. The risers are 14 m wide at the front and 16 at the back; the
orchestra's ground is 14 by 6. Every singer on a riser stands above the heads of the row before. From any pew, seated
or standing, the eye is above the pew in front (its back is 0.9 m high; a seated eye is about 1.15 m) and the first
row of singers stands 0.3 m up, so the choir is seen whole from the nave.

## The acoustics

A great stone church: a long tail, darker as it goes.

- **How it should sound:** a tail of about five seconds; the first return after about 80 ms (a wall 14 m off); highs
  gone before lows; a third of what is heard is the hall. A footstep rings. A voice near you is clear and its tail
  comes from everywhere.
- **Declared as data** by the world, since "echo/reverb for any sounds" is the same for every sound: proposed,
  `acoustics: { tail: 5, early: 0.08, dark: 0.6, wet: 0.33 }` in a world's configuration. The kit makes the tail
  from those numbers (no file to fetch), and every sound it plays in that world goes through it: its own cues,
  footsteps, the voices of people in the room, a visitor's own music. And it hands the hall to a world's own sound
  (a performance) as something to play into, so the choir is in the same hall as the footsteps.
- **On kit 0.128.0 a world cannot do this.** Its code is given `kit.sound(cue)` and nothing of the kit's sound itself; the
  voices are placed by the page, out of a world's reach. This is a kit gap, with this hall as the incident, to be
  written in `docs/backlog/game-worlds-kit-gaps.md` when the graybox meets it. The orchestrator has asked the NSWP
  builder what a world can give today.

### The hall's numbers, against the builder's room bus (2026-12-04)

The NSWP builder has written what this section asked for, and it is with the orchestrator for review, not on main:
a world's echo on every sound, declared in world.json as `"acoustics": { "reverb": { "decay", "wet", "predelay",
"tone", "way" } }`, each bounded; `kit.acoustics(…)` to change it as the visitor walks; and `kit.audio = { context,
music, effects }` for a world's own sound, which is what a choir plays into. So the proposal above gives way to
that shape, and these are the hall's numbers for it, to be set by ear once it can be heard:

| Where | decay | wet | predelay | tone | Why |
|---|---|---|---|---|---|
| **The nave and aisles** (the world.json's own) | 5 s | 0.33 | 80 ms | dark | a great stone church: the first return is from a wall 14 m off, and the highs go first |
| **The front, from the last pew to the stage** (`kit.acoustics` as the visitor comes into it) | 4 s | 0.26 | 40 ms | a little brighter | near the choir the voices themselves are heard, and the hall behind them |
| **Seated in a pew** | as the nave | | | | where most listening is done; nothing changes on sitting |

- **One change only, and a slow one:** between the nave's and the front's, over about a second, at the line where
  the pews end (z = -7). A hall is one room; it should never be heard to switch.
- **`tone` and `way`:** I have the words and not their values or bounds; "dark" and "a little brighter" are to be
  turned into the builder's numbers when the piece is on main.
- **The choir** goes into `kit.audio.music` (each singer's own source at its own place, then the hall), so it is in
  the same room as a visitor's footsteps (`effects`) and the people beside them.
- **Until it was on main** the graybox declared nothing; it now does (below).

### Declared and measured (2026-12-04, on the room bus as merged, NSWP 1150)

On the branch at 9099e442: the nave's echo is in the hall's world.json (`decay` 5, `wet` 0.33, `predelay` 0.08,
`tone` 3200, `way` "room"), and the front's (4, 0.26, 0.04, 4500, "room") is set by `kit.acoustics` where the pews
end, with a metre between going in and coming out so it never flutters.

`npm run trial -- trials/cathedral-echo.mjs` (a clap through the kit's own room bus, rendered offline, measured by
core's `measuredDecay`; exit 0):

| Room | Way | Falls 60 dB in | Declared | The whole echo beside the clap |
|---|---|---|---|---|
| Nave | room | 5.17 s | 5 s | -12.5 dB |
| Nave | network | 4.74 s | 5 s | -17.6 dB |
| Front | room | 4.11 s | 4 s | -14.4 dB |
| Front | network | 3.80 s | 4 s | -19.0 dB |

What the hall's load costs, as a share of one processor on this machine while it was busy (load about 12 on 8
cores), performers sounding from where the stage marks them, each through its own panner, heard from a pew:

| Performers | Dry | Room | Network |
|---|---|---|---|
| 12 | 4.5% | 11.9% | 3.7% |
| 60 | 17.7% | 28.9% | 18.7% |

- **The way chosen: "room", for everyone.** It is the one that sounds like the hall: it lands within 4% of what is
  declared, and its echo is 5 dB fuller beside the same clap than the network's. It costs about a tenth of one
  processor here more than the network does.
- **What a phone gets: the same, for now.** Nobody has measured a phone. The sixty panners cost more than the echo
  does (17.7% dry against 11.3% added), so if a phone can't carry a full performance it is the voices that must be
  grouped first, which the agents session's plan already does beyond 8 m. If a real phone then still can't carry
  the room way, the front and the nave become "network" on touch, in one line; and a visitor may always turn
  "Room echo" off.
- **Two visitors' steps** (`npm run trial -- trials/cathedral-steps.mjs`, exit 0; on main since NSWP 1156, not yet
  released): both pages hear the nave's echo as declared; one visitor standing still, none of their steps; walking
  six metres down the nave four metres from the other, five steps heard by the other; walking at the front forty
  metres off, none (the kit's are heard within 15 m); and each page's room becomes the front's on walking there.
  What is counted is steps played into the room. How they sound to an ear nobody has heard: the trial renders
  nothing to a speaker.

## Outside

- **Snow:** one cloud of points round the hall, falling and drifting, drawn by its own small program so it costs the
  same on every device. Seen through every window.
- **A snowfield** to the horizon in place of the kit's lit grid outside; the kit's skyline and ringed world are left
  out here (`environment: { skyline: false, constellations: false }`), the stars stay.
- **Fir trees with lights** beyond four windows a side, made by the same branching rule as the columns: the forest
  outside and the stone forest inside are one idea.
- **It is December:** the hall is dressed for a Christmas performance. The Doxology is its first.

## The owner's first look, 2026-12-04, and what it changed

Standing in the graybox, his words: "Nice! Good start. Lets add more details and interesting patterns. Can we make
the ceiling more ornate? And lets have no way to get to the outside. Keep the front door closed. And it would be
cool if users could pick a spot to sit and listen on any of the benches."

- **No way outside.** The south wall is whole; the doors in it are shut and do nothing. A visitor may stand only
  inside the walls. The snow and the firs are for looking at through the windows.
- **The vault.** Every branch now splits again into three twigs that reach it, each ending in a lamp. Where a tree
  arrives, a rosette of 120 cells set as a sunflower's seeds, gold at its eye through cyan and violet to magenta at
  its rim. A line of light runs the ridge; an arch of light crosses over every column and every window; between
  them a net of ribs crosses as a leaf's veins do. A small sunflower sits on the ridge over each bay.
- **More pattern.** The windows' glass is cut by the tracery rule (four lights below, two above, a sunflower eye at
  the head). A thread of light winds up each trunk, one way on one tree and the other on the next. Veins run from
  the nave's lines to each tree's foot, and a sunflower of 233 cells is set in the floor before the stage. Behind
  the choir: an arch of gold round the window, rays from its head, and ten pipes of light stepping down either
  side, as an organ's. A rose at each end of the hall. A half-tree against every pier of the walls.
- **A seat on any bench.** Every pew has six lit cushions, 132 in all. Coming to rest on one takes it: the view is
  lowered to a sitter's, a line says "Seated. Walk on to stand up.", and the cushion brightens. Walking on leaves
  it. In a headset nothing is lowered; a visitor sits down themselves. This is as far as a world can go today: the
  kit has no call that seats a visitor (`docs/backlog/game-worlds-kit-gaps.md`, and `seats-and-solid-things`).

## The look, second pass (2026-12-04, from the orchestrator's read of the first pictures)

Against the owner's picture, the first pass was flat colour and thin lines. What changed, all still by rule and with
no pass over the picture:

- **Darker and wetter.** The walls and vault are painted darker. Light now lies on things: a pool on the floor under
  every window in its own colour, a faint wash on the wall beside it, a glow behind the choir and on the floor
  before the stage. Each is added light that falls away to nothing at its edge, and each is kept low: a first try
  with more of it, and a haze round every trunk, washed the hall out and stood panes of frosted glass in the nave.
- **Haze.** Two faint veils across the nave, blue above and magenta below, take the far end. They cover the whole view,
  which is dear on a phone and in a headset, so they are drawn at a desk only; the other two keep the kit's dust.
- **The floor's mirror fades with depth:** what stands low is held brightly, what stands high is almost gone, so it
  reads as polished stone and not a second hall.
- **A circuit carpet** down the nave: two rails, a spine, and traces leaving the spine by turns, each out at a
  slant, along, and out again to a pad, each bearing one smaller.
- **The glass is cut by three rules of growing things,** by bay from the door: honeycomb, clear, a sunflower's head,
  a leaf with its veins, clear, honeycomb.
- **Two bays a side are clear** almost to their heads, with a fir 11 m tall five metres beyond each, hung with
  lights; smaller firs stand beyond the other windows. The snow is twice as thick and larger.
- **The stage is marked** for twelve and for sixty (above), and the pews' backs are lower.

Still to come: glow that truly spreads and a sky to mirror wait on a world being handed the renderer (an environment
map); the acoustics wait on the room bus reaching main.

## In each way of playing

- **On a phone:** tap to walk; the nave is one long walk with the stage always in view. Two levels of branching.
- **At a desk:** either way of moving. Three levels.
- **In a headset:** point and step; the pews are sat in for real by sitting down. Nothing moves the view. Scale is
  the point here: a trunk is over a metre across and the vault is 24 m up.
- **With others:** the room as in every world; people are seen and heard, and the hall answers their voices once
  the kit can.

## What the kit lacks for it

Each to be written as an incident when the graybox meets it.

1. **A world's acoustics** (above). The NSWP builder.
2. **The hall for a world's own sound to play into,** and a world's own sound placed in the scene at all. The
   NSWP builder, with the agents session.
3. **A world can't leave out the kit's lit ground** inside its own floor, as far as I have read
   (`EnvironmentOptions` has no word for it); the hall lays its floor a little above. To be seen in the graybox.
4. **A world's code isn't told what device it is on before it builds,** only how the visitor plays now
   (`controls.moving()`), which changes when a headset goes on. The levels of branching are chosen once, at the
   build. To be seen.
5. **Agents in a world of ours** (the studio page's gap 2), for the choir itself.
6. **Leaving out a big merged piece that's behind the visitor,** for every builder (2026-12-11, NSWP 1522). Our
   worlds' page has it: `cutAcross` (`sites/shared/cut-across.ts`) cuts a merged mesh across a line, every triangle
   whole, and `kit.cullByBox` leaves the far piece out of a frame while none of its box is in view, against both
   eyes at once in a headset. The template's scene has the camera and renderer and could do it itself, but would
   have to get the headset's camera right on its own. Both belong in nswp-sdk/three, used by both pages, with the
   template's README saying when a world wants them (a long hall built as one mesh, seen from one end). Written
   down in scripts/template-parity.json until then. The NSWP builder, when the orchestrator briefs it.

## What done looks like

1. This page, merged.
2. **A graybox to stand in:** the hall's volume, the trees at one level of branching, the windows glowing warm and
   cool, the stage's risers and places, snow outside. Served on this machine only; the command and what to try go
   to the orchestrator.
3. **The look:** the mirror floor, the glass and tracery by rule, the rose, all levels of branching, the fir trees,
   the halos. A trial of its own with pictures at a desk's size, a phone's and in the made-up headset.
4. Its line in `sites/sites.json` stays on the branch. Nothing signed, nothing deployed.

## Questions for the owner, when he can stand in it

- **The name.** "The Cathedral" is a working name.
- **Whether it is a church.** The Sagrada Família is one; this is a hall for sacred music. I would dress it as a
  concert hall in a cathedral's form, with no altar, and let the music say what it is. His to say.

## Not seen by anyone

All of this is design. The sizes are first guesses to be walked.
