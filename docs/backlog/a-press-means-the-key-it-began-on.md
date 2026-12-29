# A press means the key it began on

Asked by BitPortal, 2026-12-29, from its own bar; the orchestrator agreed, behind the next kit release. BitPortal has its own mend live and takes it out
once a kit has this one: tell it the version. Checked in the kit's code the same day: all three are here too.

**The rule.** A press counts where it goes down and comes up on the same key, and the key still means the same. Otherwise nothing happens.

## 1. Where the kit doesn't hold to it

Each is shown in a browser before it is mended (the orchestrator): `trials/held-press.mjs`, letters A to I. Read in the code so far, not yet run.

- **The menu's own key held down. First: it is the one people meet** (the orchestrator, 2026-12-29). The keyboard repeats, and `ui/hud.ts` `onKey` opens and
  closes the menu at every repeat, in any world.
- **A number key held down** presses the bar's key at every repeat in the same way. A world's page inside a client (`menu-above.ts`) already passes no
  repeats up. Enter on a key of the bar is repeated by the browser itself.
- **A finger or a mouse held longer than 1.2 s on the flat bar or menu.** `ui/hud.ts` holds the drawing still for `PRESS_MS` and then draws anew. The browser
  gives the press to whatever stands there as it ends.
- **A headset's trigger.** `menu-aim.ts` `up` refuses what wasn't there at the pull, but lets a key through whose words changed meanwhile ("nor that a row's
  words have changed since"). A row that turns into its opposite keeps its id.

What stays: a swaying arm may still end on a neighbour that was there at the pull. A count in a key's words is no change of meaning ("Chat: 2 new").

**Shape.** One small helper says what a key means (its words up to the first figure or colon) and is used by all three. `PressBox` carries it, `up`
compares it where the press ends on a key that was there at the pull: the same id with another meaning is nobody's press. The flat side compares the element
and the meaning at the pointer's going down and at the click. A click no press came before (a script, a screen reader) counts as today.

**Better than BitPortal's, if it can be had:** its known gap is a second finger on the page, with which the first one's click goes through. Kept by
`pointerId`, each finger has its own beginning.

BitPortal's: `src/shell/same-key.ts`, `src/shared/bar-meaning.ts`, `barDown` in `src/walk/main.ts`; trials `cyberspace-bar-still.mjs`, `bar-trigger.mjs`.

## 2. A menu that is emptied loses the world's colours

`ui/port-below.ts`: a second plain `here` from the page that is up starts `coloursMayGo`, and a page says its look only once, so the bar goes back to the
visitor's own colour. With `again` they stay. The colours should stay for a second `here` from the same site with no load since, and go as today after a load.

## 3. An emptied menu says a line under the address

`ui/port-below.ts`: a line is said under the world's name, or its host where no name is known. After a second `here` the name is gone until the page describes
itself, and a line said just then comes as "portal.bitblocks.network: …". The last name that site said should stand until it says another, or a load comes.

## Done when

- A test for each way of pressing: held past the redraw, the number's repeat, Enter's repeat, Space, the trigger on a key that changed its meaning, and one whose
  count changed, which still counts.
- `trials/held-press.mjs` green, red on the kit before it; and 2 and 3 as a visit of `trials/menu-client.mjs`.
- BitPortal has the version.
