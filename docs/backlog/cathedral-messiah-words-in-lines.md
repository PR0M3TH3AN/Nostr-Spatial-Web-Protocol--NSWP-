# The Messiah's words on screen in lines, not one long run

- **Asked:** 2026-12-14, by the orchestrator, from Worlds' finding while fixing the Cathedral's words on screen (NSWP
  1616, the held `~` syllables; NSWP 1619, word ends from the work's text). Small; for later.
- **Who:** Worlds (the Cathedral's served works), with the kit's captions (`packages/sdk/src/music-captions.ts`) as they
  are.
- **What:** Messiah No. 4 ("And the glory of the Lord") and No. 7 ("And he shall purify") come from the archive with no
  phrase ends on any syllable, so the captions show each part's words as one long line that runs on for the whole work.
  The carols and the Doxology have phrase ends and read in lines. Give the two Messiah works line breaks a visitor can
  follow: phrase ends where the text repeats or rests, taken by `nswp music add` from something the data already has
  (the rests between notes, the work's text and its punctuation), never written by hand into `performance.json`. Then
  rebuild both and run `nswp music check` on every served work (the music-asset rule).
- **Also there, the archive's own spelling:** No. 4 sings Handel's "re-veal-ed" as the syllables "re", "vealed", "led",
  so the words read "revealed led". Whether to mend that in the reading, and how, is part of this item.
- **Done looks like:** both Messiah works read in short lines in the Cathedral, on the desk and in a headset, with the
  music check passing on all seven served works.
- **State:** asked 2026-12-14; waiting behind COMBATRIG's Quest work.
