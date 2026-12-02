# A game with items

Visitors carry items from world to world ([making an item](making-an-item.md)).
A world says what it does with them: nothing, `allowed` (drawn and held), or
`play` (drawn, held and working: what they send out flies, sticks and reaches
people). This guide is for anyone making a game in a world: what the kit does
by itself in a place where items are in play, what a world's own code can do
today, and where the kit stops. It is written from the kit as it is, and
names the backlog entry wherever the kit stops.

## Items in play: what the kit does by itself

A world says `"items": "play"` in its configuration, and the same in its
announcement ([NSWP-17](../protocol/17-items.md)). Then, with nothing more
from the world:

- **The held item's presses work.** The trigger in a headset; the mouse or a
  click at a desk; the Fire and Reload buttons on a phone. They work through
  the item's own script. The count, the reload, the sounds and the poses come
  from the item's words ([making an item](making-an-item.md)).
- **What it sends out flies the same way on every device,** from the few
  numbers its sender said, and falls. It sticks to whatever solid shape it
  meets for a few seconds, then drops off and is gone.
- **The person reached decides that it reached them,** on their own device,
  and says so. Until they have, it only looks stuck to them.
- **What it does to them:** where the world has no rule of its own, it takes
  from their health:
  - a person is full at 5;
  - health begins to come back after 4 s with nothing reaching them, one every
    second;
  - at nought they are down for 3 s.

**What is said to the room**, and only this: a thing was sent (`shot:`), it
reached someone (`hit:`), something was done (`did:`), how someone is
(`st:`, health only), and an item's colours (`tint:`). The kit says the rest
nowhere:
- where a thing landed;
- a world's own bodies;
- an item's supply;
- how anyone plays;
- anything of the visitor, to an item's script.

## What a world's own code can do today

- **Lay a place out for how the visitor plays,** mean things in its own words,
  and offer the stick and buttons or the intense way
  ([controls in every way of playing](controls-in-every-mode.md)).
- **Run a round.** The kit has no round of its own: a round is your code. While
  one runs, `controls.setPlaying(true)` steps the bar and the title aside, and
  `setPlaying(false)` brings them back as it ends. Say what is happening with
  `controls.say`.
- **Keep score,** in this repository's worlds:
  - name your boards (`boards` in the world's configuration);
  - record a visitor's best with `kit.scores.record(board, score)`;
  - posting it is the visitor's own press, from the Scores tab
    ([NSWP-15](../protocol/15-scores.md)).
- **Mark what someone has done** with `kit.achievements.earn(id)`.
- **Take a thing the visitor reaches for,** with a click or a tap on it at a
  desk or on a phone (`things`), or with the grip in a headset
  (`grabbable`). In a headset a thing held can be thrown, can strike and can
  block.

The Arcade's Lantern Run (`sites/arcade/src/main.ts`) is a whole game made
this way.

## A worked example: a round of target practice

[`examples/a-round.ts`](examples/a-round.ts) is a round of target practice:
- 30 seconds;
- a hit for each target fired at;
- the bar stepped aside while it runs;
- the score handed to `record` at the end.

It fires at a target the way a world can hear today: a click or a tap on it
(`fire`, said of the targets as `things`). A click on a named target is the
world's: the held item doesn't also fire at it.

The gate runs it against the kit's own controls
(`packages/sdk/test/game-guide.test.ts`). It checks:
- the bar steps aside as the round starts and comes back as it ends;
- a click on a target counts, and anything else doesn't;
- the time ends the round and records the score;
- nothing more is heard once the visitor has left.

## Where the kit stops

- **A world can't hear where an item's shot landed, or what it reached.** It
  can't give or take an item's supply either, and its own bodies can't hold
  and fire an item. The kit has all of it (`play` in
  `packages/sdk/src/play.ts`: supply and refill, landings, bodies), and runs
  it for the visitor's own items. But neither this repository's worlds nor the
  template hand it to a world's code. So a headset's or an intense desk's shot
  at a target can't be counted yet. See
  [play-from-a-worlds-code](backlog/play-from-a-worlds-code.md).
- **The template's scene has no scores or achievements.** Only this
  repository's worlds have them: same entry.
- **One page deciding for everyone** (a referee, the bodies run once for the
  room): [game-worlds-kit-gaps](backlog/game-worlds-kit-gaps.md).
- **Checked scores:** [scores-checked](backlog/scores-checked.md).
- **Achievements given by a world:**
  [achievements-granted](backlog/achievements-granted.md).
- **Things to pick up, levels, items given or won:**
  [things-to-pick-up-and-an-inventory](backlog/things-to-pick-up-and-an-inventory.md),
  [levels-in-one-world](backlog/levels-in-one-world.md),
  [items-given-and-won](backlog/items-given-and-won.md).
- **A world's things on loan to a visitor, recoil and push:**
  [game-worlds-kit-gaps](backlog/game-worlds-kit-gaps.md).
