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
- **Found (BitLogin, 2026-12-07, measured against a build identical to live):**
  - live `/headset/` sends `Cross-Origin-Opener-Policy: same-origin`, which cuts its link to the world, so Way 1
    cannot finish live (0 of 3 with the header, 20 of 20 reach the world without it). The orchestrator confirmed the
    header on the live site. No check served the site's headers.
  - Even past that, a portal asking for more than a world ends needing a second Allow in the headset.
  - A Wi-Fi blip or the Quest sleeping leaves the headset deaf until the code runs out; a second press makes a new
    code; a phone not signed in has to start over; "Sent." does not mean arrived.
- **Fixes, in order:** 1 the header (beta today); 2 reconnecting and repeating; 4 the phone told it arrived; 5 sign in
  on /pair/ and carry on; 6 a second press keeps the code; 7 finding the world again. 3, one Allow on the phone,
  said yes by the owner, 2026-12-07 ("Yes to all"): a phone pairing gives what one Allow in the window gives, every
  item shown on the phone first.
- **State (2026-12-08):** live in part on bitlogin.network: fix 1, the header (BitLogin 108, released by its PR 111,
  2026-12-07), and fix 2, reconnecting and repeating, with one key per hello (BitLogin 109 and 110, released by its PR
  114 at a3f2d417, 2026-12-08). On beta, not live: fixes 3 to 7 (BitLogin 112). Each release to main is the owner's
  word; his Quest check 54 is open.
  Earlier state: fix 1 on beta (0a36e717); its release to main said yes by the owner, 2026-12-07 ("Yes to all"). The
  rest on beta next; each release to main is his word for its commit.
## The other way round: the phone shows a QR, the headset reads it (the owner, 2026-12-11)

- **The owner:** "im wondering if phone signin could go the other way? Where we signing on phone and display a QR that
  the quest could see and signing with using its cameras? That might be a better experience?" Then: "can bitbrowser
  access the cameras?"
- **Why it is better:** in a headset the visitor sees their phone through passthrough, so a code on the phone is easy
  to show the headset, while a code in the headset can't be scanned by the phone and has to be read and typed.
- **Agreed (the orchestrator):**
  - BitLogin writes the spec, spec-first: what the phone's QR carries; how the headset answers it; the phone sealing
    to the frame that answered, which also covers a frame re-created mid-sign-in; a number or word both screens show,
    so a stranger's QR can't be used; and the code-typing way kept as the fallback.
  - BitBrowser reads the QR with Meta's Passthrough Camera API (the runtime permission HEADSET_CAMERA, Quest 3 and 3S,
    Horizon OS v74 on), or the Spatial SDK's Scanner API. It hands the text only to BitLogin's own pages, asks once,
    and shows passthrough round the phone while scanning, even from inside a world.
  - Quest Browser has a site permission called "Headset cameras". Whether a page can read the camera there is not
    yet known; until it is, the Quest Browser keeps the code.
- **Order:** after BitLogin's retry fixes (2026-12-11, into beta) and the sign-in diagnosis.

