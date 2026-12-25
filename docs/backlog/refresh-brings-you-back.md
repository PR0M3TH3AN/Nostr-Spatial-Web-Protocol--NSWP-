# Refresh: the newest version, and the same spot

- **Found:** 2026-12-23, while old messages in Agents were being looked into with the owner. Proven the same night.
- **Who:** the NSWP builder for the kit's half, BitPortal for its own.

**What is wrong today:**

1. After an update, Refresh in a room loads the new room, but the page around it stays the old one.
2. Reloading the whole tab brings both, but one stands at the entrance and not where one stood.
3. With a terminal open, a page that renews itself on coming back to the tab ends the program in it. This one is mended first and
  by itself (BitPortal 730).

**The kit's half:** a room knows that the page above it, of the same site, was just loaded again, and then restores the place, the
microphone if it was on, and terminals, as at a refresh. Before a Refresh with a terminal open it says "Your terminal closes, and
its program may stop."

**BitPortal's half:** at a press, the page around reloads as well. Never by itself, never in a headset, never while a terminal is
open in the window of one's computers, and with one reload, not two. Whoever had filled the screen has it back at the first press.

**Later:** the same inside somebody else's world, which is another site; and a Bridge that keeps a program for some minutes when
its page goes, so that it can be taken up again.

**State, 23 December 2026, 08:30:**

- **Live since 03:20:** with a terminal open, the page no longer renews itself. It says that a newer version is ready and stays (BitPortal 730).
- **Live since 03:43:** in somebody else's world the page around says once "A newer version of BitPortal is ready", never in a headset
  and never over an open menu. It loads nothing by itself (BitPortal 726).
- **Live since 07:37:** the page around is renewed at a press of Refresh World in the menu's Help, in one's own room and Cyberspace, with
  the same spot afterwards (BitPortal 731). Agents keeps its open thread and unsent words over it (BitPortal 729).
- **Next (BitPortal 739):** a model chosen for the next Agents message is still lost when the menu closes, and so by Refresh too.
- **The kit's half is live since kit 0.177.0** (`packages/sdk/src/reloaded.ts`, `programs-running.ts`; docs/controls-kit.md, "Staying put through a
  refresh"). So are a question that speaks of leaving VR only in a headset, and terminals
  that each belong to the world or home that opened them. BitPortal's trials on the desktop show the place, the room, the microphone and one reload.
  Not tried: somebody signed in, a Quest, and choosing "stay" when the browser asks.
- **After that:** the same spot in somebody else's world. The page around has to tell the world that its load follows a reload, which is a
  small addition to the kit's protocol, so each world has it once it takes up that kit.
- **In a headset, the same way round too** (25 December 2026, found while answering how a new build reaches somebody standing in a world; the
  orchestrator asked for it). The rig's direction was kept and not the head's, so whoever had turned in their own room came back looking another
  way. The head's place and direction are kept now, and the first session after the refresh takes them up. Tried with stand-ins only. On a Quest it
  is part of check 80. Next: the template's page (`src/plumbing/boot.ts`), once a kit has it, and pages with their own `stay.keep`.
