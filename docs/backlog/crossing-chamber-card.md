# A card in the crossing chamber, drawn by the client (the Airlock in VR)

- **Asked:** 2026-12-09, by the orchestrator for BitPortal, after BitBrowser asked for an Airlock drawn in VR so a
  visitor in a headset has no flat moment at `/go/` between worlds. It is the owner's standing word: every flat
  function in VR. BitPortal's plan, `docs/plans/airlock-in-vr.md` in BitPortal (merged 2026-12-09), says what the
  card is for in its step 2, the room's VR path, and step 3, "More about this place" and Change.
- **Who:** the NSWP builder, for the kit's half; BitPortal, for the room's Airlock, built on it.
- **State (2026-12-09):** `agreed`, then built in the kit (`crossing.ask`, NSWP's PR); BitPortal's plan steps 2 and 3 use it. The shape was agreed with BitPortal through the orchestrator the
  same day, with BitPortal's points 1 to 4 and the orchestrator's 5 to 7, then three more (Stop, the countdown, a
  press with no ask), in "The agreed shape" below. It is built after 0.142.0, before BitLogin's Allow if BitLogin's
  answers are slow. BitLogin's Allow is a separate piece: `what: "allow"` in the VR way (`ui/vr-way.ts`), not this
  card, waiting on BitLogin's four answers. Before: `createCrossing` (`packages/sdk/src/chamber.ts`) drew the chamber
  and its doors, but had no card that asks the visitor anything.

## The kit's half

A card in the crossing chamber (`createCrossing`), drawn by the client and never the world. Something like
`crossing.ask({ title, address, lines, buttons })`, resolving the button pressed, or a general VR panel the
skinning plan can reuse. That choice is the builder's. Either way it has:

1. **Lines of text.**
2. **An address line that's never cut short:** wrapped, never ended with an ellipsis, so the visitor reads the
   whole of where they are going.
3. **Two or three buttons,** pressed by ray and by hand, as the kit's other headset panels are.
4. **Pages** (the orchestrator's addition, the same day): a second page, as for "More about this place", holding a
   countdown, with a back button. Opening it holds the crossing where it is, as it does flat.
5. **Switches:** on/off rows, for the Airlock's Change (what goes with the visitor). The choices and their defaults
   are the caller's.

6. **A second user: BitLogin's sign-in drawn in VR** (the orchestrator, 2026-12-09; bitlogin beta
   `docs/vr-sign-in.md`). Its signer frame sends `confirm` { `what: "allow"`, `id`, `site`, `family?`, lines with the
   sensitive ones marked, the §SW9.3a line, accounts by number, `lasts` } and wants back `confirmed` { `id`, `answer`,
   `account: n` }. Allow and Not now have equal weight and neither is the default; a press within 0.9 s of the card
   coming up is refused; one card at a time. The card is made general enough for both users, and its shape is agreed
   with BitLogin through the orchestrator before either side builds.

## The agreed shape (2026-12-09)

```ts
crossing.ask(card): Promise<{ button: string; switches: Record<string, boolean>; choices: Record<string, string> }>
crossing.update(part)   crossing.page(id | null)   crossing.dismiss()   crossing.read()   crossing.stop(label?)
```

- **The card:** `title`, and `address` drawn whole (wrapped, never cut). Then:
  - `lines` (wrap, `warn`);
  - `switches` (`enabled`);
  - `choices` of one (options `enabled`, `chosen`);
  - `pages` (scroll, Back);
  - one to three `buttons` (`enabled`, `lead`), a hard cap, with no link type;
  - `countdown` on the card, with "Continuing in N…" and Cancel;
  - `onChange` on each switch or choice pressed.
- **A press resolves `ask` and leaves the card up.** `update` redraws in place. The card goes only on `dismiss()` or
  the move.
- **The countdown:** at 0 the kit only resolves `{ button: "timeout" }`, and never moves the page or ends the
  session. Opening a page or Cancel stops it.
- **The guard:** 0.9 s from the card coming up, or from an `update` that changes its buttons. A press with no `ask`
  pending does nothing, and is never held over.
- **`stop(label?)`:** a Stop button only, while a known world goes straight through. It resolves on its press, under
  the same guard, and goes with `dismiss()` or the move.
- **`read()`:** everything as drawn, for trials.
- **Pressing:** by ray and by hand, with scrolling by thumbstick, ray drag, wheel and drag.

## The client's half (BitPortal)

The room's Airlock uses the card for its VR path and for "More about this place" and Change, with `/go/`'s choices
and defaults (plan steps 2 and 3). Later the same card draws `/go/` in VR for a world's own doors (plan step 4).

## Done looks like

- Unit tests of the card's model: wrapping that never cuts the address, the pages and back, the switches.
- A made-up-headset trial with pictures: the card drawn in the chamber; a button pressed by the ray and by a hand
  resolves that button; the second page and back; a switch turned.
- Kit docs, the template's README and the kit plugin's skill say how a world or client asks with it.

It must not let a world draw over it, or cut the address short.
