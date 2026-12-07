# Signing in from the phone, reliably

- **Asked:** 2026-12-07, by the owner, word for word: "when can we get phone login working reliably? Login within the
  headset sucks"
- **Who:** BitLogin (its `/headset/` page, the phone's `/pair/`, the hand-off), the kit (the "Sign In using Phone"
  press and "Back into VR"), and the orchestrator, who settles what is found.
- **What:** in a headset, signing in goes by the phone every time it is pressed, first try, with nothing typed in the
  headset. Today's way is Way 1 (sign-in-inside-a-headset.md): the press leaves VR for BitLogin's own `/headset/`
  page, the phone scans its code, the page closes, and "Back into VR" returns the visitor where they stood.
- **First step:** find where it fails. BitLogin runs the whole path end to end, in a made-up headset and a made-up phone
  against its own build, many times over, and measures each step: the window opening from the press in VR (or needing
  "Open BitLogin"), the code and QR coming up, the phone not yet signed in at bitlogin.network, the scan, the answer
  over relays, the page closing, and back into VR. The owner says what he sees fail on his Quest 3S.
- **Related checks:** docs/owner-quest-checks.md 11, 13 and 14.
- **State:** asked; BitLogin investigating.
