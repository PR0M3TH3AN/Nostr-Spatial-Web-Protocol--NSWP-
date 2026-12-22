# What a player means, the same in every way of playing

- **Asked:** 2026-11-30, by the owner, to the orchestrator, of the twelve
  games: "and we need a consistent way to translate user intent in these
  games to all modes of play. VR is the most important one to get right.
  then desktop intense then casual and mobile".
- **Who:** the plan (`docs/plans/twelve-games.md`, its ninth layer); the
  agents session first, in bowling; then the kit (`actions.ts`, the
  controls) by names given. Not briefed to build in the kit.
- **Related (2026-12-21):**
  [forge-place-on-the-player](forge-place-on-the-player.md): where a
  holster sits on the body, which `swap` in a headset needs.
- **State:** building, by the plan's steps (`docs/plans/intent-in-every-mode.md`): steps 1 to 5 merged
  (kit 0.108.0 to NSWP 842); step 6, the phone's stick and buttons with the bar stepped aside (the owner's
  choice, 2026-12-02), in the pull request after the 0.111.0 release; 7 and 8 later. Planned 2026-12-01 with no
  code. Before that, a plan was next for the kit (the owner, 2026-12-01). Asked
  "After the current kit work, should the builder plan game controls for
  every way of playing?" (the touch stick and buttons, a game's table of
  inputs, a world knowing how the visitor moves; VR first as he said on
  2026-11-30), he said: "Yes, plan it next". Briefed to the NSWP builder the
  same day, to follow `docs/plans/games-with-items.md`: a plan first, no
  code until the orchestrator answers it. The shape below is the
  orchestrator's; nothing is built in the kit.

## What is already there

The kit already turns what hands and keys are doing into what the visitor
means, for getting about: turn, walk, step, open the menu, the same on
any headset, with casual and intense ways on a desk and in a headset, and
touch on a phone (`packages/sdk/src/actions.ts`). An item already names
its two presses for the buttons a visitor is shown (`does`: `use` and
`second`, NSWP-17). A game's own actions have no such layer: each game
would wire its own keys.

## Shape

1. **A game says what a player can mean, as data,** from a short shared
   list, and never names a key or a button: `aim`, `use`, `second`,
   `take` and `let go`, `throw`, `strike`, `block`, `reload`, `swap`,
   `interact`, `jump`, `crouch`, `steer`, `speed`, `brake`, `pitch`,
   `roll`, `choose` (an option said or pressed). Each has a kind: a
   press, a hold, an amount, a direction, a pointing, a motion of the
   hand.
2. **The kit turns each into every way of playing,** the same in every
   game, in this order of care:
   - **A headset, first:** by the body where it can be. Take is closing
     the hand at a thing's grip; throw is letting go with the hand's own
     speed; aim is where the hand points; strike is a swing; steer is the
     hands on the wheel's grips; choose is pressing or saying an option.
   - **A desk, intense:** the mouse aims, its buttons are `use` and
     `second`, and a fixed set of keys is every other meaning, the same
     keys in every game.
   - **A desk, casual:** a click on a thing does its obvious meaning; a
     click on a target aims and uses; a drag sets a throw; the few
     meanings left are buttons on screen.
   - **A phone:** the same as casual by touch, with at most a handful of
     buttons, those the game says matter most, and a swipe for a throw.
3. **Help is said, not hidden.** Casual and a phone get help a headset
   and an intense desk don't (aim brought to the target, a throw worked
   out from a drag). A match that pits people against each other says
   whether it mixes ways of playing and how much help each gets.
4. **Agents mean things the same way.** An agent's skills end in the same
   meanings (`aim`, `use`, `throw`), through the same body with the same
   limits, so a player and an agent are one implementation and a fair
   match.
5. **A game isn't done until all four play.** Each game's sheet lists its
   meanings and what each is in the four ways; the headset's is designed
   first and the others are made from it, never the other way round.

## First use

Bowling: take a ball, aim, throw (with spin), next ball. In a headset the
throw is the arm's own swing and release, the spin from the wrist. Tried
on a desk in the playground first; the headset's waits on the owner's
Quest.

## Tried in the playground (D156, D157, 2026-11-30)

Bowling's meanings in the four ways (D156), then using any thing (D157):
which thing is meant in each way of playing, a prompt saying what a press
does, and one table of inputs with F as use, take, talk and swing on an
intense desk. What it corrected: a kind `release` and a meaning `place`
were missing; "next ball" is not a meaning; an intense desk's keys must
change with where the player is; Escape belongs to the kit's menu there;
and a phone needs a use button for the nearest thing. The headset's own
throw and a real phone are untried. Not in the kit.

## 2026-12-01: the wave yard gone through in every way of playing (D177)

