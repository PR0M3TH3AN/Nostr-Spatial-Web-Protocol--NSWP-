# The client's bar in the colours of the world it shows

- **Asked:** 2026-12-09, by the owner: "I know we are serving all our sites through like a frame and we are really
  only seeing the HUD/UI from the main client but can we make the HUD match the colors of the accent colors of the
  world we are in so it works like it would if we had not had to use a frame or whatever? Does this make sense?"
  Then: "because right now the UI is always yellow".
- **Who:** the NSWP builder (the word in NSWP-02's "A client that keeps the screen", and the kit sending it); BitPortal
  (its shell drawing in it).
- **State (2026-12-09):** `building`. The NSWP builder's PR has the word in NSWP-02, the world's end in every
  world on the kit (`createControls` says it), and the client's end in `portBelow`, on by default: contrast floor,
  the visitor's choice wins, a fade, the client's own colours back after a second without a word
  (`trials/world-colours-above.mjs`, the stand-in client over the Gallery). BitPortal's shell has it on its next kit
  update, with nothing of its own to write. The template's README line follows in a template PR after the release.
  Why it was yellow: inside BitPortal's shell the bar, the menu and the panels are the shell's, drawn in the kit's
  default accent (Lantern, #ffb65c). The world's own accent (the Cathedral's pink, the Gallery's blue, the
  Workshop's orange) only reached the kit's own bar, which the shell hides.
- **Builds on:** `menus-are-the-clients`, `worlds-open-in-their-home-client`, `the-mark-everywhere`.

## Wanted

1. **The world says its look as it loads.** Beside `{ nswp: "here", at }`, the world sends `{ nswp: "look",
   accent, ink, glass, warn }`: the colours it asks of the kit (`UiTheme`, the world's own ask, never the visitor's
   choice), each a six-digit hex, and nothing else. Said again if the world changes them.
2. **The client draws its bar, menu and panels in them** while that world is shown, exactly as the kit would have
   drawn them without a frame: the visitor's own choice of colours, where they made one in the client, still wins.
   Back in the client's own places (Cyberspace, the room) it is the client's own colours again. The change fades,
   it doesn't flash.
3. **Still readable, and still the client's.** The client keeps text readable whatever the colours (a contrast floor:
   too dark an accent on the glass is lightened). Its own keys (Home, sign-in, Leave) keep the mark that a world's
   keys don't have (the owner's answer of 2026-12-02), so a world can't make one look like the client's.
4. **The same in a headset** wherever the client draws its own console.
5. **Written in NSWP-02** under "A client that keeps the screen", so any client can do it; the kit docs, the
   template's README and the kit plugin's skill say a world's colours carry to the client's bar.

## Must not

- Take anything from the world but those four colours: no fonts, words, pictures or layout.
- Let a world override the visitor's own choice of colours.
