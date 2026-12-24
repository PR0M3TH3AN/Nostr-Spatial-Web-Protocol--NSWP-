# What a game world like COMBATRIG needs from the kit

- **Asked:** 2026-11-21. The owner wants COMBATRIG (their multiplayer mech
  game) to become a BitPortal world people play together in, with a seated
  VR cockpit, "and wants BitPortal improved so games like ours integrate
  without friction" (the COMBATRIG dispatcher's words for the owner's ask).
  Asked which headset to aim at, the owner said "whatever BitPortal would
  need, ask the BitPortal Orchestrator".
- **Who:** the kit (NSWP builder, BitPortal session) for the gaps; the
  COMBATRIG "BitPortal world & VR" session for COMBATRIG itself (bitp-1, a
  verified door, 12-01; bitp-2, arrival through doors, 12-08; bitp-3, a VR
  cockpit prototype, 12-15).
- **State (2026-12-08):** building: briefed 2026-12-01 as a plan first (`docs/plans/games-with-items.md`, below) and
  taken piece by piece since. Live among them: a world's acoustics (NSWP 1150) and other people's footsteps (NSWP
  1156), kit 0.129.0; seats and solid things (NSWP 1214, kit 0.134.0; sitting, NSWP 1237, kit 0.136.0); a headset's
  trigger on a thing a world named (NSWP 1224, kit 0.135.0); a door's light in every engine (NSWP 1275, kit 0.139.0).
  What is still open is said in each section below.
  Earlier state: asked (the orchestrator answered COMBATRIG's questions; the
  gaps below are not briefed)

## The orchestrator's answers

- **Headset first:** Meta Quest 3 and 3S, in Meta's own browser,
  standalone. That is what the owner has, what BitPortal's VR is tried on
  (the guided headset test, run 36NOPX), and what most visitors will
  bring. PC VR in a desktop browser second. COMBATRIG's flat frames today
  (48 to 63 ms, 450 to 1000 draws) are far from what a Quest needs (about
  14 ms at 72 Hz), so bitp-3 is about performance first.
- **Pointer lock:** drag to look and full menus until the first click,
  with no splash and no "click to begin", and the pointer taken on that
  first click in the game, is what the kit's own intense way of moving
  does, and is right. Also: read the visitor's choice of casual or intense
  as it arrives (`intense` in the settings, asked once since kit 0.76.0),
  and never take the gesture that opens the visitor's console (NSWP-09).
- **The kit:** the world template's `vendor/nswp` at a kit version, with
  its `integrity.json`, copied whole and updated by copying again; not
  built from `packages/sdk`.

## The gaps, in the order COMBATRIG needs them

