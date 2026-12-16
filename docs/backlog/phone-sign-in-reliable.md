# Signing in from the phone, reliably

> **Top priority (the owner, 2026-12-15):** "This interaction is probably the most important thing in the entire
> ecosystem stack", said of the whole loop: sign in on the phone, the headset scans its QR in BitBrowser or any world,
> and then everything in BitPortal knows you automatically. Work on this loop goes before other new work in BitLogin
> and BitBrowser, and it is proved end to end, not in parts.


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
## Kept through a paused headset (the orchestrator, 2026-12-11)

- **Why:** the owner's sign-in failed after the headset paused BitBrowser mid-sign-in. The kit makes its signer frame
  once and keeps it when VR ends (identity.ts `signerInUse`; BitBrowser read the same). One trap was found on the
  way: a world updated while its page was open reloads the whole page when the page is shown again (fresh.ts), and
  signing in did not count as busy, so BitLogin's grant could go to a page that was gone. BitBrowser's log shows no
  reload that time, so this was not what bit him, but it could.
- **Built (NSWP, 2026-12-11):**
  - Signing in counts as busy. The signer's `signingIn` runs from the press that opened BitLogin's window, panel or
    phone page (`unlock`, `signInFromPhone`, `createFromPhone`, `secureInWindow`) until they are signed in as an
    account, the window has been shut 3 seconds, or 5 minutes pass. fresh.ts asks `signingIn()` (signing-in.ts)
    before any reload, and the signer's frame is never loaded again by itself meanwhile.
  - Every `sessiongranted`, not only the first: `whenSessionGranted` (ui/headset.ts) runs its callback on each word,
    told whether it is a later one. The kit's worlds enter VR then, as if Enter VR were pressed, facing as they were.
    BitBrowser's next build says it again when a sign-in window it opened in VR closes itself.
  - Unit tests: signer-vr-way.test.ts, fresh.test.ts, session-granted.test.ts.
- **Built after (NSWP, 2026-12-11), "Back into VR" after VR ends from outside:** when VR ends without the kit
  causing it (the headset paused, the Meta button) while a window the kit opened in VR is up (BitLogin's sign-in,
  `windowsShownInVr`), "Back into VR" is put up, pressable once that window has gone, as where the kit ended VR
  itself. Before, it was offered only there. With every `sessiongranted` honoured, that covers every browser: one that
  gives the session back by itself, and one that leaves it to a press. Unit tests in vr-aside.test.ts.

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


## "Sign in with your phone" on BitLogin's own site (the owner, 2026-12-15)

- **The owner:** "I don't see an option for "sign in with phone" anywhere on the bitlogin website admin area".
- **Today:** the phone way only starts from a world's menu ("Sign In using Phone"), which opens bitlogin.network/headset/
  (the code and QR); the phone answers at bitlogin.network/pair/. Nothing on bitlogin.network itself leads to either.
- **Agreed (the orchestrator):** BitLogin's sign-in screen shows "Sign in with your phone" beside the password, on
  every device, opening the same code-and-QR page; and its signed-in screen shows "Sign in another device" leading to
  /pair/. In a headset it is the first choice. BitLogin builds it on beta; its release to main is the owner's word.
- **Decided (the owner, 2026-12-15):** asked whether a phone sign-in on bitlogin.network should give only who you are
  (signer-only, like an Allow) or the whole account (as if the password were typed): "The whole account". Every new
  device still needs the phone and a matching number; the phone asks "Sign this device in to your whole BitLogin
  account?". BitLogin specifies its own sealed kind first, usable later by the QR-from-phone way.

- **The owner, 2026-12-16:** "yes, release BitLogin when it's ready". That is his word for the BitLogin release carrying
  K1.2 (the lock-keeper as its own classic script, BitLogin 203) with 199, 200, 202 and 204. The release goes when its
  gate is green and ceb4898's live check is written. Then the production deploy, the after-release checks, and BitPortal
  vendors it.

## The phone's QR is the only way shown by default (the owner, 2026-12-16)

- **The owner:** "also on bitlogin. This QR login method should be the only method users see by defaiult. Not the pair
  code. That should be hidden under other or something".
- **What it means (sent to BitLogin the same day):**
  - On the phone, /pair/ shows only the QR, "Show a code for the headset to scan"; the typed code and "Find the
    headset" go under a small "Other ways to sign in".
  - On the headset, where `nswp.scanCode` exists (BitBrowser), only "Scan your phone's code" shows; the typed code goes
    under the same "Other ways".
  - Where nothing can scan (Quest Browser, a desktop), the typed code stays the visible way: it is the only one that
    works there.
  - World menus' "Sign In using Phone" and the account page's "Sign in with your phone" follow the same order.
- **Found the same day:** a BitLogin release could leave a phone running new pages over the old release's scripts
  until every tab closed (sw.js looked a page folder up as `pair/`, not `pair/index.html`). The fix ships first, then
  QR-first, and words as soon as no relay connects rather than after the code's 3 minutes.

