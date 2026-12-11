# The Cathedral as a jukebox: carols, the Messiah, and words wherever the music is heard

- **Asked:** 2026-12-07, by the owner, word for word: "can we also pull in the Christmas corrals available on
  https://music.theologyinsights.org/? And also have the option to play selections from the Messiah? So this could be
  like a jukebox kinda system where users can call up what they want to play next. If no one chooses it can pick on its
  own. Also, lets make sure the lyrics that play along with the music are visible anywhere the music is heard and fade
  out with the sound. If that makes sense. It seems like the lyrics are only seen up close and fade out really fast but
  the music can still be heard in the back."
- **Who:** the agents session (the kit: the words following the sound, the repertoire list, the jukebox on
  ProgrammeHost), then the worlds session (the works brought into the Cathedral, its board or menu row for the queue).
- **What:**
  1. The words of what is sung are shown wherever the music is heard and fade with the sound, by the same distance
     fall-off as the voices, never a shorter range; in a headset too.
  2. The Christmas carols and selections from the Messiah in the owner's archive, brought in with their parts made
     and served (music-parts-served-from-the-site.md).
  3. A jukebox: anyone present asks for what plays next; everyone sees the same queue; when nobody asks, it picks.
- **Settled (the orchestrator, 2026-12-07, under user experience first):** anyone in the world may ask, wherever they
  stand, guests included; no signed-in-only option. One host (present longest) keeps the queue; one ask per member;
  when nobody asks, the least recently played work. The board shows the next few; the menu lists the rest.
- **Repertoire on offer** (music.theologyinsights.org, 16 works): carols O Come O Come Emmanuel, Of the Father's Love
  Begotten, What Child Is This, Lo How a Rose E'er Blooming (SATB with organ); Messiah Nos. 1–10. Recommended first:
  the four carols (choir only until the Cathedral's page gets its organ) and Messiah Nos. 4 and 7 (full chorus).
  Solos and the Sinfony after the orchestra looks right.
- **The owner's word (2026-12-07, "Yes to all"):** the four carols and Messiah Nos. 4 and 7 now, choir only (organ,
  strings and oboes silent until the kit's instrument players come); the solos later. The jukebox's order is the
  world's: the carols, then the Messiah choruses, then the Doxology.
- **Brought in (the worlds session):** O Come O Come Emmanuel, Of the Father's Love Begotten and What Child Is This,
  with their parts served made. Waiting on the kit, each reported to the orchestrator:
  - **Lo, How a Rose E'er Blooming:** its timeline is unmetered (`beats_per_bar: null`, a length for each bar), and
    core's `parsePerformance` asks for a fixed `beatsPerBar` (`timeline_invalid`).
  - **Messiah Nos. 4 and 7:** their data.json packs columns as `{"$d": [first, deltas…]}` and a `$c` column as a `$t`
    table, which `nswp music add`'s `unpack` doesn't read ("(cols[0] ?? []).map is not a function"); the archive's own
    engine reads `$d` (packages/sdk/assets/music/render/data.js).
  - Both readers fixed in the kit: NSWP 1293 (unmetered timelines, nested packings, rounded notes).
- **Next (one follow-up PR from main, the orchestrator, 2026-12-07):** the Rose and Messiah Nos. 4 and 7 once the
  agents session's reader fix lands; the carols' organ with the kit's organ (NSWP 1292): `makeParts` in place of
  `makeSingerParts`, `players: { organ: { x: -5.8, z: 3.3, facing: (2 * Math.PI) / 3 } }`, `furniture: kit.alloy()`,
  its parts made by `nswp music make` and served; the organ's level against the choir measured from mid-nave.
- **The follow-up (the worlds session, NSWP 1303):** the choir a riser up and the carols in pieces. The organ was
  taken out again (the orchestrator, 2026-12-07): measured, it is about 36 dB under the choir from every pew, and the
  kit's `makeParts` fetches it whole before any singer, about 3 s more to the first chord on 4G. It comes back in its
  own PR once the kit fixes both (the builder). The Rose's part A3 decodes back 85 samples off its start (the limit is
  48), twice: waiting on the agents session. Messiah Nos. 4 and 7: the kit carries their engines since NSWP 1301, and
  they wait for the level fix too, as their band would be lost the same way.
