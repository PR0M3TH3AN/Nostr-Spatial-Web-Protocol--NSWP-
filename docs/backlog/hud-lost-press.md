# A press of a bar key lost when the bar changes

- **Found:** 2026-12-16, by the Performance session, on the orchestrator's word, while looking for why a visitor
  might have to press Enter VR twice. The owner's rule: VR is the point, and lost presses come before speed.
- **Who:** the NSWP builder (SDK `ui/hud.ts`).
- **State:** built, on branch `kit-hotbar-keyed`. No PR yet. Not tried in a browser, on a phone or on the Quest.

## What was found

The HUD's bar (Enter VR, Home, Chat, a framed world's keys, the things kept, the tabs pinned) was rebuilt whenever
anything on it changed (`hotbar.replaceChildren` in `draw`): every key became a new button.

- **A pointer press was already safe.** Drawing waits while a press is being made (`pressing()` in `hud.ts`, from
  pointerdown on the HUD until pointerup, pointercancel, blur or the page hidden). Redraws from
  `controls.subscribe` and from the 400 ms tick both go through `draw`, so both wait.
- **Keyboard focus was lost.** Nothing waits while a key only has focus. A key reached with Tab lost focus at the
  bar's next change, and the visitor's Enter or space then pressed nothing.
- **The controller's or wheel's choice was let go.** Each rebuild called `clearChoice()`, so `bar-choose` after a
  change pressed nothing.
- **Scripted handles to a key went stale** (Playwright, trials).

Still not covered by the wait, and not changed here:

- A press held longer than 1200 ms (`PRESS_MS`) is no longer waited for. A redraw then would rebuild anything that
  changed under it.
- `pressOver` runs at the first sight of pointerup (window capture). If something then changes the controls during
  the same pointerup (a world's own pointerup listener calling `changed()`), `draw` runs at once, before the click.
  Whether a browser then loses the click is not tested.
- A world that stops pointerdown in a capture listener of its own on the window or document stops the HUD seeing the
  press begin, so nothing waits.

With this change, a key whose id is still on the bar is the same button through any redraw. So in all three cases a
press of a key that didn't go is kept, unless a key changed place and had to be moved.

## What was built

- `ui/bar-keys.ts` `keysKept`: keys by id; a kept key is changed in place, a new one is made, one gone is taken out,
  and only what is out of place is moved (`placeAll` from `rows-kept.ts`). It also says what each key was last drawn
  from, which is what a press acts on.
- `hud.ts`: the bar's keys and the lines between them are laid this way. The class, words, pressed state, number
  and face are changed in place. A key's press reads its item or pin at the press. The chosen key is let go only when
  it has gone from the bar.
- Tests: `packages/sdk/test/bar-keys.test.ts` (stand-ins, as `rows-kept.test.ts`).

## Still to do

- The menu's tabs (`tabs.replaceChildren` in `draw`) are rebuilt at every change to the menu in the same way. A tab
  pressed by the pointer is safe for the same reason, and a pressed tab is focused again. A tab reached with arrow
  keys or Tab loses focus at the next change.