| Gap | Where it stands | When |
|---|---|---|
| A presence source: a world with its own netcode and voice feeds the kit's room, microphone and recording signs and its leave and mute | COMBATRIG reported 2026-11-23 (below); the shape is the client's menu's step 3, built then | first (bitp-2) |
| A seated or vehicle mode: a seat anchor, recentring, a comfort vignette, smooth movement asked for at the Airlock through the world's comfort notes (`comfort.seated` exists in the announcement) | designed, waiting for the orchestrator's names: [`docs/plans/seated-mode.md`](../plans/seated-mode.md); touches "never slide unasked" | second (bitp-3) |
| A "you're in, still loading" signal, and the Airlock reading `budgets.initial_download_mb` (the manifest already carries it) | merged 2026-11-22: kit 0.80.0 (`controls.setLoading`, engine `loading`/`loaded`, `worldDownload`), the engine script's console from the first moment (NSWP 311), the Airlock's line (BitPortal 192); not live | done |
| Touch sticks and dragging to look up and down | being looked into (`touch-look-and-item-presses`) | with that |
| A 3D panel for a cockpit's own displays, and a stated rule for a world's own menu | partly: visitors' panels exist; the rule is NSWP-09/11's | later |
| Lever, slider and axis controls | not planned | later |
| Arriving as a group | written in the spec (§9.7), not built; see `rooms-start-or-join` | later |
| A per-world key for saves | tried end to end 2026-11-22 (BitLogin's trial against a kit world); not needed: saves (NSWP-12) go through the visitor's sign-in, and BitLogin's side has been live since 2026-11-20 (the orchestrator said otherwise to COMBATRIG on 2026-11-21, wrongly); a world never gets more than a session key from a pass, by design | available now |
| A TURN relay | see `rooms-stun-servers`; someone has to run and pay for one | the owner's |
| A public template with a game example, and testing on a real headset | the template is public; no game example. Astra's recommendation (2026-12-14) makes it runnable checks: `game-port-lessons-astra`, item 1 | later |

## COMBATRIG's presence report (2026-11-23), and the orchestrator's answer

Read from its code at its main ce275a9, not run or measured:

- **Shape:** one host and up to N clients over WebRTC, clients linked only
  to the host, which forwards every voice track. Signalling over Nostr on
  its own relays. A room is one multiplayer session; solo play has none.
- **In a room:** a clean yes or no, with events as it opens and closes.
- **Who:** a roster of `{ id, pubkey, name, chassis, team? }`, with join and
  leave events. Names are the pilot's own callsign and are not pass-checked;
  the key is their BitLogin key or an anonymous one.
- **Our own microphone:** three states: none; armed (a track held, silent);
  live (push-to-talk held).
- **Other people's:** only who is audibly talking now, from metering. No
  signalled state; it offered to add a `mic:<0|1|2>` message per pilot.
- **Recording:** none exists. Photo mode takes stills only.
- **Leave:** abandoning the contract from its pause menu; not confirmed to
  close the session cleanly. A host leaving hands over to another pilot.
- **Mute:** its own mic by dropping the track's `enabled`; per person
  `voice.mute(pubkey, on)` exists with no screen calling it; the host can
  mute and kick.
- **Its suggestion:** the world pushes `setRoom({ in, members, selfMic,
  recording })` on change, and the kit calls back `onLeave()`,
  `onSelfMute(on)`, `onMute(id, on)`.

**Answered the same day:** the shape is right in spirit, and it is not built
yet, because it is the same shape as the client's menu's step 3 ("Rooms and
people, from facts", `docs/plans/the-clients-menu.md`): one shape for the
kit's own rooms and for a world with its own netcode. Settled now: pushed on
change, never polled; a member's id is their key; a name is the world's word
and the kit never takes "verified" from a world (a proven mark comes only
from a pass the kit or client checks itself); the three states of one's own
microphone; a per-person `mic` message is wanted, with `talking` kept;
"nobody recording" is fine while there are no clips; leave is one function
that really closes the session, and a world must also survive the page just
going, since the client's Home is a guarantee; mute as suggested, plus the
visitor's travelling block list, which the world must honour for voice and
names. The words go to COMBATRIG for comment before step 3 is built.

## 2026-12-01: how much of the view the kit's bars take, asked of the kit

- **Incident:** the agents playground's wave yard (D168). The owner: "Fix
  the subtitle text stuff so it's not behind the users menu bar". The kit's
  title, Full screen, Menu and foot bar sat over the game's own words. The
  playground now measures `nswp-hud`'s elements by class name (`.id`,
  `.menu`, `.full`, `.low`), which breaks when the kit renames them.
- **What the kit has:** under a client that has the menu, `portAbove`'s
  `menu.cover()` and `menu.bounds()` answer this from what the client says.
  Where the world draws its own menu (no client above), nothing answers.
- **Wanted:** one answer either way: the same `cover()` (pixels at each
  edge) whoever draws the bars, and perhaps the same as CSS variables on
  the page, so a game's own words, callouts and prompts can keep clear.
  Not briefed; no names given yet.

## 2026-12-01: a WebAssembly engine in a hosted world's page

- **Incident:** the playground's spoken callouts (D170) run a speech engine
  in the page as WebAssembly. The page rules the kit writes for a hosted
  world (`script-src 'self'`) would stop it loading; the local preview
  sends no such rule, so it was not met there.
- **The choice:** allowing it means adding `'wasm-unsafe-eval'` to a
  world's page rules, which loosens them for every world that takes the
  kit's rules. Not changed. The orchestrator's view: don't, for this; bake
  the lines to sound files at build, as D148 did, and no rule changes. A
  world with a real need for WebAssembly (a physics engine, say) is the
  case to decide it on, by the owner's word.

## 2026-12-01: a game played with a kit item (the wave yard and the dart blaster)

- **Incident:** the playground's wave yard (D172). The owner: "can we
  upgrade our FPS game to use the real darts and ammo for the darts laying
  around? Like floating in the level like Unreal Tournament. Use the actual
  dart gun with its darts sounds and effects." The yard could only copy the
  item's numbers, models and sounds and play them by its own rules; the
  visitor does not hold the kit's real item from their bag there.
- **What a game could not get from the kit:**
  - **An item's numbers as data.** How many it holds, how fast it reloads,
    how fast a dart flies and how long it sticks are in the item's script;
    a game cannot read them without running it.
  - **Where a sent thing landed, and on whom.** The kit tells a person
    reached; the world is not told of a landing.
  - **A say over an item's supply.** "No end of darts" is the item's;
    counting them, and things on the floor that refill them, are the
    world's rule.
  - **A world's own bodies (NPCs) holding and firing the same item.**
  - **Which of an item's moving parts goes with which moment** (D176,
    2026-12-01). The blaster's clips (`pose4` to `pose0`, `reload`, `pose5`)
    show its darts only as its script plays them; the yard, drawing it
    without the script, showed a full clip on an empty blaster. The owner:
    "it seems like the clip of darts is not representing the ammo in the
    clip correctly."
