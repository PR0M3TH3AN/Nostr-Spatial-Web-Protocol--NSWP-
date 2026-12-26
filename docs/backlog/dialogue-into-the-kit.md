# Talking with a world's characters: the playground's dialogue, in the kit

- **Asked:** 2026-12-15, by the owner, for the Forge world's agent: it should "talk and have dialogue like the bar
  tender from the playground". This is item 3 of [forge-worlds-are-bitportal-worlds](forge-worlds-are-bitportal-worlds.md),
  which also asks for the bartender's face and voice. The orchestrator: kit first, so any world's agent uses it; the Docent first, then
  Astra's Forge guide. Plan only; nothing is built until the orchestrator answers the plan.
- **Who:** the kit (this plan). The agents session for what stays in nswp-agents. Astra for the Forge guide, on the
  kit's API.
- **State:** PR 1 (`nswp-sdk/dialogue`) merged 2026-12-15 (NSWP 1687). PR 2 (`addTalk`) merged 2026-12-15 (NSWP 1691). PR 3 (the Tour's guide talks, its face speaking) merged 2026-12-15 (NSWP 1693). PR 4 (the voice) built 2026-12-15, for review. **The licence is given (2026-12-15)** for PRs 1 to 3: the owner, asked "Release the
  playground's dialogue, its memory and the talk panel into the kit under MIT: yes, or not yet?", answered "Yes". The voice's
  own code (PR 4) was not part of that question: ask him with PR 4, together with its header change.
  **Given (2026-12-15):** the orchestrator recommended releasing the voice's own code into the kit under MIT, and the
  header change (WebAssembly allowed only in worlds that switch the voice on, the Tour first); the owner: "Yes to all".
- **PR 4 as built:** `nswp-sdk/voice` (`packages/sdk/src/voice.ts` and `src/voice/`): the playground's speaker
  (`bark-voices.ts` less its arena's bark kinds and `BarkVoices`), its agent voice, its mood words (less the
  instructions for minds and the ElevenLabs list) and the engine's door, about 1,500 lines moved; `createVoice` for a
  world. Changed on the way in: it plays through the world's own sounds (`sounds.input("effects")`), waits a moment for
  sound to be let out rather than dropping the line, stops a line's later parts when hushed, and a line's cues shade
  its voice. `addTalk` takes `voice`: each line heard from where the character stands, the next made ahead, closing
  stops it. The files (`packages/sdk/assets/voice/`, 2.1 MB, `PROVENANCE.md`): CHIMERA and CMUdict byte for byte as
  nswp-agents pinned them (since main took the same CHIMERA in #1746, the kit's one copy under `assets/chimera/60ae9f9/`
  and `src/chimera/60ae9f9/`; the voice adds none of its own), with their licences, and `processor.js` built from the kit's source
  (`scripts/voice-worklet.mjs`, checked by a test). Our worlds: `"voice": true` in sites.json (refused without
  `"webassembly": true`) serves them at `voice/kit/` in that world alone; `kit.talk({ voice: true })`. The Tour's
  guide is the first: the Tour's rules gain `'wasm-unsafe-eval'`, no other world's change. `trials/voice.mjs` hears its
  first line through the world's output after a real click. BitPortal's `scripts/sdk-entries.mjs` must name `./voice`
  (in `SDK_LEFT`) before the next release. The template takes it after that release (its page's `ctx.talk` and its
  build copying the files where `world.json` says `"voice": true`).
- **Corrected on building PR 1:** `journal.ts` is not the quest log. It is the playground's interaction journal (a
  record of model calls, for the owner to copy out), and nothing in talking needs it: it stays in nswp-agents. The quest
  log is the runner's own (`DialogueRunner.quest`), in `dialogue.ts`.
- **PR 1 as built:** `packages/sdk/src/dialogue.ts` (878 lines: 772 moved, the voice's types and `savedStories`
  written), 14 tests on a conversation of the kit's own (a gardener and a well-keeper, not the café's). The story is in
  the kit's saves, slot `"story"`, one story for each world, written at most once a minute and when the page is hidden.
  BitPortal's `scripts/sdk-entries.mjs` must name `./dialogue` (in `SDK_LEFT`) before the next release, or
  `release:prepare` stops at step 0. The template's example conversation follows that release, with the panel (PR 2).
- **PR 2 as built:** `packages/sdk/src/talk.ts`, `addTalk` from `nswp-sdk/three`. The panel hangs in the room in the
  sheet's look in every way of playing, not as a page overlay. Choosing goes through the kit's meanings: `use` on the
  character opens it; each line is a thing `interact` means, so the page's one press (click, tap, trigger) says it.
  ↑ ↓, the wheel and F are its own at a desk while it is open; a click says the lit line too, moving the intense way (since 2026-12-25). Our worlds' page has `kit.talk(...)`, which keeps the
  story in the visitor's saves. The template's page gets the same `kit.talk` after the release (it vendors the kit).
  `trials/talk.mjs` runs it at a casual desk, an intense desk, on a phone and in the made-up headset.
