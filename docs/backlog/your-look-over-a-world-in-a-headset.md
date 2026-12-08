# "Your look" over a world, in a headset, without leaving it

- **Asked:** the owner's standing want (`vr-is-the-point`, `stay-in-the-3d-world`): every function in VR, without
  leaving the 3D world. Changing your look is one. Written down 2026-12-03 from BitPortal's slice 8 report.
- **Who:** the NSWP builder (the kit, the template); BitPortal; BitLogin for way 2.
- **State (2026-12-08):** live in part: way 1's kit half since kit 0.117.0 (NSWP 962), its two mends since kit
  0.118.0, and BitPortal's shell on it (BitPortal 330, 2026-12-03). Way 2 is `a-look-signed-once`: BitLogin's side
  live, the kit's not built.
  Earlier state: asked. Way 1's kit half is merged (NSWP 962, "Your look"'s preview travels as the card's picture, 5 a
  second while the tab shows).

## Today (BitPortal 328, 2026-12-03)

- In BitPortal's room, "Your look" is the kit's editor with BitPortal's store. In a headset the body stands beside the
  menu.
- Over any other world the menu is the shell's, which doesn't carry the editor: that would load the renderer into the
  shell's page. So a world's "Change how you look" leads to BitPortal's room by the crossing, which in a headset means
  leaving the world.
- Over the room at a desk and on a phone, the shell's sheet shows the rows and keeps the look. The preview picture
  comes once BitPortal takes the kit with NSWP 962.

## Found on BitPortal's live look, kit 0.117.0 (the orchestrator, 2026-12-03)

1. **A row went in under the pointer.** After the first colour was picked, "Keep this look" went in above the swatches
   and pushed them down. The next press, aimed at "Your own", landed on it and kept Rust for that guest (undone at once
   with "Stop wearing a look"). Asked: rows must not appear under the pointer, flat, phone and headset alike.
2. **The letter "Y" for 5 to 8 s.** The first time "Your look" opens, the card shows its letter until the first picture.
   Asked: a picture as soon as the body exists, then turn.

Both are fixed in the kit's look editor (`addLookEditor`), merged for kit 0.118.0:
- Keep and Back now come after every other row.
- "Your own" now comes from the kept look.
- The Docent's file is asked for early: the first picture followed the file by about 330 ms in a trial, and the file
  was asked for only once the tab opened.

## Ways

1. **The preview travels as the card's picture** (NSWP 962, merged): the world below draws, and the shell shows the
   picture. In a headset over a world, the world still has to stand the body beside its own console.
2. **A look signed once** (`a-look-signed-once`, kind 37301, BitLogin's design approved): any world's own menu can
   offer the editor and keep the look as a signed note, with no client above.

## Done when

In a made-up Quest 3 over a world opened from BitPortal, "Your look" opens without leaving the world, the body stands
beside the menu, a colour chosen shows at once, and "Keep this look" keeps it where BitPortal keeps a look.
