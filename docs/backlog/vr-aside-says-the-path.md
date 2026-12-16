# Leaving VR's line says the path it takes (no "finish on your phone" for a window)

- **Asked:** 2026-12-10, by the orchestrator, from BitPortal: `VR_ASIDE_SAYS["sign-in"]` said "Taking you out of VR
  to finish on your phone" for BitLogin's sign-in window too. BitPortal's own Sign in in a headset
  (`signInHere`, `outOfVr(…, "sign-in")`) opens BitLogin's window, finished in that window on the headset, not on a
  phone. The line should match the path, and every line was to be checked for the same assumption.
- **Who:** the NSWP builder (the kit); BitPortal passes `"phone"` for its phone rows with its next vendoring.
- **State (2026-12-10):** building, branch vr-aside-says-the-path. Its PR waits until after kit 0.149.0's deploy.

## Found

- `"sign-in"` carried two paths: the kit's and BitPortal's phone rows (BitLogin's `/headset/` page) and BitPortal's
  sign-in window. Only the phone's is finished on the phone.
- The other lines (`secure`, `wallet`, `files`, `buy`, `allow`, `file`) say "BitLogin's page" or "this device": right
  for every path. The guest's Create an account using Phone passed `"secure"` ("secure your account on BitLogin's
  page"), though it is finished on the phone.
- Where the browser shows windows in VR, a window that opened there was said nothing at all.

## Done looks like

- `"sign-in"`: "Taking you out of VR to sign in, in BitLogin's own window. Press Back into VR when you're done."
  Since 2026-12-16 (the orchestrator: a headset's sign-in opens BitLogin's panel over the world under BitPortal, and
  the Forge's): "Taking you out of VR to sign in with BitLogin. Press Back into VR when you're done.", and where the
  window is shown in VR, "BitLogin is open, here in VR. Sign in there, and you stay where you are." Neither names a
  window or a panel: what the visitor sees is BitLogin.
- `"phone"` (new): the "finish on your phone" line; the kit's three phone rows pass it.
- Where windows are shown in VR, the opened window's own line (`VR_WINDOW_SAYS`), nothing about leaving, and only
  the phone's mentions the phone.
- `packages/sdk/test/vr-aside.test.ts` holds it: no line but the phone's says "phone"; `trials/vr-sign-in-window.mjs`
  hears the window line in a stand-in windows browser.
