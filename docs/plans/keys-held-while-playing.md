# Crouch on Ctrl, and a game that a slip of the fingers can't close

A plan for `docs/backlog/keys-held-while-playing.md`, planned next after kit 0.111.0 by the owner's answer
(2026-12-02, "I agree to all. Yes"). Answered by the orchestrator, 2026-12-02 (below, "Answered"): built in the
order written.

## What the owner asked

- **Crouch:** "ctrl for crouch should be the default all the time in full screen or not." C stays as well.
- **The trap it makes:** in Chromium browsers Ctrl+W closes the tab and Ctrl+Shift+W the window, and a page can't
  turn those off in an ordinary tab. With W to walk, Shift to run and Ctrl to crouch, those keys are under one hand.
  In his Brave, in full screen with the keys held (the playground, D196), the window "Stays open".

## The short answer

1. **The table:** crouch at a desk, intense and casual, is the left Ctrl, held, and C as well (`MEANING_TABLE`, core).
2. **Ask before the page is left while a world says it is being played** (`beforeunload`, during `setPlaying`).
3. **In full screen, hold the game's keys** (`navigator.keyboard.lock`), so Ctrl+W there is only W. Never Escape.
4. **Refuse what a page may** while a game's keys are in use: Ctrl with S, D, R, F and the other game keys (save,
   bookmark, reload, find).
5. **Under a client, the shell's page does 2, 3 and 4,** on the world's word that it is being played. The browser
   holds keys only for the top page, and asks before leaving only for it, so a world's frame can't. It is the same
   code, given by the kit, run in the shell.
6. **The view goes down with crouch at a desk**, where a world means crouch: the kit's to do (D196).

## 1. The table

- `MeaningBinding` gets `also?: readonly string[]`: more keys for the same meaning. `meaningsOfKey` takes `code`
  and `also`.
- Crouch, intense and casual: `{ say: "Ctrl or C", code: "ControlLeft", also: ["KeyC", "ControlRight"], hold: true }`.
  Right Ctrl too, since some hands rest there; the words name Ctrl and C only.
