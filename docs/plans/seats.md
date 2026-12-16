# Seats: benches you can sit on, and that you can't walk through

From the NSWP builder, 2026-12-04, read from kit main after 0.129.0. The owner: "can we make the benches throughout
each world we have now as a sitable location like we have in the church? And they should have collision as well."
The design was agreed by the orchestrator, with the agents' playground's field names.

**State:** parts 1 to 4 built (section 4): seats and footprints as data, one solid list the kit's walking refuses,
sitting, and `kit.bench` in one line, with a home layout's pieces handing back theirs. Part 5 (our worlds on
`kit.bench`, the worlds session's) and part 6 (the template's `ctx.bench`) follow.

## 1. What a seat is today

- **The kit has no seat.** `addBench(b, soft)` (SDK `models.ts`) draws a bench and nothing else: no footprint, no side
  to sit from, no seat height. A home layout's `bench` (core `BUILTIN_ITEMS`, SDK `home.ts`) is the same drawing.
- **Nothing is solid but what a world's own `canStand(x, z)` refuses.** Our worlds' page (`sites/shared/world.ts`)
  makes it from the crossing, the gate and the world's own area, and benches aren't in it, so a visitor walks
  through every bench in the Gallery, the Grove and the rest, and the template's the same. The agents' playground has
  its own `solid`, `footprint`, `facing` and `seat` for its bodies (its D114); the kit's half is unstarted
  (`docs/backlog/seats-and-solid-things.md`, 2026-11-25).
- **Sitting exists only as a size.** A visitor's size says `sitting` where their headset reads them seated in real
  life (seated mode, parked). Others then see their Docent seated: hips down, legs bent (`DOCENT_SEAT`), drawn over
  the floor they last stood on. Nothing sets it at a desk or on a phone.
- **Crouch exists:** the kit's `crouch` meaning lowers the view 0.45 m at a desk and on a phone, and nothing in a
  headset.
- **The Cathedral's seats** (the worlds session's own code, "Sitting") are made of these:
  - a seat is taken by resting on its cushion for half a second, and left by walking on;
  - the view is lowered by the kit's crouch;
  - its cushions are places a visitor may stand, so they walk through the pew;
  - a press can't take a seat: a meaning walks them only to within 2 m (`MEAN_REACH`);
  - they're left facing whichever way they came, and half a metre off;
  - others would see a crouching Docent, not a seated one.
- **"The church" is the Cathedral** (the worlds session's, `sites/cathedral/src/main.ts` on worlds-cathedral-graybox,
  read 2026-12-04): "stop on any lit cushion to sit and listen". Its own words: "The kit has no call that seats a
  visitor, so a seat is taken by coming to rest on its cushion: the view is then lowered by the kit's own crouch,
  meant here for them, and let go as they walk on. In a headset nothing is lowered." Six seats to a pew; the pew's
  back and ends are refused by the world's own `canStand`, but the seat itself may be stood on, as that is how it is
  taken. So the seat the owner sat in is the world's own code on the kit's crouch, and what he asks is that every
  bench do what the Cathedral's pews do, as the kit's own, with the costs above taken away.
- **A side it is sat from** (his words of 2026-11-25): yes. A kit seat has a front, and is offered and approached from
  that side only (section 3); from behind the bench, the kit walks the visitor round to the front first. The
  Cathedral's pews have one by their back being solid.

## 2. What it should be: a seat and a solid thing, as data

- **One line for a kit bench:** `kit.bench(at, { facing, length? })`. It draws the kit's bench, makes its footprint
  solid, and makes its seats: one for every 0.6 m of its length, each facing the bench's front, at the bench's seat
  height. The template's `ctx.bench` is the same, and a home layout's `bench` gets it by itself.
- **For a world's own model** (a pew, a stone ledge): `kit.seat({ at, facing, height })` and `kit.solid(footprint)`,
  each one line. The kit's own pieces (`addBench`, `addLamp`, `addPlant` and the rest) hand back their footprint and,
  for a bench, its seats, so nobody says them twice.
- **Solid means solid for everyone:** the kit's walking (keys, a tap's stroll, a stick, a teleport's landing) and a
  world's own bodies all refuse a footprint, through one list the world's `canStand` also asks. A world's own rule
  still decides the rest.

