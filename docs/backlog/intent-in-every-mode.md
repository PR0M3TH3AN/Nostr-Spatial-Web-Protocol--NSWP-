# What a player means, the same in every way of playing

- **Asked:** 2026-11-30, by the owner, to the orchestrator, of the twelve
  games: "and we need a consistent way to translate user intent in these
  games to all modes of play. VR is the most important one to get right.
  then desktop intense then casual and mobile".
- **Who:** the plan (`docs/plans/twelve-games.md`, its ninth layer); the
  agents session first, in bowling; then the kit (`actions.ts`, the
  controls) by names given. Not briefed to build in the kit.
- **State:** asked; the shape below is the orchestrator's. Nothing built.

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
