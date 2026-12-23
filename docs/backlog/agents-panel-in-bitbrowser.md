# BitPortal Agents as a native panel in BitBrowser

- **Asked:** 2026-12-16, by the owner: "Can we also get bitportal agents panel
  working native in bitbrowser? It should be selectable in the settings then
  shown as like a tab. Then if its on it should be show by default when
  bitbrowser is opened again."
- **Who:** BitBrowser (its settings, its tabs and windows, starting it on
  open), with BitPortal (the Agents panel it shows) and NSWP-Agents (the
  host and relay messages behind it). The orchestrator orders the work.
- **State (2026-12-21):** The full Agents workspace is live in the BitBrowser
  Dev menu. The startup tab is optional. Quest 3S acceptance remains open.
  BitPortal #610 passed 52 panel checks. Track the [in-world menu](agents-in-world-workspace.md) separately.
- **Part of:** [all-my-agents-in-bitportal](all-my-agents-in-bitportal.md).

## Shipped and still to check

[BitPortal #610](https://github.com/PR0M3TH3AN/bitportal/pull/610) and
[BitBrowser Dev 2026-12-21-agents](https://github.com/PR0M3TH3AN/BitBrowser/releases/tag/dev-2026-12-21-agents)
share the website layout in a dedicated menu panel.
[Dev 2026-12-21-picker](https://github.com/PR0M3TH3AN/BitBrowser/releases/tag/dev-2026-12-21-picker)
adds larger image previews to the file picker.

Follow [BitPortal’s Agents in VR checklist](https://github.com/PR0M3TH3AN/bitportal/blob/main/docs/TODO.md#agents-in-vr)
and [BitBrowser’s headset checks](https://github.com/PR0M3TH3AN/BitBrowser/blob/main/docs/TODO.md).
On Quest 3S, check BitLogin after a full restart, focus, keyboard and voice,
choosing and saving files, and returning to the panel in a world.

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

## The owner's report, 2026-12-22

- **Said** to BitBrowser: "It doesent seem to work very well. Threads dont sync. There are missing UI features and stuff like
  that."
- **Being built:** the Agents page stays alive for up to 30 minutes when its window closes, so a thread is where it was;
  and Copy, Cut, Paste and Select all by a long press. Pictures come to the orchestrator before it is published.
