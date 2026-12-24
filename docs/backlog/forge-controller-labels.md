# The Forge: what each button does, written at the hands

- **Asked:** 2026-12-23, by the owner, from the Agents panel on the Quest, with a picture of the Forge in VR: "in forge we need
  button indicators and lables for the controller. so the user can just look at therehands and see what button does what."
- **Who:** the Forge session builds it. Its drawing is a module of its own, so the NSWP builder can take it into the kit for every world.
- **State (2026-12-23):** live in the Forge since 2026-12-23 (Forge 5626bc68), not tried on a Quest. For every world: the kit takes it over later.
- **Related:** [hands-in-a-headset](hands-in-a-headset.md), which already wanted labels on the controls in every world;
  `packages/sdk/src/held-tag.ts`, the small tag over a held thing.

## Today

The hands and the controllers in them are drawn, but nothing says what a button does.

## Wanted (the orchestrator, for the owner)

- A short label with a thin line to each part that does something now: trigger, grip, stick, A, B, X, Y, Menu.
- The words follow the tool in use, and come from the same table as the buttons themselves, so they can't be wrong.
- They come when one looks at the hand, and go when one looks away or pulls the trigger. A new person sees them a little longer.
- The part under the thumb lights up with its label before it is pressed.
- Readable at arm's length without leaning in, for both hands and for left-handed use.
- A setting: "Button names: when I look at my hands · always · off".
- At most one draw per hand, redrawn only when a word changes.

## One table, for every world

The owner, the same day: "build a table. and if this needs to be a bitportal level thing then thats fine too. im sure other worlds
would like the option".

- Today no single table says what a button does (read in the code): the kit handles some presses, the Forge reads others from the
  controller itself, and a few depend on being in water, at the table or in a game.
- The table's form and the drawing are the kit's. A world fills in what each button does now, and its own words for it. A world that
  says nothing gets the kit's own buttons named: move, turn, menu, pick up.
- A press and its label read the same line of the table. A test goes through every tool on both hands and fails where a press does
  something its label doesn't say, or a label names something that does nothing.
- The visitor's setting holds in every world, like the other ways to move and hold.
- First in the Forge, with its words and its table in the shape the kit will take. The kit's part goes to the NSWP builder in one line
  before it is built, then to BitPortal's room and the template.

## Order

After the trees and the sun's shadows are live, together with Delete from
[the owner's four asks of the same day](forge-delete-comments-keyboard-saves.md). A Quest check goes with it.
