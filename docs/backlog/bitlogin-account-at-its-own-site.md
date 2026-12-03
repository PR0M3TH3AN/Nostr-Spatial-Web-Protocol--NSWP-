# Your BitLogin account, reached at bitlogin.network itself

- **Asked:** 2026-12-03, in the orchestrator's session. The owner had been sent to bitlogin.network to open his wallet
  after a fix, and it wasn't there ("im logged in but i dont see what your asking about.
  https://bitlogin.network/account.html"). Then: "we should probably change the "try it" page on bitlogin.network over
  to this new admin panel so it can be accessed from bitlogin as well."
- **Who:** BitLogin. The orchestrator briefs it.
- **State:** asked; briefed the same day, as a plan first and then on a branch. Going to BitLogin's main is the owner's
  word, as every change there is.

## What is there today (read from BitLogin main 72d29cb, 2026-12-03)

- `bitlogin.network/account.html`, "Try it" in the site's own menu, is a demo for people integrating BitLogin: make an
  account, sign in, recover, rotate a password. It has no wallet, no files and no purchases.
- "Your BitLogin account" (accounts, password, recovery phrase, key, connections, lock, and the doors to **Files**,
  **Purchases** and **Ecash wallet**) is BitLogin's own page at `/connect/`. It opens only as a panel inside a client
  that may frame it (BitPortal's shell: the menu's "You" tab, the sign-in row, then "Account and more"), or as a
  window a site opens. Opened by its own address it says: "This window is opened by a site, when you ask it to sign in
  with BitLogin. There is nothing to do here on its own."
- So someone at bitlogin.network who is signed in has no way to their own account's page, wallet, files or receipts
  without going into a world first.

## What is wanted

The page a person lands on at bitlogin.network to manage their account is the same "Your BitLogin account" they get
in the game: one place, the same words, the same doors. "Try it" becomes that, or leads straight to it.

## For the plan to settle

- Opening BitLogin's own page at its own address, with no site having asked: signed out, it offers sign-in; signed
  in, it is "Your BitLogin account". Nothing about who may frame the panel changes.
- Where the integrator's demo goes (the docs page seems its home), so nothing a developer uses is lost.
- That it is the same code as the panel, not a second copy of it (`kit-first-and-the-backlog`: consistent for
  everyone).
- A phone, and a headset's browser.
