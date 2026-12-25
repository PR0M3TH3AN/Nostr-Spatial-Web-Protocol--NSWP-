# NSWP-06: Rooms

**Status:** A first version is implemented: peer to peer, for guests and for people going by name. Room events, entry rules, hosted rooms and moderation are proposed · **Kinds:** 27301 (signals); 27300 (passes, [NSWP-10](10-identity.md)) · **Code:** [`room.ts`](../packages/core/src/room.ts), SDK [`room.ts`](../packages/sdk/src/room.ts) · **Tests:** [`room.test.ts`](../packages/core/test/room.test.ts)

A room is a group of people in a world who can see and hear each other. The
world is the place; a room is one gathering in it. A visitor is in a world's
open room as soon as they arrive, unless they chose to arrive unseen
("Arriving in the room", below), and being in a room shows their IP address
to the others in it.

## Arriving in the room

The owner, 2026-12-04, choosing on the list of what had been narrowed: a
visitor is in the open room and seen as soon as they arrive, their
microphone off until they turn it on. One switch, theirs, to arrive unseen
instead, and it travels with them.

- **Arriving,** with nothing else carrying them in (staying joined from the
  world before, [NSWP-02](02-doors.md); a refresh of the page they were
  joined on), a visitor joins the world's default room, `lobby` and on (below),
  as soon as the world is up, and is told at once that others there can see
  them, that their microphone is off and one press away, and where to leave.
  Under a client, its first word is waited for first (up to 1.5 seconds),
  since it says how they are seen and whether they arrive unseen.
- **While a join is on its way** (an arrival's, which can take a few seconds,
  or Join pressed), the room's keys stand on the bar already: Join says
  "Joining…", and it, Mic and Chat are faint and do nothing when pressed
  until the room is joined. The bar keeps its size, so nothing on it moves
  under a press.
- **"Arrive unseen"** is the visitor's setting (`unseen`,
  [NSWP-11](11-the-visitors-console.md)). On, they arrive out of the room,
  and Join is where it always is. Their own client says it both ways in its
  first word; an arrival, which a link writes, carries it only on
  ([NSWP-03](03-arrival.md)). Staying joined from the world before still
  joins: that is their own, more recent choice.
- **Their microphone** is off on arrival, and offered one press away; on only
  where their own client's word carries it on, beside an arrival that says
  `joined` ([NSWP-02](02-doors.md), "Staying joined").
- **A private room** is still entered only by its link, and asked about; a
  visitor holding an invitation isn't joined to the open room instead.
- **Leaving** in a tab keeps them out of the room in that tab, a refresh
  included, until they join again.
- **A world may ask first** for a world that is one visitor's alone (a
  single-player game, a quiet library): nobody joins until they press Join
  (the reference kit: `addRoomControls(…, { arrive: "asked" })`).
- **What it costs.** What joining always cost, now from the first moment:
  each member is connected to the others in their lobby (at most 7), sends
  where they are 15 times a second to each, and a `hello` every 20 seconds
  to each relay; on a phone, the radio stays awake for it. A visitor alone in
  a world spends almost nothing.

What is written here is exactly what the reference implementation does, so
that a second one can join the same rooms. It is the smallest room that
works, and it will change when room events are built.

## Finding each other

A room has a **topic**: the SHA-256, in hex, of this text as UTF-8:

```text
nswp/room/spike-1
<origin and path of the world's address>
<room name>
```

The three lines are joined with a newline, with none at the end. The default
room name is `lobby`. A private room has a name nobody else could guess, 4 to
48 of `A-Z a-z 0-9 _ -`, and is shared as `#room=<name>` on the world's
address. Because the topic is a hash, knowing a world's address is not enough
to find its private rooms.

Members meet on relays (below). Every member of a room should ask the same
ones, and as many as it can reach: two members who share no relay never find
each other. The kit's are `ROOM_RELAYS`, eight relays run by eight
operators; a world may name its own. A relay that only keeps records, as
BitRelay does, refuses handshakes and is no use here: the kit leaves BitRelay
out even where a world names it. A client that reaches fewer than two of
them tells its visitor so.

