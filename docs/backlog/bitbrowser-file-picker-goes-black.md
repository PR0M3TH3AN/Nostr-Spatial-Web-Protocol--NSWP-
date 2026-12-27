# BitBrowser: the screen goes black while choosing files

**Reported by the owner, 2026-12-25:** "when trying to select files in the filepicker in bitbrowser, if i move my hands or head a
certain way the screen goes black. it comes back if i move it back to the right spots."

**The owner, asked which way they went in:** "i clicked the + button to attach a file in bitagents". That points to BitBrowser's own
picker. Whether they were in a world, they didn't say.

## What is known (BitBrowser session, read in the code, not proven on a headset)

- While BitBrowser's own picker is open over a world, the world goes on. When it can't keep up, its last picture is held in place.
  Behind that lay a soft copy to about 80 degrees on each side, and past it black.
- With a window of the headset's own ("Headset files", or its first question about pictures) the world ends and BitBrowser pauses.
- A second fault found on the way: a file chosen through "Headset files" from BitAgents never arrived, because the menu closed and
  cancelled the picker.

## Mended, in the update with the wide window (not built into an app yet)

- While a panel is open over a world, a calm colour taken from the world's own picture fills everything around.
- The menu stays while the headset's window is up, so the file arrives, and Cancel leads back to the picker.
- In a world there is no "Headset files" for now. The headset's question about pictures comes by a press in the room, under a line.
- However the picker goes away, the page hears "nothing chosen" and never waits.

## Done when

On a Quest, with either picker open, turning the head and moving the hands never shows a black room, in a world and outside one, and a file chosen either way is in
the chat.
