# The worlds studio: what a maker has today, and three experiences to build next

**For:** the owner's ask of 2026-12-04: "Id like to set up a new agent for developing worlds and gameplay and level
design. It should understand our kit and our NCP/AI agent system. Our director system and our item systems. And
anything else it might need to know about. And be good at using our tools and processes to make experiences for us."
**By:** the worlds session. **State:** a draft with questions (rule 13: nothing is built from the proposals until
they are answered; the graybox of the first pick is local only). Names in it are working names until given.

**How it was made.** Read, not run: the kit at main 1639d3cb (0.126.0), the guides and the plugin's skills, the Arcade
and the Grove end to end, `sites/shared/world.ts`; the agents repository at its origin/main 1c71ae0 (2026-12-04), read
with `git show`, never switched; the template at its main 208af0a. Three readers summarized the long pages for me
(`agents-lessons.md`, `controls-kit.md`, the agents repository); what I checked in the source myself is marked
**(read)**. Sections 1 to 5 were written before anything was run; section 7 is the graybox of the first pick, built after.

## 1. The kit: what a maker has

A world of ours is one call, `startWorld(config)` (`sites/shared/world.ts:442`), with a `build(kit)` that models the
place and may return `update(t, dt)`, `canStand(x, z)` and `hideFromPreview` (`WorldHandle`, line 116). A stranger's
is the template's `buildScene(ctx)` in `src/scenes/` (its `README.md`, `RULES.md`). Both are given the same
`Controls`. The Arcade (`sites/arcade/src/main.ts`, 201 lines) is a whole game made this way; the Grove
(`sites/grove/src/main.ts`) a whole place.

