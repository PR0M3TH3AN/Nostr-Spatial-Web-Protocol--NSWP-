# What you can touch: a short pointer line, and a mark where a thing can be taken

- **Asked:** 2026-12-21, by the owner: "In our bitportal kit and anywhere in a NSWP where there is something the user can
  unteract with within a few feet, we should activate the same kind of needle/laser pointer so the user knows they can
  unteract with and select things on the bitportal menus or in-game signs/consols. I also immagine using some context aware
  indications like this for objects like the physics boxes in our test forge world where if they can be picked up the player
  moves their hands closer and a grab indicator appears on areas where things can be grabbed from. This could be a universal
  UI/UX thing for picking up items laying around. Like guns or other objects. Kinda like we have the seats in the church or
  benches".
- **Who:** the NSWP builder, in the kit, so every world has it without doing anything. Then Forge and the other worlds.
- **State (2026-12-22):** the pointer line is built in the kit and our own worlds' page, meant for kit 0.173.2, and not yet
  tried on a Quest ([check 120](../owner-quest-checks.md)). Still to do for it: the template's page, Godot, the Forge (which
  has a line of its own), and the switches for a world and a visitor. The grab mark is designed, nothing built.
- **Related:** [things-to-pick-up-and-an-inventory](things-to-pick-up-and-an-inventory.md),
  [how-things-are-held](how-things-are-held.md), and [Quest check 111](../owner-quest-checks.md).

## The rule everything follows

The owner: "they should be there when the user needs them and gone when they are not needed or might get in the way", and "they
should be context aware." When in doubt, show nothing.

## The pointer line

- **The look.** The owner: "the old pointer had really long lines and circles on the end that i did not like. It should look
  more like the quests native UI pointers". So: a thin, soft, white line that starts at the controller's tip and fades
  out after 20 to 30 cm, and a small filled dot with a thin dark edge, flat on the thing itself. Never a ring, and never on the floor.
- **When.** Only while a hand points at something a press would act on now: the menu, a keyboard, a panel, a sign, a seat, a
  door in reach. It reaches as far as the press does (2 m, doors about 3 m), so it never promises a press that won't work.
  One line at most, from the hand that leads.

## The grab mark

- A quiet mark at the place to hold, when a hand comes within about 35 cm. It closes, with one light buzz, when a squeeze would
  take the thing. It goes once the thing is held.
- One thing for each hand, the nearest: a shelf of twenty things shows one mark. A thing that can't be taken shows none.
- **How it looks: A, the ring near the hand.** The owner chose it from three pictures on 2026-12-22: "I like the first one. Ring
  near hand". It belongs to grabbing alone: the pointer line keeps its plain dot, and one hand never shows both.

## What changes with the moment

| What is going on | What shows |
|---|---|
| Nothing near to press or take | Nothing |
| The menu or a keyboard is open | Only for that, nothing in the world behind |
| A hand is close to something to take | The grab mark, and no line from that hand |
| Holding something that fires or does something | No line from that hand, except on a menu |
| Moving fast, or hands on a vehicle's controls | Nothing |
| Locked, sold out, or someone else has it | Nothing that looks pressable; a press still says why |

At a desk and on a phone, the thing under the pointer lights up instead. A world may turn this off for a game that hides things,
and a visitor has one switch of their own.

## Order

1. The line, on menus, panels, signs, seats and doors.
2. The grab mark, then the same in Godot.
3. Forge's boxes. They don't use the kit's way of taking things yet. Then COMBATRIG, the Grove, the Workshop and the church.

## Done looks like

- Every thing that lights up acts when pressed, and nothing else does. The mark is closed only when a squeeze would take the
  thing. Checked in a made-up headset, with 200 things about. At most three extra draws, none when nothing is near.
- Then the owner's Quest: is it clear, is it ever in the way, are the distances right? The sizes here are first guesses.