Each member speaks with a **session key**: a throwaway. A guest's is made
when they join and says nothing about who they are. Someone going by name
uses the one their pass names ([NSWP-10](10-identity.md)).

## The handshake

Members find each other with events of kind `27301` on public relays, tagged
`["x", <topic>]` and signed with the session key.

| Message | To | Content |
|---|---|---|
| `hello` | everyone | `{"t":"hello","v":1}`, in the clear. Sent on joining and every 20 seconds. The one sent on joining adds `"first":true`: whoever hears it knows this member joined after them ([NSWP-01](01-worlds.md), "Places to arrive"). A client that doesn't know `first` ignores it |
| `welcome` | one member | `{"t":"welcome"}` |
| `offer` | one member | `{"t":"offer","sdp":"…"}` |
| `answer` | one member | `{"t":"answer","sdp":"…"}` |
| `bye` | one member | `{"t":"bye"}` |
| `full` | one member | `{"t":"full"}`: this room is full; someone joining the world's default room goes on to the next lobby (below). A client that doesn't know `full` ignores it |

A message to one member has a `["p", <their session key>]` tag and its
content is encrypted to them with NIP-44. A `hello` is the only message in
the clear, and the only one without a `p` tag.

Rules:

- A message more than 60 seconds old or new is ignored. So is one with a bad
  signature, the wrong topic, or addressed to someone else.
- An `sdp` is at most 20,000 characters.
- **Who calls whom.** Of any two members, the one whose session key sorts
  lower as hex makes the offer. On hearing a `hello` or `welcome` from a
  stranger: if you are the one who offers, send an `offer`; otherwise, if it
  was a `hello`, answer `welcome` so they know to.
- ICE candidates are not sent one at a time. Each side waits up to 2.5
  seconds for gathering and sends one complete description.
- A member stops answering newcomers when the room is full for them. The
  default is 8 members. Then one of them tells the newcomer `full` (below).

### Lobbies that fill

A world's default room is not one room but a row of them, filled one at a
time: `lobby`, then `lobby-2`, `lobby-3` and on, at most 32 (with 8 to a
room, 256 people). Each is a room like any other, with its own topic. A room
by name is one room, and never moves anyone on.

- **Everyone joins at `lobby`,** so the first fills back up first as people
  leave.
- **A full room says so, once.** When a room is full for a member and a
  joining `hello` (with `first`) comes from someone not in it, the member with
  the lowest session key of those it is connected to sends a `hello` of its
  own and then answers `full`; the others say nothing. In a full room that is
  one member.
- **Who joined first stays.** Where that member is connected to someone whose
  joining `hello` was signed after the newcomer's (by `created_at`, then by
  the higher session key), less than 15 seconds ago, it tells that one `full`
  instead and lets the newcomer in. Two who arrive together are settled the
  same way by everyone.
- **Told `full` in a lobby,** a member says `bye` to anyone it is connected to
  there and joins the next lobby on the same relays, with a joining `hello`.
  At the last lobby, or in a room by name, it stays.
- **`full` is taken only while it may be:** within 15 seconds of joining that
  lobby, and only from someone whose `hello` was heard there (one that comes
  before their `hello` waits for it, within the same 15 seconds). Past that,
  it is ignored, so nobody settled in a lobby can be sent on by anyone.

### Open rooms by name

A place may have an open room of its own besides the world's default one: a
site's square where everyone there meets (BitPortal's Cyberspace, the room
`cyberspace` on the portal's site). Its name is no secret, 1 to 44 of
`A-Z a-z 0-9 _ -`, and it fills in lobbies exactly as the default room does,
counted from its own name: `cyberspace`, then `cyberspace-2` and on, at most
32. Everything in "Lobbies that fill" holds for it.

- **It is open, not private.** A client says so as for the world's open room
  ("Open room"), never "private room", and offers no invitation link for it.
- **It travels as an open room does.** Going through a door from it, a member
  who was in it arrives in the next place's open room, with their microphone as
  it was ([NSWP-02](02-doors.md)); a private room never travels.
