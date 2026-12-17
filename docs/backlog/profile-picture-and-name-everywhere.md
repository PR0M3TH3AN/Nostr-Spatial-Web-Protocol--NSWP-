# Who you are: profile picture and name, short npub under it, everywhere

- **Asked:** 2026-12-17, by the owner, of BitRelay's top bar (which shows only "npub15jnttpy…ha32lx" and "Sign out"):
  "Can we as a gneral rule, always show the users nostr profile image and name with the npub trunkated below it?"
- **Who:** every site and the kit. BitRelay and BitUnlock first (working now); the kit's You tab and HUD badge,
  BitLogin, BitPortal's shell, BitBrowser and the worlds when their sessions resume.
- **State (2026-12-17):** sent to BitRelay and BitUnlock.

## The rule

- Wherever the signed-in person is shown (top bars, menus, account cards, sign-in badges): their Nostr profile
  picture and display name (kind 0), with the npub shortened below it (`npub1` + first 6 … last 6).
- While the profile loads, or if it has none: a plain initial or default avatar and the short npub as the name, never
  a blank. A guest says "Guest", not a profile.
- The picture is fetched the site's usual safe way (its image proxy or size limits); a broken picture falls back to
  the initial.
- One shared piece of code where one exists (the kit, BitLogin's widget), not a copy per site.
