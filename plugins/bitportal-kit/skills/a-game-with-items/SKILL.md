---
name: a-game-with-items
description: Use when asked for a game in a world where visitors hold items, such as target practice with a blaster. Says bluntly what a world's own code can and cannot reach today, so that no call is invented, and teaches one worked round.
---

# A game with items

Read this before you promise the owner a game: it says what a world's own code reaches today, and what it doesn't yet. The kit's guide is `docs/a-game-with-items.md` in the NSWP repository. Where this skill and the world's `RULES.md` or `AGENTS.md` differ, those files win, `RULES.md` first.

## What a world's code cannot do yet

This is true of a world made from the template, and of the kit repository's own worlds too.

- **Its own rule for what a hit does to a person.** Where an item's effect says `health`, the kit takes it from the person reached, always (below). A world can keep its own score or side beside it, from where things land (`ctx.play.onLanded`), never instead of it.
- **Ask what the visitor holds or wears.** A stall can't say "pick up the blaster first".
- **A thing named for a meaning, pressed in a headset.** A click or a tap on it works at a desk and on a phone; a headset's trigger doesn't press it yet. For anything a headset visitor must start, give them `ctx.grabbable` or a ring they walk into as well.
- **A referee** (one page deciding for everyone), checking scores, or granting, giving or lending items.

And a world made from the template has one more: **the kit's own stick and buttons on a phone** (`controls.offer({ pad: true })`) are drawn by the kit repository's own worlds and not yet by the template's page. There, a world that wants them draws its own.

Do not invent a way round these. Never run an item's script, never fire an item a visitor holds, and do not change `src/plumbing/` to reach more. If the owner asks for one of these, say it is not built for a world's code yet, and offer what is below.

## What the kit does by itself

Where a world lets items work, with nothing more from the world:

- The held item's presses work, through the item's own script: the trigger in a headset, the mouse at a desk, the Fire and Reload buttons on a phone.
- What it sends out flies the same on every device, falls, sticks to whatever solid shape it meets for a few seconds, then drops off and is gone. Your walls and targets are ordinary meshes: nothing of yours has to be an item.
- The person reached decides that it reached them, on their own device.
- With no rule of the world's own, it takes from their health. A person is full at 5. Health begins to come back after 4 s with nothing reaching them, one every second. At nought they are down for 3 s.

What is said to the room is only this: a thing was sent, it reached someone, something was done, how someone is (health only), and an item's colours. Where a thing landed, a world's own bodies, an item's supply and how anyone plays are said nowhere. Do not say them to the room yourself.

**The items rule.** `"items"` in `world.json` is the owner's to set: `none`, `allowed` or `play`. Do not set it for them. It changes what their world announces, and they must sign and announce again after it changes. The kit's guide says `play` is what makes items work. The template's README says `play` is "the same today" as `allowed`, and the template's plumbing runs item scripts under both. Tell the owner both, and let them choose.

**Which items.** From kit 0.115.0, `world.json` may also name the items it takes: `"items_only"` (only these items or makers) or `"items_refused"` (every item but these). Each entry is an item's coordinate `37303:<maker>:<name>`, or a maker's 64-hex key for all of their items. A refusal beats an allowing, an only-these list with nothing usable in it lets no item in, and `none` still refuses everything. These are the owner's to set too: they are signed into the announcement, at most 64 entries in each. A refused item does nothing in the world, and its holder sees "Not allowed here". The world's door says "Only some items here". `nswp sign-world` refuses a list longer than 64, any entry that is neither an item's coordinate nor a maker's key, and an `items_offered` item that the world's own rule or lists refuse: fix the list, never the check.

## What a world's code can do today

In a world from the template (its kit today is 0.127.0), through `ctx` and the scene:

