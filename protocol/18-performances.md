# NSWP-18: Performances

**Status:** Implemented, in part. A performance is read by `@nswp/core` (`parsePerformance`, its schema and
vectors). In `nswp-sdk/music`: the words on screen, how performers move, the choir and its stage on the kit's own
Docents, making each part on the visitor's device, and a programme hosted with no runtime; `nswp music add` brings a
work into a world; the archive's engine is in the kit, to serve at a world's own `music/kit/`. First built in one world, the agents' playground (a choir of twelve singing the Doxology, from
2026-12-04). The fields can still change.

Agents in a world can sing and play: a choir, an organist, an orchestra, a director moving through a programme of
works. A performance is the data they perform from: every performer's own line, the words it sings, where the beats
fall, how loud each part is. A body moves from that alone. Nothing is written by hand for one song, so any work in
the format can be put on in any world that has performers to put it on.

All of it is optional. A world with no performances owes nothing here.

## Three rules

1. **Everything moves from the data.** Each performer's face shows the vowel it is singing, its chest lifts before a
   phrase, its hands rise on the top of a phrase and on a held note, a player's hands follow the notes it sounds.
   Nothing about a single work is scripted.
2. **Everything happens in the visitor's browser.** The sound of each part is made on the visitor's own device from
   the score (or a stand-in voice sings it meanwhile) and kept there. Nothing about the visitor is sent anywhere for
   it.
3. **The same performance looks the same on every device.** Where it is chosen by chance (a singer's way of moving, of
   waiting, where it looks), it is chosen by the performer's own seed and the clock, never by a device's own dice.

## A performance

`performance.json`: one work, as performers perform it. Times are seconds from the performance's start.

| Field | |
|---|---|
| `format` | `"nswp-performance/0.1"`. The playground's first files say `"nswp-agents/performance/0.1"`: read as this, with a warning to rename it |
| `work` | `id` (its name where it came from), `title`, `composer`, and `credits`: each source it was made from, with its `role`, `title` and `license` |
| `seconds` | How long it lasts: more than 0, under four hours |
| `timeline` | Where the beats fall: `beatsPerBar`; `barStarts`, when each bar starts; `barBeats`, the beats in each bar, one to each start (optional where every bar has `beatsPerBar`); `tempo`, a list of `[beat, second, secondsPerBeat]`, each in force from its beat on |
| `parts` | At least one part (below) |