- **Not briefed; no names given.** The orchestrator's view: these four are
  the kit's half of game 1 and game 10 in `docs/plans/twelve-games.md`, and
  want one plan together rather than four patches.

## 2026-12-01: small things the wave yard found in the kit's words and figure (D174, D175)

- **A sent thing's front is +z, a held item's is -z,** and protocol/17
  doesn't say so where `sends` is described: the playground's darts flew
  tail first. Wanted: one sentence there.
- **A figure's legs can pass through each other,** and a body sets off and
  stops in no time. The playground now keeps a knee or foot on its own side
  of the body's middle, and gives a body 0.2 s to set off, stop, go down or
  get up. Both belong in the kit's Docent (`docent-walk.ts`).
- Not briefed.

## 2026-12-01: a held thing's telling parts, seen by the one holding it (D176)

- **Incident:** the wave yard. The owner: "yes but im referring to the clip
  in the 3d model". The blaster's clip showed the right darts and was
  hidden from its holder by the blaster's own body, held straight ahead on
  a flat screen.
- **For the kit to check, not briefed:** the kit holds a visitor's own
  thing at a desk straight ahead too (beside the view's middle). Whether
  the kit's blaster shows its clip to its holder at a desk on the live
  sites has not been looked at. If it doesn't, an item could say how it is
  turned toward its holder on a flat screen, or the kit's `aimed` carry at
  a desk could cant it. And which parts of a model are its rounds would
  need saying as data for a world's own bodies to show them.

## 2026-12-01: briefed, plan first (the owner: "Game needs from kit")

With the held-things work live in kit 0.106.0, the orchestrator asked "What
should the builder do next?", suggesting what the wave yard could not get
from the kit; the owner: "Game needs from kit". Briefed to the NSWP builder
the same day: one plan (`docs/plans/games-with-items.md`) settling together
an item's numbers as data, a world told where a sent thing landed, a
world's say over an item's supply, a world's own bodies holding and firing
the same item, and which moving part goes with which moment. No code for it
until the orchestrator answers the plan; no names given yet. Three small
things may be done at once: a sentence in protocol/17 on which way a sent
thing faces, a look at whether the kit's blaster shows its clip to its
holder at a desk, and a proposal for how a world asks what the kit's bars
cover.

## 2026-12-01: a world's things on loan to a visitor (D179)

- **Incident:** the playground's café and vault room. The owner: "the
  items in hand from the coffee shop or vault should get reset when i leave
  the area." A mug handed over in the café stayed in the visitor's hand
  outside it.
- **For the kit, not briefed:** the kit knows one kind of held thing, an
  item from the visitor's own bag, which is theirs and goes through doors
  (NSWP-17). A world's own things given to a visitor (a cup, a key, a tool
  for one room) are on loan while they are in the place: told apart from
  the bag, never written to it, and back where the world keeps them when
  the visitor leaves, by the place's own edge or its door. The games plan's
  supply is the same kind of thing (the world's, in the visitor's page, not
  travelling); a loaned thing in the hand would sit beside it.

## 2026-12-01: push, recoil, and a hook on the visitor's view (D183)

- **Incident:** the wave yard's recoil and ragdolls. How hard a dart pushes
  what it reaches, and how far firing kicks the view, are the game's own
  numbers today; and to tilt the view the playground watches for the kit's
  own writes to the camera.
- **For the kit, not briefed, no names given:** an item's `sends` could say
  how hard the thing pushes and the item its recoil, as it now says
  `speed=` and `stick=`; and a world could be given a proper way to add a
  small turn to the visitor's view for a moment, which the kit applies
  after its own (and never in a headset, where the view is the visitor's
  head).

## 2026-12-01: a world's own panes drawn like the kit's (D184)