- A client that doesn't know open rooms by name joins the first lobby as one
  room, and is never sent on.

## The connection

Each pair of members has one WebRTC connection, with:

- **One audio line,** agreed at the start in both directions, so turning a
  microphone on later is a change of track with no second handshake.
- **One data channel** named `pose`, unordered, with no retransmission.

A member counts as present when that channel opens. One who has been silent
for 8 seconds is treated as gone; a connection that hasn't opened after 25
seconds is abandoned.

**A relay for connections (TURN)** may be given beside STUN, for two members
whose computers can't reach each other directly. Its credentials are short
lived and handed out by a server the world trusts, never written into a page.
The talk and pictures that go through it are encrypted as WebRTC always is,
and it keeps nothing. The kit asks for them where it is told to (`iceFrom`).

**A first try that doesn't open is made again once, afresh.** The one who
offers sends a new `offer` (new candidates, new paths) when a first try
hasn't opened after 15 seconds or has failed; the other answers it as any
offer, dropping the try it had. A later try that fails or doesn't open in 25
seconds is given up, and the client tells its visitor that someone is there
who couldn't be reached, not only that they are in the room. It goes on
trying at each `hello`. Nothing changes on the wire: it is a second `offer`,
which every client already answers.

## What travels on the channel

**Where a member is,** as binary: 88 bytes, 22 little-endian 32-bit floats.

| Floats | What |
|---|---|
| 0 to 6 | Head: position x, y, z, then rotation as a quaternion x, y, z, w |
| 7 to 13 | Left hand, where it grips, the same |
| 14 to 20 | Right hand, where it grips, the same |
| 21 | Which hands are being tracked: 1 left, 2 right, 3 both, 0 neither |

Positions are metres in the world's own coordinates.

**A hand is where it grips:** WebXR's grip space for that hand (its
`gripSpace`), whether it holds a controller or is tracked itself. That is the
middle of the curled fingers, with +Y back along the arm, −Z toward the
thumb, and the back of a right hand toward +X (of a left hand, toward −X). It
is where a figure's palm goes and where a held thing is held. Where the hand
points (its target ray) is the visitor's own, for aiming, and isn't sent.
Older reference clients sent the target ray in these places, a few
centimetres further on and turned: a reader that draws either as the hand is
near enough, so nothing else changes on the wire. A packet of another
size, or with a value that isn't finite or is beyond 10,000, is dropped. The
reference client sends 15 a second.

**Everything else,** as text. A message a member doesn't understand is
ignored, which is how new ones can be added.

