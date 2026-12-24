# What you can touch: a short pointer line, and a mark where a thing can be taken

- **Asked:** 2026-12-21, by the owner: "In our bitportal kit and anywhere in a NSWP where there is something the user can
  unteract with within a few feet, we should activate the same kind of needle/laser pointer so the user knows they can
  unteract with and select things on the bitportal menus or in-game signs/consols. I also immagine using some context aware
  indications like this for objects like the physics boxes in our test forge world where if they can be picked up the player
  moves their hands closer and a grab indicator appears on areas where things can be grabbed from. This could be a universal
  UI/UX thing for picking up items laying around. Like guns or other objects. Kinda like we have the seats in the church or
  benches".
- **Who:** the NSWP builder, in the kit, so every world has it without doing anything. Then Forge and the other worlds.
- **Asked again, 2026-12-23:** "still in many bitportal menus, I still can't see a consistent context aware pointer. Some menus I still
  need to hunt around for buttons." The answer is in kit 0.178.0 ([check 139](../owner-quest-checks.md)): the way to an open menu's buttons
  shows, what is lit is what is pressed, and a press just beside a button counts. The owner's own room, Cyberspace and the Airlock get
  it with BitPortal's next release.
- **And in Cyberspace, the same evening:** "these hands in cyberspacestill dont have the pointers for the menus." BitPortal's own pages
  had no line at all yet. It is built and goes live once its tests in a made-up headset are green.
- **Live in the kit's worlds since kit 0.179.0** (2026-12-23, late evening): what a hand points at gets a white line round it and a light
  over it, and the line stays with the hand that points while the other hangs. On kit 0.178.0 a hanging hand took it away: in a
  made-up headset a door stayed dark in 60 of 60 frames ([two-hands-one-aim](two-hands-one-aim.md)). Not yet tried on a Quest.
- **A press beside a row, by what the row does (asked 2026-12-24, by BitPortal's session and the orchestrator):** the kit's help for a
  swaying hand went by a row's first word, and so missed rows that sign, tip or follow. Built for the next kit: every row of the
  kit is in one of two lists (`packages/sdk/src/press-boxes.ts`), `press-rows.test.ts` fails on one in neither, and a world's own row
  takes only a press on itself until it says `careful: false`. The Forge's own rows and its arm tools have to say it. Not yet tried on
  a Quest.
- **State (2026-12-22):** the pointer line is built in the kit and our own worlds' page, meant for kit 0.173.2, and not yet
  tried on a Quest ([check 120](../owner-quest-checks.md)). Still to do for it: the template's page, Godot, the Forge (which
  has a line of its own), and the switches for a world and a visitor. The grab mark is built
  in the kit (22 December: the ring), tried in a made-up headset only. The Forge's boxes come next.
- **Asked again:** 2026-12-23, by the owner: "Also, still in many bitportal menus, I still can't see a consistent context
  aware pointer. Some menus I still need to hunt around for buttons." See "On the menus" below: built in the kit and in our own
  worlds' page for kit 0.178.0, not yet tried on a Quest ([check 139](../owner-quest-checks.md)). Still to take it up, each
  with the same helper (`createMenuAim`): the template, BitPortal's room, the Forge's panels, COMBATRIG, and the Godot addon.
  A conversation's answers and the named buttons of a panel a world draws itself (`buttons`) are found the same way since the same kit.
- **Related:** [things-to-pick-up-and-an-inventory](things-to-pick-up-and-an-inventory.md),
  [how-things-are-held](how-things-are-held.md), and [Quest check 111](../owner-quest-checks.md).

## Still missing, says the owner (2026-12-23)

- **Said:** "Also, still in many bitportal menus, I still can't see a consistent context aware pointer. Some menus I still need to
  hunt around for buttons."
- **Why, from the code:** BitPortal's own room and Cyberspace never took up the kit's pointer, and their old rays are switched off,
  so a hand shows nothing there. In the kit's worlds it shows only once the hand is already on a panel, so one has to find it first.