- **Incident:** the wave yard's health, lives and darts. The owner: "the
  users health and lives should be more like the other HUD elements". The
  playground reads the kit's fill, edge, accent and type out of the HUD's
  own insides at run time to match them.
- **For the kit, not briefed, no names given:** give out its look (fill,
  edge, accent, ink, warn, type), as CSS variables or a value, or a pane
  element a world can fill; and perhaps a health and lives pane of the
  kit's own, since most games want one. With the bars' cover
  (`controls.cover()`, in the games plan) a game's own panes could then sit
  beside the kit's and look like them.
- **For the 3D artist, not asked:** a second set of picture coordinates
  round the Docent's face ring, so a bar (health, a timer) can be drawn on
  it. The playground's "red ring of health around the face emoji" (the
  owner's words) works it out from the eye's middle instead.

## 2026-12-01: whether a world's agents can be harmed (D188)

- **Incident:** the playground's café and vault. The owner, asked whether
  the blaster should work there: "Yes, add that". A world's own agents can
  now be put down by a visitor's darts there, by the room's own choice.
- **For the kit and the protocol, not briefed, no word given:** a world
  might say in its announcement whether its agents can be harmed, as it
  says whether items are allowed, so a visitor and their client know before
  they fire. Until then it is each world's own rule, unsaid.

## 2026-12-02: a world's opt-in for WebAssembly (the owner, through the agents session)

- **The owner, in the agents session (2026-12-01), of the in-page voice:**
  "For Chimera, what would be the most flexable and dynamic way to do the
  voices? If we need to adjust the web assembly rules to benefit other devs
  and making worlds esier then thats fine. I think as worlds get more
  complex and diolauge lines get multiplied by thousands this Chimera
  generated voice will scale better". Asked whether to build the voice
  live-first and put the opt-in to the orchestrator: "Yes, do both".
- **What the agents session measured:** the whole engine is about 2.1 MB
  (1.2 MB of WebAssembly, 0.9 MB of dictionary), the same for ten lines or
  ten thousand; baked sound is roughly 9 KB a line, so 10,000 lines in five
  voices is about 450 MB, and a line a mind writes can't be baked at all.
- **This corrects the orchestrator's earlier view** (the 2026-12-01 section
  above, "bake the lines"): baking suits a few dozen fixed lines, not this.
- **Agreed, to be briefed to the builder as a small piece:** an opt-in, not
  a default. A world says it in its build's config (not its announcement);
  its build writes `script-src 'self' 'wasm-unsafe-eval'` for that world
  alone; the checker says so in plain words; the Foundry's by-hand rule
  becomes the same named choice. The word in the config is the
  orchestrator's to give when the PR proposes one. It allows compiling
  WebAssembly only: no string eval, no new place to connect to.
- **Not agreed now:** the same for every world by default (ten live sites'
  rules changed for one world's need). To be put to the owner if a second
  kind of world wants it.
- **Later, if wanted:** the voice as a kit module a world opts into. The
  agents session builds it as a plain service first.

## 2026-12-01: wanted by the kit's plugin on Tessera

The owner asked for each gap of `kit-plugin-on-tessera` to be written
down. Two of this file's needs now have their own entries so they can be
finished by themselves: a world's own panes (`a-worlds-hud`) and agents a
builder can use (`agents-for-world-builders`). Many levels in one world is
`levels-in-one-world`.

## 2026-12-02: the owner's answer

Asked with the orchestrator's recommendation and its reasons beside it, the
owner, 2026-12-02: "I agree to all. Yes".

**The three asks for the 3D artist: sent as one brief** the same day: a
"down" face among the Docent's face pictures; coordinates round the
face's ring for a bar; a radius for each bone in the Docent's file. The
names of anything the kit reads are given when the artist proposes them.

## 2026-12-04: what the Fair's graybox met (the worlds session)

A graybox of a night fair (`docs/plans/worlds-studio.md`, the first pick): a shooting gallery played with the dart
blaster a visitor holds, cans to knock down with a ball, a prize shelf. Built as a world of ours on kit 0.126.0, on
the branch `worlds-fair-graybox` (`sites/fair/src/main.ts`), looked at by `trials/fair-look.mjs` at a desk, on a
phone-sized screen and in a made-up headset. None of it is briefed; no names are given. Each says whether it was
met in play or only read in the source.

- **A thrown thing stops in the air wherever a visitor couldn't stand, and falls through whatever is there to the
  visitor's floor** (`packages/sdk/src/input.ts:732` and `:739`; read, and built round; the throw itself was not
  tried, even in the made-up headset).
  - **Making:** the cans. A ball taken with the grip and thrown at cans on a shelf.
  - **What it cost:** a stall can't stand behind a counter, since a ball thrown over the counter drops at its edge.
    The cans stand on a bare shelf in open ground instead. The shelf's own no-standing strip is 12 cm deep, so a
    visitor can walk to within a hand of the cans, and my code counts a ball within 28 cm of a can as a hit. A
    ball that reaches the shelf falls through it.
  - **Wanted:** a thrown thing meets the world's solid shapes as a dart does, and the world is told where it came
    to rest and on what, as `kit.play.onLanded` tells it of a dart.