- **One choir, not one a work (the orchestrator, 2026-12-08, from the performance session's measure):** with the
  carols, the hall built a 12-singer choir for every work (48 Docents, three hidden but posed every frame) and fetched
  and decoded every work's parts on arrival (63.7 MB, about 2.95 GB of renderer memory). The worlds session's PR: one
  choir on the stage, the next work's built beside it out of the scene, only those two works fetched, a work let go
  when it ends; an ask for another next moves the fetching on at once (`trials/cathedral-one-choir.mjs`). With
  Of the Father's Love Begotten singing it still holds about 2.7 GB: each part decoded whole, held twice. That waits on
  the builder's windowed decode (PR A, `choir-audio-memory`), which the release's bar (live's Doxology alone, about
  1.2 GB) is measured against: in a scratch merge of the two, that worst case held 842 MB at a desk, 846 MB on a phone and
  878 MB in a headset (the Doxology alone: 1,204 and 1,236 MB). Between works the hall holds the stage's choir, the host's
  pick (in a room it leaves the board's next for its 1.5 s lead before it begins) and the next: never more than three. Asked of the kit: a Choir that changes works in place (`perform`), `forget`, and an
  AbortSignal for `makeSingerParts`. `forget` came with NSWP 1327, the AbortSignal with NSWP 1342
  (`makeSingerParts(from, choir, onProgress, { signal })`), and `perform` is the builder's branch `choir-perform`
  (2026-12-08): with it the hall can keep one choir, built with every work's cast, and change its work in place.
  Using it here is the worlds session's.
- **The next work's parts in this one's last minute (the orchestrator, 2026-12-08, from the performance session's slow
  link):** the next work's parts were fetched as soon as the playing work's had come, 43 MB of music in a visit's first
  50 s with no press. Now they are asked for 60 s before the work playing ends (`NEXT_LEAD`): 19.9 MB by settle, and the
  next work's twelve parts still all in a minute before it begins on a 9 Mbit/s link.
- **The rest, in order (the orchestrator, 2026-12-08):** the Rose, then one set of singers changed from work to work
  (`perform`, so every new work lands on it), then Messiah Nos. 4 and 7, then the carols' organ, then the Messiah's
  band, one PR at a time from main, each measured against NSWP 1327's 896 MB and merged in that order once the kit
  release is cut, so the release ships what was measured.
- **The Rose's extra 30–50 MB: left as it is (the orchestrator, 2026-12-09).** With the Rose asked, the hall's
  renderer high over a 7-minute run was 918 MB on a phone and 928 MB in a headset (NSWP 1349), against the 896 MB bar
  of NSWP 1327, taken without the Rose. That is within the release bar. One set of singers brings the phone's figure
  to 901 MB and the headset's to 896–900 MB after its first minute, but the cycle's high (each work in turn, a change
  every 75 s) is the same on both builds, 967–987 MB. Nothing more is to be done about it unless a later piece of
  music pushes the hall past the bar.
- **The music check refuses a served work the first work's cast has no place for (the orchestrator, 2026-12-09).**
  The hall builds its one choir with the first work's cast, so a later work with a part or a singer more is refused
  by `perform` and drops out of the jukebox unseen. `nswp music check` now holds every served work to the first one's
  cast by the kit's one rule (`castMisfits`, `@nswp/core`, which `perform` calls too), naming the part; a world built
  with every work's cast says `"musicCast": "every"` in world.json. Before the Messiah numbers come in: serve the
  largest cast first, or the check refuses them. Merged (NSWP 1406).
- **No work's whole cast is the largest (the worlds session, 2026-12-09, bringing in the Messiah).** The carols are
  SATB ×3 with an organ; Messiah No. 4 is SATB ×3 with two violins, viola, bassi, bassi divisi and two oboes, No. 7 the
  same without the divisi; the Doxology SATB ×3 alone. The hall sings the choir alone (its instruments left out of what
  it performs), so every work fits it; world.json says so, `"musicCast": "singers"` (the CLI's, in its own PR before this one),
  and the check holds only the singing parts to the first work's. The band's PR builds the hall with every work's
  cast and says `"every"`.
- **The organ over the kit's 50 draw calls: waived to 67 (the orchestrator, 2026-12-10); lifted the same day, back to
  50, once NSWP 1470 and 1473 merged: the carols then draw 28 at a desk and 27 on a
  phone (`trials/cathedral-look.mjs`, back to its "50 draw calls" check).** The carols' organ
  (NSWP 1463) draws 66 at a desk and on a phone (67 at a desk while the kit's floor marks show), against main's 49 and
  the kit's budget of 50 (NSWP 1403): its organist is a Docent of three calls (body, eye and chest each a material)
  and its console thirteen primitives, one call each. The Messiah's band would draw 205: its seven Docents and their
  instruments. `trials/cathedral-look.mjs` takes 67 for the hall until two kit changes land, then back to 50: each
  instrument and its seat drawn as one mesh per material, and a far Docent drawn in one call (sent to the performance
  session). With both, the carols come to about 27 calls and the Messiah with its band about 41–48. The band waits
  for them, on the worlds session's branch `messiah-band`.
- **The first chord on a 4G phone: the bar the organ and the band must not make worse (the orchestrator,
  2026-12-09).** From the tap, as a phone on 4G gets the parts (9 Mbit/s, 150 ms, one shared link:
  `trials/cathedral-choir-slow-link.mjs` with `FIRST=<work>`), on NSWP 1414's build: Of the Father's Love Begotten
  2.3 s (every part whole 30.4 s); Messiah No. 4 3.1 s (12.1 s); No. 7 5.4 s (11.5 s). (`cathedral-choir-served`'s
  8.4 s for No. 4 hands each file over whole, so a part in pieces can't play early there: not this bar.) Run it for
  the work an organ or band PR changes, and the longest carol, before and after.
- **Why the Messiah's first parts are asked for later (the worlds session, 2026-12-09, timed in the page).** Asked
  after the tap at 0.07 s for the carol, but 1.22 s for No. 4 and 1.36 s for No. 7. Not the parsing (no parse over
  8 ms). One after another: the work's own performance.json still arriving at the tap (No. 4's is 427 KB, done
  0.64 s after it; the carol's 31 KB came before ready), then parts.json asked for only once it has come (another
  0.41 s), then the parts. The band's notes are a small part of it (No. 4: 396 KB without them). The live host
  sends the hall's JSON compressed (brotli, HTTP/2: No. 4's is about 42 KB gzipped), and the slow-link trial's
  server sends it raw, so the trial makes the first step longer than it is live. What is left is the order: the
  kit's `makeSingerParts` asks for parts.json when it is called, after the performance, where it could be asked for
  beside it (a kit change, for the performance session). And the slow-link trial should compress what the live host
  compresses (the worlds session's).
  Asked beside it now (the performance session, `askServedList`, 2026-12-10): on the compressing slow-link trial
  (NSWP 1419), No. 4 and No. 7, the list goes out with the performance, and the first parts were asked for sooner in
  three rounds of four (1.01, 1.84, 1.28, 0.94 s after the tap against 2.03, 1.93, 1.85, 0.65). The first chord came
  0.6–0.9 s sooner in three rounds of four that day, and no sooner in four rounds the day before: in that trial the
  phone's page draws about five frames in its first 2.4 s, and the chord waits on it too.
- **State (2026-12-09):** live in part. Live in kit 0.139.0: the words follow the sound (NSWP 1274), the jukebox (NSWP
  1279) and the Cathedral's programme through it (NSWP 1282). Merged, not live: three carols in the jukebox, choir
  only (NSWP 1298), served in pieces (1300), the organist (1292), the readers for the Rose and Messiah Nos. 4 and 7
  (1293), the board read from the nave (1285, 1288, 1299), the choir a riser up (1303, organ out). The kit fixes the
  rest waited on are merged (1307, 1308, 1312, 1323, 1327). Merged after kit 0.142.0: the Rose in the jukebox (NSWP
  1349). Merged for kit 0.144.0: one set of singers changed from work to work (NSWP 1397, the kit's `perform`).
  Merged after it: the hall within the kit's 50 draws (NSWP 1403), the music check's cast refusal (1406). Live in
  kit 0.146.0: Messiah Nos. 4 and 7, the choir alone (NSWP 1414). In kit 0.147.0: the kit's `makeParts` can be let go
  (NSWP 1418), which the organ needed. In review: the carols' organ. Next: the band.
  Earlier state: the words follow the sound: merged (NSWP 1274), live with the next kit release. Jukebox: built in the kit
  (NSWP 1279: `Jukebox`, `jukeboxBoard`, `jukeboxMenu`, the room's `juke:` words; `trials/jukebox.mjs`), waiting on a
  merge. Then the worlds session places the board by the Cathedral's stage and its menu tab.
