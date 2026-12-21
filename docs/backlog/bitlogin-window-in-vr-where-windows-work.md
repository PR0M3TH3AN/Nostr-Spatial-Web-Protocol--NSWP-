# BitLogin's own sign-in window in VR, where the browser shows windows

- **Asked:** 2026-12-10, by the orchestrator for the owner, on NSWP 1461 (sign-in in BitBrowser keeps VR): "yes, in
  BitBrowser, where windows work in VR, BitLogin's ordinary sign-in window (passkey or password) should replace the
  phone page. Write it into docs/backlog as a follow-up for BitLogin and the kit, and don't build it yet."
- **Who:** BitLogin (which page its window opens, and that it works in a panel over a world); the kit
  (`packages/sdk/src/ui/identity.ts` and `ui/vr-aside.ts`, which way You offers in a headset).
- **State (2026-12-21):** live since 2026-12-11: BitLogin's window as a headset panel, in BitLogin release e328f0d
  (the owner's yes).
  Earlier state: building. Asked 2026-12-10, held; the same day the owner said "Yes, build it now", after BitBrowser's log
  showed why Sign In using Phone fails there (the world ended its own VR 9 ms after BitLogin's panel opened, and the
  panel went with it). Briefed to the builder (the kit), BitLogin (its window as a panel) and BitBrowser (typing,
  passkeys and the opener in a panel over a session); BitPortal fixes the session being ended.
- **The kit's half, built** (NSWP branch `bitlogin-window-in-vr`): You's row and a guest's Sign In choose by
  `windowsShownInVr()`. A guest's "Create an account" followed once BitLogin 170 let its window secure the guest
  that opened it (`<its window>#secure`, on BitLogin's beta 2026-12-11): where windows are shown in VR it reads
  **Create an account** and opens that window (`signer.secureInWindow()`), VR going on; elsewhere it stays
  "Create an account using Phone". Live with the next kit release, once BitLogin's main has 170. `ACCOUNT_NAME` for "Account and more" waits for BitLogin's feat/my-account release. The template's
  README and RULES follow once a kit release carries it.

## Today

Since NSWP 1461, where `nswp.can("windows")` is true (browser/spec.md section 4: BitBrowser), `outOfVr` opens
BitLogin's page at the press and keeps VR, the window shown as a panel over the world. But in a headset You still
offers only the phone's ways (**Sign In using Phone**, `signer.signInFromPhone()`, BitLogin's `/headset/` page, and
**Create an account using Phone**), made for the Quest's own browser, where no window can be seen in VR.

## Wanted

- Where windows are shown in VR, a headset's You offers BitLogin's ordinary sign-in, the same window a desk gets
  (passkey or password), in place of the phone page; the visitor signs in there without a phone and stays in VR.
- The Quest's own browser (no `windows`) keeps the phone's ways as today.

## The kit's half and BitLogin's half

- **The kit:** in a headset, choose the way by `windowsShownInVr()`: the desk's sign-in window where it is true,
  `vrWayActions` (the phone) where it is not. The row's label says which ("Sign In", not "Sign In using Phone").
- **BitLogin:** its sign-in window works as a panel in BitBrowser in a headset: a passkey prompt there, a password typed
  on the headset's keyboard, and the window closing itself once signed in, as at a desk.

## Done looks like

- In BitBrowser in a headset, Sign In opens BitLogin's own window over the world; signed in with a passkey or a
  password, the window goes and the visitor is in the same place in VR, signed in.
- A trial with a stand-in browser that reports `windows` (as `trials/vr-sign-in-window.mjs`) shows the desk's window
  opened, not `/headset/`; without it, the phone page as today.
- The owner tries it in BitBrowser on his Quest 3S (docs/owner-quest-checks.md).

## Must not

- Draw any sign-in in the world itself: what is typed into a world's page, the world could read
  (`sign-in-inside-a-headset`).
- Change what the Quest's own browser offers.
