# The Night Round: a level, its keepers and its director's rules

**For:** the second experience of `docs/plans/worlds-studio.md`, asked for by the orchestrator on 2026-12-04 as the
page the agents session's level runner will be built to run. **By:** the worlds session. **State:** a draft for the
agents session to correct (rule 13: nothing is built from it until its questions are answered). Its build comes after
the agents session's live music and after the owner's word on the licence and place of the agents' code. Names are
working names.

**Read for it, not run:** `nswp-agents` at its origin/main 146d039: `docs/BUILDING-WITH-AGENTS.md` ("Direct a
world"), `src/world-director.ts` (its `Cond` and `Act`), `src/games/waves/watch.ts` (`WATCH_DIRECTOR`),
`src/arena/map.ts` (`ArenaMap`); and the orchestrator's note of the agents session's answers the same day.

## The game, from the visitor's side

After closing, slip past the keepers, take the lantern from the bandstand, and get out by the way you came in.

- **A night** is five minutes or so: watch a round from behind something, cross while a back is turned, wait, take
  the lantern, leave. Nothing is fired at you and you fire at nobody: a keeper who reaches you has caught you, and the
  night starts again.
- **Seen is not lost.** A keeper who sees you comes to look; break its sight and it searches where it last saw you,
  then goes back to its round. Stay in sight for six seconds and the alarm goes up: the fair's lamps come on, every
  keeper hunts, and two more come from the north. Get out of sight for twenty seconds and it settles.
- **Each night is harder:** one more keeper, another route walked, and after the third night the way out is watched
  once the lantern is taken.
- **The board:** nights cleared, then how few times you were seen.

**Where:** the Fair, after hours. The same ground the visitor knows by day, with the stalls shuttered: its counter,
walls, benches and booths are the cover. One ground then serves two games, and a visitor's knowledge of the place is
worth something. (Question 1: or a place of its own.)

## In each way of playing

- **In a headset:** the best of the four. The visitor crouches behind a counter with their own knees and leans out
  to look. Moving is the kit's point and step, so a step is a jump from one spot to another: a keeper's sight is
  asked at both ends, and a step's length is its noise (below).
- **At an intense desk:** the mouse looks, Ctrl or C crouches, Shift runs. Offered at the gate (`controls.offer`).
- **At a casual desk:** click to walk there, C to crouch. Slower, and playable: the keepers' rounds leave time.
- **On a phone:** the stick and the Crouch button, offered at the gate. Nothing to aim.
- **Never:** a view moved for the visitor, a key named by the world, or anything that can't be done by walking.

## The level, as data

In the level's own frame: metres, x east, z south, the middle of the green at (0, 0), which is the Fair's
(0, -6). An `ArenaMap` of half-side 20, with what the map has no words for today marked **(new)**.

```json
{
  "id": "fair-after-hours",
  "size": 20,
  "walls": [
    { "a": { "x": -14.4, "z": -4.2 }, "b": { "x": -14.4, "z": 4.2 }, "tall": true },
    { "a": { "x": -14.4, "z": -4.2 }, "b": { "x": -8, "z": -4.2 }, "tall": true },
    { "a": { "x": -14.4, "z": 4.2 }, "b": { "x": -8, "z": 4.2 }, "tall": true },
    { "a": { "x": -8, "z": -3.2 }, "b": { "x": -8, "z": 3.2 }, "tall": false },
    { "a": { "x": 11, "z": -4 }, "b": { "x": 11, "z": 4 }, "tall": true },
    { "a": { "x": 11, "z": -4 }, "b": { "x": 14, "z": -4 }, "tall": true },
    { "a": { "x": -3, "z": -10.5 }, "b": { "x": 3, "z": -10.5 }, "tall": true },
    { "a": { "x": -6, "z": 13 }, "b": { "x": -3.5, "z": 13 }, "tall": true },
    { "a": { "x": -6, "z": 13 }, "b": { "x": -6, "z": 15.5 }, "tall": true },
    { "a": { "x": -3.9, "z": 3.4 }, "b": { "x": -2.9, "z": 4.4 }, "tall": false },
    { "a": { "x": 2.9, "z": 4.4 }, "b": { "x": 3.9, "z": 3.4 }, "tall": false },
    { "a": { "x": -3.9, "z": -3.4 }, "b": { "x": -2.9, "z": -4.4 }, "tall": false },
    { "a": { "x": 2.9, "z": -4.4 }, "b": { "x": 3.9, "z": -3.4 }, "tall": false },
    { "a": { "x": -3, "z": 9 }, "b": { "x": -1.8, "z": 9 }, "tall": false },
    { "a": { "x": 2, "z": 7 }, "b": { "x": 3.2, "z": 7 }, "tall": false },
    { "a": { "x": -6.5, "z": 1 }, "b": { "x": -6.5, "z": 2.2 }, "tall": false },
    { "a": { "x": 6, "z": -2 }, "b": { "x": 7.2, "z": -2 }, "tall": false },
    { "a": { "x": -6, "z": -8 }, "b": { "x": -4.8, "z": -8 }, "tall": false },
    { "a": { "x": 5, "z": -8.5 }, "b": { "x": 6.2, "z": -8.5 }, "tall": false },
    { "a": { "x": 9, "z": -0.7 }, "b": { "x": 9, "z": 0.7 }, "tall": false }
  ],
  "start": { "x": 0, "z": 18 },
  "goal": { "x": 0, "z": 0 },
  "out": { "x": 0, "z": 18, "within": 1.5 },
  "gates": [
    { "id": 0, "at": { "x": 0, "z": -18 } },
    { "id": 1, "at": { "x": -18, "z": 0 } },
    { "id": 2, "at": { "x": 18, "z": 0 } }
  ],
  "posts": {
    "bandstand": { "at": { "x": 0, "z": -2.2 }, "facing": 180, "leash": 3 },
    "north": { "at": { "x": 0, "z": -12 }, "facing": 180, "leash": 4 },
    "gallery": { "at": { "x": -6.8, "z": 5 }, "facing": 90, "leash": 3 }
  },
  "routes": {
    "ring": [{ "x": 6, "z": 0 }, { "x": 0, "z": 6 }, { "x": -6, "z": 0 }, { "x": 0, "z": -6 }],
    "midway": [{ "x": -1.7, "z": 16 }, { "x": -1.7, "z": 6 }, { "x": 1.7, "z": 6 }, { "x": 1.7, "z": 16 }],
    "back": [{ "x": -17, "z": -8 }, { "x": -17, "z": 8 }, { "x": -10, "z": 11 }, { "x": -10, "z": -11 }]
  }
}
```

- **Tall:** the gallery's three walls, a wagon in the east, the back of the prize shelf, a ticket booth by the gate.
- **Low** (to hide a body crouched close behind; today it does not, see "Answered" below): the gallery's counter, the four benches round the
  green, six crates along the midway and beside the stalls, the cans' shelf.
- **The crossing that matters:** from the last crate to the bandstand is six metres of open ground inside the
  `ring` route and under the `bandstand` post's eyes. It is crossed while the sentry looks the other way (a noise)
  or the patrol is on the far side.
- **(new)** `start`, `goal`, `out`, `gates`, `posts` and `routes` as data. Today the yard's gates and routes are
  constants of the wave game (the agents session is pulling them out as a third level in its yard first).
- **The world draws it.** The Fair's own scene is what a visitor sees; this map is what the keepers walk and see by.
  One of them is written from the other by hand today, which is gap 2 of the studio page (a level authored twice).

## The keepers

Docents in the Fair's colours, unarmed. All are `keeper`; each also `sentry`, `patrol` or `squad`.

- **Senses:** as one on watch in the yard (`ON_WATCH`): sight 11 m and 100 degrees, hearing 7 m, tall walls hide.
- **Skills on from the start:** `guard` (sentries), `patrol` (patrols), `listen` (a sound nobody in sight explains:
  turn to it and go), `track` (go to where it last saw you).
- **Taught at the alarm:** `hunt`, `advance`, `flank`. Forgotten again when it settles.
- **(new) Unarmed, and "caught":** today every hostile in the yard fires. A keeper needs a way to end the night by
  reaching the visitor and nothing else.
- **What a visitor reads of a keeper** (the lessons' D142, D168, D169): its face says its state (calm, a question,
  an alarm); one of them at a time says a short line ("Who's there?", "Must have been the wind."); and whatever the
  visitor is looking at, the fair's lamps coming up is the alarm. A keeper turning toward a noise turns its head
  first, so there is a moment to move.

## What the world's own code tells the director

The director asks nothing; the world raises events. Each is defined here so the level runner and the world's page
mean the same thing.

| Event | Raised when | About whom |
|---|---|---|
| `night` | a night begins; its `value` is the night's number | |
| `seen` | a keeper has had the visitor in sight for 0.6 s unbroken, and no keeper had at the moment before | that keeper |
| `lost` | no keeper has had the visitor in sight for 20 s (the world's own clock, started again at every `seen`) | |
| `heard` | a noise within a keeper's hearing, at most one every 3 s: a dart of the visitor's coming to rest (`kit.play.onLanded`, `mine`); the visitor running; in a headset a step longer than 3 m | the nearest keeper that heard |
| `took` | the visitor is within 1 m of the lantern and takes it (`take`: grip, F, click or tap) | |
| `out` | the visitor is within 1.5 m of the way out | |
| `caught` | a keeper is within 1.2 m of the visitor with sight of them | that keeper |

Sight and hearing are the arena's own (what a body itself knows, never where the visitor really is). The visitor
is a body in the arena, as the yard's player is: the world's page moves that body to where the visitor is, the arena
decides who sees, hears and reaches it, and the world raises what it decided as these events. **A dart is the visitor's one tool:** it harms nobody here, and where it lands is a noise.

**What the world can be asked to do, by name:** `newNight`, `sendSentry` (`post`), `sendPatrol` (`route`),
`sendSquad` (`size`, `gate`), `lamps` (`on`), `endNight` (`won`).

## The director's rules, in today's format

```ts
export const NIGHT_ROUND: DirectorDecl = {
  id: "the-night-round",
  rules: [
    // ---- Who is on tonight.
    { id: "first-night", when: "begin", do: [{ call: "newNight" }] },
    { id: "count-night", when: "night", do: [{ count: "night", add: 1 }, { count: "alert", set: 0 }, { flag: "inSight", set: false }, { flag: "taken", set: false }, { call: "lamps", with: { on: false } }] },
    { id: "night-1", when: "night", if: [{ value: { is: 1 } }], do: [{ call: "sendSentry", with: { post: "bandstand" } }, { call: "sendPatrol", with: { route: "ring" } }, { tell: "One keeper at the bandstand, one walking the green." }] },
    { id: "night-2", when: "night", if: [{ value: { is: 2 } }], do: [{ call: "sendSentry", with: { post: "bandstand" } }, { call: "sendSentry", with: { post: "north" } }, { call: "sendPatrol", with: { route: "ring" } }, { call: "sendPatrol", with: { route: "midway" } }, { tell: "Two keepers posted, two walking." }] },
    { id: "night-3-on", when: "night", if: [{ value: { atLeast: 3 } }], do: [{ call: "sendSentry", with: { post: "bandstand" } }, { call: "sendSentry", with: { post: "north" } }, { call: "sendSentry", with: { post: "gallery" } }, { call: "sendPatrol", with: { route: "ring" } }, { call: "sendPatrol", with: { route: "midway" } }, { call: "sendPatrol", with: { route: "back" } }, { tell: "Three keepers posted, three walking." }] },

    // ---- Heard: the one who heard goes to look (its own `listen`), and the fair is calm again in fifteen seconds.
    // `listen` takes the keeper to the sound; `guard` and `patrol`, still learned, take it back by themselves.
    { id: "heard", when: "heard", if: [{ count: "alert", atMost: 0 }], rest: 6, do: [{ count: "alert", set: 1 }, { raise: "back-to-rounds", after: 15 }], why: "a noise nobody in sight explains" },
    { id: "back-to-rounds", when: "back-to-rounds", if: [{ count: "alert", atMost: 1 }], do: [{ count: "alert", set: 0 }] },

    // ---- Seen: that keeper comes; six seconds in sight is the alarm.
    { id: "in-sight", when: "seen", do: [{ flag: "inSight", set: true }, { count: "seen", add: 1 }] },
    { id: "seen", when: "seen", if: [{ count: "alert", atMost: 1 }], do: [{ count: "alert", set: 2 }, { forget: ["guard", "patrol"], from: "who" }, { teach: "hunt", to: "who" }, { tell: "A keeper has seen you. Get out of sight." }, { raise: "alarm-check", after: 6 }] },
    { id: "alarm", when: "alarm-check", if: [{ flag: "inSight" }, { count: "alert", atMost: 2 }], do: [{ count: "alert", set: 3 }, { forget: ["guard", "patrol"], from: { tag: "keeper" } }, { teach: ["hunt", "advance", "flank"], to: { tag: "keeper" } }, { call: "lamps", with: { on: true } }, { tell: "The alarm is up." }, { raise: "guard-room", after: 5 }], why: "six seconds in plain sight" },
    { id: "guard-room", when: "guard-room", if: [{ count: "alert", atLeast: 3 }], do: [{ call: "sendSquad", with: { size: 2, gate: 0 } }] },

    // ---- Lost: twenty seconds unseen, and it settles.
    { id: "lost", when: "lost", do: [{ flag: "inSight", set: false }, { count: "alert", set: 0 }, { forget: ["hunt", "advance", "flank"], from: { tag: "keeper" } }, { teach: "guard", to: { tag: "sentry" } }, { teach: "patrol", to: { tag: "patrol" } }, { call: "lamps", with: { on: false } }, { tell: "They have gone back to their rounds." }] },

    // ---- The lantern, and the way out.
    { id: "took", when: "took", do: [{ flag: "taken", set: true }, { tell: "You have the lantern. Out the way you came." }] },
    { id: "took-late-nights", when: "took", if: [{ count: "night", atLeast: 3 }], do: [{ call: "sendSentry", with: { post: "gallery" } }, { call: "sendPatrol", with: { route: "midway" } }], why: "from the third night the way out is watched once it is gone" },
    { id: "out", when: "out", if: [{ flag: "taken" }], do: [{ call: "endNight", with: { won: true } }, { raise: "next-night", after: 6 }] },
    { id: "next-night", when: "next-night", do: [{ call: "newNight" }] },
    { id: "caught", when: "caught", do: [{ call: "endNight", with: { won: false } }, { tell: "Caught. The night starts again." }] },
  ],
};
```

**Where today's format bends, and which of the five additions would straighten it:**

| Here | Today's way round | With |
|---|---|---|
| `alarm` needs "still in sight after six seconds" | a flag the world's `seen` and `lost` keep; but `lost` is twenty seconds late, so a visitor who broke sight at second two is still alarmed at second six unless the world also raises a `hidden` event | `ask` ("inSight", answered by the world when the rule is tested) |
| `lost` is "twenty seconds unseen" | the world keeps the clock and raises `lost` itself, since a raised event can't be taken back when the visitor is seen again | `since` (a clock from the last `seen`) and `cancel` |
| `heard` and `seen` both pull a keeper off its round | two rules | `any` |
| `back-to-rounds` fires fifteen seconds after a noise even if the visitor was seen meanwhile | the `alert` count guards it | `cancel` |
| The routes of a night | a rule for each night | `chance`, seeded: a night draws its routes, and a run replays |
| "The way out is watched once the lantern is gone" | a second rule on `took` keyed on the night | fine as it is |
| A keeper sent back to its own post or route | each keeper its own tag ("round-north"), since a later event has no `who` | `who` on a raise (`who: "who"` or an id), which the agents session will add with the five |

## With others in the room

Every visitor's page runs its own keepers (`agents-7-shared-and-always-on`, asked). Two friends in the Fair at
night see each other creeping and each a different set of keepers. From the visitor's side that is still worth
having: keep the room open, say plainly on the board that each has their own night, and let friends watch and talk.
It becomes one shared night when an agent can be shared.

## What is missing, and whose

- **The keepers reaching a world of ours at all:** one built module vendored like the kit's files, and the owner's
  word on its licence and place (the orchestrator has asked him). The agents session; the NSWP builder.
- **The level as data and a runner for it** (gates, posts, routes, start, goal, out). The agents session, after the
  music.
- **Unarmed keepers and `caught`.** The agents session.
- **A phone's budget** for six keepers and a squad. The agents session's measures say the yard is still over it.
- **The same ground by day and by night** is a second level of one world (`levels-in-one-world`, asked) or a second
  world behind a door. The kit; question 1.
- **Taking the lantern in a headset** needs a named thing selected there, or a thing to grab (the studio page's
  gap 4). The kit.
- **The lantern carried out as an item for every world** is a prize (`items-given-and-won`, asked).

## Questions

For the agents session:

1. The Fair after hours, or a place of its own? I recommend the Fair: one ground, two games.
2. Does a keeper see a visitor crouched close behind low cover? `src/arena/map.ts`'s sight takes `crouched`; I did
   not read how.
3. Is a visitor a body in the arena (as the yard's player is), so that sight, hearing and `caught` are the arena's
   own, or does the world's page work them out and tell the arena?
4. A headset's step is a jump of up to several metres. Is a body that moves that way seen and heard sensibly, or
   should the world walk the visitor's arena body along the step?
5. Can a raised event keep its `who`, so one keeper is sent back to its own round?
6. Is `listen` enough for "goes to look and comes back", or does coming back need `guard` and `patrol` taught
   again, as written here?

For the orchestrator:

7. Is a second level of the Fair mine to graybox by hand (unload and build, in the world's own code) before
   `levels-in-one-world` is designed? I recommend yes for a graybox, written down as an incident.

## Answered by the orchestrator, 2026-12-08

7. **Yes:** the worlds session graybox a second level of the Fair by hand (unload and build, in the world's own
   code) before `levels-in-one-world` is designed, and write down what it met as an incident for that design.
   Decided on the owner's word of 2026-12-08 to take the recommendation where it is best for visitors and builders.

## Answered by the agents session, 2026-12-04 (from its main, 66680be)

1. **The Fair after hours: agreed.**
2. **A finding: today a keeper sees a visitor crouched behind low cover.** Sight is blocked only by tall walls
   (`src/arena/map.ts`); low cover stops shots. For stealth that is a gap. The mend is small (`sees()` treating a
   crouched body close behind low cover as hidden from beyond it; `behindCover` exists), and the agents session
   builds it with the keeper level.
3. **The visitor is a body in the arena,** so seen, heard and caught are the arena's own. Written in above.
4. **A headset's step is seen rightly and makes no sound:** footsteps are sounds moving fighters make, and a body
   put somewhere made none. Agreed: the world raises one noise where the step lands. So the table's "a step longer
   than 3 m" stands, as the world's own event.
5. **A raised event does not keep its `who` today.** Coming with the five additions; until then a keeper has a tag
   of its own.
6. **`listen` is enough** for going to look and coming back, while `guard` and `patrol` are still learned. The
   rules above no longer take them away on a noise; they are taught again only after `seen` took them.

Question 7 is the orchestrator's and is open.

## Not seen by anyone

All of this is design from reading. No keeper has walked this map, no rule here has been run or checked with
`checkDirector`, and the numbers (0.6 s, 6 s, 20 s, 1.2 m) are first guesses to be played.
