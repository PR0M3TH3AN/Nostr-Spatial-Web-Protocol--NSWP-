# The Forge: what each button does, written at the hands

- **Asked:** 2026-12-23, by the owner, from the Agents panel on the Quest, with a picture of the Forge in VR: "in forge we need
  button indicators and lables for the controller. so the user can just look at therehands and see what button does what."
- **Who:** the Forge session builds it. Its drawing is a module of its own, so the NSWP builder can take it into the kit for every world.
- **State (2026-12-23):** asked. Not started.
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

## Order

After the trees and the sun's shadows are live, together with Delete from
[the owner's four asks of the same day](forge-delete-comments-keyboard-saves.md). A Quest check goes with it.