- **Builds on:** [branching-conversations](branching-conversations.md) (the format and its decisions) and
  [dialogue-choices-without-number-keys](dialogue-choices-without-number-keys.md) (the keys), both built and live in
  the playground. This is step 3 of [agents-playground-world](agents-playground-world.md) for the dialogue alone:
  nswp-agents' `docs/INTO-THE-KIT.md` lists `dialogue.ts` under the agent module, but the dialogue needs none of the
  rest.

## What it is, in the playground

The café's bartender: walk up, use them (F at a desk, a tap, the trigger), and a panel opens.

- It shows their line above your choices: branching lines, conditions, flags, a quest log.
- A choice is made with ↑ ↓ or the wheel and F, a click, a tap, or pointing and the trigger in VR. Never a number
  key: those are the menu bar's.
- Walking away ends it.
- The structure is the maker's data, checked. A mind, where there is one, is only the voice.

## What I'd take (in nswp-agents today, `main`)

| What | File today | Lines | Into the kit as |
| --- | --- | --- | --- |
| The format: conversations, points, options, conditions, effects; its checker; the runner (NPC tier); matching typed or said words to a shown option with no model | `src/dialogue.ts` | 772 | `nswp-sdk/dialogue`: light, no three.js, tested like arithmetic. `DialogueRunner`, `checkConversation`, `matchOption` keep their names |
| The quest log, from the story's quest lines | in `src/dialogue.ts` (`DialogueRunner.quest`); `src/journal.ts` is something else and stays | — | The same entry |
| The talk panel: their line above the choices; the mark moved by ↑ ↓ or the wheel and said by F; click, tap, point and trigger; walking away ends it | `src/embed/talk-panel.ts` | 326 | Rewritten on the kit's own sheet (`console-sheet.ts`, `panels.ts`), not the playground's `console3d.ts`, so it looks and presses like the kit's menus in every mode |
| The keys while a dialogue is open | `LIST_KEYS`, `listKey`, `wheelStep` in `src/interact.ts` | ~40 of 328 | The kit's controls: a dialogue holds ↑ ↓, the wheel and F while open and gives them back when it closes. The menu bar's number keys are never touched |
| Baked lines: each authored line said in character once by its maker and shipped with the world, free to every visitor | the `BakedLines` type, `src/games/cafe/talk-baked.ts` | 35 | The type and the runner's use of it. A world ships its own |
| The tests | `test/dialogue.test.ts`, `test/interact.test.ts` (its list keys) | ~600 | Moved with their code. The talk panel's own check (`worlds/playground/checks/dialogue-keys.mjs`) becomes a sealed kit trial |

- **The story** (flags, attitude, quest log: the level save) moves from `browserStore` (the page's storage) to the
  kit's saves (NSWP-12, `saves.ts`): sealed to the visitor, there on any device.
  - A guest's story stays on the device until the account is secured; it is the same key, so nothing is lost. That
    was decided in branching-conversations.
  - `memoryStore` stays, for tests and for a world that wants nothing kept.
- **The host** (`DialogueHost`): the world tells the runner who the visitor is, what state things are in, and what
  they carry (the Bag, NSWP-17) or were given (NSWP-16, `claimed` only until the kit can sign).
  - The character's `say`, `order` and `play` are callbacks.
  - A Docent with no agent body leaves `order` and `play` out, and the checker says so for any conversation that uses
    them.

## What I'd leave

- **The mind's voice:** `src/dialogue-voice.ts` and what it needs (`cast-mind.ts`, `openrouter.ts`, the Cast and
  Companion tiers). It is paid, and waits on BitLogin keeping keys (agents stage 2). The kit keeps only the hook
  (`DialogueHost.voice`, left out: the NPC tier), so it plugs in later with no change to a conversation.
- **The playground's console:** `src/embed/console3d.ts`. The kit's sheet does its work.
- **The playground's table of inputs** (the rest of `src/interact.ts`). The kit's own controls and actions say what
  a press means in each mode (intent-in-every-mode).
- **Barks and the arena** (`src/arena/barks.ts`), the café's own conversation (`src/games/cafe/talk.ts`, rewritten
  as a test fixture), the agent module and orders. None is needed to talk.
- **Spoken words:** matching what was said to a shown option is taken (`matchOption`, free). Hearing it is the kit's
  speech (`speech.ts`), which a world switches on as today.

## The face and the voice

The Forge item asks for the bartender's face and voice too.