| What | Where it lives | How a maker calls it |
|---|---|---|
| **The scene** | `nswp-sdk/home` (`packages/sdk/src/mesh.ts`, `models.ts`) | `kit.builder` (`box`, `lathe`, `sweep`, `line`, `panel`, `quad`), one mesh for everything still; `addBench`, `addLamp`, `addTree`, `addCrystal`, `addTable`, `addWall`, `addPlinth`…; `kit.alloy()`, `kit.halo()`, `kit.sign(heading, text, at)`. Budget: about 100,000 triangles, 50 draw calls, four lights, no shadows (the template's `RULES.md`) |
| **Where a visitor may be** | `WorldConfig` (`world.ts:124`) | `reach` and `middle` (a circle), `canStand` on top; the floor is the plane y = 0. `entryPoints`, each at least eight places a metre apart (the build checks, `scripts/build-sites.mjs:58`) |
| **Moving, in the four ways** | `docs/controls-in-every-mode.md`; core `PLAYING_WAYS` | Nothing to call: headset (point and step, snap turns), intense desk, casual desk, touch. `controls.moving()` and `onMoving` say which, for laying a place out. Never said to the room |
| **What a player means** | core `MEANINGS`, `MEANING_TABLE` (`packages/core/src/meanings.ts`) | `controls.means([{ meaning, says, things }])`, then `on`, `is`, `mean`, `done`. Never a key. A click or a tap on a named thing gives its meaning (walked to first past 2 m; 200 things a meaning) |
| **More than walking** | the same guide, "Offering more than walking about" | `controls.offer({ pad, intense, says })`: the phone's stick with Fire, Reload and Crouch, or the intense way at a desk; the visitor takes it or not; none in a headset |
| **A round** | `docs/a-game-with-items.md`; `docs/examples/a-round.ts` | A round is the world's own code. `controls.setPlaying(true)` steps the bar aside, `controls.say()` says a line (shown low in view in a headset too) |
| **The menu and the bar** | `docs/controls-kit.md`, "Adding to it" | `controls.addSection({ id, label, icon, note })`, `controls.add({ id, section, label, short, act, hotbar })`. Six bar keys of a world's own; a tab id of at most 12 lowercase letters. `quiet: true` for a game |
| **Keeping clear of the bars** | the controls guide, "Keeping clear" | `controls.cover()`, `onCover`, and `--nswp-cover-top` and the rest as CSS variables |
| **Rooms and people** | NSWP-06; `createPresence` in the page | Nothing to call: Join, voice, the Docent as everyone's body, chat, shared music (`sharedMusic`). At most 8 in a room, peer to peer; rooms fill one at a time as "Lobby 2" |
| **Doors and travel** | NSWP-02, -03; `skills/doors-and-announcing` | `doors: [{ to, label, position }]` to a name in `sites/sites.json`; a hall of doors with `kit.useHall`. Every way out is a door through the Airlock |
| **Items held and worn** | NSWP-17; `docs/making-an-item.md` | The world's rule, `items`: nothing, `"allowed"` (drawn, held) or `"play"` (working). `items_only`, `items_refused`. One thing held, one hat worn |
| **Items in play** | `packages/sdk/src/world-play.ts` **(read)** | `kit.play` (only under `"play"`): `onLanded(fn)` with `on`, `object`, `who`, `by`, `mine`, `at`; `supply` and `refill`; `sentBy`; `bodyHolds(body, item)` and `sendFor(id, { at })` for a world's own bodies, 32 at most |
| **A thing offered** | `world.ts:106` | `itemsOffered` (and `items_offered` in world.json; the build checks they agree), then `kit.offerItem(thing, item)`: one press, held and in the bag |
| **A thing to grab in a headset** | `packages/sdk/src/input.ts:40` **(read)** | `kit.grabbable(object, { release: "throw", strikes, onStrike, blocks, onBlock, onGrab, onRelease })`. Local: nobody else sees it |
| **Sounds** | `WorldConfig.sounds`; `sites/<world>/sounds/` | The kit's cues by `kit.sound("grab" | "drop" | "notice" | "press" | "land")`; a world's own files for a cue, and its own music |
| **Scores** | NSWP-15; `world.ts:73` | `boards: [{ id, title, order, format }]`, `kit.scores.record(board, n)`. Kept on the device; posting is the visitor's own press |
| **Achievements** | NSWP-16; `world.ts:79` | `achievements: [{ id, title, about, hidden }]`, `kit.achievements.earn(id)` |
| **Saves** | NSWP-12 | `worldSaves()` from `nswp-sdk/three`: `load()`, `save(text)`, 32 KB, with their account when signed in (the Arcade's best time) |
| **Panels** | `world.ts:98` | `kit.panel(content, place)`: a note, a picture or a video in a frame |
| **A world's HUD** | not in the kit | A sign in the world (`kit.sign`), a said line, or the world's own drawing over its page, kept clear with `cover()` |
| **Levels** | not in the kit | By hand: unload and build, in the world's own code (`docs/backlog/levels-in-one-world.md`) |

**Looking at it.** A trial serves a build to a scripted Chrome at a made-up private address with the build's own
content rules, everything else refused, so it needs nothing running (`trials/world-play.mjs` is the pattern;
`trials/lib.mjs` has `siteRules` and `SHOTS`). Desk 1100×700, phone 390×844 with touch, headset by `iwer`'s made-up
Quest 3. `npm run trial -- trials/<name>.mjs` takes the machine's lock. `window.__nswpTest` and `kit.note(key, value)`
are how a trial reads a world. The local sites service serves `main` only; a branch's world is looked at by a trial.

## 2. The agents system: what a maker has

All of it is in `nswp-agents` (private, no licence, nothing packaged). **A world outside that repository can import
none of it today** (`docs/INTO-THE-KIT.md` there, 2026-12-03: "Nothing here has been moved"; our
`docs/backlog/agents-for-world-builders.md`). The playground reaches it through a build alias inside that repository.

| What | Where (in `nswp-agents`) | What it gives |
|---|---|---|
| **Two kinds of agent** | `src/embed/agent.ts:309` (`startAgent`); `src/arena/sim.ts` (`Arena.add`) | A room agent acts in a declared world (`WorldDecl`); an arena fighter acts on an `ArenaMap`. A level with both is authored twice |
| **Bodies** | `src/docent/rig.ts`, `docs/BODY-FROM-A-MODEL.md` | The Docent, or simple walker limbs. Near, 0.3 ms a frame each at a phone's pace; far, 0.03 ms |
| **What an NPC perceives** | `src/world-decl.ts:150` (`Senses`); `src/arena/sim.ts:36` | Sight by range and angle, hearing by range, walls of 1.5 m hide. A fighter: 30 m, 110°, hears 10 m, and remembers where it last saw you |
| **What it can do** | `src/skills/room-skills.ts`; `src/arena/skills.ts`; `docs/SKILL-LIBRARY.md` | Rooms: walk, come, follow, pick up, hand over, put on, use, sit, look, wave, report. Fighters: about 60 switches (advance, flank, cover, peek, guard, patrol, hunt, fall back, ask for cover, give rounds…) |
| **Skills as data** | `docs/declared-skill-format.md`; `src/skills/published/` | Two of 69 are data: `shooting`, `taking-cover`, and their set `fighter-basics` (published 2026-12-04). A world pins a set in its world.json. The carried set is checked and logged; the yard's hostiles still run the code skills |
| **A declared world** | `docs/declared-world-format.md`; `src/worlds/example-shed.json` | A square flat floor (3 to 20 m half-width), walls, a door as a wall with `openWhen`, things with words, state, seats and functions |
| **The director** | `src/world-director.ts`; `src/directed.ts` | Rules as data: `{ id, when, if, once, rest, do }`. It hears events (`happen`), counts and flags, and acts: `teach`, `forget`, `play`, `raise` (after a time), `call` (a method of the game), `tell`. To all, to who did it, by id or by tag. 200 rules at most. (`src/director.ts` is another thing: one agent's mind tied to its body) |
| **A game on it** | `src/games/waves/game.ts` (`WaveGame`), `director.ts`, `watch.ts` | Waves of n + 1 hostiles in squads, three lives, no win. `WATCH_DIRECTOR` is sentries, a patrol and an alarm. A second level came from a rules file alone (D189 to D193) |
| **Talk** | `src/dialogue.ts`; `src/games/cafe/talk.ts` | Branching conversations as data, with conditions, effects, a quest log and a save for each visitor |
| **Tiers** | `docs/ARCHITECTURE-NOW.md` | Rules are free and need no key; a quick model for near-ties and a chat model for talk are paid. Everything in the playground runs with no key |

**At scale** (their measures, D212, D218, D209): 20 fighters step in 1.75 ms, 50 in 13 ms, 100 in 33 ms; what each
sees of the others grows with the square of how many. At a phone's pace the playground is still over its budget in
all four of its places. Never tried on a real phone or headset.

**With others in the room: every visitor's page runs its own agents.** Two visitors see each other and not each
other's NPCs or fights (`agents-7-shared-and-always-on`, asked; `worlds-with-their-own-server`, asked).

## 3. The items system: what a maker has

- **An item** is a signed note (kind 37303) naming files by hash: a GLB, sounds, a small script
  (`protocol/17-items.md`). It says what it is as data: `sends` (speed, stick, spread), `rounds`, `effects` (takes
  health), `clips`, `grip`, `carry`, `muzzle`, `tints`. Its script runs boxed, for its carrier only, and never learns
  of a hit. A hat is wearable, fits the head, 100 KB and 800 triangles at most, no script.
- **Making one:** `nswp make-item`, `nswp validate --model`, `npm run try-item` in the template, `nswp sign-item`,
  then publishing, which is the maker's own step (`docs/making-an-item.md`). Ours are described by
  `scripts/make-items.mjs` into `sites/items/items.json` (six) and `hats.json` (twelve), and signed by the
  orchestrator through `scripts/sign-as.mjs`.
- **Offering one:** `items_offered` and `kit.offerItem` (section 1). Guests hold items too.
- **Where files come from:** today the viewer's own list of hosts, by hash; about to be each maker's own site
  (`docs/plans/item-files-from-their-makers.md`).
- **What is said to the room,** and only this: a thing sent, a thing that reached someone (on their own say), what
  someone did, health, an item's colours.

## 4. Missing or awkward for making a game

Checked against `docs/backlog/game-worlds-kit-gaps.md` and `docs/a-game-with-items.md`, "Where the kit stops".
**Known** means already written there; **new** means I did not find it written. The new ones are from reading; each
goes into `game-worlds-kit-gaps.md` as an incident only when the graybox meets it.

| # | What | Whose | Known or new |
|---|---|---|---|
| 1 | **Nothing of a world's own is said to the room.** A target that falls, a round's count, an NPC: each page's own. Two people at one stall don't see the same targets | the kit and the protocol (`shared-physics`, `worlds-with-their-own-server`) | known |
| 2 | **No agents for a world outside the playground.** Nothing to import; two map formats; flat square floors | the agents session, the NSWP builder (`agents-for-world-builders`) | known |
| 3 | **A throw at a casual desk and on a phone is not built** (drag, swipe). A thing to grab is a headset's only | the kit (`intent-in-every-mode`) | known |
| 4 | **A thing a world names for a meaning is not selected in a headset.** The click's handler stops while presenting (`sites/shared/world.ts:1208`) **(read)**; a headset has `grabbable` and the menu. So "press the bell to start" has no headset way but walking into a ring | the kit | new; to be seen in the made-up headset |
| 5 | **A world's code can't ask what its visitor holds or wears.** The page's presence has `holding` and `wearing`; `WorldKit` hands neither on. A stall can't say "pick up the blaster first" | the kit (`sites/shared/world.ts`, the template's `ctx`) | new |
| 6 | **No prize.** `offerItem` is a thing anyone may take; a world can hold it back until its own rule is met, but nothing proves it was won | the kit (`items-given-and-won`) | known |
| 7 | **No HUD of the kit's look, and none in a headset** | the kit (`a-worlds-hud`) | known |
| 8 | **The plugin's skill says less than the kit does.** `plugins/bitportal-kit/skills/a-game-with-items/SKILL.md:14` says a world can't hear where a shot landed, give supply or have its bodies fire; `kit.play` has done all three since PR 848, and the template's `RULES.md` lists `ctx.play`. `skills/controls-in-every-mode/SKILL.md:123` says the phone's stick is not built; the guide says it is. An agent that follows the skill builds the lesser game | the NSWP builder (`plugins/`) | new |
| 9 | **What a hit does to a person is the kit's rule** (five of health, down three seconds) "where the world has no rule of its own"; I did not find how a world gives its own | to ask the builder | open |
| 10 | **A new world of ours is not only its folder.** It builds only with a line in `sites/sites.json`, and `scripts/served-sites.mjs` and `sites/vercel-projects.json` name the worlds one by one | the orchestrator's to say | new, small |
| 11 | **The director can't ask where anyone is, what state a thing is in, or what time it is; no "or", no chance** (the reader's judgement of `world-director.ts`) | the agents session | new; theirs to answer |

## 5. Three experiences worth building next, ranked

Each starts from what a visitor would do there, then what it needs.

### First: The Fair (working name)

- **The fantasy:** a night fair that is always open. Win a hat at the stalls and wear it everywhere.
- **The loop:** walk the midway, pick a stall, play a round of thirty seconds, see the stall's board, beat the prize
  line, take the prize from the shelf, put it on, go again or go and show it. A minute a turn.
- **The stalls,** three to begin: a shooting gallery (the dart blaster every visitor is offered; targets that pop
  up, cross and drop); cans to knock down (a ball thrown); a lantern chase round the green (the Arcade's game, on
  foot). In the middle a bandstand with the room's music, benches and the boards.
- **In a headset:** the blaster in the hand and the trigger; the ball taken with the grip and thrown with the arm,
  which is the best the fair gets. Counters at 1 m, targets 4 to 7 m off, boards in the world and readable from the
  counter. Everything reachable by pointing and stepping; nothing moves the view.
- **At a desk:** intense, the mouse fires; casual, a click on a target fires at it. The ball is a press on a can
  until the kit has a desk's throw (gap 3).
- **On a phone:** tap a target; the stick and the Fire button are offered at the gallery (`controls.offer`).
- **Alone:** a board to beat and a shelf of hats to fill. **With others:** everyone sees everyone, their hats, the
  blaster in their hand and their darts in the air, and hears them. They do not see each other's targets fall
  (gap 1): a round is each one's own until a world can say its own words to the room. Friends first on the boards
  comes with "who you follow, read on sign-in".
- **From the kit:** items in play (`kit.play.onLanded`), `offerItem`, `grabbable`, `means`, `offer`, `setPlaying`,
  boards, achievements, saves, shared music. It would be our first world with items in play.
- **From the agents and the director, as its second stage:** a keeper at each stall who calls you over, hands you
  the blaster and says how you did, and fair-goers who stroll, queue and play, so the fair is alive with nobody else
  there. The director's rules pace it (a crowd gathers when someone is on a run). It needs gap 2.
- **As a later stage, the bandstand as a venue** (the owner, 2026-12-04, to the agents session: Docent agents as a
  choir and an orchestra, each with a conductor, as "general skills and reusable elements that anyone can take and
  use in other worlds... a way to do live entertainment"). The Fair's bandstand is built for it from the start:
  - **A stage of declared places:** a conductor's spot and rows of places for performers, as data, so any declared
    set of performers can stand on it.
  - **Ground for an audience:** benches in an arc facing it, room to stand behind them, and nothing between that
    hides the stage from a seated headset.
  - **Each voice heard from where it stands,** so walking round the choir changes what you hear.
  - **A programme board:** what is on and when. A performance that starts by the clock (every quarter hour, say)
    and plays the same from the same start is the same for everyone in the room with nothing said to the room,
    though each page runs its own performers. That is the one way round gap 1 that costs nothing.
  - **A wait that is part of the show.** The parts are made on the visitor's device and kept there, or made once
    by a host for the room (`docs/backlog/live-music-choir-and-orchestra.md`), so the venue has somewhere for
    performers to file in and tune while that happens, and the board says "back in a moment" with the conductor.
  - **What a performance asks of a venue** (the agents session, 2026-12-04; its plan is `docs/plans/live-music.md`
    in its repository):
    - **Places as data,** in the stage's own frame with +z toward the audience: named rows, each with how far back
      and how high (a riser); for each part a row and a span across in metres; one conductor's spot. The world
      places the stage where its bandstand is.
    - **Room:** a choir of twelve is about 7.4 m across and 2.5 m deep with one riser; an orchestra of seven to
      twenty wants another 4 to 6 m in front. Twenty to twenty-five Docents is its working ceiling until a phone
      says otherwise.
    - **Sound:** each performer is its own source at its own place, heard from the visitor's head. The performance
      does this itself; a world gives nothing for it but where the stage stands. (So no kit call is wanted for it.)
    - **The start:** one moment for everyone, corrected on each device against the world's own host's clock; a
      programme is a list of works by id.
- **From items:** the prizes are hats (twelve are made; publishing them is the owner's step). Later a stranger's own
  item as a stall's prize, which is the loop's "shows something".
- **Missing, and whose:** gaps 1, 3, 4, 5, 6, 7 (the kit); gap 2 for the second stage.
- **Size:** M. A graybox in days; three stalls that feel good, with sounds and boards, about two weeks; the keepers
  after the agents reach the kit.

### Second: The Night Round (working name)

- **The fantasy:** after closing, slip past the keepers, take the lantern from the strongroom, and get out unseen.
- **The loop:** watch a patrol from the dark, move between low cover, wait, take the thing, leave. Seen, the alarm
  rises by steps and falls again if you lose them. A run is five minutes; the board is the time and how often you
  were seen; the next night has one more keeper and a changed route.
- **In a headset:** this is where it is best: you crouch behind a crate with your own knees and lean to look.
  **At a desk:** Ctrl to crouch, the intense way offered. **On a phone:** the stick and the Crouch button; nothing
  to aim.
- **Alone:** it is a game for one. **With others:** each page runs its own keepers (section 2), so two friends in
  the room would each see different guards. Until an agent can be shared (`agents-7`), it should be played alone,
  and say so on its door.
- **From the agents and the director, as its whole game:** sentries, a patrol and an alarm are `WATCH_DIRECTOR`
  today; guard, patrol, hunt, search and "investigate a noise" are skills that exist; the director raises and rests
  the alarm, calls a second patrol, and teaches the keepers a new skill each night. A level is a map and a rules
  file. A dart at a wall as a noise to draw a keeper off uses `onLanded`.
- **From the kit:** crouch, `means`, `offer`, a board, saves for the night reached. **From items:** the lantern
  taken out is an item offered at the end, carried to every world.
- **Missing, and whose:** gap 2 above all; gap 11 (a rule that can ask where the visitor is); low cover, posts and
  routes declared in a map a world outside the playground can write. Built either in the playground by the agents
  session from a level and rules I write, or as the first world outside it once `nswp-sdk/agents` exists. I would
  rather be that first outside user: it is the test `agents-for-world-builders` needs.
- **Size:** L, most of it not mine.

### Third: The Lantern Trail (working name)

- **The fantasy:** something is hidden in every world, and what you find in one opens something in another.
- **The loop:** a clue on a sign, a walk through a door, a look round a place you had no reason to look round, a
  thing found and taken (into the bag), carried to the world where it fits. Seven worlds, seven finds, an ending in
  Cyberspace or the Observatory.
- **Every way of playing:** walking, looking and one press; nothing to aim. The gentlest of the three on a phone.
- **Alone or with others:** both, and it is better walked together; "a private room travels" (opened up for
  visitors, not built) is what keeps a group together through a door.
- **From the kit:** doors, `offerItem`, achievements in each world, saves. The bag is what carries the story
  between worlds, which no other platform has.
- **From the agents:** little; a guide who walks with you is `agents-8`, far off.
- **Missing, and whose:** gap 5 (a world must know what is held to open for it); proof of a find
  (`hidden-items-easter-eggs`); achievements across worlds (NSWP-16, proposed). It writes in every world's
  `main.ts`, so each file is said first.
- **Size:** M, nearly all content.

### Which first, and why

**The Fair.** It is the one a visitor can enjoy the soonest and come back to; it is a place to be with other people
the day "arrive in the room" lands; and it can be built now from the kit alone, as a stranger would build it, so
every place it stops is a real incident for `game-worlds-kit-gaps.md`. It gives hats and a stranger's item somewhere
to be wanted, which serves the loop. The Night Round is the better game, and waits on the agents reaching the kit;
designing its level beside the agents session can start at once.

Looked at and left: the murder in a house (`twelve-games`, game 3) is the strongest use of talk, and is mostly
writing; it fits after the Night Round has brought agents into a world of ours. Team games with people against
people wait for someone who holds the truth.

## 6. Questions

For the orchestrator, with my recommendation:

1. **The order.** Fair, then the Night Round's level with the agents session, then the Trail. Recommended as
   written.
2. **Is a world's own trial mine to write** (`trials/fair-look.mjs`, pictures in the three ways)? `trials/` is in
   neither list of my brief. Recommended: yes, a world's own trial with its world.
3. **`sites/sites.json`.** The graybox needs a line there to build. It is on a local branch only. Recommended: mine
   to add for a new world, said in the PR, since a release then deploys whatever is listed.
4. **Gap 8** (the skill that says less than the kit): a line to the NSWP builder now, since strangers' agents read
   it today.
5. **Gap 9:** does a world have a say over what a hit does to a person?

For the owner, through the orchestrator, when the graybox can be stood in:

6. **The world's name and address.** Recommended: "The Fair", `fair.bitblocks.network`: plain, like the Grove and
   the Arcade. It costs a new host project, his word.
7. **Darts between visitors at the fair.** With items in play a visitor's dart reaches another visitor (five of
   health, down three seconds). Recommended from the visitor's side: leave it on; it is a fair and the darts are
   foam, and a visitor who wants none of it can leave the room. To be asked only once he has stood in it.
8. **Hats as prizes** need the twelve hats published, which is his step already (`docs/backlog/hats.md`).

**Answered by the orchestrator, 2026-12-04:** 1, agreed, and put to the owner with the Fair as the
recommendation. 2, a world's own trial is mine (`trials/<world>-….mjs`, sealed, no pictures in commits). 3, the line
in `sites/sites.json` stays on my branch; the PR that lists the Fair there, in `scripts/served-sites.mjs` and in
`sites/vercel-projects.json` is the last one, after the owner's yes. 4, passed to the NSWP builder. 5, and gaps 4
and 5, passed to the builder as questions; gap 11 answered by the agents session (the director's conditions are as
read; `ask`, `since`, `any`, `cancel` and a seeded `chance` are coming). 6 to 8 go to the owner when the graybox can
be stood in. The Night Round's page is `docs/plans/worlds-night-round.md`.

## 7. The Fair's graybox, as built the same day

On the branch `worlds-fair-graybox` (ab3ce7da), not for main: `sites/fair/` (a gallery of ten targets played with
the blaster in hand, six cans and three balls, a prize shelf, a green with benches, doors to the Arcade and the
Grove), a line in `sites/sites.json`, and `trials/fair-look.mjs`. Plain shapes, no sounds of its own, what is won
kept for the visit only.

- **Seen, in a scripted Chrome under the build's own rules, sealed:** at a desk, the blaster in hand, a real click
  on a target starts the round and is counted as a hit by `kit.play.onLanded`; a real click on the middle can lobs a
  ball and the three cans that stood on it fall too; on a phone-sized touch screen a real tap does the same; in a
  made-up Quest 3 a session starts and the gallery, the cans and the shelf are drawn and their boards readable.
  `npm run trial -- trials/fair-look.mjs`: three runs, exit 0, 1, 0, nine checks each. The second run's one
  failure was a round that started with no dart counted; the trial then clicked only targets that were up and
  still. Why that run's first dart, at a target standing still, did not count is not known.
- **Not seen by anyone:** a throw in a headset (not even made up: the balls were never taken); the trigger firing
  at the gallery in the made-up headset; the phone's stick and Fire button at the gallery; a prize being won and
  taken; two visitors at once; a real phone; a real Quest.
- **What it met in the kit** is in `docs/backlog/game-worlds-kit-gaps.md`, "what the Fair's graybox met".

## 8. From reading only

Sections 1 to 5 are from reading. The agents repository was read at its origin/main as this machine last fetched
it. Gaps 4 and 9 are a reading of the source and may be wrong.
