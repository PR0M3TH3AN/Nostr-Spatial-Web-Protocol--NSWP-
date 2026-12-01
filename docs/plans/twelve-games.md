# From the playground to real games: twelve games, the layers under them, and a sheet for each

**For:** `docs/backlog/twelve-games.md` (the owner, 2026-11-30). **By:** the
orchestrator. **State:** a plan to choose from. Nothing here is built, and
nothing is briefed. Names in it are working names until given (rule 11).

## The short answer

Yes. The playground has shown the three things real games need from agents:
skills that are general (items never seen before, D140), skills that add up
(sixteen of eighteen hold with every other one on, D146), and a body with
human limits (D151, D154). What the twelve games need beyond that is not
mostly more skills. It is **nine layers the skills stand on**, each needed by
several games. Build a layer once, in the smallest game that needs it, and
every later game gets it.

## What exists today (the playground, `docs/plans/agents-lessons.md`)

- **Skills, about 60 of a list of 90:** seeing, hearing, tracking and
  searching (the hide game); finding a way and walking it; opening, carrying,
  equipping and operating things; a full set for a firefight (engage, aim,
  lead and arc, cover, reposition, reload, swap, seek ammo, fire discipline,
  press the advantage, disengage, dodge, evade, keep your head); talking,
  following, handing over.
- **A body:** the Docent, walking, sitting, reaching, holding by grips, looking,
  with strain and nerve. The walker takes any number of legs.
- **Data, not code, for:** worlds and their things, items and their flight,
  skills, scripted scenes (D141), branching conversations with a quest log and
  a save for each visitor (D147), baked lines (D148).
- **Three tiers:** NPC (rules, free), Cast member (a model as the voice),
  Companion (memory across worlds).

## The nine layers

| # | Layer | What it is | Games that need it | Today |
|---|---|---|---|---|
| 1 | **Bodies with abilities** | Every body says what it can do (`walk`, `run`, `jump`, `climb`, `crouch`, `hold`, `aim`, `strike`, `sit`, `operate`, `swim`, `fly`, `see`, `hear`). A skill says what it needs; it applies to any body that has those. | all | The Docent only; the walker takes other legs |
| 2 | **Levels** | Ways between floors (stairs, ramps, lifts, ladders, jump pads), areas with names, places the world marks (cover, fall-back, spawn, objective) | 1, 2, 3, 6, 10, 11, 12 | One floor; cover and fall-back points marked |
| 3 | **A match** | Teams, rounds, scores, spawns, a clock and how it is won, as data; a director that runs it | 1, 4, 5, 7, 10 | Rounds in the arena's own code |
| 4 | **Someone who holds the truth** | One place decides hits, scores and what changed for everyone, when more than one person plays | 1, 4, 7, 10 with friends; shared story anywhere | Not built (`worlds-with-their-own-server`); rooms are peer to peer |
| 5 | **Things that move as things do** | Weight, rolling, knocking over, throwing, falling | 5, 4, 7, 12; a little everywhere | Shots fly under gravity; nothing else |
| 6 | **Vehicles** | A thing with seats and controls that a body sits in and operates; the vehicle is its own body with its own skills (drive, fly, dive), driven by whoever holds the controls | 7, 8, 9, 11, 12 (a pod) | Sitting, grips and "operate" exist; no vehicle |
| 7 | **Close work and powers** | Strikes with reach, arc and time; blocking; bows; spells as things sent with effects; effects beyond health (slow, burn, stun, heal) | 6, 10, 12, 2 | Shots and `health` only |
| 8 | **A director** | Something above the agents that paces a game: waves, a hunt, a story's beats, traffic. It gives hints and sets scenes; agents still act by their own senses and skills | 2, 3, 6, 10, 11, 12 | Scripted scenes and triggers (D141) |

| 9 | **What a player means, in every way of playing** | A game says what a player can mean (`aim`, `use`, `take`, `throw`, `strike`, `steer`, `choose`) and never a key; the kit turns each into a headset first, then an intense desk, a casual desk and a phone. Agents mean things the same way. (`docs/backlog/intent-in-every-mode.md`; the owner, 2026-11-30) | all | Getting about only (`actions.ts`); an item's two presses |