- **The face** is the kit's already: the Docent's eye screens (`docent-screens.ts`, the artist's faces). While a line
  is said, the face shows speaking, and it settles when the line ends. This is a small change in the kit's Docent,
  driven by the runner's `say`, and comes with the Docent piece (3 below).
- **The voice** is the playground's CHIMERA voice: the engine and its worklet, the line store and speaker, and the
  mood words. About 1,500 lines of our own code: `src/embed/bark-voices.ts` (1,069), `src/mood.ts` (206),
  `src/embed/agent-voice.ts` (167), `src/chimera-engine.ts` (140) and `src/chimera-worklet.ts` (117).
  - It also needs 2.1 MB of files that aren't ours, each with its licence text beside it: `chimera.wasm` (1.2 MB,
    MIT, Jameson Hodge) and `cmudict.txt.gz` (0.87 MB, BSD-style, Carnegie Mellon University).
  - It runs WebAssembly, so it is on only where a world turns WebAssembly on (`"webassembly": true`,
    [webassembly-per-world](webassembly-per-world.md)) and switches the voice on.
  - Its files are copied only into those worlds, never into every world's build.
  - With the voice off, a character's lines are shown, as in the playground on a page with no sound.
  - It is its own piece (4 below), after the Docent talks.

## How it reaches a world

```ts
import { DialogueRunner, checkConversation } from "nswp-sdk/dialogue";
import { createDocent, addTalk } from "nswp-sdk/three";

const docent = createDocent("guide", { designation: { emoji: "👋", title: "Guide" } });
addTalk(controls, { who: docent, name: "Guide", conversation, host: { world, visitor } });
// The Docent shows "Talk" where it is used; the panel opens, turned to the visitor, and walking away ends it.
```

- **At a desk:**
  - Intense: ↑ ↓ or the wheel and F; W and S still walk, and nothing else is lost while it is open.
  - Casual: a click on a line, with the keys too; Escape leaves.
- **On a phone:** a tap, on larger lines.
- **In VR:** a panel in the air beside them, turned to the visitor. Point and pull the trigger, as the kit's menus
  are pressed. The stick is not taken: it walks, and walking away leaves. The wrist menu stays reachable.
- **The hint** says the keys of the mode in use, never "1 to 9".
- **A stranger's words:** a line is text, drawn and spoken, never run. A conversation can't press the visitor's menu
  or ask their sign-in address for anything. Buying goes through the ordinary buying path.

## How big, and in what order

Four PRs, each from main, each through the gate:

1. **`nswp-sdk/dialogue`:**
   - the format, checker, runner, word matching and quest log, with their tests;
   - the story on the kit's saves;
   - docs: a section in controls-kit.md, the plugin skill, and the template's README (a world's `conversations/`).

   About 900 lines moved and 200 written; no three.js. The template gets an example conversation, checked at build
   (`npm run check`).
2. **`addTalk`, the panel:**
   - on the kit's sheet, in all four modes;
   - the held keys, and the hint;
   - a sealed trial: one conversation chosen through at a desk (keys and wheel), on a phone (taps) and in the made-up
     headset (point and trigger, with the wrist menu still opening);
   - a check that no number key reaches it.

   About 450 lines written, and the trial about 300. engine:check, and the template page wired too.
3. **The Docent talks:** a Docent in one of our own worlds with a short conversation, and its look trial. Then
   Astra's Forge guide uses `addTalk` (Astra's PR, on the kit's release). Small: about 150 lines, mostly the
   conversation.

4. **The voice:** CHIMERA as a kit voice module a world switches on, with WebAssembly on for that world. Its third-
   party files are copied only into worlds that use it, each with its licence text beside it. About 1,500 lines
   moved, its tests, and a trial that a line is heard (the audio graph's output, sealed). Then the Forge turns it on
   for its worlds (its `webassembly` setting is Astra's).

Then the playground takes it back from the kit (the agents session), and its own copies go.

## Before any of it

1. **A licence (the owner's word; given 2026-12-15 for `dialogue.ts`, `journal.ts` and the talk panel).** nswp-agents has no licence file: its code is the owner's, all rights reserved.
   Moving `dialogue.ts`, `journal.ts` and the talk panel into the kit puts them under the kit's MIT licence
   (INTO-THE-KIT.md, "What may go public"). The voice's own code (4) needs the same word. Its third-party files are
   MIT (CHIMERA) and BSD-style (CMUdict), both cleared to go public with their licence texts beside them. The
   Docent's faces are the kit's already.
2. **Rule 11 is met.** A name enters the kit when more than one world uses it: the playground, the Docent in our
   worlds, and the Forge guide.
3. **No protocol, no kind.** A conversation is a world's own data, as a scene is. Nothing is published, and the
   story is a save.

## Done looks like

- A visitor walks up to the Forge's guide, uses them, and talks through a branching conversation: at a desk with the
  arrows or the wheel and F, on a phone by tapping, and in a headset by pointing and pulling the trigger. No number
  key ever chooses a line.
- The guide's face shows speaking while it talks, and, where the world turns the voice on, the line is heard.
- What they chose is still true when they come back, on another device.
- Any world makes a character talk with `addTalk` and a checked conversation file.
