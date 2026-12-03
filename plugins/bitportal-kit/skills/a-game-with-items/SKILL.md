---
name: a-game-with-items
description: Use when asked for a game in a world where visitors hold items, such as target practice with a blaster. Says bluntly what a world's own code can and cannot reach today, so that no call is invented, and teaches one worked round.
---

# A game with items

Read this before you promise the owner a game. Most of what a shooting game wants is **not reachable from a world's code yet**. The kit's guide is `docs/a-game-with-items.md` in the NSWP repository, and the gap is its backlog entry `play-from-a-worlds-code`. Where this skill and the world's `RULES.md` or `AGENTS.md` differ, those files win, `RULES.md` first.

## What a world's code cannot do today

This is true of a world made from the template, and of the kit repository's own worlds too.

- **It cannot hear where an item's shot landed, or what it reached.**
- **It cannot give or take an item's supply** (darts, rounds).
- **Its own bodies cannot hold and fire an item.**
- **So a shot at a target from a headset's trigger or an intense desk's mouse cannot be counted.**
- It cannot make one page decide for everyone (a referee). It cannot check scores, grant achievements, give or lend items, or offer things to pick up into a bag.

And a world made from the template has less still:

- **No scores and no achievements.** `kit.scores.record(board, score)` and `kit.achievements.earn(id)` exist only in the kit repository's own worlds. The template's scene context has neither.
- **No `things` on a meaning** until the template takes a kit newer than 0.110.0. See step 2 below.

Do not invent a way round these. In particular:

- The template's scene context (`src/plumbing/types.ts`) has no `play`, no presence, no scores. Do not add them.
- You will find `createPlay`, `createScores` and `createAchievements` among the exports of `nswp-sdk/three` in `vendor/`. The plumbing already runs play for the visitor's own items. A world's code is not handed it. Do not make a second one, and do not change `src/plumbing/` to reach it.
- Never run an item's script, and never fire an item a visitor holds.

If the owner asks for one of these, say it is not built for a world's code yet, name `play-from-a-worlds-code`, and offer what is below.

## What the kit does by itself

Where a world lets items work, with nothing more from the world:

- The held item's presses work, through the item's own script: the trigger in a headset, the mouse at a desk, the Fire and Reload buttons on a phone.
- What it sends out flies the same on every device, falls, sticks to whatever solid shape it meets for a few seconds, then drops off and is gone. Your walls and targets are ordinary meshes: nothing of yours has to be an item.
- The person reached decides that it reached them, on their own device.
- With no rule of the world's own, it takes from their health. A person is full at 5. Health begins to come back after 4 s with nothing reaching them, one every second. At nought they are down for 3 s.

What is said to the room is only this: a thing was sent, it reached someone, something was done, how someone is (health only), and an item's colours. Where a thing landed, a world's own bodies, an item's supply and how anyone plays are said nowhere. Do not say them to the room yourself.

**The items rule.** `"items"` in `world.json` is the owner's to set: `none`, `allowed` or `play`. Do not set it for them. It changes what their world announces, and they must sign and announce again after it changes. The kit's guide says `play` is what makes items work. The template's README says `play` is "the same today" as `allowed`, and the template's plumbing runs item scripts under both. Tell the owner both, and let them choose.

**Which items.** From the kit release after 0.114.0, `world.json` may also name the items it takes: `"items_only"` (only these items or makers) or `"items_refused"` (every item but these). Each entry is an item's coordinate `37303:<maker>:<name>`, or a maker's 64-hex key for all of their items. A refusal beats an allowing, an only-these list with nothing usable in it lets no item in, and `none` still refuses everything. These are the owner's to set too: they are signed into the announcement, at most 64 entries in each. A refused item does nothing in the world, and its holder sees "Not allowed here". The world's door says "Only some items here". `nswp sign-world` refuses a list longer than 64, any entry that is neither an item's coordinate nor a maker's key, and an `items_offered` item that the world's own rule or lists refuse: fix the list, never the check. Until the template vendors that release, its page doesn't hold visitors to these lists. Say so.

## What a world's code can do today

In a world from the template, on kit 0.110.0, through `ctx.controls` and the scene:

