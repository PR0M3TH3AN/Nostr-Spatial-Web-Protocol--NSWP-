# The worlds session's own to-do list

What the worlds session (our worlds under `sites/`: the Cathedral now, the Fair, the Night Round and the Lantern
Trail parked) owes, that isn't an owner ask in `docs/backlog`. The owner's backlog page reads this file. Each item
says where its fuller story is.

## The Cathedral's music: ready to start

The kit fixes these waited on are merged: a band's level beside its choir and its fetch after the singers' first
chord (NSWP 1308, 1312), where a made part starts (1307, the Rose's A3), and the Cathedral's memory (1323, 1327).
Each goes in from main when the orchestrator says, since the kit release is still being readied.
(`docs/backlog/cathedral-jukebox-carols-messiah.md`)

- [x] **Lo, How a Rose E'er Blooming in the jukebox.** Served and sung after the carols and before the Doxology,
  choir only (NSWP 1349, merged 2026-12-09 after kit 0.142.0).
- [x] **One set of singers that changes works.** The kit has it now: `Choir.perform(performance)` (NSWP 1345), the
  `AbortSignal` for `makeSingerParts` (1342) and `forget` (1327). The hall keeps one choir, built with the first
  work's cast, and changes its work in place, so the next work's second set of Docents goes, and a let-go work's
  fetch is stopped instead of running on unheard. Merged (NSWP 1397, kit 0.144.0).
- [x] **Messiah Nos. 4 and 7, choir first.** `nswp music add` and `make` for both (the kit reads their packing
  since NSWP 1293 and carries their engines since 1301), served in pieces, after the carols, before the Doxology.
  Merged (NSWP 1414), live in kit 0.146.0. Their strings and oboes are served made too, fetched by nothing until the band; world.json says
  `"musicCast": "singers"` so the music check holds only the choir to the first work's.
- [ ] **The carols' organ back.** `makeParts` in place of `makeSingerParts` (with the let-go signal, NSWP 1418), the
  organist at the console, `{ x: -6.5, z: 3.3, facing: 2π/3 }`, its parts served as pinned before NSWP 1303 took
  them out. In review: about 7 LU under the choir from every pew, asked for once one singer of each section has come.
- [ ] **The Messiah's band with the kit's players.** Strings and oboes for Nos. 4 and 7, seated and looking played
  (NSWP 1294, 1295), with 4 to 6 m of stage in front of the choir for them; heard against the choir from mid-nave.
  Today they are silent and unseen. Parked on branch `messiah-band-2` (main merged in 2026-12-14, no PR), behind
  Performance's mesh-by-size change: the band must be under 100,000 triangles near the stage, which
  `trials/cathedral-look.mjs` judges since NSWP 1590 (`docs/backlog/cathedral-over-budget-near-the-stage.md`).
- [ ] **Each of the above measured against the memory bar.** The performance harness on the worst case each one
  makes (one more part a work, a band), beside 1327's 896 MB, so nothing goes back over live's 1.24 GB.

## The Grove: over the headset's budget, after the band

- [x] **What the Grove can merge or drop for a headset.** The orchestrator, 2026-12-14: in a headset the Grove's own
  scene costs 45 calls per eye, from its door offers, sprites and the environment. So it stays over the 50-a-eye
  budget even once the kit's hands are cut. Count its calls by part in the made-up headset, the way
  `trials/cathedral-stands.mjs` `PARTS=1` counts them. Then merge what shares a material, and drop or batch the door
  offers' and sprites' calls, with before and after counts and pictures. Done when the Grove's own calls leave room
  for the kit's under 50 a eye.
  - **Done, 2026-12-15:** counted by object on main b47e096a, only 8 of the 45 desk calls are the Grove's own
    code (its one built mesh, the ball, six glows); the rest is the kit's door, door offers, sky and labels. The six
    glows are now one draw (`glows` in `sites/grove/src/main.ts`, the kit's halo material, squares facing the eye):
    45 → 40 at a desk, 54 → 49 an eye in iwer stereo, triangles the same. The look in the same frame is the same, the
    difference smaller than the frame's own from one draw to the next. The door offers (16 a desk frame, the kit's
    `door-offers.ts`) are the next cut, and Performance's (`docs/backlog/headset-calls-per-eye.md`, item 6).

## The Cathedral: on hold

- [ ] **On hold: the Messiah's solos.** Waits on the owner's word ("the solos later", 2026-12-07) and on the
  orchestra looking right in the hall.
- [ ] **On hold: the hall's echo as loud at the back as at the front.** Waits on a send into the room's echo
  beside `music` and `effects` (`docs/backlog/game-worlds-kit-gaps.md`, "the room's echo falls away with the
  voice"). Until then the choir carries twice as far in a room. Then its fall-off goes back to its own.
- [ ] **On hold: glow that truly spreads, and a sky in the mirror floor.** Waits on the kit handing a world of ours
  the renderer (for an environment map) and tone mapping as a world option, still owed from the acoustics ask.
- [ ] **On hold: the ringed world out of the windows.** Waits on `planet: false` in the kit's environment options;
  today it hangs in a snowy night's view through the east window.
- [ ] **On hold: more branching where a device can take it.** Waits on a world being told at build time whether it
  is on a phone, a headset's own browser or a desk (or a budget). Today the trees have one level everywhere.
- [ ] **On hold: the hall's own floor over the kit's lit ground.** Waits on a word to leave the kit's ground out
  inside a world's floor; the mirror floor today counts on the kit drawing its ground first (`renderOrder = -2`).
- [x] **Decided: the Cathedral is a concert hall in a cathedral's form.** No altar, the music saying what it is, and
  its name stays as it is (the owner, 2026-12-08: "yes to all your recommendations").

## The Fair: parked

On `refs/heads/worlds-fair-graybox` (2dc4c5b8), not for main (`docs/plans/worlds-studio.md`, sections 5 and 7).

- [ ] **On hold: the Fair's graybox made a world.** The gallery, the cans and the prize shelf. Waits on its turn
  after the Cathedral, and on the kit: a thrown thing meeting solid shapes and saying where it landed; a throw at a
  desk and on a phone; a world told what its visitor holds and wears; a thing solid from the moment it is shown; an
  achievement said in a few words mid-round (`game-worlds-kit-gaps.md`, "what the Fair's graybox met").
- [ ] **On hold: why one dart at a still target didn't count.** One of three `trials/fair-look.mjs` runs started a
  round with no dart counted. Not known why. Looked at again when the Fair is taken up.
- [x] **Decided: "The Fair", at `fair.bitblocks.network`, darts between visitors on.** The owner, 2026-12-08 ("yes
  to all your recommendations"). Its DNS is his Cloudflare step, asked for only when the Fair is built.
- [ ] **On hold: the twelve hats as the Fair's prizes.** Waits on the owner publishing them (`docs/backlog/hats.md`).
- [ ] **On hold: keepers at the stalls and fair-goers.** The Fair's second stage. Waits on agents reaching the kit.
- [ ] **On hold: the bandstand as a venue.** A stage of declared places, benches in an arc, a programme board, the
  kit's choir and players as in the Cathedral. Comes with the Fair.

## The Night Round: parked

The design is `docs/plans/worlds-night-round.md`.

- [ ] **On hold: the Night Round's level built.** Waits on agents reaching the kit (`nswp-sdk/agents`) and the
  owner's word on their code; the level as data and a runner for it; unarmed keepers and `caught`; a crouched
  visitor hidden behind low cover; `who` kept on a raised event; a phone's budget for six keepers. All the agents
  session's.
- [ ] **On hold: the Fair after hours as its second level, grayboxed by hand.** Question 7 is answered yes (NSWP
  1340): unload and build in the world's own code, before `levels-in-one-world` is designed, and what it meets
  written down as an incident. Waits on the Fair being taken up.

## The Lantern Trail: parked

- [ ] **On hold: the Lantern Trail.** Seven worlds, a thing found in each that opens something in another. Third in
  the order (`docs/plans/worlds-studio.md`, section 5). Waits on a world knowing what is held to open for it, proof
  of a find (`hidden-items-easter-eggs`), and achievements across worlds; its later chapters can be worlds found only
  through doors (`docs/plans/worlds-found-only-through-doors.md`).

## Tools

- [ ] **The performance harness's `--then`.** A script run in the page once it is ready, waited on before the
  measuring window: how the Cathedral's worst case was reached for NSWP 1323. It lives only in my scratch copy.
  Offer it to the performance session for `trials/perf.mjs`, which is theirs.
