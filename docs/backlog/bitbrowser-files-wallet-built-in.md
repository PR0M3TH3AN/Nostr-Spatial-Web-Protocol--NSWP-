# BitBrowser: Files, Wallet and BitAgents are part of the browser, not tabs

- **Asked:** 2026-12-23, by the owner, from the Agents panel on the Quest: "why are bitlogin files not naitive in bitbrowser? it
  opens a browser tab. i hate that. it should be built into the browser. same for bitsgents too. and the bitlogin wallet. they
  should all feel native when accessingthem from a browser tab. and why do they open the camera???"
- **Who:** BitBrowser leads; BitLogin draws the bare views of Files and Wallet; BitAgents has its panel already.
- **State (2026-12-23, evening):** BitLogin's half of the room window's fault is live (its build de0db8c0): signed in, the window closes on
  Files, Wallet and Purchases. BitBrowser's half is in its next build: the window opens only for a code on screen or a scan. In a
  world on kit 0.178.0 the rows Files, Wallet, Purchases and Account open the person's own page over it, in BitBrowser's VR. Files as
  a panel of BitBrowser's own is written and not tested yet. Nothing here has been tried on a Quest.
- **Related:** [bitlogin-panels-feel-native](bitlogin-panels-feel-native.md), [agents-panel-in-bitbrowser](agents-panel-in-bitbrowser.md),
  [all-my-agents-in-bitportal](all-my-agents-in-bitportal.md).

## The "camera"

It isn't a camera picture taken by a page: it is BitBrowser's window to the room, so that people can see the phone in their hand
while signing in. Nothing is recorded and no page sees it. It opens on every BitLogin account page, Wallet and Files included, which
is a fault. It should open only while a code to type or scan is on screen, and say what it is.

## Built in (decided by the orchestrator, for the owner)

1. Files, Wallet and BitAgents open inside BitBrowser's own menu, from the dock and in a world, never as a tab. No address bar, no
   website around them, in BitBrowser's look, there at once when opened again.
2. After that BitBrowser draws lists, previews and buttons itself where that is safe.
3. **What stays:** keys, signing, approving and paying are BitLogin's own screens, inside the same panel. The browser holds no key
   and can't pay.
