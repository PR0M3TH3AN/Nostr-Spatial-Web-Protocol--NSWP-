# "Of the Father's love begotten": each verse's last word runs into "Evermore"

- **Asked:** 2026-12-15, by the orchestrator, from Worlds' finding in NSWP 1729 (the Messiah's words in lines): write
  it down as its own item; it waits behind COMBATRIG on the Quest.
- **Who:** Worlds (the Cathedral's served works), in `nswp music add`'s reading (`packages/cli/src/music-add.ts`).
- **What:** in the Cathedral's "Of the Father's love begotten", the word before each verse's refrain runs into it on
  screen: "seeEvermore", "sunEvermore", "belowEvermore", "faceEvermore", "ringEvermore", "manEvermore",
  "driveEvermore", "bringEvermore", "victoryEvermore", three parts each. The archive gives no word end on that
  word's last syllable, and no held `~` comes between, so `wordEndsFromText` (which mends a word end lost before a
  `~`) doesn't reach it. The work's text has each of them as two words ("see", "Evermore").
- **How, probably:** where the archive's word, read so far, is one of the text's words, and what follows begins none
  of its words together with it, but is a word of the text on its own, end the word there; as the held case does, from
  the text and never by hand. Then read the work again, as 1729 did, and `nswp music check` every served work.
- **Done looks like:** the carol reads "see / Evermore" and the rest as two words, on the desk and in a headset; the
  other six works unchanged unless the same fault is in them; the music check passing on all seven.
- **State:** written down 2026-12-15; waits behind COMBATRIG on the Quest.
