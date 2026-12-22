# The mouse stays free beside a window over a world

- **Found:** 2026-12-22, by BitPortal's own trial and a run made for it (BitPortal 33013047), with and without a
  terminal open.
- **Who:** the NSWP builder (the kit), then BitPortal (a few lines in its shell).
- **State:** proven, for kit 0.176.0. Until then the menu's own rows ("Put your computers away", "Close your
  computers") work, and Escape frees the mouse.

## What goes wrong

At a computer, somebody who moves the intense way has "Your computers" open over a world and closes the menu. The world
takes the mouse to look round with, as it does whenever the menu closes. The next press on the window's "Put away" then
goes to the world, though nothing lies over the button. With the mouse free, the same press works at once.

Measured: before the press the world's canvas holds the mouse, and it hears all of the press; the page above hears none.
From the kit's code, not measured: that it is the closing menu which asks for the mouse.

## What changes

- The page above tells the world that a window of its own is open beside it. While it is, the world gives the mouse back
  and doesn't take it again.
- Keys, clicks and dragging in the world go on. That is the difference from the sign-in panel, which stops all of it
  (`panelUp()` in `packages/sdk/src/fps.ts`).
- It is a reason of its own: the sign-in code must not think that its panel is open.
- Only a client the world believes may say it, and it can only free the mouse, never take it.
- When the window closes, the mouse is taken at the visitor's next press in the world, not by itself.
- A world on an older kit doesn't know of it. There the menu's rows must go on working.

## Done looks like

- A trial in a browser that does give the mouse to a page: window open, menu closed, one press on "Put away" and one on
  "Close", each heard at once. The mouse must be the world's before each press, or it is green by luck. Red today.
- After that: BitPortal closes the menu as it opens the window, and the chat's own guard for the same thing
  (`src/shell/conversation.ts` there) can go.
