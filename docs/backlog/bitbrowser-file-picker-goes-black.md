# BitBrowser: the screen goes black while choosing files

**Reported by the owner, 2026-12-25:** "when trying to select files in the filepicker in bitbrowser, if i move my hands or head a
certain way the screen goes black. it comes back if i move it back to the right spots."

## What is known (BitBrowser session, read in the code, not tried)

- It looks like a picture standing still: turning away, one looks past its edge.
- One sure cause: "Headset files" opens the headset's own file picker, which normally pauses BitBrowser, and a paused BitBrowser
  draws nothing.
- Another possible one: a world that stops while BitBrowser's own picker is open. The owner is asked once which picker it was.

## Done when

On a Quest, with either picker open, turning the head and moving the hands never shows a black room, in a world and outside one.
