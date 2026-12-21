# BitPortal Agents as a native panel in BitBrowser

- **Asked:** 2026-12-16, by the owner: "Can we also get bitportal agents panel
  working native in bitbrowser? It should be selectable in the settings then
  shown as like a tab. Then if its on it should be show by default when
  bitbrowser is opened again."
- **Who:** BitBrowser (its settings, its tabs and windows, starting it on
  open), with BitPortal (the Agents panel it shows) and NSWP-Agents (the
  host and relay messages behind it). The orchestrator orders the work.
- **State (2026-12-21)** — building. The web panel shipped with BitPortal
  #610 (96b8eca). Its 52 panel checks passed with a simulated account.
  The native conversation integration shipped with #609 (bebcac4).
  Confirm the setting, cold restart, sign-in return and voice on Quest 3S.
  Track [the in-world tab](agents-in-world-workspace.md) separately.
- **Part of:** [all-my-agents-in-bitportal](all-my-agents-in-bitportal.md).

## Wanted

- **A setting in BitBrowser:** "Agents" on or off, in its own settings.
- **Shown like a tab:** when on, Agents is a tab or window of its own in
  BitBrowser, beside the world, in the headset and flat, with no world
  needing to be open.
- **There when BitBrowser opens again:** with the setting on, the Agents tab
  is open by default each time BitBrowser starts, where it was left.
- **Signed in already:** it uses the same BitLogin sign-in as BitPortal, so
  the visitor's threads show without signing in again.
- **Voice:** hold to speak and replies read aloud, as the Agents plan says,
  where BitBrowser has them.