Two more, smaller and wanted by many: **crowds for nothing** (D102: far ones
cheap, near ones full) and **what someone knows and says** (alibis, clues,
lies: the murder mystery's whole game, and a guard's "did you see anyone?").

## Bodies

**The Docent plays the player and every person-shaped agent, in all twelve.**
It is already the player's body (`docent-as-the-player`). What changes from
game to game is dress, not body: paint and finish, a hat, what it holds, and a
world's own re-dressing (NSWP-05 lets a world recast how visitors look). A
zombie is a Docent with a shambling gait, a strike and no hands for guns. A
knight is a Docent with a sword. A driver is a Docent sitting in a kart with
its hands on the wheel by the wheel's grips.

**Other bodies worth making,** each with abilities, a gait and its own skills:

| Body | Abilities | For | Notes |
|---|---|---|---|
| **Docent** (biped, hands) | walk, run, jump, crouch, hold, aim, strike, sit, operate, see, hear | 1 to 12 | Built |
| **Shambler** (a Docent variant) | walk, strike, see, hear | 10 | Same rig, a clip set and paint; cheap enough for a horde |
| **Stalker** (four legs or more, long reach) | run, climb, strike, see, hear, squeeze through vents | 12 | The walker's many legs; one, very good |
| **Beast** (four legs) | run, jump, strike, see, hear, be ridden | 6 | Wolves, a mount |
| **Kart** | drive, be sat in | 7, 11 | Wheels, steering, grip on the road |
| **Aircraft** | fly, be sat in | 8 | Lift, stall, turn rate |
| **Submarine** | dive, be sat in, hear (sonar) | 9 | Slow, blind, all by sound |
| **Drone or turret** | fly or none, aim, see | 2, 12 | A fixed gun; a small flyer |
| **A prop** (any thing) | be still, hop | 4 | A player or agent wearing a thing's shape |

**Skills by body.** A skill names the abilities it needs, and a body without
them is never offered it: Reload needs `hold`; Use Cover needs `crouch` or
`walk`; Drive needs a body with `drive`. Skills that need only `see`, `hear`
and `walk` apply to nearly everything: Track, Search, Navigate, Respond to
Damage, Keep Your Head, Disengage. **One the owner named, to add: Flee**, for
any body hurt with no way to fight back.

## New skills, grouped (beyond what exists)

- **Levels:** Traverse (stairs, ladders, jumps, drops), Hold a Height, Use a
  Lift, Camp and Break a Camp.
- **Match play:** Play the Objective (take, hold, carry, escort), Pick Up
  (health, armour, power), Time a Respawn, Spawn Sense.
- **Teams:** Call Out, Cover a Friend, Revive, Focus Fire, Split and Flank,
  Hold a Door. (Share Knowledge exists.)
- **Close work:** Strike, Block, Parry, Keep Distance, Circle, Draw a Bow, Cast,
  Interrupt a Caster.
- **Driving:** Follow a Line, Brake for a Corner, Overtake, Block, Recover from
  a Spin, Use a Pick-up, Avoid a Hazard.
- **Flying:** Hold Height and Speed, Turn Without Stalling, Chase, Break Away,
  Land.
- **Under water:** Listen (sonar), Run Silent, Stalk by Sound, Fire and Move,
  Hide in Terrain.