| Text | Meaning |
|---|---|
| `look:<inline look>` | How this member looks ([NSWP-05](05-looks.md)). The channel doesn't retry, so it is said when the channel opens and three more times, 1.5 seconds apart. A member who never says it is drawn as their session key generates. Said again later, it is their new look; `look:` with nothing after it is plain again, drawn as their session key generates (their client's word came after they joined, [NSWP-05](05-looks.md), "Your look goes with you") |
| `avatar:<a look note, as JSON>` | The member's own look note (kind 37301, [NSWP-05](05-looks.md), "A model of your own"), signed by their own key, where it names a model of theirs: so nobody has to ask a relay for each person. At most `LOOK_NOTE_LIMIT` (8,000) characters, said as often as a look, and only by a member who also says `id:`. A receiver believes it only once that member's pass has checked out, and only if the note is really signed by the key the pass names; anything else counts for nothing. A receiver takes a new note from one member no oftener than every few seconds (the reference kit: 3), and checks a note's signature once, so nobody can have a room check signatures as fast as they can send |
| `id:<a pass, as JSON>` | "This is who I am" ([NSWP-10](10-identity.md)). At most 4,000 characters, said as often as a look. It counts only if it checks out for this site and names the session key the member is speaking with. A member who never says it is a guest |
| `device:<a device grant, as JSON>` | The grant behind a pass made by a headset's own key ([NSWP-10](10-identity.md), "A device's own key"). At most 2,000 characters, said just before each `id:` it stands behind. A receiver checks their pass with it: the next `id:`, and the one already shown, since a channel may not keep the order. Without it, a pass made by a device key is a stranger's. A room by invitation lets go of someone not invited only once the wait for a name is over, so that a grant still on its way counts. For all of that wait they stay unshown and unheard, as anyone is there before a name: nothing of them reaches the visitor |
| `rec:1` | "I am recording what I see." Said every 2 seconds while true. It holds for 6 seconds, so a lost message can't leave it stuck on |
| `rec:0` | "I have stopped." Said twice |
| `say:<id>:<words>` | A few written words to the room. See "Words", below |
| `face:<one emoji>` | The emoji this member shows on their face until they change it (a client's `/face`); `face:` with nothing after it clears it. One emoji (a pictograph drawn as an emoji, a flag or a keycap, kept whole); anything else is nothing. Said three times, 700 ms apart, and with their look to anyone who comes in later. A receiver takes a change from one member no oftener than every two seconds, shows it only if it shows the room's words at all, and never from someone blocked. Drawn by each viewer's own emoji font: nothing is fetched |
| `wear:<coordinate>` or `wear:<coordinate> tint:<slot>=<rrggbb>,…` | The hat this member wears on their head ([NSWP-17](17-items.md), "Worn things"): its coordinate, and the colours they chose for it, four at most, written as the colours of a thing in hand are. `wear:` alone is nothing on their head. Said three times, 700 ms apart, again whenever its colours change, and with their look to anyone who comes in later. Anything unreadable is ignored. Each receiver fetches and checks the hat for itself, or draws none |
| `proof:<end>.<mark>.<signature>` | The proof beside a paid thing this member holds or wears ([NSWP-10](10-identity.md), "A proof's form"): exactly as the selling service signed it, 167 characters for a thing held for good, 172 with an end, 180 at most. It doesn't name its thing: a receiver reads it beside the member's `hold:` or `wear:`. Said after those, three times, 700 ms apart, when it is new, and with their look to anyone who comes in later; never otherwise. A receiver takes only the exact form, keeps the newest two from each member (one held, one worn), takes two new ones at once and then one every two seconds, and checks one only when a paid thing of theirs is about to be drawn: against the thing, the key their checked pass names and the cancelled list, or draws the thing on nobody. A member who doesn't show what they bought says neither the paid thing nor its proof |
| `size:<eye>,<reach>,<0\|1>` | This member's size, as their headset read it (the kit's Docent, phase 2): their standing eye height and their reach from shoulder to wrist, in metres to the centimetre, and `1` while they are seated. `size:` alone is none. Said only by a visitor in a headset whose size has been read and who has "Drawn at my own size" on. Said three times, 700 ms apart, when it changes by more than 3 cm (no oftener than every 5 seconds), and with their look to anyone who comes in later. A receiver ignores an eye outside 0.5 to 2.5 m or a reach outside 0.2 to 1.2 m, takes a change from a member at most once a second, fits its figure within what that figure can draw, and grows or shrinks it to the size at 2 cm a second, never at a jump |
| `hands:<lt><ls><rt><rs>` | How closed this member's hands are, as their headset reads them (the kit's Docent, phase 2): four digits in tenths, the left trigger, the left squeeze, the right trigger and the right squeeze, 0 open to 9 fully closed, as in `hands:0009` for the right hand's grip squeezed. From a controller, its trigger and squeeze buttons; from a tracked hand, the trigger is the pinch and the squeeze how far its other three fingers are curled. Said on a change, ten times a second at most, again every 2 seconds while either is closed, and with the look to anyone who comes in later; `hands:0000` when both open, or none is tracked, said once more 2 seconds later, as a lost opening would leave a hand drawn closed. A receiver ignores anything else, takes a change at most twenty times a second, and closes its figure's hands to it: the kit's Docent takes the artist's clip for what each hand does, sampled at how far |
| `hand:left` or `hand:right` | The hand this member holds things in ([NSWP-17](17-items.md), "Which hand holds it"). Nothing said is the right. Said when it changes, three times, 700 ms apart, and after `hold:` to anyone who comes in later where it is the left. A receiver takes only these two words exactly, and a change no oftener than every 250 ms: one dropped for coming too soon is said again. What they hold is drawn in that hand: its main grip mirrored in the left palm, a second grip mirrored on the right. A client that doesn't know `hand` draws it in the right, as before |
| `juke:here:<since>:<work>@<asked>` | This member's word to the room's jukebox ([NSWP-18](18-performances.md), "A jukebox"): when they joined the room, in unix seconds as their joining hello says, and the work they ask to hear next with when they asked, in milliseconds by their clock; `juke:here:<since>:` alone is no ask. One ask each: a new one takes the last's place. Said to all when it changes, and to each newcomer alone, within 0.6 s of their coming (spread, so a newcomer isn't met by everyone at once). Said only by a member whose world runs a jukebox. A receiver takes their since as said, but never before its own where the room says they came after it, and reads the rest strictly or not at all |
| `juke:ping:<sent>` | A member asking the jukebox host's time ([NSWP-18](18-performances.md), "A jukebox", "One time"): their own clock when they asked, in milliseconds. Said once, to the member they count as host alone: three times 100 ms apart on choosing a host, then once every 20 s. Answered only by the one asked |
| `juke:pong:<sent>:<host>` | The host's answer to a `juke:ping:`: the asker's time given back, and its own clock as it answered, in milliseconds. Said once, to the asker alone. The asker reads it only from the member it counts as host and only for a time it sent. Pings and pongs are counted apart from the other jukebox words (a few, then one a second, from each member), so they never take an ask's or a start's place |
| `juke:now:<work>@<start>;<next>,…` | The jukebox host's word: the work that plays and the moment it begins, in milliseconds by the host's clock (1.5 s ahead, so everyone hears it first), then as many of the next as fit in the word: the queue's, in order, then what it would choose if nobody asked, one plain list (a receiver tells them apart by the asks it has heard; one that knows only asks reads every one as next). Said to all at each beginning, and to each newcomer alone while a work plays. Followed only from the member the receiver counts as host: who has been in the room longest, by their `juke:here:` since, then the lower key. Each receiver begins the work at that moment, or, coming after it, where it has got to |
| `val:<seq>:<name>=<json>` | A value of the world's own that this member holds (see "A world's own values", below): their count, the name, and the value as JSON; `null` is none held. Said twice, 90 ms apart, when it changes (one a second of a name at most, the latest), and once to each newcomer alone by each of the 64 members who changed theirs most recently. A receiver takes only a count higher than that member's last for the name, sixteen names from a member, a few at once and then one a second each |