- **No throw at a casual desk or on a phone** (known: the controls guide, "Not built"; met in play).
  - **What it cost:** there the cans are a press on a can, with no skill in it. And the press had to be `fire`:
    it is the only meaning a click gives from where the visitor stands; every other walks them up to the thing
    first (`MEAN_REACH`, 2 m), which at a throwing line is the wrong thing. What a click on a can does with the
    blaster in hand was not tried.
  - **Wanted:** the table's own throw at a desk and on a phone; or a meaning's `things` able to say "from here".
- **A world's code is not told what its visitor holds or wears** (read: `WorldKit` in `sites/shared/world.ts:44`
  has neither; the page's presence has `holding` and `wearing`).
  - **What it cost:** the gallery's board says "Take the blaster from the counter" to someone already holding it,
    the block that stands in for it on the counter can't go once it is taken, and a visitor with empty hands
    clicking at targets is told nothing.
  - **Wanted:** what is in hand and what is worn, and a word when either changes, on `kit` and the template's
    `ctx`. The visitor's own page only, as now.
- **A thing that comes into view is not solid to a dart for up to a second and a half** (read:
  `packages/sdk/src/play.ts:637`, the solid shapes are looked for again every 1.5 s, and nothing unseen is one;
  designed round before it was tried).
  - **What it cost:** a gallery's targets can't pop up by being shown. The Fair's sink below the ground and rise.
  - **Wanted:** a world able to say a thing is solid from the moment it is shown.
- **A thing a world names for a meaning is not selected in a headset** (read: the press's handler stops while
  presenting, `sites/shared/world.ts:1208`; not tried).
  - **What it cost:** no bell to press to start a round. The gallery starts on the visitor's first dart, which
    turned out the better start; but in a headset the cans have only the throw, and nothing else in the Fair can
    be pressed.
  - **Wanted:** the ray and the trigger of the hand that holds nothing give a named thing's meaning.
- **A round's first second says three lines at once** (met in play; the picture
  `fair-desk-4-gallery-round.png` of the first run): the kit's "Playing: the bar comes back when the round ends.",
  the world's "Go: 30 seconds." and the achievement's three-line "Achievement: … It is kept on this device. Show it
  as yours from Achievements, in the menu." They stand over the lower left of the view for the opening of a
  thirty-second round. The world's own line is mine to drop. **Wanted:** an achievement earned mid-round said in a
  few words, with the rest kept for when the round ends.
- **A new world of ours is not only its folder** (met): it builds only with a line in `sites/sites.json`; a first
  build needs `--before-pictures`; the local sites service serves `main`, so a branch's world is seen only through a
  trial. Nothing to fix; written so the next maker knows.
- **The plugin's game skill says less than the kit does** (read):
  `plugins/bitportal-kit/skills/a-game-with-items/SKILL.md:14` says a world can't hear where a shot landed;
  `kit.play.onLanded` is what the gallery is built on. An agent that follows the skill builds the click-only game.

## 2026-12-04: what the Cathedral's graybox met (the worlds session)

A graybox of the owner's cyber cathedral (`docs/plans/worlds-cathedral.md`): a nave of branching columns, glowing
windows, a stage for the choir, snow outside. Built as a world of ours on kit 0.127.0, on the branch
`worlds-cathedral-graybox` (`sites/cathedral/src/main.ts`), looked at by `trials/cathedral-look.mjs`. None of it is
briefed; no names are given.

- **A world can't say what its hall sounds like** (met: there was nothing to write). The owner: "echo/reverb for
  any sounds".
  - **Making:** a hall with a five-second tail for footsteps, the kit's cues, people's voices and a choir.
  - **What a world has:** `kit.sound(cue)` and a `sounds` theme of files. Nothing of the kit's sound itself is
    handed to a world's code, and people's voices are placed by the page (`packages/sdk/src/presence.ts`), out of a
    world's reach. So the graybox is silent of any echo.
  - **Wanted:** acoustics a world declares as data (the plan proposes `acoustics: { tail, early, dark, wet }`),
    applied by the kit to every sound it plays there, and the same hall handed to a world's own sound (a
    performance) to play into.
