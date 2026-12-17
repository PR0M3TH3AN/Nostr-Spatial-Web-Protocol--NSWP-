# The You tab and sign-in, redesigned so they make sense

- **Asked:** 2026-12-16, by the owner, with a picture of BitPortal's You tab
  as a guest in Cyberspace: "this login and "you" menu needs an overhaul. Its
  UI design makes no sense at all."
- **Who:** the NSWP builder (the kit's You tab, packages/sdk/src/ui/identity.ts,
  for every world, and the headset menu), then BitPortal (its shell's own You
  rows, src/shell/menu.ts, to match). BitLogin is asked where its panel
  changes.
- **State (2026-12-16):** briefed to the NSWP builder: pictures for the owner
  first, in all three modes, then the build. It goes ahead of the in-game
  details panel, since sign-in comes before new features.

## What the picture shows (as a guest)

- A long grey line, "You're a guest. Every world in BitPortal knows it's the
  same guest. This account lives in this browser only.", then five rows:
  "Sign in to an account", "Secure this account" (highlighted, full width),
  "Your account, at bitlogin.network", "Your files, at bitlogin.network" and
  "Your purchases, at bitlogin.network". Three of them use the same key icon.
- Rows of two widths in no clear order. Two sign-in actions side by side
  with no word on which to choose. "at bitlogin.network" said three times.
  Files and purchases sit under You although the owner asked on 2026-11-23
  for Wallet and Files as tabs of their own (menu-tabs-wallet-files-order-pin).

## Wanted (the orchestrator's brief, for the visitor's side)

- **Who you are, first:** one card at the top. Your picture and name, or
  "Guest", and one short line on what that means ("Saved on this device only"
  for a guest; the short key for a signed-in account).
- **One clear next step:** for a guest, the main button is "Sign in with your
  phone" (the owner's top priority). Under it, smaller: "Other ways to sign
  in", and "Keep this guest as your account" (today's "Secure"), each with a
  few words saying what it does. Signed in: "Switch account" and "Sign out".
- **Your things, as one tidy list:** Account, Files, Purchases (and Wallet),
  each with its own icon, opening in the world (BitLogin's panel, never a
  separate page), with no host name repeated in every row.
- **The same in every world and every mode:** the kit draws it once, BitPortal's
  shell matches it, and the headset menu shows the same rows.