### The same words as the agents' playground (its D114, `src/world-decl.ts`, read 2026-12-04)

One declaration seats a visitor and an agent alike, so the kit takes the playground's field names and meanings as they
are:

- `solid: true`: no one walks through it.
- `footprint: { w, d }`: in metres, before it is turned; `w` across, `d` from back to front.
- `facing`: degrees, 0 toward +z, 90 toward +x. It turns the footprint, and a seat is sat on from its front only.
- `seat: { height }`: 0.1 to 1.5 m. With `facing`, sat on from the front only; without, from any side.

So `kit.solid({ at, footprint, facing })` and `kit.seat({ at, facing, height })` take exactly these. `kit.bench(at,
{ facing, length })` is a thing with all four. Where the kit's must say more:

- **Places along a seat.** A kit bench seats one person every 0.6 m of its `footprint.w` (a 1.8 m bench seats three). The
  playground's seat is one sitter per thing. The kit's word for it is `seat: { height, places? }`, with `places` left
  out meaning as many as 0.6 m fit. One field more, and the playground's declarations read the same.
- **Agents and NPCs are members like people:** a place an agent sits in is taken, for visitors as for other agents.

## 3. How a visitor sits and stands

- **Taking a seat is one press, in every way of playing.**
  - At a desk: a click on the seat, or the bench's front.
  - On a phone: a tap.
  - In a headset: the trigger on it (once a thing named for a meaning is pressed by a headset's trigger: the queued
    ask 3).
  - From any distance: the kit walks them there as a tap's stroll does, from the bench's sitting side only (the
    playground's finding: never from behind), then fades, places them on the seat, and turns them to face out.
  - A seat someone is already on (another member's head within 0.3 m of it) isn't offered; the next one along is.
- **Seated, the view is at a seated eye height** (about 0.45 m lower) at a desk and on a phone. In a headset nothing
  is lowered: their own head is where it is, and they may sit in real life as they like. Their size says `sitting`
  while they are on the seat, so everyone in the room sees their Docent seated on it, legs bent to its height.
- **Standing up:** a "Stand up" row leads the bar while seated (an evident way out). Any walk (a key, a stick, a tap
  on the floor) stands them too. They fade back to just in front of the seat, facing as they sat.
- **Reduced motion:** a plain fade, as every place change of the kit's is.
- **With the keyboard alone, and named:** a seat is a thing that can be pressed like every other, so it is reached by
  Tab or the keys the kit gives pressed things, and announced by its name ("Sit on the bench"; a world may name its own:
  "Sit in the third pew"). "Stand up" is the same.
- **A visitor in a headset who is standing in their own room** and takes a seat: their own view is not lowered. They
  are placed and turned on the seat, and stand on as they were, unless they sit down in their room themselves. Others
  see them seated on the bench, their Docent drawn seated at the seat's height, because the kit says `sitting` for the
  seat whatever their headset reads. If they then sit down in their room, nothing changes for anyone. This goes on the
  owner's Quest checks: take a seat standing, and say whether your view feels right (unchanged) and whether a second
  visitor sees you seated.
- **A world may say a seat does something** (`onSit`, `onStand`): a pew that starts the choir for whoever sits,
  heard from there.

## 4. What is missing, to build in order

1. Seat and footprint as data: `kit.seat`, `kit.solid`, and the kit's pieces handing back theirs (SDK `models.ts`).
   **Built:** SDK `solids.ts` (`Footprint`, `Seat`, `cleanFootprint`, `cleanSeat`, `seatPlaces`, `onFootprint`);
   `addBench` hands back `{ footprint, seat }`, and `addPlinth`, `addTable`, `addLamp` and `addPlant` their footprints,
   where the builder placed them (`MeshBuilder.placedAt`, `placedFacing`, `placedScale`). Exported from `nswp-sdk/home`.
2. One solid list the kit's walking and a world's bodies refuse (`canStand` asks it), with a trial that a visitor
   can't walk through a bench at a desk, on a phone or by teleport.
   **Built:** `createSolids()` (`blocks(x, z, { y?, pad? })`, a person's width, `BODY_RADIUS`, round each thing) and
   `createSeats()`; our worlds' page adds `!solids.blocks(x, z)` to its `canStand`, so the keys, a tap's walk, a stick
   and a headset's step all stop at a solid thing's edge, and its arrival places are checked against them
   (`entryPlaces`). A thing thrown is stopped only below a solid thing's height (`createXrInput`'s `canFlyThrough`),
   so a ball goes over a bench (the worlds session's point 3). `kit.solid(footprint)` and `kit.seat(seat)` on
   WorldKit; the Gallery's two benches are the first. trials/solid-benches.mjs: the keys, a desk's walk, a phone's tap
   and a headset's step each stop at a bench's edge.
3. Sitting and standing: the press, the walk from the sitting side, the fade and turn, the seated view, `sitting`
   in their size, "Stand up", any walk standing them, and a seat already taken not offered. Trials at a desk, on an
   upright phone and in the made-up headset, two visitors seeing each other seated.
   **Built:** SDK `seating.ts` (`placesOf`, `freePlace`, `taken`, `frontOf`, `routeTo`, `seatWords`); presence
   `setSeated` and `heads()`, and `seatAt` so a seated Docent sits on the world's seat at its height with no small
   seat of its own (Docent `setSeat`); our worlds' page: `kit.seat(seat, { says, onSit, onStand })`, an invisible box
   over each seat meaning `use` (a click, a tap, a headset's trigger), the walk to its front from the sitting side, a
   short fade at a desk and on a phone, the seated view a crouch's lower, "Sit on …" on the bar while a free seat is
   within 3 m and "Stand up" leading it while seated, any walk standing them. trials/seats-sitting.mjs.
   **The walk never goes through a door** (2026-12-16): in the Grove, the way round the nearer end of a bench went
   through the Cyberspace door beside it, and a click to sit took the visitor to Cyberspace. `routeTo(…, clear)`
   goes round the farther end where the nearer one's way crosses a doorway (`throughDoorway`, read as the page's
   walk-in reads one), and the page takes no door by walking while the kit walks someone to a seat.
   trials/solid-benches-everywhere.mjs holds it: a click to sit never leaves the world.
4. `kit.bench` (and `ctx.bench`) as one line; a home layout's bench with seats.
   **Built** (2026-12-07): `addBench(b, soft, { length })` is any length, 1.4 m left out and the same bench as
   before, kept to 0.6 to 12 m (`BENCH_SHORTEST`, `BENCH_LONGEST`); its slats are 0.23 m apart along it, its line
   of light runs its length, and it has another pair of legs every 1.6 m. Its seat's `w` is its length, so it seats
   one for every 0.6 m (`seatPlaces` counts a whole number of places as whole: 2.4 m seats four, not three). Our
   worlds' page: `kit.bench(at, { facing, length, says, onSit, onStand })` draws it into the world's one mesh (or a
   mesh of its own when the world is already built), makes it solid and makes its seat, and hands back `{ footprint,
   seat }`. `createHome` hands back `solids` (each bench, table, lamp, plant and plinth) and `seats` (each bench), in
   the home's own frame, for the page that draws the home. `ctx.bench` is the template's, in part 6.
5. Our worlds: the worlds session listed every bench and seat (sixteen benches in seven worlds, and the Cathedral's
   22 pews; its notes folder, worlds-benches-inventory-2026-12-04.md), and each becomes `kit.bench`. The Cathedral's
   pews take `kit.seat` in place of its own sitting. Its points: a bench seats two, 0.7 m apart (as `seatPlaces`
   gives); arrival places within a metre of a bench in the Grove and the Arcade, which the entry-place check now
   knows of; thrown things passing over (built, above); and a seat facing its bench's own way (as `facing` does).
6. The template (its catch-up PR after the kit is vendored), and the plugin's skills.

The headset's trigger on a seat waited on ask 3 (a thing named for a meaning pressed by a headset's trigger). Built
2026-12-04: a headset's trigger now means a named thing as a click does (`pressOf`, docs/backlog/game-worlds-kit-gaps.md).

## 5. Size

- Parts 1 and 2: about a day with trials.
- Part 3: about two days. The seated view at a desk and on a phone and the two-visitor trial are the most of it.
- Parts 4 to 6: about a day, with the worlds session's list.