- **The means hub lets Ctrl through as a game key.** Today it drops every keydown with `ctrlKey` set, Ctrl's own
  included. It will hear `ControlLeft`/`ControlRight` themselves as a meaning's key. A letter pressed with Ctrl held
  is still not a meaning: it stays a walk (the page's walking keys already ignore Ctrl) or the browser's.
- Held, as the kit holds crouch today: down is `true`, up is `false`, and leaving the page lets it go.
- **Vectors:** the table is core's and in the generated vectors, so they change with it (`npm run vectors:check`).

## 2. Ask before the page is left while a world is being played

- **While `controls.setPlaying(true)` is on,** the kit's world page handles `beforeunload`: the browser's own "Leave
  site?" question, in the browser's own words. Never when nothing is being played: a page that always asks is a
  nuisance.
- **The kit's own ways out don't ask:** a door, the Airlock, a crossing, going home. The kit sets a flag as it sends
  the visitor through one of them, so leaving by a door the visitor chose is never questioned.
- **The playground asks from the first step, anywhere.** I recommend "while a world says it is being played", as the
  orchestrator's brief had it. A world that is a game says so with `setPlaying` for the length of a round.
  *Answered: only while a world is being played.*

## 3. In full screen, hold the game's keys

- **When:** whenever the kit's own page is full screen at a desk, out of a headset, and the browser has the Keyboard
  Lock API (Chromium's: Chrome, Edge, Brave; not Firefox or Safari).
- **Typing still works with the keys held:** a chat row, a search, the kit's keyboard. Holding the keys keeps them
  from the browser's shortcuts, not from the page, and a box being typed in gets every key as before. A trial holds
  it: text typed into a row with the keys held arrives whole. Not only while playing: crouch is on Ctrl
  whenever a world means it, so Ctrl+W is one slip away whenever the visitor is walking.
  *Answered: always in the kit's own full screen at a desk.*
- **Which keys:** the walking keys and every key of the table at a desk that a browser would act on with Ctrl: W, A,
  S, D, Q, E, R, F, C, G, T, N and Tab (`GAME_KEYS`). Never Escape (the browser keeps it as the way out of full
  screen, and the kit's intense way already gives it the menu), and never M (the menu's key).
- **Given back** the moment full screen is left, the page is hidden, or a headset is put on.
- **Where the browser hasn't it,** nothing is held, and the kit says so once, the first time crouch is pressed in
  full screen there: "This browser can't keep Ctrl+W from closing the tab." Asking before leaving (2) is all it has.

## 4. Refuse what a page may

While a world's means include any desk key (`controls.meant()`), Ctrl together with one of `GAME_KEYS` has its
default refused (save, bookmark, select all, reload, find): what a page is allowed to refuse. This is the
playground's D195. Ctrl+W, Ctrl+T and Ctrl+N a page is not allowed to refuse: only full screen (3) answers them.

**Crouched on Ctrl, a player does what they could crouched on C** (*answered, the orchestrator, 2026-12-02*). Found
with step 1: every other kit key refused a press with Ctrl held, so crouched on Ctrl, Space didn't jump, F didn't use,
R didn't reload and M didn't open the menu. While crouch is held on Ctrl and a world means crouch:

- the game keys a page may refuse count as themselves: Space jumps, F uses, R reloads, and G, Q, E and the number row
  give what the table gives them;
- the browser's own Ctrl shortcuts for those (Ctrl+R reload, Ctrl+F find, Ctrl+S save, Ctrl+D bookmark) are refused;
- M with Ctrl opens the menu, as M does;
- Ctrl+W, Ctrl+T and Ctrl+N still only full screen's held keys answer (3).

A trial holds it with real presses. The step's pull request says plainly what Firefox and Safari do without the held
keys.

## 5. Under a client: the shell's page

- **The world already says when it is being played** (`MenuWorld.playing`, the menu protocol). The shell, whose page
  is the top one and holds the screen (`clientHoldsScreen`), runs 2, 3 and 4 while the world below says so, and holds
  the keys in its own full screen.
- **One implementation:** the kit gives `keepOpen(o)` (the name is the playground's, given) from
  `nswp-sdk/keep-open`, and both the kit's world page and BitPortal's shell use it. Nothing is added to a world
  frame's `allow`, and no new permission is given to a world.
- **The keys reach the world below as now:** the shell holds them from the browser, and passes them on as it passes
  keys today (the frame keeps focus while the world is being played).
- BitPortal's half is the BitPortal session's: the shell uses the kit's `keepOpen` on the world's `playing` word.

## 6. The view goes down with crouch at a desk

- Where a world means crouch and it is held, the kit lowers the eye by `CROUCH_DROP` (0.45 m), eased over 0.15 s,
  and back on release, at a casual and an intense desk, and with the phone pad's Crouch button. Not in a headset,
  where the visitor crouches with their own body.
- **Walking while crouched is slower** (`CROUCH_PACE`, 0.5 of a walk), as in the playground.
- A world hears crouch as now and may do more with it. The kit's part is only the view and the pace.
  *Answered: the kit's, the same in every world.*

## The template

The kit's world page and the template's page both take `keepOpen` and the view's drop. `npm run template:parity` will
name anything the template's page misses.

## Order (each its own small PR, from main)

1. **Core:** the table's `also` and crouch on Ctrl, with the vectors. The SDK: the means hub hears Ctrl.
2. **SDK:** `keep-open.ts` (ask, hold, refuse), used by the kit's world page. A trial in a headless Chrome for what a
   trial can show:
   - the question while playing, and none through a door;
   - `keyboard.lock` asked with `GAME_KEYS` in full screen, and given back out of it;
   - Ctrl gives crouch;
   - crouched on Ctrl, Space jumps, F uses, R reloads and M opens the menu, and the browser's Ctrl+R, Ctrl+F,
     Ctrl+S and Ctrl+D are refused (4).

   That Ctrl+W really stays inside the page is the owner's to see in his Brave (a Quest-style check on his page).
3. **SDK:** the view's drop and the slower pace while crouched.
4. **The template:** the same, from main, after the release that vendors 1 to 3.
5. **BitPortal:** the shell runs `keepOpen` on a world's `playing` word (the BitPortal session).

## Answered (the orchestrator, 2026-12-02)

1. **Ask before leaving: only while a world is being played.** Crouch is only heard where a world means it, and a
   world that means crouch is one that says it is being played. A question on every visit to a quiet world would
   teach people to click past it. The kit's own ways out never ask.
2. **Hold the keys whenever the kit's own full screen is on at a desk,** so Ctrl is crouch and never Ctrl+W there.
   Escape stays the browser's. Typing (a chat row, a search) still works with the keys held, and is tested (3, above).
3. **Names given:** `keepOpen`, `GAME_KEYS`, `CROUCH_DROP`, `CROUCH_PACE`, `MeaningBinding.also`, the entry
   `nswp-sdk/keep-open`.
4. **Crouched on Ctrl, the same as crouched on C** (4, above): the game keys count as themselves while crouch is held
   on Ctrl, and the browser's shortcuts for them are refused. In step 2, with its refusals.
5. **The drop and the pace are the kit's,** the same in every world (the owner's standing word: the kit is
   consistent for everyone). No world sets them now; if a game asks later, it comes to the orchestrator.

**How it goes:** built in the order above. The core table, the hub and the vectors come to the orchestrator as a
pull request. The shell's part goes to the BitPortal session through the orchestrator once the kit's part is
merged.
