# The Placement tool: the wrist menu and other places on the body, set by hand on a desktop page

- **Asked:** 2026-12-22 (UTC), by the owner: "we created a desktop browser rig for me to adjust and save the hand placement
  around the controller. Can we reuse that same rig to adjust where the bitportal arch and other menu buttons as well as
  the panels that are displayed on the wrist as well?" Then: "lets make that a keeper tool. That approach is pretty good i
  think. If we can expand on that with wrist menus and placement things that would be great."
- **Who:** the page is in the art repository (`bitportal-art`, `assets/hands/wrist-poser`); the NSWP builder puts what is
  saved into the kit.
- **State (2026-12-22):** the first job, the wrist menu, is built, and the owner has used it: "ok i have saved a layout id
  like to try in-game". The first layout is live since **kit 0.173.1**; the second goes into the next
  release. Neither has been judged in a headset yet.
- **Related:** [vr-hands-finger-placement](vr-hands-finger-placement.md) (the first tool),
  [headset-menu-on-the-arm](headset-menu-on-the-arm.md), [forge-place-on-the-player](forge-place-on-the-player.md).

## What it does

One page, opened on a computer. It shows an arm with the Arch, the world's button and the menu where the kit puts them. Each
can be moved, turned and resized, then saved as a file that the builder bakes into the kit. Asked for since, and built:

- "for the placement tool can we make the buttons and menus have a rotate around the wrist option?" One setting for each
  thing, and one for all of them.
- "i need a moving widget with the XYZ arrows on each item in world space and object space so i can get them exactly where i
  want them" (2026-12-22). Built the same evening: drag an arrow and the thing goes straight along it, in steps of half a
  millimetre; **World**, **Object** or **Off**, and the key G changes between the two.
- "can we give the wrist-poser.html the same movement and camera controls as forge desktop? Also we need a way to snap it
  back to the VR head location". The key C, or Home, or the button "Back to the headset".

## The owner's layout

One layout for both arms, the right the mirror of the left. Lengths are in centimetres.

| What | Before | Saved |
|---|---:|---:|
| The wrist point: back from the hand, and its two offsets | 3.8, 5.6, 0.8 | 2.1, 3.35, 3.35 |
| The buttons: up the forearm from the wrist | 5 | 8.05 |
| The buttons' width | 4.5 | 3.1 |
| The menu: along the forearm | 14 | 10.3 |
| The menu: toward its edge of the arm | 4.5 | 2.65 |
| The menu: off the arm | 2 | 0.45 |
| The menu's size, as a share of full size | 0.30 | 0.26 |
| The menu, around the wrist | none | -13° |
| The menu, tipped | none | -11.5° |

- The last two were new to the kit then. Since 0.173.1 they are `around` and `tip` in `FOREARM.menu`.
- **The second layout (2026-12-22, evening), made with the arrows:** "ok i saved a new wrist layout, put it in the menu". Only the
  menu moved: 3.1 cm toward its edge, and 2.65 cm off the arm. So it stands about as high as the buttons. For the next kit release.
- The first line mends a fault the tool found. The kit's wrist point sat about 3.8 cm to the thumb's side of the hand it
  draws, so the Arch hung off the wrist's edge.
- The kit's own arm trial has the same wrist numbers written into it, so it couldn't catch that. It has to change with them.

## Next jobs, in order

1. The hand on the controller: the older finger tool moves in, and its saved files still load.
2. A world's own wrist panels and buttons.
3. How held things sit in the hand.

Each job saves its own kind of file. The page is built again after each kit release that touches the wrist menu.
**Due now:** the page still starts from the kit before 0.173.1, so **Start over** goes back to the places before the owner's
first layout. Built from today's kit it has to take the kit's own `around` and `tip`, or a saved file would turn the menu twice.

## Done looks like

On the owner's Quest, the Arch, the buttons and the menu sit on the arm where the page showed them, on either arm.