- **Run a round.** The kit has no round of its own: a round is your code. `ctx.controls.setPlaying(true)` steps the bar and the title aside while it runs, and `setPlaying(false)` brings them back. For the length of a round only, never a whole visit.
- **Say what is happening** with `ctx.controls.say(...)`.
- **Hear what a player means** with `ctx.controls.means(...)`: see `controls-in-every-mode` for what it hears on 0.110.0.
- **Let a thing be taken in a headset** with `ctx.grabbable(mesh, options)`. A thing held can be thrown (`release: "throw"`), can strike (`strikes`, `onStrike`) and can block (`blocks`, `onBlock`). Never make this the only way to play: most visitors have no grip.
- **Your own interactions**, as "Your own interactions" in `RULES.md` says: pointer events on `ctx.renderer.domElement` on a flat screen, and `select` in VR. `src/scenes/game.ts` counts a light when the visitor walks close to it.
- **Keep one visitor's progress** with `worldSaves()` from `nswp-sdk/three`. That is a save, not a score board.

## A worked round: target practice

This is the guide's example, `docs/examples/a-round.ts`, without its two getters (`running` and `hits`). Thirty seconds, a hit for each target fired at, the bar stepped aside while it runs, and the score handed to `record` at the end.

```ts
import type { Controls } from "nswp-sdk/ui";

export function targetPractice(controls: Controls, targets: object[], o: { seconds?: number; record?: (hits: number) => void } = {}) {
  const seconds = o.seconds ?? 30;
  let hits = 0;
  let running = false;
  let timer: ReturnType<typeof setTimeout> | null = null;

  // A click or a tap on a target fires at it, and the round is told which target.
  const means = controls.means([{ meaning: "fire", says: "Fire at a target", things: targets }]);
  means.on("fire", (down, thing) => {
    if (running && down === true && thing !== undefined) hits++;
  });

  const end = () => {
    if (!running) return;
    running = false;
    if (timer) clearTimeout(timer);
    timer = null;
    controls.setPlaying(false);
    controls.say(`Time. ${hits} ${hits === 1 ? "hit" : "hits"}.`);
    o.record?.(hits);
  };

  return {
    start() {
      if (running) return;
      hits = 0;
      running = true;
      controls.setPlaying(true);
      controls.say(`Go: ${seconds} seconds.`);
      timer = setTimeout(end, seconds * 1000);
    },
    // The visitor leaves the range: a round running ends there, and nothing more is heard.
    leave() {
      end();
      means.done();
    },
  };
}
```

What to know before you copy it:

1. **It counts a click or a tap on a target, and nothing else.** That is the only way a world can hear a shot today: at a casual desk and on a phone. It does not count the held item's dart, and it does not count a headset's or an intense desk's shot. Say so to the owner.
2. **`things`, and the listener's second argument, are on the kit's main and not released.** They are newer than kit 0.110.0. The guide says they reach the template with the next release. On 0.110.0 they are not in the kit's types. Check the world's kit before you use them:
   ```sh
   grep -n "things?:" vendor/nswp/sdk-types/means.d.ts
   ```
   If it prints nothing, this world's kit has no `things`. A click on a thing is also given by the world's page, not by the controls alone (`controls.meanOn`). In the kit repository's worlds the page does that. In the template, check that the plumbing does:
   ```sh
   grep -n "meanOn" src/plumbing/boot.ts
   ```
   If either prints nothing, count a target with the scene's own interactions (above), and keep the rest of the round as it is.
3. **A click on a named target is the world's.** The held item does not also fire at it.
4. **`record` is yours to give.** In the kit repository's own worlds it is `kit.scores.record` for a board. In a world from the template there is no score board: leave `record` out, or keep the visitor's best as a save.
5. **Call `leave()` when the visitor leaves the place,** so nothing more is heard.

`setPlaying`, `say`, `means`, `on` and `done` are all in kit 0.110.0.

## Check it

- Run `npm run check` after every change.
- Try the round at a desk both ways of moving, on a phone, and in a headset: see `controls-in-every-mode` and `check-in-every-mode`.
- Everything a visitor needs must still work by pointing and selecting. A round that only a headset or only a keyboard can play breaks the template's rules.
- Tell the owner which ways of playing can score, and which cannot yet.