- **Decided (the orchestrator, for the owner):**
  1. BitPortal takes up the pointer in its room, Cyberspace and the Airlock, first after its running round, with a test that
     goes through every surface that can be pressed.
  2. Kit 0.178.0: with a menu open, the line shows as soon as a hand points near it, and the dot stands at the nearest edge. The
     dot is larger on a button, the button lights up, the hand feels a light tick, and a near miss goes to the nearest button,
     never to Leave, Delete or Pay.
  3. One helper for every page, so that the Forge, COMBATRIG, the template and Godot behave the same.

## The rule everything follows

The owner: "they should be there when the user needs them and gone when they are not needed or might get in the way", and "they
should be context aware." When in doubt, show nothing.

## The pointer line

- **The look.** The owner: "the old pointer had really long lines and circles on the end that i did not like. It should look
  more like the quests native UI pointers". So: a thin, soft, white line that starts at the controller's tip and fades
  out after 20 to 30 cm, and a small filled dot, flat on the thing itself. Never a ring, and never on the floor.
- **When.** Only while a hand points at something a press would act on now: the menu, a keyboard, a panel, a sign, a seat, a
  door in reach. It reaches as far as the press does (2 m, doors about 3 m), so it never promises a press that won't work.
  One line at most, from the hand that leads.

## On the menus

The line used to show only once a hand's ray had met a menu. A hand's breadth beside it there was nothing, so people looked for
the menu first and then for the button. While a menu, a keyboard or a card is open:

- **Near it** (up to 15° outside its edge, a first guess): the line, faint, and a plain dot, 0.6° across, on the edge nearest to where the hand
  points. One sees which way to go.
- **On an empty place:** the full line, and the same plain dot.
- **On a button:** a larger dot, 0.9° across, the button lit, and one light tick in the hand as it arrives.
- **A press up to 1.5° beside a button** is that button's. Never where two are as near, and never one that leaves, deletes or pays.

The dots are measured by the angle they fill, so they look the same at every distance a menu can stand. The one on a button is a
see-through white disc with a small bright middle, so that the word under it can be read. It only fades outward: with an edge it
would be a ring, and that is the grab mark's.

With nothing open, nothing of this shows. One helper does it for every page, and a test goes over every point of every menu of
the kit: a new thing to press that the helper doesn't know fails it.

## The grab mark

- A quiet mark at the place to hold, when a hand comes within about 35 cm. It closes, with one light buzz, when a squeeze would
  take the thing. It goes once the thing is held.
- One thing for each hand, the nearest: a shelf of twenty things shows one mark. A thing that can't be taken shows none.
- **The look: a small, soft ring** (the owner, 2026-12-22: "I like the first one. Ring near hand", from three pictures: a ring,
  a glow, two arcs). As in the picture, it lies round the place to hold. Faint as the hand comes near; smaller and bright when a
  squeeze would take the thing.
- **The ring belongs to taking things alone.** The owner didn't like the old pointer's "circles on the end". The pointer line
  keeps its plain dot, and the two never show together on one hand.
- The rule at the top of this page stands above any drawing: there when it's needed, gone when it might be in the way.
- The same in every world, from the kit: guns, boxes, tools, holsters. Nothing on a thing that is locked or in someone else's
  hand.
- **Draws are counted.** Many things near one hand must not cost a draw each.

What the Forge's boxes need of the kit's way of taking things, since they are held by the physics and not by the hand:

1. A way of holding that never moves the thing itself.
2. While it is held, where its middle would be if it were attached, each frame (and its turn, if that is cheap).
3. "May it be taken?", asked before the ring closes and again at the squeeze, with a reason for a no.
4. A way for the world to let go of it.
5. A reach for each thing. The Forge's is about 3.2 m from the eyes.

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
2. The grab mark in the kit, and with it one place: the physics boxes in the Forge's test world, as the owner named them.
   Pictures from the made-up headset go to the orchestrator before any other world takes it up. This starts after kit 0.174.0
   and the pull requests already in line behind it.
3. The same in Godot. Then COMBATRIG, the Grove, the Workshop and the church.

## Done looks like

- Every thing that lights up acts when pressed, and nothing else does. The mark is closed only when a squeeze would take the
  thing. Checked in a made-up headset, with 200 things about. At most three extra draws, none when nothing is near.
- Then the owner's Quest: is it clear, is it ever in the way, are the distances right? The sizes here are first guesses.
