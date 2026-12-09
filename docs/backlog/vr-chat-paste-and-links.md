# Paste from the Quest's clipboard, and links, in a room's chat in VR

**Asked:** 2026-12-09, the owner: "in the VR chat for a room we need a way to paste into the text in VR from the quest
clipboard. And we need to support links."

**Who:** the NSWP builder (the kit: its keyboard, ui/keyboard and the room's chat). Every world gets it; BitPortal's room
uses the kit's.

## Paste

- In a headset, the chat's text box takes what is on the Quest's clipboard, without leaving VR.
- First lead: the kit already offers the Quest's own keyboard where the session says `isSystemKeyboardSupported`
  (packages/sdk/src/keyboard.ts). Find whether that keyboard's paste works in an immersive session on the Quest
  Browser, and make it easy to reach from chat.
- Also a Paste key on the kit's own keyboard: `navigator.clipboard.readText()` from the press. Where the browser asks
  first or refuses, say so in VR and fall back to the system keyboard. Never end the session to paste.
- Done looks like: copy a link or a line in the Quest Browser (or another app), enter VR in a room, open chat, paste,
  send. It arrives whole for the others.

## Links

- A link in a chat message is shown as a link (its whole address readable, never just a title) and can be pressed in
  VR.
- Pressing one goes through the Airlock like any door: the crossing card in VR for a world, the flat Airlock page only
  where the card can't carry it. A link someone else sent is a door they chose for you, so it is never gone to
  straight; the card shows where it really leads.
- An address that isn't a world (a web page) says so on the card and opens outside VR only on the visitor's Go, with
  the kit's leaving-VR note first.
- Done looks like: someone in the room sends a world's address; others see it as a link, press it in VR, see the card,
  and Go or Back.

**State:** briefed (2026-12-09). The kit's part in review (2026-12-09):
- **Paste** is a key on the kit's keyboard (`navigator.clipboard.readText` from the press). Refused, it says so in
  the headset (`PASTE_SAID`) and hands over to the headset's own keyboard where the session offers one.
- **Links** are pressable in the room's chat on a flat screen and in a headset (`chatParts`,
  `controls.chat.onFollow`). Our worlds go with `portal.go(..., { ask: true })` after the crossing's room shuts,
  naming the address's host.
- **`ask=1`** on the Airlock's link: the whole card, whatever "Ask at each door" says (core `atTheDoor`'s `ask`).
  BitPortal's `/go/` and BitBrowser take it next.
- **Not yet tried on a Quest:** whether the Quest Browser lets `readText` run from a select in an immersive
  session, and whether its own keyboard's paste works there.
