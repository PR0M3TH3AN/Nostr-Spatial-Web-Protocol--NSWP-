# kit-hands: its headset session sometimes never starts

- **Asked:** 2026-12-14, by the orchestrator, for the Performance session: "kit-hands' session start flaking 1 in 2 on
  the desktop is a trial fault worth a small fix later. Write it into the backlog as yours."
- **Who:** the Performance session (`trials/kit-hands.mjs`).
- **State:** asked.
- **What happened:** on the desktop test session, PR 1622 at 848240b0 failed kit-hands with "the Grove starts a
  session in the made-up headset": `{"failed":"idle"}`, after 56 s, at load 1.94; the six checks after it all need
  that session. The same code at f9995147 passed all 10 there in 8 s, and all 10 on the ThinkPad on the branch and on
  main. Nothing of the hands is fetched before the session, so it isn't the hands.
- **Likely cause:** the trial opens the menu (`hud.setOpen(true, "look")`), waits for Enter VR to be visible, then
  presses its middle once with a real mouse. If the menu is still opening or moving, that one press can land beside
  the button, and the trial then waits its 30 s for a session that was never asked for (56 s to fail against 8 s to
  pass fits that).
- **Done looks like:** the press made once the button has held still for a few frames, and pressed again (a real
  mouse each time, never a scripted call: `scripted-calls-count-as-presses`) if no session has begun within a couple
  of seconds, up to three times; the report saying how many presses it took. kit-hands passes ten runs in a row on
  the desktop.