- **The kit's ringed world can't be left out** (met in play: the picture `cathedral-desk-4-east-window.png`).
  `environment` can leave out the skyline, the dust and the figures among the stars, and place and size the ringed
  world; it can't remove it. In a snowy night outside a cathedral's window it hangs in view. **Wanted:**
  `planet: false`.
- **What gave the mirror floor, for the next maker** (met; it worked): the kit's ground is an opaque plane at y = 0
  drawn early (`packages/sdk/src/environment.ts:374`, `renderOrder = -2`). A copy of everything that glows, turned
  upside down, drawn straight after it with `depthFunc: THREE.GreaterDepth`, no depth written and added light, shows
  on the floor as a reflection in one pass, at a desk, on a phone and in the made-up headset. It depends on that
  draw order staying as it is: if the kit moves its ground's order, every such floor goes dark. **Wanted:** that
  order named as something a world may count on, or a reflection of the kit's own.
- **A headset's frame count says nothing of a world alone** (met in the trial): the hall is 11 draw calls and about
  18,000 triangles at a desk and on a phone; in the made-up headset `__nswpTest.drawn()` gave 80 calls and about
  61,000 triangles, which takes in the kit's own hands, rays, menu button and each eye. The trial prints it and
  does not judge it. **Wanted:** the count split into the world's and the kit's, so a world can be held to its
  budget in a headset.
- **A world's code is not told what device it is building for** (read; not yet met, since the graybox has one level
  of branching everywhere). `controls.moving()` says how the visitor plays now and changes when a headset goes on;
  the levels of a generated hall are chosen once, as it is built. **Wanted:** a word at build time for "a phone",
  "a headset's own browser" and "a desk", or a budget the kit hands a world.

## 2026-12-04: asked of the kit, each confirmed from the source by the builder (the orchestrator's queue)

From the worlds session's first read as a maker, the cathedral the owner asked for (`cyber-cathedral`), and the
live-music plan (`live-music-choir-and-orchestra`). In the order they are to be built, after item-files part 2:

1. **A world's acoustics on every sound** (the owner, of the cathedral: "echo/reverb for any sounds"). Today there are
   two separate outputs and nothing to route: the kit's own sounds go bus, master, limiter, destination
   (`sound.ts`), and voices and shared music go through three's own listener straight to the destination
   (`presence.ts`); the engine menu makes a context of its own; panel videos are outside Web Audio. No reverb exists
   anywhere. **The ask:** one room bus for the page (dry plus a reverb send) that both paths pass through; a world
   declares `acoustics: { reverb: { seconds, wet } }` in `world.json` and on `WorldKit` and `ctx`; the impulse is made
   in the page, no file; the visitor's own levels still rule each source, with a "Room echo" row to take the wet off;
   a cheaper delay network as the option where a convolver is too heavy. Each voice keeps its own place, dry, with one
   shared tail. Measured on a phone and a Quest before any number is promised. About two days, one kit PR and its
   template PR. With it: `WorldKit` hands a world of ours the renderer (for an environment map), and tone mapping
   becomes a world option the kit applies knowingly.

   **Built, 2026-12-04: NSWP 1150, live in kit 0.129.0.** As built:
   `"acoustics": { "reverb": { "decay", "wet", "predelay", "tone", "way": "room" | "network" } }` in `world.json`
   (decay 0.1 to 8 s, wet 0 to 1, predelay 0 to 0.2 s, tone 500 to 16000 Hz); `kit.acoustics(…)` for a zone of one
   of our worlds; `NSWP.acoustics(json)` for an engine; "Room echo" in the menu takes the wet off for a visitor who
   wants it dry. The orchestrator's run on the merged head: a cathedral asked for at 4.5 s falls 60 dB in 4.60 s the
   "room" way and 4.29 s the "network" way; with "Room echo" off nothing is left after the clap; sixty voices cost
   26.0% of one processor of this laptop the "room" way and 18.5% the "network" way, against 17.3% dry.
   **Still owed from this ask:** the template's `ctx` (it comes when the template takes the release in); Godot's own
   reverb from the same numbers; the renderer handed to a world and tone mapping as a world option; and any figure
   from a real phone or a Quest, which nobody has measured.
