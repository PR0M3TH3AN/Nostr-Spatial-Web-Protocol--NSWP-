# A press means the key it began on

Asked by BitPortal, 2026-12-29, from its own bar; the orchestrator agreed, behind the next kit release. BitPortal has its own mend live and takes it out
once a kit has this one: tell it the version. Checked in the kit's code the same day: all three are here too.

**The rule.** A press counts where it goes down and comes up on the same key, and the key still means the same. Otherwise nothing happens.

## 1. Built, 2026-12-29: every way of pressing holds to it

`ui/same-press.ts` says what a key means and keeps each press's beginning; `ui/hud.ts` and `menu-aim.ts` go by it. Seen first in a browser
(`trials/held-press.mjs`, the desktop, twice): the menu's key held down opened and closed the menu nine times, a number and Enter pressed nine
times, and a finger, a mouse and a trigger pressed what a key had turned into.

- What stays: a swaying arm may still end on a neighbour that was there at the pull, and a count in a key's words is no change of meaning. A sum is.
- Space on the bar with the menu away is a jump (`jump.ts`), by intent; in the open menu it presses the row it is on.
- Better than BitPortal's: each finger has its own beginning, by `pointerId`.
- Not covered: a switch that something else turned while it was held, its words the same ("On" or "Off" isn't in them).
- A space typed in a box is no press, and Enter is a press of its own (2026-12-30). In kit 0.188.0 a space was remembered from a box too, until the
  page's next turn: with Enter in the same burst, as from a text expander, the box kept its words and nothing was sent. The keyboard on the wrist
  reads a joined keyboard's Enter itself, with no click of the browser's, and never had it; the chat's box had it and is mended with the rest.
- Escape held down is one press too, and its repeats stay with the menu it closed.

## 2. A menu that is emptied loses the world's colours

`ui/port-below.ts`: a second plain `here` from the page that is up starts `coloursMayGo`, and a page says its look only once, so the bar goes back to the
visitor's own colour. With `again` they stay. The colours should stay for a second `here` from the same site with no load since, and go as today after a load.

## 3. An emptied menu says a line under the address

`ui/port-below.ts`: a line is said under the world's name, or its host where no name is known. After a second `here` the name is gone until the page describes
itself, and a line said just then comes as "portal.bitblocks.network: …". The last name that site said should stand until it says another, or a load comes.

## Done when

- `trials/held-press.mjs` green; and 2 and 3 as a visit of `trials/menu-client.mjs`.
- BitPortal has the version.
