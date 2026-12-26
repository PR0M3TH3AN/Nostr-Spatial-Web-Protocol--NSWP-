# Hyperspace never stops between two worlds

- **Asked:** 2026-12-24, by the owner: "right now when I go from one world to the next world through the hyperspace style
  door and airlock, there's like a pause and a glitch where it just kind of goes dark for a second and the hyperspace
  animation does not continue to play. I'm wondering if we could somehow have the airlock immerse the player and then
  prefetch the website until it's completely ready to go while the animation is playing around the player, and then load
  in the next site and have the exit portal open up?"
- **Who:** the NSWP builder (steps 1 and 2), BitBrowser (steps 3 and 5), BitPortal (step 4).
- **State (2026-12-24):** steps 1 and 2 are built in the kit (`packages/sdk/src/hyperspace.ts`), tried in made-up headsets, not
  yet on a Quest. The recipe is with BitBrowser for step 3. Steps 4 and 5 are not begun.
- **Related:** [bitbrowser-crossing-stays-in-vr](bitbrowser-crossing-stays-in-vr.md),
  [arrive-immersive-at-once](arrive-immersive-at-once.md), [doors-straight-through](doors-straight-through.md),
  [the crossing's own page](../wormhole-crossing.md).

## Why it stops today

1. **The world being left stops the stars itself.** `chamber.ts`, `renderFrame`: they move only outside a headset, and
   only for the first 1.5 s of each stage. In a headset they stand still from the start. That was a careful choice about
   comfort (2026-12-18). The owner's words above replace it.
2. **Between the two pages nobody draws them.** The old page and its headset session end before the new page has one.
   BitBrowser shows its own loading door there, on a dark floor. Any other browser shows an empty page.
3. **The world being entered starts with a plain dark blue room.** `arrive.ts`, `holdArrival`: with the wormhole style it
   clears to one colour and holds its clock at 0. There are no stars, and the line on the card doesn't move. Only when
   the world's own crossing takes over do the stars come back.

## What it becomes

The visitor walks in, the stars close round them and keep moving. The next world loads behind them. When it is ready to
be stood in, the far end opens and they walk out. At no moment is there an empty or a dark view.

1. **The stars keep moving, in a headset too,** for as long as the crossing lasts. They go at an even, gentle pace while
   it waits: no speeding up, no turning, no tilting of the visitor. They stand still for someone whose device or settings
   ask for less motion.
2. **The world being entered draws the same stars from its first frame,** moving at the same pace, in place of the dark
   blue room. The pattern goes on where it was, as nearly as two pages can agree without telling each other anything new
   about the visitor (the clock of the day is enough). The far end opens only when the world's own first complete view has
   been drawn out of sight (that check exists).
3. **BitBrowser draws the same stars between the pages,** in place of its dark loading door. The next address, how far it
   has loaded and the way back stay as they are, in front of the stars.
4. **On a screen, inside BitPortal's frame,** BitPortal's own page draws the stars over the frame from the first step to
   the last, and the next world loads in that frame under them. One frame is enough: nobody can see what changes under
   the stars, and a second one would cost a second world's memory. They open when the world says it is ready to be stood
   in; a world that can't say so is shown as soon as it says it is there, as today. A door inside a world first sends its
   frame to the Airlock, and that stretch is dark too: the world has to tell BitPortal's page that it is leaving.
5. **In BitBrowser the next world loads fully behind the running one.** The world being left keeps its session and its
   stars until the next is ready, and then they change places. This is the owner's idea whole. It is engine work, so it
   comes after the engine's update.

Steps 1 to 3 together take the dark moment away in a headset, and step 4 does on a screen. Step 3 alone leaves the next
world's dark room. Step 5 takes away the change of pages itself. Steps 4 and 5 need the same word from a world, "ready",
so it is made once for both.

## Rules

- Loading starts when the visitor walks in, never for looking at a door. The door's check comes first, as today.
- A world loading out of sight makes no sound, joins no room, asks for nothing and counts no visit until it is shown.
- A world that doesn't come, or takes too long, says so among the stars with the way back. Nobody waits without words.
- Two worlds at once need memory. Where there is too little, step 5 falls back to steps 1 to 3.

## What the kit owes steps 4 and 5

Asked by BitPortal and BitBrowser on 2026-12-24, agreed between the two. The first two are built with steps 1 and 2.

- **The stars as a drawing of their own:** `nswp-sdk/stars`. No three.js, and it runs in a worker.
- **`motion` on `arriveImmersive`,** for a page that knows the visitor's setting.
- **A word to the page above as a world leaves by a door,** before the address changes, and one if they stay after all. It says
  nothing about where to. Without it BitPortal's page hears nothing until the Airlock has loaded. **Built on 2026-12-24**
  (`sayLeaving` in `packages/sdk/src/client-frame.ts`; protocol/02-doors.md, "The world is leaving"); BitPortal's page doesn't use it yet.
- **A world loaded before it is seen,** one way for a frame and for a page loaded ahead:
  - *it can wait* is a line in the world's manifest, since a client has to know before it loads it;
  - *not seen yet* and *shown* are `document.prerendering` and `prerenderingchange` in a page loaded ahead, and the client's messages
    in a frame. One place in the kit knows which, and everything else asks that place;
  - *ready* is the one new word, said once, after the first whole view is drawn;
  - until shown it joins no room, makes no sound, asks for nothing, reads no gamepad, asks for no headset session and counts no visit, and
    "ready" waits for no frame of another site's. *Shown* starts the world's own time. It may never come;
  - in a frame it holds back until the answer to its `here`, for a short fixed time at most. An answer that says nothing of waiting
    means shown, so an older client costs a moment and nothing else.

  Its form goes into the protocol, and BitPortal and BitBrowser read it before it is fixed.
- **One direction all the way in a headset:** each page fixes the way the streaks come from in its own first frame. Somebody who turns
  their head while the pages change may see the far end jump. If that shows on a Quest, the three agree on a direction to hand over.

## Left over from steps 1 and 2

- **The arriving world held its own stars up: now built in pieces.** In a headset a page draws its own frames, so while it built its world in
  one go the stars stood still. The start now gives them a frame after every 90 ms of work (`pauseForStars`, `packages/sdk/src/arrive.ts`).
  Measured on 2026-12-24 on the laptop, with its graphics, a made-up headset, a processor slowed four times and no programs made in the
  background (`AS_HEADSET=1 GPU=1` in `trials/arrive-immersive.mjs`), old and new in turn, medians of three runs each:

  | from the session's beginning | Grove | Cathedral | Forge |
  | --- | --- | --- | --- |
  | longest standstill behind the stars | 0.62 → 0.13 s | 0.86 → 0.15 s | 0.47 → 0.17 s |
  | the world stands | 0.67 → 0.81 s | 0.90 → 1.08 s | 0.53 → 0.64 s |
  | last hold over 0.1 s ends | 1.00 → 1.06 s | 2.58 → 2.71 s | 1.49 → 1.55 s |
  | holds over 0.1 s in the 5 s after the world stands | 2 → 2 | 7 → 8 | 5 → 3 |

  The mark was 0.1 s, and an arrival at most a tenth longer. Neither is quite met: 0.03 to 0.07 s is missing, and the world stands a fifth
  later. The picture is calm about 0.1 s later than before. A real Quest's times aren't measured.
- **A world that loads by itself** waits for `kit.stands` before it touches the main door, the menu or the hands, as the Forge does.
- **What is still one piece.** The Cathedral's choir as it is made (about 0.15 s slowed), and its Docent being dressed (about 0.15 s). A world's first own frame, 0.15 to
  0.25 s, after the stars.
- **A world made in another engine** (the Godot addon) covers its start with a still drawing in HTML
  (`packages/sdk/src/engine-crossing.ts`): still on a screen too, on the old dark ground.
- **`nswp-sdk/arrive` is meant to be light, and brings about 100 KB of web address endings** that it never uses: `settings.ts`
  is brought in, and with it the whole of `@nswp/core`. Taking them out would let the room stand sooner on a first visit.

## Done looks like

- In BitBrowser on a Quest 3S, five doors in a row, first and repeat visits: the stars never stop and the view is never
  dark or empty, seen by the owner.
- Each crossing's longest standstill is measured, from the last frame of one world to the first of the next.
- The same on a computer and on a phone, in an ordinary browser, inside BitPortal.