- **The owner, in the agents session:** "Can you check each game movement
  mode and make sure the gun model looks right in each one and we have a
  good user experience for running, aiming, reloading, crouching and
  shooting in each movement mode? We might need to show extra buttons on
  mobile or enable some more intense features while in certain areas. This
  could also probably get folded back into the kit."
- **What the playground built for itself,** and what each asks of the kit:
  1. **A place may ask for more than walking about,** while a visitor is in
     it and with their consent: a stick and buttons on a touch screen
     (walk, run, FIRE held, Reload, Crouch), and the intense way offered at
     a desk at the visitor's own press. The kit has no way for a place to
     ask.
  2. **A held thing on a flat screen placed by shares of the view,** not
     metres, so it is in the same corner on every shape of screen, held so
     its telling parts show, and raised to its sight to aim. The kit's
     phone case hides the blaster's clip (the builder's look, the same
     day); the turn is step 6 of `docs/plans/games-with-items.md`, the
     placing by shares is not in it yet.
  3. **One table of inputs per way of playing** (aim, raise to the sight,
     fire, reload, crouch, run), as words to show and keys to bind: this
     entry's Shape, with a game's own table.
  4. **What room the kit's bars leave** on each shape of screen (124 px of
     a phone's 390 on its side): `controls.cover()`, named in the games
     plan.
  5. **A scene cannot see how the visitor moves:** whether the intense way
     is on, and a way to switch it at the visitor's press.
- **State:** asked for the kit ("could also probably get folded back into
  the kit"); not briefed. The orchestrator's view: 2 and 4 ride with the
  games plan's step 6; 1, 3 and 5 are this entry's own piece, a plan of its
  own after the games plan, with VR first as he said on 2026-11-30.

## 2026-12-01: a headset's second press is B or Y on the holding hand (the owner)

- The plan had B or Y as free; the builder checked before writing code and
  found them the kit's menu button in a headset, on either hand (a press
  opens or closes the console, held it is the summons). The orchestrator
  had told the owner they were free, and corrected it.
- Put to him as two choices: B or Y on the holding hand reloads, the menu
  and the summons then on the free hand's B or Y while something is held;
  or A or X on the holding hand reloads, jump then on the free hand only.
  Asked "In VR, while holding an item, which button should reload?", he
  said: "B or Y".
- So: while something is held, the holding hand's B or Y is the item's
  `second`; the free hand's is the menu. With nothing held, both hands as
  before. A and X stay jump. Briefed to the builder the same day, that one
  piece only.
- **Built so far, live in kit 0.108.0** (plan steps 1's first half, 2 and
  3): `controls.moving()`; the meanings and the one table in core with
  `controls.means`; an item's desk presses read from the table, unchanged;
  a headset's throw with the hand's own speed, which no live world uses
  yet. **Not yet answered by the owner:** a ball to throw by the Grove's
  fountain, and whether to go on with the plan's steps 4 and later now or
  after his Quest checks.

## 2026-12-01: a ball to throw in the Grove (the owner)

- A headset's throw (the hand's own speed, plan step 3) is live since kit
  0.108.0 and nothing in a live world used it. The builder suggested a small
  ball by the Grove's fountain that goes back to its stand once it has
  rested, so the owner can try the throw on his Quest. Asked "Add a small
  ball to throw by the Grove's fountain, so you can try the VR throw?", he
  said: "Yes, add the ball". Briefed to the builder the same day: the
  Grove's own thing, made in code, back on its stand 10 s after it rests.
- **Live since kit 0.109.0:** a headset's second press on the holding
  hand's B or Y (his "B or Y").
- **Still his to answer:** whether to go on with the plan's steps 4 and
  later (a strike and a block in a headset, a place's offer, the phone's
  pad) now or after his Quest checks.

## 2026-12-02: carry on with the plan (the owner)

- **Live since kit 0.109.1:** the Grove's ball to throw (his "Yes, add the
  ball"), each visitor's own, a headset's only for now.
- Asked "Carry on building the controls plan now, or hold until you've
  tried your Quest checks?", with holding recommended by the orchestrator
  (ten Quest checks on headset work are untried), he said: "Carry on now".
  Briefed to the builder the same day: the plan's step 4 (a headset's
  strike and block), step 5 (a place's offer, the casual desk's clicks),
  then step 6's pictures of the phone's pad with the held thing, the bar
  stepped aside and kept small, for him to choose from before any code.
  Steps 7 and 8 wait.

## 2026-12-02: the owner's answer

Asked with the orchestrator's recommendation and its reasons beside it, the
owner, 2026-12-02: "I agree to all. Yes".

**The phone's bar while the pad is up: stepped aside**, upright and on
its side alike; the mark at the top right stays. Step 6 goes on: the
kit's own stick and buttons on a touch screen, the held thing laid out
with them, the bar aside while they are up.
