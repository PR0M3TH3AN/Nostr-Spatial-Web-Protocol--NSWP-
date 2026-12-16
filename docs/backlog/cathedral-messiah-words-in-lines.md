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
- **Done, 2026-12-15 (Worlds), in `nswp music add`'s reading** (`packages/cli/src/music-add.ts`):
  - **Phrase ends** (`phraseEndsFromText`), only for a singer the archive gives none. A phrase ends at a word's last
    syllable where: a rest comes next (every rest in both works is a half beat or more); the text follows the word
    with a comma, colon, semicolon or stop (found where the singer is in the text); or the next word goes back to
    where one of the text's clauses begins ("and He shall purify | and He shall purify"), not where a few words come
    again ("the glory, the glory" goes on). Read with the kit's `captionLines`: No. 4 in 273 lines of 1 to 11 words
    (median 7), No. 7 in 192 lines of 2 to 11 (median 4); each part was one line for the whole work.
  - **"revealed led": mended in the reading, decided by Worlds.** The archive writes the word's last letters twice
    ("re" "vealed" "led"). Where what is read already ends with the next syllable's letters, they are taken off the
    syllable before: "re" "vea" "led", read "revealed", in every part, whether or not a held note comes between. The
    same fault's other form, a syllable written again on its next note inside the archive's word, is read as that
    syllable held (`~`, protocol/18-performances.md): the Doxology's "Holyly", "Hoholy" and "andand" now read "Holy"
    and "and". Only the text changes: each syllable's vowel, which is what is sung, is the archive's.
  - Both Messiah works and the Doxology are read again by that function from their pinned files; the four carols
    come out byte for byte as they were. The made parts are pinned to the work's `render.json` and `data.json`, which
    don't change, so nothing is made again. `nswp music check` passes on all seven served works.
  - **Not done here:** the Father's Love carol still reads "belowevermore", "manevermore" and the like, a different
    archive fault (a word end lost with no held note between). Its own item if wanted.
  - **The owner's Quest:** the lines in the headset, as the captions panel draws them, are his to see.
- **State:** done, 2026-12-15, in review.