- **Run a round.** The kit has no round of its own: a round is your code. `ctx.controls.setPlaying(true)` steps the bar and the title aside while it runs, and `setPlaying(false)` brings them back. For the length of a round only, never a whole visit.
- **Say what is happening** with `ctx.controls.say(...)`.
- **Hear what a player means** with `ctx.controls.means(...)`: see `controls-in-every-mode` for what it hears.
- **Items in play** (`ctx.play`), where `world.json` says `"items": "play"` and the world has rooms; `null` anywhere else. `ctx.play.onLanded(fn)` hears where every thing sent came to rest, and on what or whom, from every way of playing; `supply` and `refill` say how many of a thing a visitor carries; `bodyHolds` and `sendFor` give the world's own bodies an item to hold and fire. Nothing of it is said to the room.
- **Scores and achievements:** `ctx.scores.record(board, score)` where `world.json` names `boards`, and `ctx.achievements.earn(id)` where it names `achievements`, each with its capability; `null` otherwise. A visitor's best is kept on their device; posting it is theirs.
- **Let a thing be taken in a headset** with `ctx.grabbable(mesh, options)`. A thing held can be thrown (`release: "throw"`), can strike (`strikes`, `onStrike`) and can block (`blocks`, `onBlock`). In kits after 0.174.0 a ring shows where a hand can take it; `may` says who may. Never make this the only way to play: most visitors have no grip.
- **Your own interactions**, as "Your own interactions" in `RULES.md` says: pointer events on `ctx.renderer.domElement` on a flat screen, and `select` in VR. `src/scenes/game.ts` counts a light when the visitor walks close to it.
- **A HUD of the game's own** (in the template from 2026-12-16; `src/plumbing/types.ts` lists them): `ctx.gameArm()` is the place on the left forearm to hang it in a headset, shown while that arm is raised and the menu shut. `ctx.gameHealth()` is `{ value, full }` in play (undefined out of it). `ctx.gameItems()` says items may be used here. Stop the HUD while `ctx.crossingActive()` (a crossing's walls are up). `ctx.gamePosition()` is where the visitor stands (`ctx.camera` is the head). The Forge's Woodland Dive is the worked example (`sites/forge/src/game.ts`).
- **Keep one visitor's progress** with `worldSaves()` from `nswp-sdk/three`. That is a save, not a score board.
- **A character that talks** (from the kit release after 0.159.3): a conversation as data, checked by `checkConversation` and run by `DialogueRunner` from `nswp-sdk/dialogue`, its story kept with `savedStories(worldSaves())`. `docs/controls-kit.md`, "Talking with a character". The panel is `addTalk(controls, { who, name, conversation, host, camera, parent, presenting })` from `nswp-sdk/three` (call its `update(dt)` each frame): using them opens it, a click, a tap, the trigger, or ↑ ↓ and F says a line, never a number key. Give it a Docent as `face` and its eye speaks each line; a Docent is posed from its `head` (put it where it stands, at `DOCENT_STANDING_EYES`; its group stays at the origin), so give `who` an unseen body standing there for presses to meet. In a template world all of this is one line, `ctx.talk({ who, name, conversation, face, host })` (template 284 on): its story is kept for the world by `world.json`'s `d`, and `checkConversation` comes from `nswp-sdk/dialogue`. Heard as well as shown (from the kit release after this one): `createVoice` from `nswp-sdk/voice`, given to `addTalk` as `voice`, says each line in a voice made in the page (CHIMERA), each character's own by its name or one given (`"woman"`). It runs WebAssembly and its files are served by the world (`voice/kit/`, from the kit's `assets/voice/` with their licences), so it is the owner's choice like `webassembly`: never switch it on for them, ask. Cues in brackets (`"[whispers] Over here."`) aren't said, they shade the voice. Where it can't speak, lines are shown as ever. A template world gets it in a template release after that kit release. `docs/controls-kit.md`, "A character's voice".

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

1. **It counts a click or a tap on a target.** That works at a casual desk and on a phone. With items in play, count the held item's darts instead from `ctx.play.onLanded`, by what each landed on: that hears every way of playing, a headset's trigger and an intense desk's mouse included.
2. **`things`, and the listener's second argument, are in every kit from 0.111.0,** and the template's page gives a click or a tap on a thing (`controls.meanOn`). In a world made from an older template, check both before you use them:
   ```sh
   grep -n "things?:" vendor/nswp/sdk-types/means.d.ts
   grep -n "meanOn" src/plumbing/boot.ts
   ```
   If either prints nothing, run `npm run update`, or count a target with the scene's own interactions (above).
3. **A click on a named target is the world's.** The held item does not also fire at it.
4. **`record` is yours to give:** `ctx.scores.record` for a board `world.json` names (`kit.scores.record` in the kit repository's own worlds). With no board, leave `record` out, or keep the visitor's best as a save.
5. **Call `leave()` when the visitor leaves the place,** so nothing more is heard.

`setPlaying`, `say`, `means`, `on` and `done` are in every kit from 0.110.0.

## Check it

- Run `npm run check` after every change.
- Try the round at a desk both ways of moving, on a phone, and in a headset: see `controls-in-every-mode` and `check-in-every-mode`.
- Everything a visitor needs must still work by pointing and selecting. A round that only a headset or only a keyboard can play breaks the template's rules.
- Tell the owner which ways of playing can score, and which cannot yet.