- **Hunting:** Stalk, Investigate a Noise, Ambush, Use the Vents, Lose and
  Re-find, Toy with Prey (a stalker's pacing).
- **Horde:** Shamble Toward, Swarm, Break a Barrier, Climb Over.
- **Hiding as a thing:** Pick a Fitting Prop, Sit Where It Belongs, Stay Still
  Under Gaze, Move When Unwatched, Spot What Doesn't Belong (the hunter).
- **People:** Give an Alibi, Lie Consistently, Notice a Contradiction, Accuse,
  Gossip, Trade, Give a Quest, Follow as a Companion, Go About a Day.
- **Everyone:** Flee, Stagger When Hit, Call for Help.

## The twelve, a sheet each

Size is S, M, L or XL of new work on top of the layers. "Alone first" means it
can be played by one person against agents before layer 4 exists.

### 1. Team deathmatch on a many-level map

- **Look and feel:** a bright, fast arena of stacked platforms, ramps, jump
  pads and a lift; two colours, readable silhouettes, loud pick-up glows.
- **Bodies:** Docents in team paint.
- **Items:** dart blaster, disc launcher, a fast repeater, a slow heavy shot,
  a short-range scatter, a long-range single; health, armour, a double-damage
  pick-up; boxes of rounds.
- **Skills:** all the firefight set; new: Traverse, Hold a Height, Pick Up,
  Time a Respawn, Call Out, Focus Fire.
- **Scenes and talk:** none; callouts as barks.
- **Layers:** 1, 2, 3; 4 for people against people.
- **Alone first:** yes, one person and bots on both teams. **Size:** M.
- **Proves:** the arena's skills on a real level.

### 2. One against the world (a corridor shooter with a story)

- **Look and feel:** a research site gone wrong: service corridors, labs, a
  loading dock, a control room; flickering light, alarms, a voice on the
  speakers.
- **Bodies:** the Docent as player; Docent guards and squads; turrets; drones;
  scientists who don't fight.
- **Items:** a tool for the first room, pistol, repeater, scatter, a charged
  shot, thrown charges; key cards, a torch, health and armour stations.
- **Skills:** the firefight set, squad skills, Patrol, Investigate a Noise,
  Flee (scientists); new: Traverse, Hold a Door, Flush Out (charges).
- **Scenes:** the arrival, the accident, a squad breaching a room, a scientist
  opening a door for you, an ambush, the ending.
- **Talk and quests:** short conversations with survivors; a quest log of
  objectives ("restore power", "reach the dock").
- **Layers:** 1, 2, 7 (charges, effects), 8 (a director for pacing).
- **Alone first:** it is. **Size:** L.
- **Proves:** scripted scenes beside rules, squads, a whole level's pacing.

### 3. Murder in a house

- **Look and feel:** one old house at night in a storm: hall, library, kitchen,
  study, conservatory, cellar; warm lamps, long shadows.
- **Bodies:** Docents as six to eight guests and staff, each dressed apart.
- **Items:** the possible weapons (a candlestick, a rope, a knife, a wrench, a
  poker), keys, a letter, a torn page, a wet coat, a stopped clock.
- **Skills:** Go About a Day (each guest's routine), Give an Alibi, Lie
  Consistently, Notice a Contradiction, Gossip, Accuse; Search, Inspect.
- **Scenes:** the dinner, the lights going out, the body found, the gathering
  in the library, the reveal.
- **Talk and quests:** the whole game. Each guest has a branching conversation
  with topics that open on clues found; the murderer and motive are dealt at
  the start from a set, so it replays. The Cast tier lets a player ask
  anything; the NPC tier plays it from options.
- **Layers:** 1, 2, 8; "what someone knows and says".
- **Alone first:** it is; people together later, each with their own notes.
  **Size:** M.
- **Proves:** conversations, clues as flags, agents with secrets.

### 4. Prop hunt

- **Look and feel:** a cluttered, homely place: a toy shop, a kitchen, a
  garage; lots of ordinary things.
- **Bodies:** hiders are props; hunters are Docents.
- **Items:** the hunter's tagger (a few wrong tags cost them), a decoy, a
  whistle the hiders must sound now and then.
- **Skills:** hide and seek's set; new: Pick a Fitting Prop, Sit Where It
  Belongs, Stay Still Under Gaze, Move When Unwatched, Spot What Doesn't
  Belong.
- **Scenes and talk:** none; taunts as barks.
- **Layers:** 1 (a prop as a body), 3, 5 (props that can be nudged); 4 for
  people together.
- **Alone first:** yes, against agent hiders or hunters. **Size:** S to M.
- **Proves:** a body that isn't a person; the hide game grown up.

### 5. Bowling

- **Look and feel:** a small neon alley at night, four lanes, a counter with
  the bartender from the café.
- **Bodies:** Docents as bowlers and the counter hand.
- **Items:** balls of three weights (grips: two fingers and a thumb), pins,
  shoes, a drink.
- **Skills:** Take a Turn, Aim a Throw, Read the Lane (curve), Wait Politely,
  Cheer and Commiserate.
- **Scenes and talk:** the counter's greeting; small talk between frames.
- **Layers:** 5 above all, 3 (frames and scores).
- **Alone first:** yes; friends take turns, which needs little of layer 4.
  **Size:** S.
- **Proves:** real physics, throwing by hand in VR, a casual game with agents
  as company.

### 6. An adventure across worlds

- **Look and feel:** three linked worlds, each a door from the last: a border
  village, a forest ruin, a mountain keep; hand-painted, warm, a little worn.
- **Bodies:** Docents as villagers, guards, bandits and a companion; beasts
  (wolves); one large guardian.
- **Items:** sword, shield, bow and arrows, staff; three spells (a bolt, a
  ward, a heal); potions, keys, a map, quest things (a letter, a relic).
- **Skills:** Strike, Block, Parry, Keep Distance, Draw a Bow, Cast; Go About
  a Day, Trade, Give a Quest, Follow as a Companion; Flee.
- **Scenes:** the village's welcome, an ambush on the road, the ruin's gate
  opening, the guardian waking.
- **Talk and quests:** a main quest across the three worlds and four side
  quests; things carried between worlds are items in the Bag and achievements
  (`branching-conversations`, decided).
- **Layers:** 1, 2, 7, 8; saves; doors between worlds (built).
- **Alone first:** it is. **Size:** XL.
- **Proves:** a quest across worlds, the thing only this platform does.

### 7. Kart racing

- **Look and feel:** a seaside track with a tunnel, a jump and a hairpin;
  chunky karts, big signs, confetti.
- **Bodies:** karts, each with a Docent at the wheel, agent or person.
- **Items:** the kart; pick-ups (a boost, a shield, a thing to drop, a thing to
  throw).
- **Skills:** Follow a Line, Brake for a Corner, Overtake, Block, Recover from
  a Spin, Use a Pick-up, Avoid a Hazard. Nerve (D151) is the difficulty.
- **Scenes and talk:** the grid and the countdown, the podium; barks.
- **Layers:** 5, 6, 3; 4 for people against people.
- **Alone first:** yes, against agent drivers. **Size:** M to L.
- **Proves:** vehicles: a body that sits and operates another body.

### 8. Flying

- **Look and feel:** islands and sea stacks at golden hour, rings to fly
  through, a short strip on a cliff.
- **Bodies:** light aircraft with a Docent in the seat.
- **Items:** the aircraft; rings, balloons to pop; a soft blaster for a
  dogfight mode.
- **Skills:** Hold Height and Speed, Turn Without Stalling, Chase, Break Away,
  Land.
- **Layers:** 6 (flight), 3; 4 for people together.
- **Alone first:** yes. **Size:** M after the kart.
- **Proves:** the vehicle layer in three dimensions.

### 9. Submarines

- **Look and feel:** dark green water, a canyon and a wreck; a cramped control
  room lit red; everything by sound.
- **Bodies:** submarines; a Docent crew inside the player's.
- **Items:** torpedoes (slow, steerable), decoys, sonar (a ping that gives you
  away), a periscope.
- **Skills:** Listen, Run Silent, Stalk by Sound, Fire and Move, Hide in
  Terrain.
- **Scenes and talk:** the crew's reports ("contact, bearing two-seven-zero").
- **Layers:** 6, 8; hearing as the main sense (built for the hide game).
- **Alone first:** it is. **Size:** M after the kart.
- **Proves:** agents that hunt by sound alone; a slow, tense game.

### 10. Zombies

- **Look and feel:** a boarded-up diner and its yard at night; rounds that get
  worse; a mystery box under a lamp.
- **Bodies:** Docents as survivors; shamblers by the dozen.
- **Items:** pistol to start, weapons bought from the wall with points, the
  box's random one, boards for windows, a few power-ups.
- **Skills:** Shamble Toward, Swarm, Break a Barrier, Climb Over; survivors:
  the firefight set, Revive, Hold a Door, Repair, Buy Wisely.
- **Scenes and talk:** the round's start and end; barks.
- **Layers:** 1 (the shambler), 3 (waves, points), 7 (strikes), 8 (the wave
  director), crowds for nothing; 4 for friends.
- **Alone first:** yes, with agent teammates. **Size:** M.
- **Proves:** agents at scale, and agents as teammates you rely on.
- **Points are play money,** never sats.

### 11. A city

- **Look and feel:** a few blocks of a seaside town, bright and a little
  rundown: a diner, a garage, a pier, an arcade, flats; day and night.
- **Bodies:** Docents as people going about their day; karts as cars.
- **Items:** a phone (the quest log), a car, tools, deliveries, a few weapons.
- **Skills:** Go About a Day, Drive in Traffic, Obey and Break the Rules of the
  Road, Flee, Call for Help, Chase; everything from 2 and 7.
- **Scenes and talk:** missions as quests with scenes; the people in each place
  talk.
- **Layers:** all eight, and crowds for nothing above all.
- **Alone first:** it is. **Size:** XL; last.
- **Proves:** everything together.

### 12. One monster on a station

- **Look and feel:** a small station, half-lit: a ring with spin gravity, a
  hub with none, an outside to walk on; hums, creaks, your own breath.
- **Bodies:** the Docent in a suit (the bubbles hat is its helmet's twin); one
  Stalker; a helper drone.
- **Items:** a welder, a motion tracker, a torch, flares, fuses and panels to
  fit, an air supply; nothing that kills it.
- **Skills (the monster):** Stalk, Investigate a Noise, Use the Vents, Ambush,
  Lose and Re-find, Toy with Prey. **(You):** none; you are the player.
- **Scenes:** the first sighting, the lights failing, the airlock, the escape.
- **Talk and quests:** a repair list as the quest log; the station's voice.
- **Layers:** 1 (the Stalker; a body that floats), 2, 5 (no gravity), 8 (a
  director that hints where you are and never tells).
- **Alone first:** it is. **Size:** L.
- **Proves:** one agent, very good; fear from an agent that hunts by its
  senses.

## An order that builds each layer once

1. **Bowling** (S): layer 5, and a match's scoring. A week-sized first win,
   good in VR, and the hands and grips work pays off at once.
2. **Prop hunt** (S to M): the first body that isn't a Docent; the hide game's
   skills reused.
3. **Team deathmatch, alone against bots** (M): layers 2 and 3 on the arena we
   have.
4. **Zombies, alone with agent teammates** (M): the shambler, waves, crowds.
5. **Murder in a house** (M): conversations and agents with secrets; can run
   beside any of the above, since it shares little with them.
6. **One against the world** (L): squads and scenes on a real level.
7. **Kart racing** (M to L): layer 6. Then **flying** and **submarines**.
8. **One monster on a station** (L).
9. **The adventure** (XL) and **the city** (XL), which need nearly everything.

**Layer 4,** someone who holds the truth, is the platform's own work
(`worlds-with-their-own-server`) and decides when 1, 4, 7 and 10 can be played
by people against each other. Every game above is designed to be played alone
against agents first, so none waits on it.

## Where it is built

In the playground first, as the skills were, each game an area or a world of
its own beside the café and the arena, on this machine. A game moves to the kit
and to BitPortal when it has stopped changing and the kit has what it needs
(the Docent as the player, items that are held and worn, saves).

## Open, the owner's

- Which two or three to start with.
- A physics library for layer 5, and its licence: to be looked up and brought
  to him before anything is fetched.
- New bodies are the 3D artist's work: which first (the shambler is nearly
  free; the Stalker is the costliest).
- Whether agents in a public game may ever use a paid tier without the
  visitor's own key (`agents-6-keys-in-bitlogin`, `ai-credits-subscription`).

## Built so far

- **Bowling** (the playground, D156, 2026-11-30): things that move as
  things do, a match as data, bowlers by rules, and the meanings of a
  throw in the four ways of playing, the headset's waiting on the owner's
  Quest. What it corrected here: the list of meanings needs a kind
  `release` and a meaning `place`, and an intense desk's keys must change
  with where the player is; the smallest game needed five of the nine
  layers, not two. `docs/plans/agents-lessons.md` has the measures.
- **The wave yard** (the playground, D167, 2026-12-01; toward game 1, team
  deathmatch, and game 10, waves): the owner, 2026-12-01, in the agents
  session: "a test area where the player can use the dart gun against
  enemy squads in increasing waves... we could keep using it to develop
  and add new skills too. This would be the unreal tournament style game."
  The visitor is a fighter of the same arena as the agents; wave n has
  n + 1 hostiles in squads of up to three; three lives; skills switchable
  between waves; fire in the four ways of playing. Not yet played by a
  person. What it says here: the player's body and the agents' must be one
  kind of fighter, and firing is the kit's item press, not a second thing.
