# Casual and intense, asked once: in a headset and at a desk; a phone is always casual

- **Asked:** 2026-11-21. The owner: "in bitportals VR mode, we need an
  "casual" and an "intense" mode. Where in casual its click to move and in
  intense its smooth locomotion. (i like smooth loco in VR)"
- **Who:** BitPortal (to check its room shows it and say what the owner
  will see); the kit has it.
- **State (2026-12-08):** live in part: step 1 (BitPortal 169, merged to its main 2026-11-22), step 3 in kit 0.76.0
  (the `headset` setting and the two one-time questions) and a fade for the kit's jumps in kit 0.83.0. Not recorded as
  done: BitPortal keeping `headset` in its settings note, and the owner's own walk on the Quest (Done looks like).
  Earlier state: building. Step 1 merged (BitPortal pull request 169, b1dbc81: intense now goes through a door from BitPortal's room). Step 2, checked: the kit's own way out was already right (a world reads how the visitor moves before ending the session; the Gallery told the Airlock `moving=intense` in the made-up headset), and `keptSettings` was not a fault (`intense` is the desk's, `turn` the notch). Step 3 written in the kit: the `headset` setting, the two one-time questions, "How you move", touch never intense. Next: BitPortal keeps `headset` in its settings note, and its room asks. Not live.

## What is already built

The kit has exactly this (`createXrInput`, `packages/sdk/src/input.ts`,
since well before today), and BitPortal's room uses it:

- In a headset, the menu's **Moving** section has one switch, "Headset
  controls: casual" or "Headset controls: intense".
- **Casual:** point at the floor and press to step there; turn a notch at
  a time. The default.
- **Intense:** one stick walks and the other turns, smoothly, with the
  whole view. Under it, walking, turning and which hand moves can each be
  changed separately.
- The choice is kept for that device and carried through doors, so
  choosing intense once keeps it in every world.

Casual was the default for everyone until 2026-12-11 (a standing rule then:
smooth movement makes some people unwell, so nobody got it unasked). The
owner then made intense the default in a headset, with a note the first
time: see the last section.

## What to find out

- Whether the owner has seen the switch on the Quest, and if it worked:
  the menu in a headset opens from the small button low in front of you,
  or above the wrist.
- If it is hard to find, that is the thing to fix (the switch first in
  the Moving section, or offered once on entering a headset session).

## What the BitPortal session found (2026-11-21, in the made-up headset on BitPortal main 40629f1)

- **The switch works and survives a refresh,** but it is three presses
  deep (Menu, Moving, "Headset controls"), and Moving is the 12th of 18
  tabs in the headset's menu. Nothing in the room says it exists.
- **Intense is lost at every door (a fault).** Leaving through a door in
  VR, the room ends the headset session first and only then reads how the
  visitor moves, so it reads the desk's switch and the Airlock carries no
  `moving=intense`. Each world is its own site, so it opens casual. The
  same may be true of the kit's own way out (`portal.go`), and the carried
  settings (`set=`) show the desk's choice rather than the headset's.

## What is being done (the orchestrator's order, as design; the owner may overturn it)

1. BitPortal: read how the visitor moves before ending the session, both
   places, with a test.
2. The kit: the same order in its own way out, and `set=` carrying the
   headset's choice, with tests.
3. The kit, for every world: the first time a device enters a headset
   session, offer the choice once, in the headset (casual or intense, and
   that it can be changed later); remembered, never asked again, never
   asked of someone who arrived carrying a choice; casual if dismissed.
   The owner, the same day: "when the user enters vr the game should pop
   up an option for the first time they enter VR and ask if they prefer
   casual or intense mode. And then it should save that setting in the
   users settings that syncs and is persistent. I think its a nostr note".
   So the choice becomes one of the settings that travel (core
   `TravelSettings`, a new field named under rule 11), and BitPortal's
   sealed settings note (NIP-78, only the visitor's key can open it,
   NSWP-11) keeps it, so a second device starts from it and isn't asked
   again.
   The switch reads "How you move: casual / intense". The menu's order of
   tabs stays as it is.

## At a desk too, and never on a phone (the owner, 2026-11-21)

"And something similer should happen the first time someone enters the
game in 2D desktop mode. Casual or intense. Then save and be the defaut.
Mobile is always casual."

- At a desk with a mouse: the same one-time choice on the flat screen
  (casual: click to walk, drag to look; intense: the mouse looks, keys
  walk). The answer is the desk's `intense` setting, which already travels
  and is kept in BitPortal's synced note. Choosing intense never takes the
  pointer until they press something.
- On a phone or tablet: always casual, no question, no intense shown.
- Desk and headset are two choices, each asked once; one never answers
  the other.

## How it is carried (the orchestrator's decision, 2026-11-21, after the BitPortal session's check)

- The kit's own way out was already right (step 2 needed no change), and
  `set=`'s `intense` and `turn` are the desk's choice and the headset's
  notch, as written. The headset's choice travels only as `moving`, which
  is present only for intense, so "answered casual" couldn't be told from
  "never asked".
- So the headset's choice gets one new field in `TravelSettings`, with
  both values, as the desk's `intense` already has (NSWP-11 first, a name
  given under rule 11, vectors). `moving` stays as it is.
- A world asks the headset or desk question only when nothing for that
  choice arrived and nothing is kept on that site; BitPortal's sealed note
  keeps both. A world reached with nothing carried asks once on that site.

## A fade for jumps the kit makes (the orchestrator, 2026-11-22)

Spawn points (NSWP PR 316) step an arriving visitor aside with the same
instant cut a headset step is, because the kit has no fade for a jump. In
casual mode, every jump the kit makes for the visitor (a step, stepping
aside on arrival, a door) should get a short fade to black and back.
Intense mode keeps the instant cut. This is a kit addition, built with
this item, not before.

Built on the NSWP builder's branch `fade-jumps`, not merged
(`docs/plans/seated-mode.md`, 3.4): `Comfort.fade`, the travelling
`fade`, `xrInput.jump`, and the Moving switch. A headset step, a step back
with the stick, and stepping aside on arrival all fade for casual and
cut for intense. A door needs none, since a new page starts the headset
session again with nothing seen to move. Engine worlds come with the
plan's section 4.

## Intense by default, with a floating note the first time (the owner, 2026-12-11)

- **The owner, from his Quest in BitBrowser (voice-typed):** "also let's make smooth turning and the more intense
  motion controls the default for bit browser and then people can tone it down with the teleport and turn if they
  prefer maybe the first time they've log in they should have a float up like a floating pop up tell them that that
  they can adjust that in the settings".
- **The orchestrator's decision:** the kit's default in a headset becomes intense (smooth walking and turning) for
  every visitor, not only in BitBrowser, so the kit is the same everywhere. A visitor who has already chosen keeps
  their choice. The first time in a headset, a small floating note says they move and turn smoothly and that
  Settings has steps instead, with a button that switches there and then. It replaces the one-time question, and it
  closes by itself or with a press. A phone stays as it is.
- **Who:** the NSWP builder.
- **Built (2026-12-11):** `DEFAULT_COMFORT` is the intense way (smooth walking and turning, no narrowing, no fade).
  The one-time question is gone; in its place, the first time in a headset with nothing chosen or carried, the
  kit's menu comes up at a "How you move" note (`MOVE_NOTE` in `comfort-controls.ts`): "You walk and turn smoothly
  with the sticks. If that makes you feel unwell, move in steps …", with **Move in steps instead** (casual, kept,
  and the menu goes) and **Keep moving smoothly**. Left alone it goes by itself after 15 seconds; gone, or put
  away, is intense, kept, and it is never shown again. Every engine shows it, through the console (`show:` and
  `hide:` signals; Godot through the engine console). A phone and the desk's question are unchanged. The protocol
  says it too: NSWP-09 "Nothing slides unless the visitor was told, with steps one press away", NSWP-11 "Asked
  once", NSWP-02 "How a visitor moves", NSWP-03 `moving`.
- **Mended 2026-12-24 (found by BitAgents):** the 15 seconds no longer close a menu somebody is using. Once they have
  pressed or scrolled anything in it, it stays until they put it away, and the note goes with it. A way of moving they
  chose in the menu meanwhile is kept; it used to go back to smooth.
- **The note is the kit's menu at a short tab, not a separate small card.** It works in every engine for this
  release that way. A small card of its own is a follow-up if the owner wants one.
- **Checked:** `trials/move-note.mjs` in the made-up headset (the Gallery): a new visitor moves smoothly; the note
  comes up with its two presses; left alone it goes after about 15 s and intense is kept; the next visit shows no
  note; "Move in steps instead" gives steps, notched turns and the fade, kept; someone who chose casual before
  stays casual with no note. Unit tests in `engine-hands.test.ts`. Not yet on the owner's Quest.

## Done looks like

The owner, on the Quest, switches to intense in BitPortal's room, walks
smoothly, goes through a door, and is still moving smoothly in the world
on the other side.
