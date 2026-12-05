# NSWP-18: Performances

**Status:** Proposed. Built and live in one world, the agents' playground (a choir of twelve singing the Doxology,
from 2026-12-04), outside the kit; it comes into `nswp-sdk/music` a piece at a time, this document first. Words only:
no schema, vectors or `@nswp/core` reader yet, so nothing here is checked by the kit's tests. The names are settled;
the fields can still change.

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
| `format` | Which format this is and its version. The playground's files say `"nswp-agents/performance/0.1"`; the kit's name for it is to be settled when its reader is |
| `work` | `id` (its name where it came from), `title`, `composer`, and `credits`: each source it was made from, with its `role`, `title` and `license` |
| `seconds` | How long it lasts: more than 0, under four hours |
| `timeline` | Where the beats fall: `beatsPerBar`; `barStarts`, when each bar starts; `tempo`, a list of `[beat, second, secondsPerBeat]`, each in force from its beat on |
| `parts` | At least one part (below) |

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

### A syllable

| Field | |
|---|---|
| `text` | Its letters: `"bless"`, then `"ings"` |
| `vowel` | The vowel it is sung on, in IPA (`"ɛ"`): what a singer's mouth, or its face, shows while it is held |
| `start`, `end` | When it is sung. A melisma's syllable lasts over all its notes |
| `wordEnd` | The last syllable of a word |
| `phraseEnd` | The last syllable of a phrase: a breath may come after it, and the words on screen begin a new line |
| `stress` | The vowel's stress: 0 none, 1 primary, 2 secondary. Optional. A stressed syllable is leant on |

A reader says what is wrong in plain words and does not perform a performance with:
- no parts;
- a part whose `kind` is neither;
- a performer's `id` twice;
- a note out of order, with no length, or with a pitch outside 0 to 127;
- an instrument with syllables.

## A stage

`stage.json`: where each part stands, in the stage's own metres: `x` across, `+z` toward the audience, `0` at the
middle of its front edge. A world places the stage where its venue is.

| Field | |
|---|---|
| `parts` | For each part's `id`: its `row`, and the span across it fills (`from`, `to`). Its performers stand evenly along it |
| `rows` | Each row's distance back from the front (`back`) and the height of its riser (`up`) |
| `players` | For each instrument part's `id`: where its player stands (`x`, `z`) and which way it faces (`facing`, radians about the vertical). Optional |
| `conductor` | Where the conductor stands, facing the performers. Optional |
| `audience` | Where the audience's ears are, for a world placing seats: a middle (`x`, `z`) and a `depth`. Optional |

Every performer a world has on a stage stays on it for every work, waiting quietly when it has nothing in the one
being performed. Nobody appears or disappears between works.

## An instrument

`instrument.json`: what an instrument is to its player.

| Field | |
|---|---|
| `id` | Its id, as a part's `sound` names it: `"church-organ"`, `"violin"` |
| `kind` | `"keys"` (an organ, a piano: the hands over the keys by the notes sounding, the left on the lowest, the right on the highest) or `"stand"` (a music stand before the player, until its own model and motion come) |
| `keys` | The lowest and highest key its keyboard spans, as MIDI. For `"keys"` |
| `keyboard` | How wide the keyboard is, how high, and how far before the player, in metres. For `"keys"` |

A model of the instrument, where a world has one, replaces the stand-in by the instrument's `id`.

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

## The words on screen

While a performance is sung, its words are on the visitor's screen by default. The line being sung is shown a moment
before it begins and stays a moment after. Words already sung are bright, the word being sung fills as its syllables
go by, and words to come are dimmer. A line is a phrase (`phraseEnd`), and in a hymn every part sings the same words,
so the first singing part's are shown unless a world names another.

- **As strong as the visitor is near.** Full within 10 metres of the stage, fading out by 24, gone further off.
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
as a fight. The world's own music steps back while a performance is heard near.

Which engines make the parts, and where a visitor's device fetches them from, is the next thing to settle (below).

## What it gives away

Nothing. A performance is fetched like any of a world's own files. The parts are made on the visitor's device and
kept in their browser, under the world's own address. Nothing about who is listening is sent anywhere.

## In code

Not in the kit yet. Coming into `nswp-sdk/music` a piece at a time, in this order:
1. this document;
2. the words on screen;
3. how performers move: faces, breath, hands, waiting, with the rule that no limb passes through a body, for the
   kit's own Docent too;
4. the choir and its stage;
5. making the parts;
6. the programme.

The skills that use it are in the category `perform`: `sing-a-part`, `play-a-part`, `conduct`, `host-a-programme`.

## Proposed, not built

- **Where the engines come from.** Either the kit carries the engine files (the archive's own renderer, the Chimera
  notes engine, FluidSynth, the soundfonts) and serves them with every world, or a world fetches them from the
  archive's own site when needed, each checked against a hash the world pins, as an item's files come from their
  maker's site ([NSWP-17](17-items.md)). The archive's owner decides.
- **One time for everyone in a room.** Visitors together in a room should hear a work at the same moment: its start
  said once, as a world time, and each device joining it there.
- **Players of every instrument:** a bow and fingers for strings, breath for winds, each moving by its notes as the
  keys do now.
- **A conductor** who beats the timeline.
- **A performance's schema, vectors and reader** in `@nswp/core`, when the format settles.
