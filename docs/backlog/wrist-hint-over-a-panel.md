# The wrist hint stands in front of a panel somebody is reading

- **Asked:** 2026-12-22, by BitPortal's session, through the orchestrator. Seen in Cyberspace in a made-up headset.
- **Who:** the NSWP builder, in the kit. BitPortal then tells the kit which of its boards are read.
- **State (2026-12-22):** built in the kit (`packages/sdk/src/arm-hint.ts`, `board-read.ts`, `trials/arm-hint.mjs`), not in a release yet. BitPortal then
  names its boards in `createConsole`'s `reading`. The template has no board of its own to name. Not seen on a Quest.
- **Related:** [headset-menu-on-the-arm](headset-menu-on-the-arm.md), [what-you-can-touch](what-you-can-touch.md).

## What happens

On a visitor's first time in VR the kit says once: "Look at your wrist, as at a watch, or turn a hand palm up, to find your
menu." The line comes up 0.8 m ahead of the eyes and 0.36 m below them. Cyberspace's search panel is a lectern whose top edge is
1.15 m up. Standing close, the hint covers "# Tags"; seated, it covers "Strangers' worlds". Everything the kit says in a headset
uses that place, so a refusal or "Saved." can land there too, but those are short answers to something the person just did.

It is said in the first frame of the headset session (`tellOfArm` in `packages/sdk/src/console.ts`, and the same in
`engine-hands.ts` for Godot), and is marked as said at that moment, whether or not anybody could read it.

## What is wanted

With a panel within about 2.5 m in the middle of the view, the hint stands beside it, or waits until the person looks away. It
must still come for somebody who hasn't found the menu.

## Proposed

1. **The hint waits, and nothing else does.** It comes once no panel has been in the middle of the view for about half a second.
2. **It doesn't wait for ever.** After about 30 seconds in front of a panel it comes all the same, above the panel's top edge.
3. **It is marked as said when it is shown,** not before. Somebody who leaves early hears it next time.
4. **Somebody who opens the menu first never sees it.** They have found it.
5. **The world names what is read.** `createConsole` takes the boards (`reading: () => [lectern, …]`), since the kit can't tell a
   panel from a wall. A world that names none keeps today's behaviour. The kit's own cards and keyboard count by themselves.

The numbers are first guesses (`ARM_HINT`, `BOARD_READ`).

Built so, with three things decided on the way. A board also counts when it is only where the hint would hang, so somebody looking
level over a lectern isn't interrupted either. The hint never takes the place of another line. And with nothing to read about, it
comes half a second into the session instead of in its first frame.

**Every line, not only the hint** (the orchestrator's yes, 2026-12-22): the room's notice ("You are in the room") came up over the same panel for about ten
seconds. Now, while a board is being read, every line goes over its top edge at once (`packages/sdk/src/board-read.ts`). Nothing
but the hint waits, and a line stays by a board for half a second after the eyes leave it, so a glance aside doesn't move it.

**Not over an open menu** (24 December 2026, asked by the orchestrator): the first-time note brings the menu up by itself, which isn't finding it. The
hint waits until that menu is put away, and goes if one opens while it is up. In Godot it waits, but a line already up stays its time.

**Godot** keeps saying it at once (`engine-hands.ts`): the kit's script there isn't told what boards the world has.

## Done looks like

- In a made-up headset at Cyberspace's panel, standing and seated: no hint over it, and the hint within a second of looking away.
- Facing the panel the whole time: the hint after 30 seconds, clear of the panel. With no panel about: as today.
- Then the owner's Quest: did they notice it, and was it ever in the way?
