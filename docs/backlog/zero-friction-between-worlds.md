# Zero friction from world to world

- **Asked:** 2026-12-09, by the owner, word for word, on BitLogin's PIN lock: "i want zero friction moving from world to
  world. asking for and having to enter a pin to login per world is friction you are adding. Why?"
- **Who:** BitLogin (the lock-keeper, then the list below), with BitPortal and BitBrowser for their parts. The
  orchestrator takes each place to zero or to the owner.
- **State:** building (2026-12-09): BitLogin's lock-keeper (PR 154, on review), then `login.bitportal.network`;
  BitBrowser's no-press grant.

## What is true today

- With the PIN lock off (the default), a visitor known to BitLogin is known in every world with nothing to type. In
  Chrome there is nothing to press either; where the browser keeps nothing between sites (Brave, Safari) there is one
  press.
- The PIN appears only for a visitor who turned BitLogin's PIN lock on. Until the keeper is built, they type it again in
  each world.

## The rule

Crossing from one of our worlds to another asks nothing of the visitor: no PIN, no password, no press, in any browser
we can reach. Where a browser makes one press unavoidable, it is said once, never per world.

## The list (BitLogin, 2026-12-09) and where each goes

BitLogin's own count of every place a visitor can still meet a PIN, password or press crossing between our worlds:

- **Lock on:** the PIN once, then none across worlds (the lock-keeper, BitLogin PR 154). It is asked again after 15
  minutes with nothing used anywhere, five minutes after the last BitLogin frame closes, or after a browser restart.
- **Chrome as it ships:** nothing.
- **Chrome with third-party storage blocked, and Brave:** one press per top-level site, not per world; one for
  bitblocks.network, one for bitportal.network. Goes to zero for bitportal.network with BitLogin at
  `login.bitportal.network` (BitLogin docs/one-site-login.md), where BitLogin is first-party in every browser.
- **Safari:** the BitLogin window, per family. Goes to zero for bitportal.network the same way.
- **BitBrowser:** one press per session today (kept in memory only), per site, carried through doors. Goes to zero:
  BitBrowser grants BitLogin's frame its own storage with no press (a built-in list of one, bitlogin.network, as
  Chrome does as it ships), and keeps any other yes across restarts with Chrome's 30-day lapse.
- **The Quest browser:** a device check still owed (Chromium; whether it grants with no press).
- **Kept by the owner's own rules for acting:** the first Allow for a family, extra parts per world (follows, messages,
  the bag), the visitor's own "Step out each time".
- **A password:** only where BitLogin holds no session on that device (first use, cleared data, signed out, 5 wrong
  PINs). Never when crossing between worlds otherwise.

## Decided (2026-12-09, by the orchestrator on the owner's standing word)

- One sign-in address under bitportal.network: `login.bitportal.network`. The DNS record and adding the domain to
  BitLogin's Vercel project stay the owner's word, put to him when the build is ready.
- The PIN lock's record is carried over to the new address with the accounts, so nobody sets a PIN twice.
- Firefox, where related origin requests are missing: one window for a passkey there.
- BitBrowser's no-press list: bitlogin.network only; any other frame still asks.

## Next

BitLogin builds the second address on beta; BitBrowser its two patches; the Quest browser check joins the owner's
Quest checks.