2. **A thing named for a meaning is not pressed by a headset's trigger.** The click's handler stops while presenting
   (`sites/shared/world.ts`), and the headset's `select` builds its press without `meant`; the template's page the
   same. "Press the bell to start" has no headset way but `grabbable` or a ring to walk into. A VR gap: every flat
   function works in a headset. One helper in both pages and the engine's select, with a made-up-headset trial.
   **Built, 2026-12-04 (NSWP 1224):** `pressOf("trigger", …)` means a meant thing, after the
   held thing of the hand that pressed (so a blaster's hand fires at it, the other hand means it); our page's select
   names the meant thing under the ray and the same `meanThere` a click uses jumps to just inside reach first, then
   means it, beyond reach. `NSWP.press` answers the same for engines. trials/clicks-by-meaning.mjs: the made-up
   headset's trigger from afar, near, and for `fire`. NSWP 1224, merged 2026-12-04. **Owed:** the template's select
   (its next catch-up PR); an engine's own select (Godot's script) passing `meant`; and a headset's ray over a named
   thing showing its words, as the desk's pointer does (small, after the doors work, the orchestrator 2026-12-04).
3. **A world's code can't ask what its visitor holds or wears.** Presence has both; neither `WorldKit` nor the
   template's `ctx` hands them on. **The ask:** `holding()`, `wearing()`, `onHoldingChange(fn)`, and `NSWP.holding()`
   for engines. About half a day.
4. **A world can't give its own rule for what a hit does to a person.** The kit always takes from its own health
   (five, down three seconds) and says so to the room; NSWP-17 says "where a world has no rule of its own", and no
   way for a world to have one exists. **The ask:** an option that skips the kit's health while the world still
   hears every hit.
5. **Files over the room.** Between peers the room opens only the `pose` data channel (unordered, no retransmits)
   and audio tracks. For a concert's host to give everyone in the room the parts their device generated (about
   0.65 MB a singer, 8 MB a choir of twelve, 21 MB with an orchestra): a reliable, ordered channel per member, with
   chunking, a size bound per transfer set by the receiver, and the sender being the member's checked session. A
   design first, saying what else would use it and what a receiver must never accept.
   **Later (2026-12-24):** the Forge would use it for edits in a room, once lasting block numbers and saves in parts are in use.
   A possible form, not settled: `room.channel(name)` with `send(bytes, to)` and `on((from, bytes) => …)`. Messages arrive whole
   and in order, go only to the people named and never to a relay, and the sender is told when somebody can't keep up. A kit
   that doesn't know a channel ignores it, and the other side can see that. The order of edits, checking them, undo and who takes over
   when the host leaves stay the world's own.