A work with no fixed bar length (plainchant, a free recitative; "M:none" in its score) says `"beatsPerBar": null`
and gives each bar's own beats in `barBeats`, its bars as long as they are: "Lo, How a Rose E'er Blooming" has 75,
over 262.5 s. A metered work may give `barBeats` too, for a bar not as long as the rest (a pickup's one beat).
Everything that moves by the bars (where a performer is in its bar, the beat it sways on, a conductor's beat) counts
each bar's own beats where they are given, and `beatsPerBar` where not; words on screen and a jukebox's beginnings go
by seconds, so they are the same either way. A timeline with no bars' starts at all is counted in bars of `beatsPerBar` from its
tempo's own beats.

### A part

| Field | |
|---|---|
| `id` | Its name in the work: `"S"`, `"A"`, `"violino1"`, `"organ"` |
| `label` | What it is called: `"Soprano"` |
| `kind` | `"singer"` or `"instrument"` |
| `sound` | A singer's voice (`"soprano"`), or an instrument's id (an [instrument](#an-instrument)'s, `"church-organ"`) |
| `performers` | Who performs it: one or more (three sopranos, one organist) |
| `dynamics` | How loud the part is over time: a list of `[second, level]`, the level from 0 to 1, 0.8 its usual loudness, straight between points. Optional: steady without it |

### A performer

| Field | |
|---|---|
| `id` | Its name, unique in the work: `"S1"`, `"organ"` |
| `notes` | Its line: a list of `[start, length, pitch]`, pitch as MIDI (60 is middle C), in order of start. A singer's never overlap; an instrument's may (a chord) |
| `syllables` | A singer's words, in order (below); empty for an instrument |
| `seed` | A whole number of its own, so it moves its own way. Optional |
| `stem` | Its sound made once and served by the world: `file` and `sha256`. Optional |
| `rests` | `true` for a performer that rests the whole work: no notes, and nothing missing. Optional. A performer with no notes, or a singer with notes and no words, that doesn't say so is taken for a fault: `nswp music check` and a world's build refuse the work, naming each (`unheardPerformers`) |

### A syllable

| Field | |
|---|---|
| `text` | Its letters: `"bless"`, then `"ings"`. `"~"` holds the syllable before it on a further note (a melisma written note by note): it is sung on that syllable's vowel and adds no letters to the words on screen |
| `vowel` | The vowel it is sung on, in IPA (`"ɛ"`): what a singer's mouth, or its face, shows while it is held |
| `start`, `end` | When it is sung. A melisma's syllable lasts over all its notes |
| `wordEnd` | The last syllable of a word |
| `phraseEnd` | The last syllable of a phrase: a breath may come after it, and the words on screen begin a new line |
| `stress` | The vowel's stress: 0 none, 1 primary, 2 secondary. Optional. A stressed syllable is leant on |

A reader (`parsePerformance`) says what is wrong, each in a stable code, and a performance with an error is not
performed:

| Error | |
|---|---|
| `performance_not_object` | Not a JSON object |
| `format_unknown` | Not this format |
| `seconds_invalid` | No length, or one past four hours |
| `timeline_invalid` | No tempo; or neither beats to a bar nor each bar's beats; or `barBeats` not one to each bar, more than 0 each |
| `parts_missing` | No parts |
| `part_id_missing`, `part_kind_invalid` | A part with no id, or of neither kind |
| `performer_id_duplicate` | A performer's id twice in the work |
| `note_invalid` | A note out of order, with no length, or a pitch outside 0 to 127; a singer's notes overlapping |
| `syllable_invalid` | A syllable with no text or vowel, or out of time |
| `instrument_syllables` | An instrument with words |
| `rests_with_notes` | A performer that says it rests the whole work, with notes |

| Warning (performed as read) | |
|---|---|
| `format_first_name` | The playground's first name for the format |
| `field_unknown` | A field this version doesn't know: left as it is |
| `dynamics_invalid` | A dynamics point out of order or outside 0 to 1: dropped |
| `stress_invalid` | A stress that isn't 0, 1 or 2: read as none |
| `rests_invalid` | `rests` other than `true`: read as not resting |

Its structure is `schemas/performance.schema.json`, and what every reader must make of a file is
`vectors/performances.json`.

## A stage

`stage.json`: where each part stands, in the stage's own metres: `x` across, `+z` toward the audience, `0` at the
middle of its front edge. A world places the stage where its venue is.

| Field | |
|---|---|
| `parts` | For each part's `id`: its `row`, and the span across it fills (`from`, `to`). Its performers stand evenly along it |
| `rows` | Each row's distance back from the front (`back`) and the height of its riser (`up`) |
| `players` | For each instrument part's `id`: where its player is (`x`, `z`) and which way it faces (`facing`, radians about the vertical). Optional: a part left out is placed by the kit, as an orchestra sits (below) |
| `levels` | For a part's `id`: its own level in dB, on top of the kit's (a player's part is brought up to a section's loudness, below; a singer's is as made). Optional: 0 for each part left out |
| `conductor` | Where the conductor stands, facing the performers. Optional |
| `audience` | Where the audience's ears are, for a world placing seats: a middle (`x`, `z`) and a `depth`. Optional |

Players a stage's `players` leaves out sit as an orchestra does before a choir, every one facing the conductor's
mark: on rings about it toward the choir, 2.3 m out and then every 1.2 m, each player 1.2 m from every other in a
straight line, within 61° either side of the line to the choir (further round only where there is no room), a ring
part filled even about the middle, and none within 0.8 m of the front of the choir's rows or their risers. Strings sit on the inner rings, from the audience's left:
violins (the firsts before the seconds), violas, cellos, basses; winds and any other instrument on the ring after
theirs; keys at the audience's left of everyone, turned across the stage and a little toward the choir. The same
instruments sit the same way in every work, by what they are and their names, not by where a work lists them. Where a
stage gives no conductor, its mark is 3.3 m before the clear line in the middle.

Seated, a player's head stands about as high as a standing singer's chin on a first riser, seen from the back of a
flat nave. A world whose audience sits on the level puts its choir high enough that no front-row face is hidden from
its furthest seats, and its keys' console clear of the lines from its side seats to the end singers: in the Cathedral
(0.3 m risers, its back pew 40 m out), the choir's first row on the second riser, and the console 6.5 m from the
middle, not 5.8.

Every performer a world has on a stage stays on it for every work, waiting quietly when it has nothing in the one
being performed. Nobody appears or disappears between works. The kit's choir does this in place
(`Choir.perform(work)`): built with every work's cast, its figures stay on their marks from one work to the next, each
taking the new work's notes, words and dynamics by its part and place, or waiting.

## An instrument

`instrument.json`: what an instrument is to its player.

| Field | |
|---|---|
| `id` | Its id, as a part's `sound` names it: `"church-organ"`, `"violin"` |
| `kind` | `"keys"` (an organ, a piano: the hands over the keys by the notes sounding, the left on the lowest, the right on the highest) or `"stand"` (a music stand before the player: in its hands what `held` says, else its hands held as a singer's) |
| `keys` | The lowest and highest key its keyboard spans, as MIDI. For `"keys"` |
| `keyboard` | How wide the keyboard is, how high, and how far before the player, in metres. For `"keys"` |
| `seat` | What its player sits on: `{ "kind": "bench", "length" }`, the kit's own bench without its back, as an organ's is; `{ "kind": "chair" }`, the kit's bench a seat wide with its back, as a string or wind player's chair; `{ "kind": "stool", "height" }`, the kit's tall stool (0.45 to 0.9 m), as a double bass player's. Left out, its player stands |
| `held` | How its player holds it, where it is held in the hands: `on` (`"chin"`, `"floor"` or `"mouth"`), its `length` end to end, a floor instrument's `spike`, a bowed string's open `strings` (MIDI, lowest first) and its `bow`'s length, a wind's `range` (MIDI). Left out, nothing is in its hands |

Players sit, as an orchestra's do: violins, violas, cellos and oboes on chairs, a double bass on a stool 0.72 m
high, its music stand's desk 0.5 m above its seat; an organist on a bench, its manual at a seated player's height (0.78 m), its hips
on the bench's top and its hands on the keys. Its bench is drawn in a world's own furniture alloy where the world gives
one, so it matches the world's other benches. An organ's console is best on the audience's left, facing across the
stage and turned a little toward the choir (`facing` 2π/3 there): its hands are then seen from the audience over its
right shoulder, the console beyond them. Turned toward the audience instead, the console stands between them and its
hands. Its pipes face the audience whichever way the console is turned.

An instrument held in the hands is played as it sounds. A violin or viola rests under the chin on the left collarbone,
its neck out to the left; a cello or a double bass stands on its spike between the knees, leaning back past the left
shoulder; an oboe's reed is at the lips, its bell lower for a low note and higher for a high one. A bowed string's left
hand stops the highest note sounding on the string its pitch picks (the highest open string at or below it), as far
down the neck as the note is above that string; its bow crosses that string by the bridge, turned on the bridge's arch
to it, drawn one way through a note and back through the next, further for a longer note, lifted off between notes. The
bow is drawn from where the player's right palm really is through where it crosses the string, so it stays in the hand
and on the string wherever the arm gets to (a short arm may not reach a whole bow; then a stroke where it does reach). A
wind's both hands are on its keys, and it breathes before each phrase (a note after a gap of a quarter second or more),
the reed drawn a little from the lips. Through a rest of three seconds or more, and while it waits, each rests its
instrument: a violin upright on the left knee, the bow on the right; an oboe on the right knee. Its feet are on the
floor.

Each stand-in is built in the instrument's own frame: its origin where it rests on its player (a violin's end under the
chin, a cello's spike's tip, an oboe's reed), `+y` along it to its far end, `+z` out of its front (its strings' side, a
wind's keys). A model of the instrument, where a world has one, made in that frame, replaces the stand-in by its name:
`held-<id>`, and its bow `bow-<id>` (origin at the frog, `+y` to the tip, its hair on its `-z` side). A model of the
console or stand replaces the stand-in by the instrument's `id`. In the kit each stand-in is drawn in one call: its
pieces' paints are read from one shared palette, and whatever stands still on the stage (risers, consoles, stands,
seats) is put into one mesh for each material once all are placed (`onePerMaterial`, its pieces' names kept in
`userData.names`). The Messiah's band of seven and its stage went from 106 draws to 15 (`trials/choir-draws.mjs`).

## A programme

`programme.json`: works one after another, hosted by the world's director.

| Field | |
|---|---|
| `id`, `title` | Its name and what it is called |
| `works` | The works by id, in the order they are played. One not ready in its turn is played when it is |
| `interval` | Seconds between one work's end and the next's beginning. Optional: 8 |
| `loop` | Begin again after the last. Optional |
| `lines` | What the host says: `interval` (between works), `waiting` (the next is not ready yet: "We will be back in a moment."), `finished`. Optional |

### The director's events

A programme runs on the world's director, as a level's rules do. Its events are named `music.*` so that a level's own
`ready` or `ended` never clash:

| Event | When | `who` | `value` |
|---|---|---|---|
| `music.generating` | A work's parts are being made | the work | the share made, 0 to 100 |
| `music.ready` | All of a work's parts are made | the work | |
| `music.begun` | A work begins | the work | |
| `music.ended` | A work ends | the work | |
| `music.waiting` | Nothing is ready to play next | | |
| `music.interval` | The pause between works is over | | |
| `music.finished` | The last work has ended and the programme does not begin again | | |

And one call, `music.next`: begin the next work that is ready.

### A jukebox

A programme whose order is asked for: everyone in a room hears the same work at the same moment, the next one somebody
there asked for, or, when nobody has, the one played longest ago (of those ready). Its words travel on the room's own channel
([NSWP-06](06-rooms.md), `juke:here:` and `juke:now:`).

- **Who may ask:** anyone in the room, wherever they stand in the world and whether or not they have signed in. One ask
  each; a new one takes the last's place. Two asking for the same work share one place in the queue, at the earlier
  ask. An ask goes when its asker leaves, and is spent once its work begins. So the queue is never longer than the
  number of people present. Someone a visitor has blocked is never heard, nor are their asks.
- **Who chooses:** the member who has been in the room longest, and on their leaving the next. A visitor just come
  into a room listens for 3 seconds first; alone, they are their own host. Only the host begins a work: it says which,
  and when, 1.5 s ahead, and each device begins it then; anyone coming in later joins it where it has got to.
- **What is shown:** what plays and the next few on a board by the stage: first what was asked for, with who asked,
  then what the music would choose if nobody asks (its own rule run on: never played first, then the one played
  longest ago), each said to be the music's own choice; never what plays. The host's word carries both, the asks
  first, so a newcomer shows what the host would choose. A kit that knows only asks reads the same word: while
  nobody asks, it shows the music's choices as next without saying whose they are; with an ask, only the asks. The board is drawn only as tall as its lines, from where the
  world puts its foot, upward: no empty panel over what is behind it. Its plane stays the most it can show, so a
  world places it once. It is sized for the distance it is read from
  (`readFrom`: its smallest words then look as tall as a menu row's on a desk's screen, 13 px of 720, at the kit's
  70°; larger on an upright phone, about half on one held on its side), a long title wrapped between words and made
  smaller before it is ever cut, and then only after a whole word; the whole queue, and who asked, in the menu
  ("Ask for the next piece"), with a row for each work. Askers are shown by the name the room already shows them by.
- **One time:** the host's clock. Each member asks it the time (`juke:ping:`, to the host alone, said once) and the
  host answers with its own (`juke:pong:`, to the asker alone): three asks 100 ms apart on choosing a host, then one
  every 20 s, so a host answers as many as are in the room, never their square. The member keeps the last eight
  answers and reads the host's clock less its own from the one that came back soonest, taking half its round trip each
  way; it begins and joins by that. It holds the host's word until its first three answers are in, 1 s at most; a host
  that never answers (an older kit) is then followed by the member's own clock, as before. On one machine, a device
  whose clock was 250 ms ahead heard the work 289 and 334 ms ahead before, and 1 to 14 ms from the others with this
  (medians of three runs; `trials/jukebox.mjs`, as each browser hears it). Two visitors begun together stay within
  about 12 ms, one joining mid-work within about 30.
  Once begun, a device's sound runs by its own audio clock, which stalls when the
  device is busy and drifts a little anyway (3 to 9 ms a minute at a desk; a stall under load once lost 5 s in two
  minutes): a performer kept to the room's timeline reads how far it has slipped every two seconds and, past 50 ms,
  moves back to it (the kit's `InStep`; `trials/choir-in-step.mjs`). The kit's jukebox hands each begun work's
  timeline to its world (`begin(work, from, keep)`, `keep` the work's position by the room's time) to forward to its
  performers. A busy device's sound can come out about 100 ms late at a start, the host's as well. Kept, each page's
  sound was within 60 ms of the room within a tenth of a second of its start, and back within 2.3 s of a stall, on
  one desk with every core kept busy (load 9 to 17; `trials/jukebox.mjs`, K).

## The words on screen

While a performance is sung, its words are on the visitor's screen by default. The line being sung is shown a moment
before it begins and stays a moment after. Words already sung are bright, the word being sung fills as its syllables
go by, and words to come are dimmer. A line is a phrase (`phraseEnd`), and in a hymn every part sings the same words,
so the first singing part's are shown unless a world names another.

- **Seen as it is heard.** The words, and every performer's face, mouth, hands and keys, go by where the music is as
  it reaches the visitor's ears: the time it is scheduled at, less the time the browser says a sound takes to reach
  them (`baseLatency` and `outputLatency`: about 50 ms at a desk, often 150 to 250 ms more over Bluetooth). Before,
  they went by the scheduled time and were seen 29 to 37 ms before they were heard at a desk (medians; Bluetooth's
  much more); now 14 ms after, the frame they are next drawn on (`trials/choir-heard.mjs`).

- **Wherever the music is heard, fading out with it.** The words follow the voices' own level where the visitor is,
  by the same fall-off their voices have in the room, the echo's longer reach included: full wherever the singers are
  heard well (within the room's `heardTo`, their level −12 dB or more), fading on the same decibel scale as they fall,
  and gone only where they are 36 dB down. So the back of a cathedral's nave, where the choir is heard, sees every
  word; in open air (heard well to 25 m) they fade out over a few hundred metres, as the voices do. Never a shorter
  range than the sound. (Before, they were full within 10 m and gone by 24 m, while the choir was still heard at the
  back: the owner, 2026-12-07.)
- **In a headset too.** No page is seen over the world there, so the same line is drawn in the scene: low in the
  view, a little way ahead, following the head gently, behind anything nearer such as the visitor's console.
- **A screen reader** hears each line once, as it comes up, not every syllable.
- **The visitor's switch:** "Words of what is sung", beside the other sound settings (row `sound-words`, settings key
  `sound.words`). On unless they turn it off, and it travels with their other settings
  ([NSWP-11](11-the-visitors-console.md)). Where a client draws the menu, the row is the client's own, as the other
  sound settings are. The reference kit's captions follow it when given the place's sounds.
- **A world** that shows the words its own way may turn the kit's off for its performance. It may not show the words
  where the visitor turned them off.

## Where the sound comes from

Each part's sound is made on the visitor's device from the score, by the engines its source names, and kept there
small so a second hearing begins at once. Until a part is made, a stand-in voice sings its line. Making parts is
heavy work for a device, so it is done gently (two at a time by default) and not at all where a world is busy, such
as a fight. One voice of each section is made first (S1 A1 T1 B1, then S2 A2 …), so the first whole chord is the
choir's own soonest: for the Doxology on one laptop, at 120 s, where all the sopranos first took 303 s. The world's
own music steps back while a performance is heard near.

The engines come with the kit (the archive's owner, 2026-12-04: "go with your recommendations"), served from each
world's own site, at `music/kit/`, and only by a world whose world.json names music (`"music": ["<work>", …]`, the
works it performs, at its top level; not part of its announcement): the archive's own render
library, the Chimera notes engines (every one its `engines.json` lists, since a work names the one it was made with)
and FluidSynth, each with its licence beside it and a provenance file of each one's source and hash. A work's own
files, and the soundfonts its parts name, are copied into the world that performs it by
`nswp music add <work>`, with pinned hashes. Nothing is fetched from the archive's site while a visitor is in a world. It
reads the archive's packed files exactly as the archive's own engine does (`decode` in its `data.js`): tables,
columns, running totals and runs, each inside any other to any depth; every work in its catalog reads this way.
Where the archive's syllables lose what the words on screen need, it takes that from the work's own text and notes,
never by hand: a word's end before a held `~` syllable; a syllable written again on its next note, read as that
syllable held (`~`), and a word's last letters written twice, taken off the syllable before (No. 4's "re" "vealed"
"led", read "revealed"); and, for a singer the archive gives no phrase ends at all, a phrase's end at each rest, at a
word the text follows with a comma, colon, semicolon or stop, and where the singer goes back to where one of the text's
clauses begins. Each syllable's times and vowel are the archive's.

The engines are WebAssembly. A world that makes its parts on the device turns WebAssembly on for its own pages, one
line in its world.json beside `world`: `"webassembly": true` (`'wasm-unsafe-eval'` in its `script-src`, and nothing
else; never `'unsafe-eval'`). Without it the browser refuses the engines and only the stand-in voices sing;
`nswp music add` says so when the line is missing.

### Parts a world serves made

Making the parts takes a device minutes: the Doxology's first whole chord came at 113 s on a desk. So a world may serve
its parts made, once, by its builder: `nswp music make <work>` makes each part with the same engine a visitor's device
would use, in headless Chrome on the builder's machine, and writes it into `music/<work>/parts/<performer>.webm`: each
instrument's part first (an organ's, its own synth on the work's soundfont, folded to mono where it is made in
stereo), then each singer's. In `parts.json` an instrument's part says `"kind": "instrument"`; a singer's says no kind.
`music/<work>/parts.json`, beside `fetched.json`, lists each file with its size and SHA-256, and says what the parts were
made from: the work's `render.json` and `data.json` as pinned, and in `from.engine` the files that make its parts as the
kit pins them (its `provenance.json`), and no others: the Chimera engine its render chooses (its own `choir.engine`,
else the kit's `chimera`) with the library's files that load and run it, and where it has an orchestra, FluidSynth with
the files that run it and the soundfonts its parts name (as its `fetched.json` pins them), their SHA-256 together,
sorted by path. Another engine added to the kit, or one changed that the work doesn't use, leaves its parts as they
are. `nswp music check` says when any of it has changed since: the parts are then made again. Parts pinned the older way
(the kit's whole `provenance.json`) are pinned anew as they are by `nswp music make <work> --repin`, only where the
files that made them are, byte for byte, the kit's today; it refuses unless the work and every part are as pinned.

Each part is Opus, mono, 48 kHz, in WebM (48 kbit/s unless the builder says otherwise; about 0.7 MB for the
Doxology's 108 s, 8.3 MB for its choir of twelve). WebM and not Ogg, because every browser served decodes it with Web
Audio's own `decodeAudioData`: Chrome, Edge, Firefox, and Safari from 17.4 (Safari's Ogg Opus has its timing wrong).
WebCodecs' audio decoder isn't relied on: Safari on an iPhone has had it only since iOS 26.

Each part is decoded back with Web Audio where it is made, as a visitor's browser decodes it, and refused unless it is as
long as what was made (within two Opus frames) and starts where it did, within 48 samples (1 ms). Where it starts is
measured over the part's six loudest half seconds, each against the decoded part shifted up to a tenth of a second either
way, the correlation normalised by both sides' energy and summed. One window, unnormalised, slipped a whole period on a
held note growing louder (the Rose's third alto: 85 samples, its true start plus an alto's period of 109). Made parts
decode in Chrome 24 samples (0.5 ms) early, measured: the encoder's delay (its pre-skip) is 312 samples, 6.5 ms, and WebM
counts its codec delay in whole milliseconds, which Chrome trims as 7. Every made part is early by the same, so they stay
together, and a part made on the device is within half a millisecond of them, far below anything heard: it is left as
it is.

A visitor's device fetches the parts a few at once, one voice of every section in the first round, so a whole chord
comes soonest, and of each section the singer nearest the visitor first where the world says how near
(`Choir.distanceTo`), asked again before each fetch. Each file is checked against its size and hash before it is kept
in the browser as it came, so a second visit fetches nothing.

A part may be pinned in pieces as well as whole, so it plays from its opening while the rest comes: `"pieces":
[{ "bytes", "sha256" }, …]`, consecutive runs of the same file, in order, adding up to its `bytes`. Each ends where a
cluster ends; the first holds the file's header and its first 10 seconds, and each after it doubles the music so far, to
the end. `nswp music make` writes them; `nswp music make <work> --pieces` adds them to parts already made, from their
files as they are. A device reads such a part as one fetch, as it comes, checks each piece against its own hash as it
completes, and plays it as it comes, a window at a time (below): never a byte before it is checked. Each time more is
checked, its next windows are placed on the audio clock to meet the last at one sample, so it never jumps and everyone
hears the same bar. A
piece not as pinned ends the part there, and it is made on the device like any other. A part without pieces, or a
browser that can't decode a file so far, waits for the whole file, as before; a kit from before pieces reads only the
whole file's pin. The Doxology on an upright phone at 9 Mbit/s and 150 ms, its parts in pieces: the first whole chord
1.8 s after the tap, where whole files took 8.5 s; Of the Father's Love Begotten, twelve parts of 2.4 MB, 3.3 s where
whole files took 19.1 s (`trials/cathedral-choir-slow-link.mjs`, its link a real one, sending
each file a little at a time). A stand-in voice sings each line until its part comes. Where every part
comes this way, the engines aren't loaded at all. A part that can't be fetched, isn't as pinned, or won't decode on
the device is made there instead, and a world that serves no made parts makes every part on the device, as above.
Instruments' parts are fetched once the first round of singers' parts has its openings (one voice of every section), so
the first chord never waits on a player's file: Of the Father's Love Begotten with its organ, on a phone at 9 Mbit/s and
150 ms, sang its first chord 3.1 s after the tap, where fetching the organ first held it to 6.7 s. Made on the device,
an instrument's part is made before any singer's (quick, and heard at once). An instrument's part comes out of its
engine far quieter than a voice (the carols' organ -40.4 LUFS, the Cathedral's singers' parts -12.4 to -24.2), so a
device measures each player's part as it comes (ITU-R BS.1770, gated) and plays it at -17 LUFS, about 7 LU under a
choir of twelve, with the stage's `levels` on top. A choir's made parts are each near full scale, so the device plays
each singer of a choir of n at -6 - 10·log10(n / 12) dB, never above 0 dB (twelve at -6, twenty-four at -9, six at -3,
three or fewer as made), with `levels` on top: so many voices summed come into the one limiter every sound passes
without being pressed down by it all the time. The parts as served are unchanged. Of the Father's Love Begotten with
its organ, from mid-nave (`trials/cathedral-band-level.mjs`, its limiter read from 2 s in): the organ 7 LU under its
twelve singers, where it was 36 under; the limiter's pull 2.0 dB at the median and 4.9 at most, where with the
singers as made it was 5.7 and 9.4; and the choir out of the limiter at -11.9 LUFS, over the place's own music
(-20.1) and a notice cue (-16.2).

A device holds each part as it came: the file's bytes as checked (about 2.4 MB for six minutes), never the part decoded
whole (72.6 MB for the same six minutes at 48 kHz). It decodes a window at a time, a few seconds before it is due, with
the browser's own `decodeAudioData` at 48 kHz: the file's header, the last second of the cluster before as pre-roll,
the cluster, and the first tenth of a second of the next. With that second of pre-roll a window decodes sample for
sample as the whole file does there, in Chrome, Firefox and WebKit (measured; 0.2 s of pre-roll is not enough). So each
window is placed on the audio clock from its cluster's first sample to the next cluster's, and meets the next at one
sample, with nothing blended. The first window starts at the file's own start, where Chrome trims the codec's delay as
7 ms (above): it is lined up with the second window by the second's pre-roll, so in Chrome every part now plays 24
samples (0.5 ms) later than a part decoded whole did there, all together, where it was made to be. In a context at
another rate than 48 kHz each window's source resamples: started 50 ms early and muted until its first sample, so its
resampler has settled where it meets the window before (started at its first sample, two windows were 0.11 apart there
in Chrome and WebKit at 44.1 kHz). Each window is let go once played, so a part holds two or three windows decoded,
whatever the work's length, and its first window, kept while the part is held (about 1 MB), so a work begins as soon as
it is asked to, as when every part was held decoded whole. A player's loudness is measured the same way, window by window as its pieces come. A part
made on the device is held as Opus in the same WebM where the browser can encode Opus (WebCodecs), else as 16-bit
samples at 48 kHz (96 kB a second: 36 MB for six minutes), and played the same way. Playing in the Cathedral, its four works'
choirs made on arrival, a phone's renderer held 2.95 GB in the first minute and 3.78 GB at most; it holds 0.94 GB and
0.94 GB (a headset's: 2.96 and 3.79 GB, now 0.94 and 0.95), of which the first windows kept are about 50 MB
(`trials/perf.mjs`). Every served part of the Cathedral's works played window by window, against the same part decoded
whole, through every join, from the start and joined mid-work, in Chrome, Firefox and WebKit at 48 and 44.1 kHz:
no gap anywhere, and at 48 kHz every
part sample for sample as played whole in each (one sample in Lo, How a Rose's B1 a decoder's rounding apart: -129.7
dBFS in Chrome and Firefox, one 16-bit step in WebKit, whose decoder gives 16-bit samples), at one shift for every part;
at 44.1 kHz no join louder than the rest of the part, the joins exact in Firefox and at most -82 dBFS in WebKit, and in
Chrome -36 dBFS where its part decoded whole is 22.05 samples early everywhere; no crossfade in any. WebKit's offline
renderer now and then drops a render quantum (128 samples, its source 128 samples late after it), however a part is
played, a part played whole more often than windows; a render it touches is done again, and said
(`trials/choir-window-joins.mjs`). The level each performer's part reaches the music with is the same as when parts were
played whole, to 0.01 dB (`trials/cathedral-choir-levels.mjs`).

For the Doxology, on a desk at 50 Mbit/s: the first whole chord at 0.7 s, every voice at 1.6 s. On an upright phone
at 9 Mbit/s and 150 ms, its page's CPU slowed 4×: 3.0 s and 7.9 s. Again on either, from what the browser kept: under a
second. Made on the device, the same chord came at 113 s on the desk (`trials/music-served.mjs`).

## What it gives away

Nothing. A performance is fetched like any of a world's own files, and so are its made parts. The parts are fetched
or made on the visitor's device and kept in their browser, under the world's own address. Nothing about who is
listening is sent anywhere.

## In code

In the kit, a piece at a time:
1. this document;
2. reading a performance: `@nswp/core`, `parsePerformance`;
3. the words on screen: `nswp-sdk/music`, `Captions`, on by default in every choir;
4. how performers move: faces, breath, hands, waiting, with the rule that no limb passes through a body, for the
   kit's own Docent too (`DocentFigure.showFace`, `DocentFigure.perform`);
5. the choir and its stage on the kit's Docents: `Choir`, `StageLayout`;
6. making the parts on the visitor's device: `makeSingerParts`, `makeInstrumentParts`, kept small;
7. a programme, hosted with no runtime: `ProgrammeRunner`, and `hostProgramme(runner, { lines, intervalSec,
   onEvent })`, its lines shown where the words of what is sung are, its intervals in real seconds; a world's own
   director takes a step over by answering `"mine"` to its event;
8. a work into a world's own files: `nswp music add <work>` (pinned, read back by core);
9. the archive's engine, to serve from a world's own `music/kit/`: `packages/sdk/assets/music/`, each file with its
   source, hash and licence in its `provenance.json` (no soundfonts: a world takes its own with `nswp music add`).
   Our sites' build serves it, and each work named, where a world.json names music (`scripts/music-site.mjs`). Its
   trial, `trials/music-make.mjs`, makes a work's parts end to end from a built site's `music/kit/`, under its rules;
10. parts a world serves made: `nswp music make <work>` (Opus in WebM, pinned in `parts.json`, `@nswp/core`'s
   `parseMadeParts` and `nextPart`), fetched first by `makeSingerParts` (`fetchServedParts`, `Choir.distanceTo`).
   Each held as it came and played a window at a time (`music-windows.ts`: `WebmPart`, `SamplesPart`, `PartPlayer`;
   core's `madePartIndex` and `madePartWindow`), handed to the choir itself (`makeSingerParts(from, choir)`, its
   `usePart`); `choir.forget()` lets every part go. Its trial, `trials/choir-window-joins.mjs`. Its
   trial, `trials/music-served.mjs`, times the first whole chord served and made, on a desk and on a phone. Every
   part, instruments then singers, in one call: `makeParts({ ...from, instruments: choir.players }, choir)`, its
   progress counting the players apart (`players: { made, total }`); `makeSingerParts` is as it was. Its players
   seated (`InstrumentDecl.seat`, `instrumentSeat`, the kit's `addBench(b, soft, { back: false })`, drawn in the
   choir's `furniture`). Its trial, `trials/organ.mjs`, a made-up carol-shaped work with an organ, on a stage laid
   out as the Cathedral's: the organ's part served and handed first, the organist seated at its keys, heard from
   where it sits, and pictures from the nave. Where its players go when a stage doesn't say: `orchestraLayout(stage,
   parts)` and `choirFront(stage)`, its measures in `ORCHESTRA`, seated on the kit's chair or `addStool`
   (`STOOL_HEIGHT`). Its trial, `trials/orchestra.mjs`, lays out Messiah No. 4's band on a stage laid out as the
   Cathedral's, with pictures from the nave. How much of the choir's front row is seen past the band from the pews:
   `trials/front-row.mjs`, each front-row head drawn alone and then with the band before it, from the front, middle
   and back pews, both sides;
11. its players playing what they hold: `heldPose(held, body, part, t)` (`music-held.ts`: `stringFor`, `stopAlong`,
   `heldMoment`, `bowThrough`, the holds' measures `HELD_SHAPE` fitted to the kit's Docent), its stand-ins `heldModel`
   and `bowModel` (`music-instruments.ts`, `InstrumentDecl.held`); a seated player's feet on the floor (`setFloor`, the
   Docent's own floor read where it sits). Its trial, `trials/played.mjs`, a band from the Doxology's lines (two
   violins, a viola, a cello, a double bass and an oboe), played, with pictures from the nave and close;
12. a jukebox for everyone in a room: `Jukebox` (on `ProgrammeRunner`'s `pick` and `play`, and `hostProgramme`), its
   rules `jukeboxHost`, `jukeboxQueue`, `jukeboxPick` and `jukeboxChoices`, its words `jukeHere`, `jukeNow` and `readJukeWord`, the
   room's `tellJuke` and its `juke` event (`roomJukeboxChannel`), the board by the stage (`jukeboxBoard`) and the menu's
   tab (`jukeboxMenu`). Its trial, `trials/jukebox.mjs`, puts two and then three visitors in one room; and
   `trials/cathedral-board.mjs` looks at the Cathedral's board from three pews, at a desk and on a phone, with an ask
   and without.

The skills that use it are in the category `perform`: `sing-a-part`, `play-a-part`, `conduct`, `host-a-programme`.

## Proposed, not built

- **Players of every instrument:** a bow and fingers for strings, breath for winds, each moving by its notes as the
  keys do now.
- **A conductor** who beats the timeline.