## A world's own values

A world's page may hold a few values of its own and say them to its room, for things everyone there should see
alike that nobody needs to keep: which hall a group stands in, a place on a board, whose turn it is. Each is named
`<world>:<word>` (a-z, 0-9 and -, 32 characters at most; `juke:` and `room:` are the kit's own) and is JSON of 4096
UTF-8 bytes at most. A member holds the latest of each name and nothing more: a new value takes the last one's place,
and nothing is queued. Values go only over the room's own connections (`val:`, above): never to a relay, and kept by
nobody, so what a member held goes with them, and a receiver lets each of theirs go when they leave or drop.

The channel neither orders nor tries again, so each value carries a count, higher than any its sender said before
under any name, and a receiver takes only one higher than the last it took from that member for the name. A value is
said twice. A newcomer is told each name by the 64 members who changed theirs most recently, as each knows from what it
has heard, so a newcomer to a big room receives a name from about that many members, not from everyone; a receiver
holds the 64 most recent of a name and lets the one longest unchanged go. In a room that shows only named people, a
member's values are kept until their pass checks out (the latest of each), as everything else of them is.

The reference kit: `presence.say(name, value)` and `presence.heard(name, fn)`, and `kit.say` and `kit.heard` in its
worlds' page. Pass `{ roomOnly: true }` as the third argument to `say` to forget a value when
leaving. The default is to announce held values again on joining the next room. This changes local retention only.
Everyone in the current room can still receive the value. No new wire field is required.

## Words

A line that is only emoji (eight at most) is also shown on the writer's face for a few seconds (the reference
kit: 5, `FACE_EMOJI_MS`), its first emoji, where a world draws faces that can show one (the kit's Docent). Nothing
more is sent for it: it is read from the line every reader already has.

A member may write a few words to the room: `say:`, eight hex digits that
tell this line from their others, a colon, and the words.

```text
say:0a1b2c3d:Hello, room: how are you?
```

- **It goes where a pose goes, and nowhere else.** Straight from one browser
  to each of the others, on the connection the room already has. No relay
  sees it, nothing signs it, and nobody keeps it: a reader holds the lines in
  memory while they are in the room and forgets them on leaving. Someone who
  joins later is not shown what was written before.
- **Who wrote it is whoever holds the connection it arrived on.** A line
  carries no name. A reader shows the member's name as the room already
  knows it: `Guest` and four digits, or the name off a pass that checked
  out. Nothing in a line can make it look like someone else's.
- **The channel doesn't try again,** so a line is sent three times, 180
  milliseconds apart, and a reader takes the first: one with an id it has
  already had from that member is dropped. A reader remembers the last 32
  ids from each member.
- **It is words and nothing else.** A reader makes it one line, drops
  control characters and the invisible ones that reorder or hide text (the
  joiner inside an emoji stays), and cuts it to 240 characters, whatever was
  sent. It is shown as text: never as markup, never as a link that opens
  itself, never fetched from.
- **An address in it can be pressed, and is a door someone else chose.** An
  https address in a line is shown whole, as written, never a title in its
  place (the stop or bracket after it is the sentence's). Pressing it takes
  the visitor through their own Airlock with `ask=1`
  ([NSWP-02](02-doors.md), "Doors straight through"): the whole card, whatever
  "Ask at each door" says, so they see where it really leads, and whether it
  is a world at all, before going. Nothing is fetched for a link until then.
- **Nobody floods a room.** A reader takes no more than five lines from one
  member in ten seconds and drops the rest unseen. An honest client holds
  itself to the same and tells its own visitor to wait.
- **Seeing it is the reader's to turn off.** With chat off, nothing anyone
  writes is shown to them, they write nothing, and nobody is told. It is a
  preference that goes with them from world to world
  ([NSWP-11](11-the-visitors-console.md): `chat`).
- **Blocking someone ends it too:** the connection to them is closed, so
  nothing they write arrives.

The reference client makes a soft sound when a line arrives, heard from
where its writer stands: quieter and duller the further off they are, and to
the side they are on. It is never silent, since the line is there to read
however far away they are. It draws the line over the head of whoever wrote
it for a few seconds (four, and a little more for each character, to twelve at most),
and lists the lines in a panel: at the side of a flat screen, and on a panel
of the visitor's own in a headset, where the keyboard that comes up has a
Speak key wherever speech can be turned into words.

What this is not: notes on Nostr. Nothing here is published, signed by the
visitor's own key, or readable by anyone outside the room. A post is another
thing, with a window of its own ([NSWP-10](10-identity.md), "Posting from a
world").

## What a client owes the people in a room

- **Say before joining** that joining shows the visitor's IP address to the
  others.
- **Show when someone is recording.** The reference client puts a light over
  them, marks them in its list of people, and says so once.
- **Say when you record.** An honest client sends `rec:1` whenever it records
  other people. Nothing can make a dishonest one.
- **Personal space.** The reference client fades a figure out between 0.9 m
  and 0.45 m from the visitor's head, and moves a newcomer who appears within
  1 m to 1.4 m away. A person in a headset is never moved against their will.
- **Nobody outruns a run.** However a visitor moves (keys, a mouse, a
  finger on a phone, a headset's sticks or its steps), they cover ground no
  faster than someone running. The reference kit walks at 2.4 m a second and
  runs at 1.75 times that, 4.2 m a second, and nothing is faster:
  - On a flat screen a press on the floor is a walk to that spot, a few
    metres off at most, on a phone as at a desk. It is never a jump, whether
    or not the visitor has asked for less motion.
  - In a headset the casual way to move is a step that lands at once, since
    a slide there turns stomachs. It is paid for after it is taken: the next
    step may not land until a runner would have covered the same ground. A
    reader shows when a press would do nothing.
  This is each visitor's own page keeping to a pace, for the sake of the
  others. A room is a mesh with nobody in charge, so nothing stops someone
  who changes their own page: it is what an honest client does, like saying
  when it records.
- **Names.** A guest is shown as `Guest` and the first four hex digits of
  their session key. Only a member whose pass has checked out is shown by a
  name of their own, and their key is one action away
  ([NSWP-10](10-identity.md)).

## A world's own rules

A world's own site may say a few things about its rooms
([NSWP-10](10-identity.md), "A world's own lists"). Each visitor's own
copy of the kit keeps them, for the others in the room; a room is a mesh
with nobody in charge, so this is what an honest client does.

- **People its owner keeps out.** Where the world keeps lists and its
  owner's block list names someone, a member whose pass names that key is
  let go the moment the pass checks out: their connection is closed with a
  `bye`, and they are not answered again in that visit. To them, everyone
  has left. Nobody is told, and the list is never added to the visitor's
  own blocks, kept, or carried on.
- **Only named people** (`named_only` in the world's manifest). A member is
  shown and heard only once their pass has checked out: until then nothing
  of them is passed on, not that they are there, nor how they look, where
  they stand or what they say, and the lines their sound comes on are held.
  A member who shows no pass within 7 seconds of their channel opening is
  let go as above, and so is one whose pass runs out. A visitor who is a
  guest there is told, when they press Join, that they must sign in first,
  and is not joined.
- **No guest accounts** (`"guests": false` in the world's manifest). A
  member whose pass is a guest account's (`nswp:guest`) is let go as above
  as soon as it checks out. A visitor who is a guest there is told, when
  they press Join, to secure their account first, and is not joined.
- **Only invited people,** where the world is by invitation. As for only
  named people, and a member's pass must also name someone on the owner's
  allow list, or a keeper; anyone else is let go. When the list changes,
  anyone no longer on it is let go at once. A visitor not invited is told
  so at Join, and is not joined.
- **Only signed-in people talk** (`talk` in a Home's layout,
  [NSWP-07](07-homes.md), "A Home people visit"). Everybody comes in, and a
  guest, with no pass or with a guest account's, is seen moving as anyone
  is. Their voice, music and screen stay silent and dark, and what they write
  isn't shown; nor are the world's own values they say (above), which may be
  a drawing or words. Until a pass has checked out a member counts as a
  guest: what they wrote in the 5 seconds before is shown once it does, and
  the latest of each value; their voice is heard from then on. A guest is
  told at Join, "Guests can visit and look here, but not talk.", and their
  own kit turns on no microphone and sends no words. It holds for everyone
  in the room the moment a kit reads that it was turned on or off; a kit
  reads it again when it reads the block list, and where it can't, the last
  word stands. What a guest holds and plays with is not talk: that is the
  world's `guest_items`.
- **Refused after the connection opens, not before.** A pass travels on the
  channel, which opens before it can be read. So someone kept out does
  connect for a moment, and learns the addresses connections are made
  between, before they are let go. A room that refused them before
  connecting would need a pass shown inside the handshake, which tells
  whoever is listening on the room's topic who is there; that is not done.
  A room whose very finding is kept from outsiders comes with a group key,
  and is not built.

Someone kept out whose own kit honours the list is told so at Join and is
not joined at all.

## Proposed, not built

- **Room events** that describe a room, and passes that name one room
  rather than a whole site: the spec's §9.1 and §9.2.
- **Who may enter** (invites, lists, follows, tickets), **hosted rooms** for
  more than a handful of people, moving between worlds together, and
  moderation: §9.3 to §9.10.
- **Sound in recordings,** which deserves more than a light.

There is no schema or vector file for these messages yet: the tests in
`room.test.ts` cover the handshake and the pose packet, and `chat.test.ts`
what a written line may be. Background and
reasoning: [`spec.md`](../spec.md) §9.