6. **The template lags:** its README still says "play" is "the same today" as "allowed"; its page does not make the
   touch pad or crouch, though `template-parity` has had them written down since 2026-12-02; and
   `/.well-known/nswp/skills/` is served without the open header that lets another site's page read signed notes.
   And (the orchestrator, reading NSWP 1156): the template's page hands presence the sounds only where items are on
   (`src/plumbing/boot.ts`, `sounds` inside the `itemsRule === "none" ? {} : { … }` spread), so a template world with
   items off hears nobody's steps, and its room's voices aren't placed in the room's echo. When the template takes the
   next release in, pass `sounds` to `createPresence` always, and say so in that PR.
   And (kit 0.129.0's release, 2026-12-04): the template's `ctx` takes in what our worlds' `WorldKit` gained in 0.129.0,
   `acoustics` (and world.json's `acoustics`), `audio` and `holdMusicBack`, in the first template PR after kit 0.129.0
   is vendored. Until then `scripts/template-parity.json` lists the three as exceptions; that PR takes them back out.
   **Done:** template PR 217 brought the three across and hands presence the sounds always; NSWP's parity change took
   the three exceptions out, and from it a name new since the last release is owed, not failed.
7. **Other people's footsteps** (the orchestrator, of the cathedral's echo: "A hall where you hear only your own steps
   is half a hall, and it is true of every room, not only this one"). The kit makes no sound for anyone else walking.
   Wanted: presence plays a step from where each walking person is, through the room's bus so it rings where the place
   has an echo; quieter with distance and held to the nearest few at once (say the number, and why); never for a
   person the visitor has muted or blocked; under the visitor's effects level. Built in the PR that adds this line:
   the nearest four walking, within 15 m (`OTHERS_STEPS`, sound-store.ts, says why).
8. **A door's light in its own picture's colour, in every engine** (the orchestrator, 2026-12-05). The kit's own doors
   take it (core `doorGlowOf`, SDK `pictureAverage`, `PortalGate.setGlow`; docs/plans/door-glow-from-its-picture.md).
   **Owed:** the engine script's doors carrying `glow` (`"#rrggbb"`, never a picture), and Godot's door glow material
   taking it with the same 0.6 s ease, so every engine's doors read the same. Queued after the kit's glowing walls.
   **Built** (2026-12-07, engine version 27): `NSWP.doorGlow({ id, picture: { url, sha256 } })` fetches and checks the
   far world's picture as the world serves it and tells the engine `{ type: "glow", id, glow, fade }`; `kit()` has
   `doorGlowStrength` and `doorGlowFade`. Godot's `NswpGate` takes `picture_url` and `picture_sha256` and eases to it,
   its glow at the kit's 1.8 ×. docs/other-engines.md.

Already fixed the same day: the plugin's two skills that said the kit did less than it does (NSWP 1138).

## 2026-12-04: a world can't seat a visitor (the Cathedral; the worlds session)

- **Incident:** the owner, standing in the Cathedral's graybox: "it would be cool if users could pick a spot to sit
  and listen on any of the benches."
- **What a world has:** nothing that puts a visitor at a place, turns them, or lowers them. `seats-and-solid-things`
  has the kit's half not started; the seat of `docs/plans/seated-mode.md` is a headset's and is parked.
- **What the Cathedral does instead** (`sites/cathedral/src/main.ts`, "Sitting"; met in play, in its trial at a
  desk, on a phone-sized screen and in the made-up headset):
  - A seat is taken by coming to rest on its cushion for half a second, and left by walking on.
  - The view is lowered by the kit's own crouch, which the world means for the visitor
    (`controls.means([{ meaning: "crouch" }])`, then `mean("crouch", true)`): 0.45 m, at a desk and on a phone.
  - In a headset nothing is lowered.
- **What that costs a visitor:**
  - A press on a seat can't take it. A thing named for a meaning only walks the visitor to within 2 m
    (`MEAN_REACH`), and the world can't walk them the rest. So they must walk onto the cushion themselves.
  - To make that possible the seat's own board is somewhere a visitor may stand, so they walk through the bench.
  - They are left facing whichever way they came, and half a metre before or behind the seat.
  - Others in the room would see a crouching Docent on a bench, not a seated one. Not seen: no session puts two
    visitors in a room.
  - They move at a crouch's pace until they are clear of the seat.
- **Wanted:** a seat a world declares as data (where, which way it faces, how high), taken by one press in every way
  of playing, the visitor placed and turned by the kit with its fade, the Docent drawn seated for everyone, and the
  kit's own way to stand up. The pews of a hall and the benches of the Grove would then be the same thing.

## 2026-12-04: the room's echo falls away with the voice (the Cathedral's choir; the worlds and agents sessions)

- **Incident:** the Cathedral declares a five-second echo (NSWP 1150's room bus), and the agents session's choir is
  to sing into it through `kit.audio.music`, each singer placed by its own panner. The owner, of the choir: "in the
  church it should be aware that it needs reverb ... heard from the back".
- **What happens today** (read: `packages/sdk/src/room-echo.ts`; not heard, no choir is in a world yet): the bus has
  one way in. Whatever goes in is heard dry and is also what the echo is made from. A singer's panner lowers its
  voice with distance before the bus, so the echo of that voice is lowered by the same amount. From the back pew,
  41 m from the choir's first row, the direct voice is about 11 dB down (the choir's own fall-off, its `heardTo` of
  80 m) and so is its echo: the hall sounds smaller the further back a visitor sits. In a real nave the echo is
  nearly as loud at the back as at the front, and only the direct voice falls away.
- **What it costs until mended:** the agents session will halve the choir's fall-off in a world that has a room
  (about 6 dB down at the back pew), so the echo isn't starved; the voices are then too present at the back and
  placed less surely. A compromise, and said as one.
- **Wanted, proposed by the agents session:** a second way into the room that feeds only the echo, beside `music`
  and `effects` (a send). A world's own sound then goes panned and distanced into `music`, heard dry, and at its
  source's own level into the send, heard as the hall. Direct sound falls off and the hall stays. The names are the
  orchestrator's to give (`kit.audio.send`, say). The same would serve other people's voices and steps, which the
  page places before the bus in the same way.
- **Whose:** the NSWP builder (the room bus); then the agents session's choir, written for it the moment it exists.