## BitBrowser offers sign-in at first launch, and has a BitLogin section in Settings (the owner, 2026-12-16)

- **The owner:** "Can we have bitbrowser offer the user to login when its first launched? And there should be a login
  with bitlogin section in the settings."
- **The shape (the orchestrator, for UX):** the "Welcome to BitBrowser" screen's main button is "Sign in with your
  phone" (with a quieter "Not now"), opening bitlogin.network/headset/, where BitBrowser's scan reads the phone's QR.
  Settings gets a "BitLogin" section near the top: "Sign in with your phone", "Your BitLogin account". BitBrowser still
  holds no keys or account data; it only opens BitLogin's pages, in its own panel in VR. Sent to BitBrowser and
  BitLogin the same day.

## Signed in means no per-world Allow; an "are you sure?" for the action is fine (the owner, 2026-12-16)

- **The owner:** "if logged in it should do what you asked without any login prompt. It can still ask, "are you
  sure?" but if the user is logged in with bitbrowser and its clear that they are acting as themselved in the world
  then no extra login should be needed. We can always add this back in later if we need to".
- **So:** BitLogin drops its once-per-world Allow before a world signs, posts or pays as a signed-in visitor.
  Actions that matter keep one plain "are you sure?" naming the action and the world (for money: what, how much, to
  whom). BitBrowser already gives BitLogin's frame its storage in every world (wolvic 0066), so a BitBrowser visitor
  sees neither prompt. Sent to BitLogin the same day.

## BitBrowser shows who you are once signed in (the owner, 2026-12-16)

> "and when a user logs in with bitlogin inside the bitbrowser settings then there should be some animation or
> confirmation and a new profile area they can see their account in. Bassic user interface stuff so the user knows if
> they are in the account they are trying to be in. Load in their profile image from nostr on the search bar and have
> that a clickable link to their bitbrowser page for bitlogin"

- **A confirmation on sign-in:** a short "Signed in as <name>" moment with their picture, in Settings and wherever the
  sign-in finished.
- **A profile area in Settings › BitLogin:** picture, name, npub, and which account it is; Sign out and Switch account.
- **Their Nostr picture in the address bar:** pressing it opens their BitLogin page in BitBrowser.
- **How the browser learns it:** BitLogin's own top-level pages call `nswp.signedIn({npub, name, picture})` (chromium
  0034); the browser keeps only those public fields, never a key. The picture comes from their kind 0 profile.
- **Who:** BitBrowser (engine call, Settings area, address-bar button, the confirmation); BitLogin (calls it on sign-in,
  on /connect/, and `signedIn(null)` on sign-out).

**And every open site follows (the owner, the same minute):** "and once logged in, any site that is open, refreshed or
whatever shuld be logged in now." BitLogin's frames tell each other when the account changes (same origin, same store),
each tells its world "state changed", and the world (the kit's identity row, BitPortal's shell) takes it up live, with
no reload and no Allow. A reload or a newly opened site is signed in from the start. Sign-out follows the same way.

## See the phone through the headset while pairing (the owner, 2026-12-16)

The owner, on 19h: "why cant the camera scan the QR code? And why does it not show like a floating window to the
outside? For either entering a code into the phone or scaninning from the phones QR. This shuld be a foalting panel
fixed to the users face that can cut through all the bitbrowser screens and hands and controllers to see the phone in
my hand."

- **Passthrough window (BitBrowser, 19j):** while BitLogin's pairing page is up, either way (typing the headset's
  code on the phone, or scanning the phone's QR), a head-locked floating window of live passthrough, below centre
  where a hand holds a phone, drawn over every BitBrowser panel, hand and controller. It closes when pairing ends;
  the visitor can move or close it. BitBrowser picks the way (XR_FB_passthrough layer, a compositor hole, or the
  headset camera feed in a panel) by cost at 72 Hz.
- **The scan on 19h still fails for him:** BitBrowser lists every failure path of scanCode after 0069 and gives each
  its own words on screen (19i), so a failure can be read out with no laptop log.

## "Device", not "Headset": the phone signs in any device (the owner, 2026-12-16)

The owner: "in bitlogin for our signing with phone, can we change the wording from "Headset" to "Device"? So we can use that same method for login with a website from phone or whatever?"

- The phone sign-in is a general "sign in on another device with your phone" flow: a headset, a laptop's browser, a TV, any website.
- Every visitor-facing "headset" in that flow says "device" (or "this device" / "the other device"), on both the device's page and the phone's pair page. "Headset" stays only where something really is headset-only.
- /headset/ keeps working as an address, since BitBrowser and BitPortal link to it. /device/ serves the same page.
- A desktop browser on a website gets the same code-or-QR choice as a headset.
- Owner: BitLogin, after NA9. Sent 2026-12-16.
