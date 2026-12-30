# NSWP-10: Who someone is

**Status:** Passes, names and pictures in rooms, the proven mark, profile cards, signing in at a world in the signer's window, a pass from the signer and posting from a world are implemented, with signing in from inside a world and being signed in everywhere for a client that names no signer; hosted rooms that check passes, and taking a pass back early are proposed · **Kinds:** 27300 (pass) · **Schema:** [`pass`](../schemas/pass.schema.json) · **Vectors:** [`passes`](../vectors/passes.json) · **Code:** [`pass.ts`](../packages/core/src/pass.ts), SDK [`room.ts`](../packages/sdk/src/room.ts)

A world is someone else's website. It must never hold a visitor's key, and it
doesn't need to: what it needs is to know, when the visitor wants it known,
which identity is standing in the room. This document says how that is proved
without the key ever leaving the visitor's own client.

## Four rules everything else follows from

1. **A world never gets a key that matters.** No world asks for one, and no
   client gives one. A world that asks a visitor to sign in is doing
   something this protocol has no use for ([NSWP-09](09-what-a-world-owes.md)).
   What a world may do is open a window at the visitor's own sign-in
   address, or offer the way to their own client: either asks, and the
   world doesn't ("Signing from a world" and "Signing in from inside a
   world", below).
2. **Going by name is the visitor's choice, made in their own client and
   kept by it.** A client may take signing in as that choice for every world,
   if it says so plainly where they sign in and lets them go as a guest
   whenever they like ("Signed in everywhere", below). It never happens for
   a site that hasn't proved it is who it says, or hasn't adopted the
   protocol.
3. **A guest is a full visitor.** Nothing here is needed to walk around, to
   join a room, or to be seen.
4. **A name is shown only when it is proved.** Nobody is called anything on
   their own say-so.

## The pass

At the Airlock, the visitor's client makes a fresh **session key** for this
one trip and signs a pass with the visitor's identity key:

```json
{
  "kind": 27300,
  "created_at": 1794430800,
  "tags": [
    ["nswp:session", "<session public key>"],
    ["nswp:origin", "https://museum.example"],
    ["expiration", "1794445200"],
    ["name", "Alice"]
  ],
  "content": ""
}
```

It says: "at this site, until this time, the session key speaks for me."

| Tag | What it is |
|---|---|
| `nswp:session` | The session public key, 64 hex characters. Never the identity key itself |
| `nswp:origin` | The origin of the world the visitor is going to |
| `expiration` | When the pass stops. 4 hours after `created_at` by default, 12 at most |
| `name` | Optional. What the visitor chose to be called: one line, at most 48 characters. A client that knows their Nostr profile uses the name in it |
| `picture` | Optional. Where their picture is: an `https` address, at most 300 characters. The one in their Nostr profile ("Pictures", below) |
| `banner` | Optional. Where their banner is, by the rules of `picture`: the one in their Nostr profile (kind 0, `banner`). A reader shows it on the figure's chest ("Pictures", below) |
| `about` | Optional. A few words they wrote about themselves: one line of plain text, at most 280 characters. The start of the `about` in their Nostr profile ("Who someone is", below) |
| `nswp:guest` | Optional, `"1"`. The identity is a guest account its sign-in address made, not yet secured ("A guest", below) |

The client hands the world two things in the arrival context
([NSWP-03](03-arrival.md)): `pass`, the signed event, and `sessionKey`, the
secret half of the session key. The world uses the session key for everything
the visitor does in a room there. Anyone who checks the pass knows which
identity is behind it.

Kind 27300 is experimental and in the ephemeral range on purpose: a relay
that is handed one isn't expected to keep it. The reference client never
sends one to a relay at all.

## Checking a pass

A pass is believed only when all of this holds. The vectors cover each line.

- It is a validly signed event of kind 27300.
- It has exactly one `nswp:session`, one `nswp:origin` and one `expiration`.
- `nswp:origin` is the reader's own origin. A pass made for another site is
  worth nothing here.
- `nswp:session` is the key the member is actually using, and is not the key
  that signed the pass.
- `expiration` is in the future, and at most 12 hours after `created_at`.
- `created_at` is not more than 120 seconds ahead of the reader's clock.

In a room, "the key the member is actually using" is the key their handshake
is signed with ([NSWP-06](06-rooms.md)). Every message that sets up the
connection is signed by it or encrypted to it, so a member can only show a
pass for a session key they hold. Copying someone else's pass gets them
nowhere: it names a key they can't speak with.

A pass that fails is ignored, and its owner stays a guest. It is not an error
to show to anyone.

**A pass is the visitor's own only while their signer says so.** A pass
checks itself, but anyone can make a key and a pass with it. So a world
takes a visitor's own pass, the one it keeps for the tab, as who they are (in
its room, its menu, and what it credits to them) only while a signer the
world has is unlocked for it and holds the pass's own key: a signer it names,
or one a client's own page holds itself. With no signer, the visitor is a
guest. Until they sign in there, everyone sees a guest, and the room joins
with a throwaway session key, as for any guest.

## A device's own key

A headset signed in from a phone needn't hold the account's own key. The phone
gives the headset a **device key** of its own, and signs a **device grant**:
"until this time, this device key may make passes for me, at this site or
family". The headset's signer then makes passes with the device key, and the
account's key stays on the phone. A world that is tricked into a yes in a
headset gets at most what the device key can do.

```json
{
  "kind": 27305,
  "created_at": 1794430800,
  "tags": [
    ["nswp:device", "<device public key>"],
    ["nswp:origin", "https://museum.example"],
    ["expiration", "1797022800"],
    ["nswp:label", "Meta Quest Browser"]
  ],
  "content": ""
}
```

| Tag | What it is |
|---|---|
| `nswp:device` | The device's public key, 64 hex characters. Never the identity key |
| `nswp:origin` | The site the device may make passes for, as its origin, or a family as `https://*.domain` (the domain and every site under it) |
| `expiration` | When it stops: 30 days after `created_at` at most |
| `nswp:label` | Optional. What the device is called, as the phone showed it: one line, at most 64 characters |

Signed by the identity key on the phone. Kind 27305 is experimental and in the
ephemeral range, as the pass is: it travels with the pass and isn't kept by a
relay.

**Where it travels:** beside the pass it stands behind. In the arrival context
it is `device` ([NSWP-03](03-arrival.md)). In a room it is the text
`device:<the grant, as JSON>`, said with `id:` ("In a room", below). A pass
made by a device key, with no grant beside it, is the device key's own pass:
a stranger's.

### Checking a pass made by a device key

A pass that comes with a device grant is believed only when everything in
"Checking a pass" holds (with the pass signed by the device key), and also:

- the grant is a validly signed event of kind 27305, with exactly one
  `nswp:device`, one `nswp:origin` and one `expiration`;
- `nswp:device` is the key that signed the pass, and is not the key that
  signed the grant;
- `nswp:origin` is the reader's own origin, or a family the reader's origin
  is in;
- `expiration` is in the future, and at most 30 days after the grant's
  `created_at`, which is not more than 120 seconds ahead of the reader's
  clock;
- the identity's list of devices signed out (below) doesn't name the device
  with a time after the grant's `created_at`.

Then the pass is the **identity's** (the key that signed the grant), and the
reader may show that it was made by a device. It holds until its own
`expiration` or the grant's, whichever comes first: a pass never outlives its
grant. The pass's session key must not
be the identity key either. A pass that fails is ignored, as always: its owner
stays a guest. The vectors cover each line (`vectors/passes.json`).

### Signing a device out

The phone signs a device out by publishing the identity's **list of devices
signed out**: a replaceable event of kind 37312, `d` = `nswp-devices-out`,
signed by the identity key.

```json
{
  "kind": 37312,
  "created_at": 1794500000,
  "tags": [
    ["d", "nswp-devices-out"],
    ["nswp:device", "<device public key>", "1794500000"]
  ],
  "content": ""
}
```

Each `nswp:device` tag names a device key and a time. A grant for that device
made before that time is refused. A device signed out and paired again later
has a newer grant, which holds. A reader reads only the identity's own list,
passes over an entry that isn't a key and a time, reads at most 200 devices,
and takes the later time where a device is named twice. It names public device
keys only.

A world reads the list from the identity's relays when someone arrives by a
device pass, at most once a day for each identity, and keeps it meanwhile. Only
a read some relay answered counts for the day: one that reached no relay is
tried again after an hour. The grant's own expiry is the backstop meanwhile.

### What a device key can and can't do

| | |
|---|---|
| Passes, and so being themselves in a room and in a world | **Yes** |
| A world's saves, the Bag, scores, achievements and public notes | **No**: they stay with the identity key, on the phone |
| Private messages, the wallet, Files | **No**: they belong to the identity key |

A signer that holds only a device key refuses anything that needs the identity
key, and says so in words a visitor can act on: **"Do this from your phone."**
(its refusal's `words`, under "Signing from a world"). A world that reads the
list of devices signed out and finds the device there, from after its grant was
made, stops believing that pass: in a room that shows only named people the
visitor is let go, and anywhere else they are a guest, and that pass isn't
read again this visit.

### A reader that doesn't know device keys

A world on a kit from before device keys reads a pass made by a device key, and
ignores the grant beside it. It sees **the device key's own pass: a stranger**,
by the device's name and look. Two things follow:

- **In a world by invitation, or one whose rooms show only named people,** a
  visitor arriving by a device pass is refused there, as anyone not on its
  list is: their invitation is for the identity, and the world sees the
  device. They are let in once that world's kit knows device keys, or by
  signing in there from the phone.
- **In an open world**, they are a guest-like stranger: shown, heard and able
  to do what any visitor may, but not as themselves.

So a client offering device keys says plainly, the first time, that some
worlds will see the headset as someone new.

## Names

- A name comes from a pass and from nowhere else. A reader tidies it before
  showing it: control characters and the invisible ones that hide or reorder
  text become spaces, runs of spaces become one, and it is cut at 48
  characters. A pass with no name, or none left after tidying, is shown by the
  short form of its key.
- A guest is shown as `Guest` and the first four hex digits of their session
  key. A guest can't choose that text, so nothing a guest types can pass for a
  name.
- **A name is not unique, and neither is a mark.** Anyone can call themselves
  Alice, and anyone can make a key whose mark matches someone else's: a mark
  is fifteen bits ([NSWP-05](05-looks.md)). What proves is the pass. What
  identifies is the key. So a reader that shows a name makes the key behind it
  one action away, in full.

## Pictures

Nostr is where people already have a name and a face. A visitor who goes by
name brings both.

- **A picture comes from a pass and from nowhere else.** The visitor's own
  client reads it from their Nostr profile (kind 0, `picture`, and `banner`
  for the banner, under the same rules) and puts its address on the pass. Their identity key signs the pass, so the picture is
  theirs: nobody is given a face on someone else's say-so. A guest has none.
- **Only an `https` address is a picture.** Anything else is ignored, and
  the pass still stands. A world never asks a relay about its visitors to
  find one: it would be a way to follow them, and the pass already says.
- **A reader shows it with the name,** as a small round badge over it. It is
  also a button: choosing the picture chooses the person, as choosing them
  from a list does, and puts what can be done about them (their key, muting,
  blocking) in front of the visitor.
- **What is fetched is not trusted.** Nothing of the visitor's is sent with
  the request, there is a limit on its size, and it is only ever drawn,
  redrawn small. A picture that can't be read by a page (the place that
  holds it doesn't allow it) is simply not shown.
- **Showing pictures costs the viewer something, and is theirs to turn
  off.** A picture is fetched from wherever its owner keeps it, so that
  place learns the address of everyone who is shown it. Someone can put
  their picture on a server of their own for exactly that. It is the same
  as reading Nostr in any client, and a visitor who would rather not has one
  switch, which goes with them from world to world (`pictures`,
  [NSWP-11](11-the-visitors-console.md), "Settings that travel"). Off,
  nothing is fetched.
- **A picture proves nothing.** Like a name, anyone can use any picture.
  What proves is the pass, and what identifies is the key.

## Who someone is

Choosing a person (from the list of people, or by the picture over their
head) shows a card about them: their picture, their name, how they are known
here, the short form of their key with the whole of it one press away, and
what they wrote about themselves.

- **Everything on it comes off their pass.** A world never asks a relay
  about a visitor to fill a card in: that would be a way to follow them. So
  a card says what the person's own client chose to bring, and nothing else.
  A guest's card has a name the room made up, and says that nobody has
  vouched for who they are.
- **`about` is their own words, and is shown as theirs.** Their key signed
  it, so nobody put it there for them; and that is all the signature says.
  Anyone can write anything about themselves, a title or an office
  included. A reader sets it apart as a quotation, never as a fact about
  them, and never beside anything that reads as the world's or the client's
  own word.
- **It is plain text.** A reader makes it one line, drops what reorders or
  hides text, and cuts it to 280 characters, whatever was signed. Nothing in
  it is a link that opens, a picture that loads, or an address that is
  fetched.
- **The key is what tells two people apart.** A name is not unique and a
  picture can be copied. The card shows the short form of the key, and
  gives the whole of it to copy.
- **What can be done about them is beside it:** muting their voice or their
  music, blocking them. Those are the viewer's alone, and nobody is told.

Not on a pass, and so not on a card: a web address, a NIP-05 name, who they
follow. A NIP-05 name on a pass would be the holder's own claim and nothing
more, since the pass is theirs; checking one means asking the domain it
names, which tells that domain who is looking.

## The mark

A member with a valid pass is drawn with the mark of **their identity key**,
whatever seed their look carries. It is the same mark in every world, and
they can't choose another.

A look whose seed is a public key (64 hex characters) is a claim to that key.
From a member without a pass for it, a reader doesn't honour the claim: it
draws the mark their session key generates instead. So nobody wears a key's
mark without proving the key.

A reader shows a proven mark differently from an unproven one. The reference
client puts a ring round it.

## In a room

The pass travels between members directly, never through a relay, as one more
text message on the channel they already share ([NSWP-06](06-rooms.md)):

| Text | Meaning |
|---|---|
| `id:<the pass, as JSON>` | "This is who I am." At most 4,000 characters. Said when the channel opens and three more times, 1.5 seconds apart, like a look |
| `device:<the device grant, as JSON>` | The grant behind a pass made by a device key ("A device's own key"). At most 2,000 characters. Said just before each `id:` that needs it. A reader believes it only with that pass |

A member who never says it is a guest. A member whose pass checks out is shown
by name from then on, for as long as the pass lasts. When it expires they are
a guest again.

## What it gives away

A client says this in plain words before a visitor first goes by name.

- **The world learns the key.** Its page is handed the pass, so whoever runs
  the site can know that this identity came, and when.
- **So does everyone in a room the visitor joins,** together with the
  visitor's IP address, because members connect to each other directly.
- **It can't be taken back.** A pass is signed. Anyone who was shown one can
  keep it as proof that this identity went to this site in those hours. It
  doesn't say which room.
- **The world can act as the visitor, there, until the pass ends.** It holds
  the session key. That is what a pass is for, and why it is good at one
  origin for a few hours and nowhere else.

## What a client does at the Airlock

A client that names no signer may offer, on each trip to a world that has
adopted the protocol:

| Choice | What goes with the visitor |
|---|---|
| By name | A pass and its session key, and their look |
| As a guest, wearing their look | Their look ([NSWP-05](05-looks.md)) |
| Plain | Nothing |

The reference client names a signer, and offers the last two: a guest's
look, or plain. It never offers "by name". It says at the door that to be
known by name a visitor signs in at the world ("A pass from the signer",
below). The rest of this section is for a client that offers all three.

**A pass in the arrival is believed only with a signer.** A world takes a
visitor's pass as who they are only while a signer the world has (one it
names, or one a client's own page holds) is unlocked for it and holds the
pass's own key ("Checking a pass", above). A pass a client hands by name in
the arrival, from a client with no signer of its own, is therefore not
believed by a world on its own: its visitor is a guest in that world's room
and menu until a signer the world has says who they are. A client that wants
its visitors known by name in a world names a signer, as the reference client
does.

- **"By name" is offered only to someone already signed in.** The Airlock
  never asks anyone to sign in: a sign-in prompt in the middle of a crossing
  is exactly what a fake Airlock would show. If the session can't sign just
  then, the visitor is told, and chooses again; they are never sent on as
  something they didn't pick. A visitor who wants to sign in goes to the
  client's sign-in page, which is a page of its own and says so.
- **Only for a verified world.** A pass names the visitor's key for good, so
  it goes only to a site that has proved it is the one its announcement says.
- **The choice is the visitor's and it stands.** A client may send someone
  signed in by name until they say otherwise ("Signed in everywhere",
  below). Someone who isn't signed in is never sent by name.
- **A new session key every trip.** Two passes can't be linked by their
  session keys, only by the identity that signed them.

## A guest

A visitor nobody is signed in as can be given a **guest account** by their
sign-in address: a key it made for them and keeps, not yet secured with a
login or a passkey. It is the same key in every world of the family that asked
for it (`want` with `family` and `guest`, under "Signing from a world"), so a
guest is the same guest wherever they go there, and their pass says so:
`["nswp:guest", "1"]`.

- **Checked like any pass,** and proven by it: a guest is drawn with their own
  key's mark and look, can be blocked by key, and keeps their bag, in every
  world. Their pass names nobody, so a client names them as it names a guest,
  "Guest" and four digits, from that key.
- **A guest may do less.** Their sign-in address signs notes, reactions and
  their bag for them; following, messages, paying and anything private say
  "Secure this account first". Securing keeps the same key, so nothing a guest
  did is lost.
- **A world knows a guest only by the pass.** It can treat guests differently:
  refuse them, or not let them use items ([NSWP-01](01-worlds.md),
  [NSWP-17](17-items.md)).
- **Said plainly to the visitor:** every world they reach knows it is the same
  guest, and the account lives in that browser only.
- **A guest can sign in to an account of their own.** Where the sign-in
  address's page can be shown, its sign-in is offered as to anyone. In a
  headset, where it can't, both of its paths are offered from the visitor's
  phone: "Sign in with your phone", where their own account takes the guest's
  place, and "Keep this guest as your account", where the guest becomes an
  account with the same key (the kit: `signer.signInFromPhone()`,
  `signer.createFromPhone()`). A browser that shows windows in a headset
  (BitBrowser) is a desk for signing in: the sign-in address's own window is
  offered there, over the world, and its phone page is not.

## Signed in everywhere

A client that names no signer may have a visitor sign in once, in that
client, and be signed in wherever they go. No world has a sign-in of its
own, so there is nothing to sign in to one by one: the client hands each
world a pass as they arrive ("The pass", above), and the next world another.

A client that does this:

- **Says so where they sign in,** with what it gives away: each world they
  visit that has proved who it is learns their public key, and so do the
  people in any room they join there.
- **Gives the way out beside it.** One switch, in the visitor's own client,
  to go to worlds as a guest while staying signed in. And the choice at the
  Airlock for any one trip.
- **Still never sends a pass to a site that hasn't proved it is who it
  says,** or that hasn't adopted the protocol. Signed in everywhere means
  everywhere that can be trusted with a name.
- **Still makes a new session key for every trip.**
- **Never takes it from a link.** Nothing a world or a link says makes
  someone signed in, or by name.

Where the client names a signer, a pass it hands over counts in a world only
once the visitor has signed in there ("One sign-in", below), and such a
client need hand over none: the signer makes it ("A pass from the signer").
The reference client names one and hands over none, so this section
describes a client that doesn't name one.

The reference client did this until 0.30.1, and doesn't now. Someone signed
in to it signs in at each world, once, in their sign-in address's window.
The tick on its sign-in page, "Go by my name in my own room", is for the
client's own room and for no world.

## Signing in from inside a world

A visitor shouldn't have to go home to sign in. And no world may show a
sign-in. Both hold, because what a world offers is not a sign-in: it is the
way to the visitor's own client, and back. This is the way for a client
that names no signer. Where one is named, a visitor signs in without
leaving the world ("Signing from a world" and "One sign-in", below).

1. **The world has a control that says who the visitor is here,** from what
   it was told on arrival and nothing else: "You are a guest here. Sign in",
   or "Here as Alice. Switch profile, or go as a guest". The reference kit
   puts it in the console, under "You", wherever the visitor's client named
   no signer, and a world may draw it anywhere in an interface of its own
   ([NSWP-11](11-the-visitors-console.md), "Drawing it yourself"). It says
   where pressing it leads: the host of the visitor's own client.
2. **Pressing it leaves the world.** The world sends the visitor to their
   Airlock ([NSWP-02](02-doors.md), "Which Airlock") with a door back to
   itself and `who=1`. The door is the world's own: the announcement its
   manifest lists for its address, and the address. The visitor's state goes
   on the link as it does through any door (`xr=1`, `joined=1`, `form`,
   `set` and the rest), so they come back as they left.
3. **Their client asks them, in its own way, in its own place.** To sign in,
   to make a profile, to switch to another, or to go back as a guest. The
   world sees none of it. That place may be somewhere to stand, reached by
   the crossing's room like any other ([NSWP-02](02-doors.md), "The
   chamber"), so that the visitor is never dropped from a world onto a page.
   What they type is still typed into the client's own page, under its own
   address.
4. **Their client takes them back through the door,** checked as any door is
   checked. If they chose to go by name and the site has proved it is who it
   says, they arrive with a pass. The world reads it as it reads any arrival.

What keeps this from being the thing rule 1 forbids:

- **A world never draws the sign-in, and never takes a credential.** Not in
  a frame, not in a panel, not "to save a step". The control only leaves.
- **`who=1` is a request, and a link is something anyone can write.** A
  client treats it as "show this visitor their choices". It never signs
  anyone in, never chooses "by name" for them, and never skips the check of
  the door. A visitor goes by name only by pressing the thing that says so,
  on their client's own page, after being told what it gives away.
- **A client never takes the way back from its sign-in page's own address.**
  It keeps the door itself, for that tab, and the way back leads to its
  Airlock and nowhere else.
- **The client's sign-in page says whose it is.** The one real protection a
  visitor has against a world that sends them to a page that only looks like
  their client's is the address of that page, and a sign-in that is bound to
  it (a passkey, a password manager). A client says so on the page, and a
  visitor who is asked for a password anywhere else leaves.
- **A world with no client to go back to offers nothing.** A visitor who
  opened it by itself, with no Airlock named in its manifest, has nobody to
  ask.

A client with no sign-in of its own ignores `who=1` and takes the visitor
back through the door.

In the reference client, the Airlock sends a `who=1` door to its sign-in
page, which is drawn as a place: the client's own ground and sky, the
crossing's room opening as the visitor arrives and closing as they leave,
and the page on a panel in front of them. In a headset the panel is seen on
the headset's flat screen: an immersive session can't show a page, and no
client can change that. Nothing is typed on that page. It has a button that
opens a window at BitLogin's own address, and the visitor signs in there.
The page offers "Back to *the world*", and never "by name": the reference
client sends no pass, and to be known by name a visitor signs in at the
world ("A pass from the signer", below). The Airlock then goes straight
through to a place the visitor knows, or shows its whole screen if anything
about the door needs to be seen. A world built with the reference kit
doesn't send the reference client's visitors this way: where a signer is
named, the control is not shown ("One sign-in", below).

## Signing from a world

A pass lets a world know its visitor by name. It doesn't let them sign
anything as themselves: a Nostr note is theirs only if their own key signed
it, and a world is never given that key. So a world asks.

**The signer.** A client that offers signing has two pages: a signer and a
sign-in window. A world embeds the signer as a hidden frame. It has no
interface. The world can't read it or script it, and nothing is ever typed
into it.

**Where it is, is the client's to say.** A client names it in the arrival
(`signer`, [NSWP-03](03-arrival.md)): an `https` address, with the signer at
`signer/` and the window at `connect/` under it. A client that names none
keeps them beside its Airlock: for an Airlock at
`https://client.example/go/`, at `/signer/` and `/connect/`.

**A world believes that only from a client it names.** An arrival is part of
an address, which anyone can write. A world takes an arrival's `signer`, or
the signer beside its Airlock, only when it is on a site the world names
itself: its own signer's, its own default Airlock's, or a client it names (in
the reference SDK, `configure({ trustedClients })`). Any other is dropped, and
the world offers its own signer, or none ([NSWP-03](03-arrival.md), "What a
page believes of an arrival"). The window a world opens as its sign-in is
always one it named.

So the signer need not be the client's own. One place that does nothing but
sign in is a smaller thing to trust than a whole client, and one address is
one sign-in for every client and site that uses it. The reference client
names BitLogin's own site, `https://bitlogin.network/`.

**Someone no client brought has no client to say.** They opened the
world's address themselves: from a bookmark, a link a friend sent, a phone's
home screen. A world may name the signer it offers them, as it names an
Airlock for them ([NSWP-02](02-doors.md), "Which Airlock"). Then signing in
is the same thing in that world however a visitor came, which is what a
visitor expects and what the reference worlds do: they offer BitLogin's.
A world that names none has no sign-in for such a visitor but the way to a
client ("Signing in from inside a world"). A visitor a client brought is
never given the world's choice in place of their client's: a client that
names no signer has said how its visitors sign in, and that stands.

An arrival is something anyone can write, so a link can name a signer of
its own making, as it can an Airlock. What that gains is little, and a
world keeps it so:

- **A world says whose window will open, before it is pressed:** "Sign in,
  at *that address*". It is the address the client named,
  never a development server's copy of it.
- **A signer the visitor never signed in at can sign nothing as them.** A
  world checks what comes back against the key the signer said it holds,
  and a stranger's signer holds a stranger's key.
- **The window is where a password could be asked for,** and its address
  bar is what the visitor reads. A world never draws one itself.

**It starts locked, in every world.** A browser walls off what a site
stores when that site is embedded in another, and a signer never uses what
it could reach anyway. Unlocking it for one world is the visitor's doing,
in the client's own window:

1. The world opens the window from a press. It is a window of its own, with
   an address bar, and the world can't read it.
2. If the visitor isn't signed in at their client, they sign in there.
3. The window says hello to every frame of the page that opened it,
   addressed to the client's own origin. Only the client's own signer can
   hear that. The signer answers with the world it is embedded in, **as the
   browser reported it**, and a throwaway key.
4. The window shows that address and what the world may do, and waits.
5. On Allow, it hands the signer a key that can only sign, sealed to the
   throwaway key, and closes.

A world posing as the signer hears nothing, so the window finds no signer
and offers no Allow. A world can open a look-alike window on an address of
its own: the address bar tells them apart, and a password manager fills a
password in only at the address it was saved for.

**The window, and a panel in its place.** A window opening gives up a
filled screen. Where a world is shown inside a client that keeps the screen
(NSWP-02, "A client that keeps the screen"), and that client can show the
sign-in address's own panel, the world asks the client for the panel at the
visitor's press and opens no window (kit 0.63.0: `signer.unlock()` does
whichever applies, and `signer.panel` says which, for the words). The
panel is the window's own page, in a frame the client draws above the
world, and the steps above are the same: it finds the signer in the world
below it, the signer says which world embeds it as the browser reported
it, and on Allow the key is handed over. Three things are different, and
a world should know them:

- **The world never frames the panel itself.** A page that frames a
  question can cover it, shrink it or slide it under a press. Only the
  client does, by name on the sign-in address's own list, and a world
  can't script the page above it.
- **A panel has no address bar,** and a filled screen shows none anyway.
  What tells the real one from a copy a world might draw is a passkey,
  which can't be given to a copy, and a password manager, which fills a
  password in only at the address it was saved for. That is the sign-in
  address's to say to its visitor, and BitLogin does.
- **It is used only where it can work:** the client's panel must be for
  this world's own signer's address, and a panel that doesn't come up is
  given up on for that page, so the next press opens the window.

**What a world says to the signer**, as messages between the two pages,
each `{ "nswp": "nswp-signer", "v": 1, "t": ..., "id": ... }`:

| From the world | The signer answers |
|---|---|
| `state` | `state`: `unlocked`, and once unlocked `pubkey`, `name`, `picture`, `about`, `until`, `remembered`, `device: true` where it holds only a device key, and `vr` where the visitor chose BitLogin inside VR ("The VR way"), `supportsFileBatch: true` where it saves many public files at one press (`file-save-batch`), and `supportsRelayPublish: true` where it sends this visitor's records to BitRelay as them (`relayPublish`). Said again, unasked, whenever it changes |
| `sign`, with `event`: `kind`, `content`, `tags` | `signed`, with the whole signed note; or `refused`. Or, where the sign-in address puts it to the person first (a note to post, for a visitor signed in with no Allow), `asking` at once, then under the same `id` `signed` or `refused` ("Asking the person", below) |
| `pass`, with `session`: a session public key | `signed`, with a room pass the signer wrote, and `device`, the grant behind it, where its own device key wrote it ("A device's own key", above); or `refused` ("A pass from the signer", below) |
| `notNow`: "Not now", pressed in the world's own menu | `putAway` with `how`: `closed`, `paying` or `none` ("Asking the person", below) |
| `lock` | `state`, locked. The visitor's own way to end it, from the world's menu |
| `save`, `find`, `open` | A save kept, found or opened for this world and no other: [NSWP-12](12-saves.md) |
| `want`, with `more`: a list of names | `state`. It approves nothing: the signer remembers it for its own window ("Asking for more", below) |
| `want`, with `family`: `"https://*.<registrable domain>"`, the world's own | `state`, with `familyTaken` true or false: whether the visitor's sign-in will be for every world under that domain, so it carries from one to the next. Asked once, before the first sign-in. A signer takes it only for a family it knows, judged by the browser's own origin; one that doesn't know the word says nothing of it, which is "not offered" |
| `want`, with `family` and `guest: true` | `state`, with `guest` true or false once unlocked: that a visitor nobody is signed in as be given the family's guest account, made and kept by the signer, and unlocked as it. One per browser per family: it asks for the one there is, never for a second. A signer that doesn't know the word makes none and says nothing of it |
| `propose`, with `event`: `kind`, `content`, `tags`, of kind 0, 5 or 10002 | `asking` at once; then, under the same `id`, `signed` with the whole signed note, or `refused` ("Asking the person", below) |
| `look`, with `look`: the parts of a look by [NSWP-05](05-looks.md)'s lists, and `model` where they wear one of their own | `asking` at once; then, under the same `id`, `signed` with the look the signer built and signed, or `refused`, with `why` where the world can be told something true: `guest`, `parts`, `model` or `slow`, and for a model given as its bytes, saved at the same press, `files` or `host` ("Asking the person", below) |
| `wallet` | `asking` at once; then, under the same `id`, `wallet` with `uri`, or `refused` ("Asking the person", below) |
| `pay`, with `invoice`: a Lightning invoice the world made | `asking` at once; then, under the same `id`, `paid`, with `preimage` where there is one, or `refused` ("Asking the person", below) |
| `file-save`, with `name`, `type`, `bytes`, and `private` (true unless said) | `asking` at once; then, under the same `id`, `file-saved` with `name`, `size`, `private`, and `url` for a public file; or `refused` ("Asking the person", below) |
| `file-save-batch`, with `title` (one plain line, 120 characters at most), `files`: each `name`, `type` and `bytes`, all public; and `post: true` where a note follows | `asking` at once; then, under the same `id`, `files-saving` with `done` and `total` after each file, and `files-saved` with `files`, each `sha256`, `url` and `size` and `already: true` where the person's files held it before, in the order asked; with `partial: true` and `reason` where only some were saved; or `refused` ("Many files at one press", below) |
| `own-put`, `own-list`, `own-get`, `own-name`, `own-remove` | This site's own folder among the visitor's files, once they allowed `own-files` ("A site's own folder", below) |
| `file-pick` | `asking` at once; then, under the same `id`, `file` with `name`, `type`, `bytes`, and `url` for a public file; or `refused` ("Asking the person", below) |
| `tip`, with `sats`, and `to` (a person's key) or nobody (this world itself) | `asking` at once; then, under the same `id`, `paid`, or `refused` ("Tips, buying, and receipts", below) |
| `buy`, with `listing`: a listing's coordinate | `asking` at once; then, under the same `id`, `bought` with `receipt`, `delivery` where something is released, and `proof` where the service signed one ("A proof's form", below); `unconfirmed`, with `order` where it is known; or `refused` ("Tips, buying, and receipts", below) |
| `have`, with `listing` | At once, and with no question put to anyone: `receipt` with the visitor's receipt and its `proof` where there is one, or `none` ("Tips, buying, and receipts", below) |
| `follow`, with `list` and `add` or `remove` | `signed`, with the visitor's new follow list; or `refused` ([NSWP-14](14-people-and-messages.md)). Or, where the sign-in address puts it to the person first, `asking` at once, then under the same `id` `signed` or `refused` ("Asking the person", below) |
| `seal`, with `to` and `text` | `sealed`, with the message as written and its two seals; or `refused` ([NSWP-14](14-people-and-messages.md)) |
| `unwrap`, with `event`: a wrapped message a relay gave it | `message`, with what was inside; or `refused` |
| `reach`, with `relays` | `signed`, with the list of where the visitor's messages reach them (kind 10050); or `refused` |
| `score`, with `world`, `board` and `score` | `signed`, with the visitor's score for that world's board; or `refused` ([NSWP-15](15-scores.md)) |
| `achieve`, with `world`, `achievement` and `title` | `signed`, with a note that the visitor holds that achievement of that world; or `refused` ([NSWP-16](16-achievements.md)) |
| `relayPublish`, with `event`: a record of the visitor's, signed for this page a moment ago, or a save of this world's ([NSWP-12](12-saves.md)) from an earlier visit | `relayPublished`: `ok: true` once BitRelay has it, where the signer says it with `room`, how full the visitor's room for worlds' records is by then: a whole number from 0 to 100 in steps of 5, rounded down, of what worlds may use, never a size or a plan; `ok: false` with `said`, BitRelay's own words, where it didn't take it, or with `why` where it wasn't sent: `full` (their storage there has no room for a record that adds to it; with `said` too where BitRelay said so), `limited` (no more goes today, until midnight UTC, or the same record was asked more than three times), `offline`, `unclaimed` or `not-ours`; or `refused`. Making room helps against `full` only. With no question put to anyone. Asked only where `state` says `supportsRelayPublish`, and only after BitRelay answered this page `auth-required:`, or for a save left over from an earlier visit. The signer sends such a save only where it opens as this world's own and nothing newer, and no deletion of it, is on the visitor's other relays (else `not-ours`, or `offline` where none of them answered), and only so many an hour: past that `said` begins `rate-limited:` and holds for older saves alone. The signer signs in there itself: a world is never given a relay sign-in for this |
| `confirmed`, with `confirm`, `yes`, `file` for a pick, and `answer` and `account` for an Allow | The visitor's press on a question the signer put as `confirm`: what the ask was for, or `refused` ("The VR way", under "Asking the person") |
| `vrOff` | `state`, without `vr` ("The VR way") |
| `walletState`, `walletReceive`, `walletClaim`, `walletSend`, `walletTake`, `filesList`, `fileOpen`, `fileSave` | The VR way's wallet and files, where `vr` names them ("The VR way") |

A world asks `state` once the frame has loaded, and again a few times: the
answer is how it knows a signer is there. A signer never sends anything to
a page whose address it doesn't know. Where the browser tells it which page
embeds it, it may say `ready` to that page, unasked. A refusal of a note or a
pass never says why, with two exceptions. `why: "slow"` says that the site
has asked for more than it gets ("Limits", below), and nothing about the
visitor. And a signer holding only a device key ("A device's own
key") says `device: true` in its `state` once unlocked, and may give a refusal
`words`, one line of at most 360 characters, saying what to do instead. A
world shows those words, or "Do this from your phone.", where it would
otherwise say that something wasn't signed.

**What it signs for a world**, by kind:

| | Kinds | When |
|---|---|---|
| Ordinary | A note (1), a reaction (7) | Once the visitor has allowed that world |
| Careful | Their profile (0), who they follow (3), a deletion (5), their relay list (10002), and anything not named here | `sign` refuses them. Who they follow is changed by `follow`, for a world they let ("Asking for more"). A profile, a deletion and a relay list can be put to the visitor themselves, each time ("Asking the person") |
| Never | Private messages and their wrappings (4, 13, 14, 15, 1059, 1060), passes and room signals (27300, 27301), proofs of identity to a relay or a server (22242, 27235), wallet and remote-signer traffic (13194, 23194, 23195, 24133), application data (30078) | `sign` refuses them, whatever anyone says. A message is sent and read by `seal` and `unwrap`, for a world they let ("Asking for more") |

- **The note is the signer's to finish.** It sets the time itself, and adds
  `["nswp:world", "<the world's origin>"]`, dropping any such tag the world
  wrote. So a note signed from a world says which world asked.
- **Limits:** 8,000 characters, 60 tags; three notes a minute and twenty
  an hour for one world: the pace of a person. A world the visitor allowed
  still can't pour notes out under their name. A pass is counted apart, so
  signing in doesn't use up a post: two a minute and ten an hour. A signer
  may say that this is why it refused, with `why: "slow"`. For a note, a
  world then says that a moment's wait is all it takes, and keeps what the
  visitor wrote. For a pass, see "A pass from the signer". A reader that
  doesn't know the word takes it as any refusal. (The kit's half: after kit
  0.173.2. BitLogin's half is on its way.)
- **How long it lasts is the signer's to say,** and it says so in `until`.
  The visitor locking it ends it at once. A signer may remember that a
  world was allowed, so the visitor isn't asked again each time its page is
  loaded: BitLogin's does, for thirty days on that device, keeping what it
  needs encrypted in storage the world can't read, and counting signatures
  across page loads. A signer that remembers nothing ends when the page
  does. It may say which, in `remembered`: false means this visit only,
  and a reader tells the visitor so, so that being asked again is no
  surprise.
- **A world checks what comes back** like anything else that arrives: a
  real signature, by the key the signer said it holds, on the note that was
  asked for, marked for this world.
- **The world sends the note to relays itself.** The signer reaches no
  network.

## Asking for more

A world is a Nostr client like any other, and a visitor may trust one with
more than a note and a reaction (owner's decision, 2026-11-20). What that
trust is given to, and how, is the visitor's:

- **Nothing more by default.** A world the visitor unlocked can have a note
  and a reaction signed, as before. Everything here is beside that.
- **A world asks, by name.** It sends `want` with `more`, a list of names
  from a short closed list. Each is one thing a person can be asked in a few
  plain words. None is "sign whatever I hand you".

  | Name | What the visitor is asked | What the world can then do |
  |---|---|---|
  | `follows` | "Change who you follow" | Follow and unfollow people for them, one at a time, with `follow` |
  | `messages` | "Send and read your private messages" | Have a message to one person written and sealed (`seal`), have one that was sent to them opened (`unwrap`), and have the list of where their messages reach them signed (`reach`) |
  | `own-files` | "Save its files in your files, in a folder of its own" | Keep private files in a folder it made, and list, open, name and bin those, with no question at each ("A site's own folder", below) |

- **The visitor is shown it in their signer's own window,** the same one
  that unlocks it, in the signer's words, for that one world. `want`
  approves nothing. A world that was unlocked for less is shown the rest
  the next time the window is opened, and can't be given it any other way.
- **The signer says what was allowed** in `state`, as `more`. A world asks
  for nothing that isn't there.
- **A signer may say what it offers** in `state`, locked or not, as
  `offers`: the names it has a question for. A world doesn't ask for a name
  that is missing, or open the window for it: it tells its visitor their
  sign-in address doesn't offer that in worlds yet. A signer that says
  nothing of `offers` is asked, as before.
- **Ask when it is needed, not on arrival.** The reference kit sends `want`
  when the visitor presses the thing that needs it, and opens the window
  from that press.
- **It lasts as long as the unlock does,** and locking ends it.
- **A world never holds what does the work.** For `messages` the signer
  writes, seals and opens each message itself. The world is handed words to
  show and sealed notes to send: never a key, and never a way to encrypt or
  decrypt anything else.
- **What is never on the list:** private keys, proofs of identity to a
  relay or a server, passes, wallet and remote-signer traffic, application
  data. Those stay refused whatever anyone says.

A signer that offers none of this says nothing of `more`, and refuses
`follow`. A world then says that following is done at the visitor's own
client.

**Ways to unlock, the most seamless first.** Already unlocked for this
world; the visitor's passkey, without leaving the world; a signer of their
own (a browser extension, a phone that approves); their password in the
client's window; and, where no window can open (a headset), the trip by the
crossing's room, which brings back a pass and not a signer, from a client
that sends one. **Built: the window.** In a headset the reference kit says
that none can open there, and to leave the headset view for a moment to
sign in. The rest are in
[`docs/plans/signing-in-worlds.md`](../docs/plans/signing-in-worlds.md).

The reference signer is BitLogin's own site. The key moves from the
window's crypto worker to the signer's without passing through either page,
and the signer remembers a world the visitor allowed (BitLogin's
`docs/sign-in-window.md`).

## Asking the person

**Status:** the kit's half is implemented (kit 0.64.0: `signer.propose`,
`signer.wallet`; 0.65.0: `signer.pay`). BitLogin's half is built and not
yet live. One thing in the kit uses it: deleting your own post (0.66.0,
"Posting from a world"). Nothing asks for a wallet, a payment or a file
yet (`signer.saveFile`, `signer.pickFile`: 0.67.0). `look` (a look
signed once) is written here and in NSWP-05; BitLogin is building its half,
and the kit doesn't send it yet.

Some things a visitor should be asked each time, in words, by their own
sign-in address, and never have done for them on a world's say: a change
to their profile, a deletion, a change to their relay list, a change to
their look, a payment, and a wallet for a world to spend with. `sign` refuses the first three and
always will. A world can put them to the visitor instead:

1. At the visitor's press, the world sends `propose` (a note of kind 0, 5
   or 10002), `look` (the parts of a look), `pay` (a Lightning invoice it
   made) or `wallet`.
2. The signer answers `asking` at once, or `refused`. It has signed
   nothing: it holds the question for the sign-in address's own page.
3. On `asking`, the world has that page shown, exactly as for signing in:
   the client's panel where there is one, the window otherwise ("The
   window, and a panel in its place"). The page shows the visitor what is
   asked, in words, and who it is asked as.
4. At their press there, the answer comes back under the same `id`:
   `signed` with the whole note, `paid`, or `wallet` with a connection;
   or `refused`.

- **`sign` and `follow` may be asked too** (2026-12-16). A sign-in address that lets a signed-in visitor's world act
  as them with no Allow (BitLogin's "signed in means signed in") may put a note to post, or a change of who they
  follow, to the person first: it answers `asking`, and the world shows its page and waits for the answer under the
  same `id`, as above. Once the person has said yes in that world, later ones are answered straight away. A world
  that takes `asking` for no answer leaves the person's post or follow undone.
- **A closed list of kinds:** 0, 5, 10002 (`PROPOSE_KINDS`). Not who they
  follow: a whole list signed for a world could unfollow everyone, so that
  stays one person at a time (`follow`). Never a never-kind, and nothing
  unnamed.
- **A world checks what comes back** as it checks anything a signer hands
  it: really signed, by the key signed in here, exactly the kind, words
  and tags it put to them, and marked with this world's address. The kit
  does.
- **One question at a time, and not for long.** The sign-in address keeps
  one, for five minutes, and a few a minute at most; a new one ends the
  one before. A world waits no longer than that.
- **A look is put by its parts, never as a note** (`look`). A world names
  the parts the visitor chose, each from [NSWP-05](05-looks.md)'s lists, and a
  model of their own by that page's rules; nothing else is read, and an
  unknown key is dropped unseen. The signer writes every tag itself (kind
  37301, `d` `default`), shows the look on its own page in words, every colour
  as its six hex digits, and signs and publishes it to the visitor's own
  relays at their press: [NSWP-05](05-looks.md), "Changing a look". Why not
  `propose` with kind 37301: a look a world could write tag by tag is a mark
  it could follow a visitor by, and `propose` takes a whole note the world
  wrote. A look carries **no site mark**, as a follow list doesn't: it goes to
  every world, and a mark would tell each one where it was last changed. A
  world checks what comes back as above, except the mark: really signed, by
  the key signed in here, kind 37301 with `d` `default`, and exactly the parts
  and model it asked for. Refused, with `why` where something true can be
  said: `guest` (a guest keeps a look on the device; there is nothing to
  publish), `parts` (a value off a list), `model` (a model that breaks a rule)
  or `slow` (asked too often). Not drawn in a headset until the VR way below
  draws it: there, the visitor changes it on their sign-in address's own page.
- **What a world may say of a payment** (`pay`, `tip`, `walletSend`). Running
  out of time is not a no: a payment may have been under way. A sign-in
  address ends a question that ran out with a plain `refused`, so one that
  comes at the end of the five minutes is read the same way as nothing
  heard. The world then says it didn't hear whether it was paid, and to look
  in the wallet before sending it again. It says that nothing went only where
  that is certain: `why: "declined"`, `why: "slow"` as the first answer
  (asked too often, so the person was never asked), a No to a question the
  world drew itself, or a question the world itself never put. A `refused` without that
  word, or with one the world doesn't know, is never certain, whenever it
  comes: also one that comes before `asking`, or where there is none, as in
  the VR way. After a yes to a question the world drew, it is read the same
  way as nothing heard. Any other plain `refused` is
  said as not finished; with `words`, the world shows the words and adds
  nothing about money. `why: "unclear"` is never read as a no: they said
  yes, and the sign-in address doesn't know how it ended, so the world says
  what it says when nothing was heard. Where the sign-in address's page is
  closed with nothing said, the same holds from that moment: the world gives
  it a few seconds to say how it ended (`why: "declined"` where nothing was
  paid), then says that it isn't known yet, still takes an answer that comes,
  and offers no new payment before it was looked up: `have` for a purchase, their wallet
  for the rest. (Kit: `payAnswer`, `tipAnswer`, `walletSendAnswer`.)
- **A question that wasn't put.** `refused` with `why: "open"` says that this
  question was never put to the person, since an earlier one of the same
  page's is still open, and `words` what to do. The earlier one goes on, and
  is answered under its own `id`, so a world ends an earlier question only
  once the sign-in address has taken up the new one (`asking`, `confirm`, or
  an answer that isn't `open`). `why: "slow"` as the first answer says the
  same for another reason: this site has asked too often.
- **To be paid, a world asks for one payment** (`pay`). It makes the
  invoice itself, with whoever it takes payments through, and the sign-in
  address shows the visitor the amount and pays at their press. The world
  learns that it was paid and nothing about their wallet: no balance, and
  never a token. `paid` may carry a `preimage`, which is the payment's
  proof: its SHA-256 is the payment hash in the invoice, and the kit says
  whether it is (`proven`; `provesPayment` in the core). A world that
  hands over something of value goes by that, or by its own word from
  whoever it made the invoice with. `paid` with no proof is the sign-in
  address's say-so. This is the way to take a payment: a world that only
  wants paying has no need of a wallet.
- **A visitor's files are theirs, and a world gets a save dialog and an
  open dialog, no more** (`file-save`, `file-pick`). Their files are kept
  by their sign-in address, on servers they chose. A world can offer one
  to be saved: the sign-in address shows where it would go (a folder made
  for that world, unless they choose another), under what name, and
  whether sealed so only they can read it (`private`, the default), and
  saves it at their press. And a world can ask to be handed one: they
  browse their own files, choose, and say yes. A world can't list
  anything, not even what it saved; can't save without a press; and reads
  a file back only by asking for it. Bytes cross as bytes, 25 MB at most.
  A name is only a name and a type only a type (`files.ts` in the core).
  `url` comes only with a public file, and the kit passes it on only if
  the hash in it is these bytes' own. A file handed to a world is a
  stranger's file as far as the world's code goes: shown, never run.
  Saving can fail for reasons that are nobody's fault (a server that
  takes only pictures refuses a sealed file): the visitor is told why on
  that page, and the world hears `refused` only if they give up.
- **Many files at one press** (`file-save-batch`, `signer.saveFiles`), for
  a signer whose `state` says `supportsFileBatch`. A world that publishes
  many public files together (the Forge's world and its door: up to ~160
  files, each its own question until 2026-12-21) asks once. The sign-in
  address shows the title, how many files, how much in all, where they
  go, and "then one post" where `post` is set; at the person's one press
  it saves every one, saying `files-saving` after each, and answers
  `files-saved` in the order asked. Only public files: one marked
  private refuses the whole batch, as does one that isn't sound; at most
  200 files and 200 MB, 25 MB each. Where only some were saved (a server
  refused, the space is full, the window was closed), it answers those
  with `partial: true` and why (`server-refused`, `payment-needed`,
  `full`, `too-big`, `no-server`, `window-closed`); the rest is a new
  batch and a new press. With `post`, after a whole batch, the next
  ordinary note the world asks to sign within ten minutes skips the
  first-time "are you sure?", once; every other rule on notes stands.
  The kit passes on each `url` only where it names that file's own
  bytes, and takes the order from the bytes, not from the answer. A
  signer that doesn't say `supportsFileBatch` (a guest, a headset's own
  key, an older one) is asked one `file-save` at a time.
- **A wallet connection is spending power.** What comes back from `wallet`
  is a Nostr Wallet Connect address: this world can spend with it, within
  what the wallet itself allows. A world asks for one only for something
  the visitor is doing just then, keeps it no longer than it must, and
  never sends it anywhere.
- **A world never draws these questions itself,** and nothing here lets a
  world sign a careful kind without the visitor reading it on their own
  sign-in address's page, except where the visitor chose otherwise on that
  page: the VR way, below.

### A site's own folder

**Status:** the kit's half is implemented (`signer.own`, `useOwnFiles`;
`packages/core/src/own-files.ts`, `packages/sdk/src/own-files.ts`), tried
with a stand-in for the signer. Until a signer offers `own-files`,
`signer.own` is null and nothing changes.

A site that saves large things often (the Forge's worlds) can't ask at each
save. The visitor allows `own-files` once, on their sign-in address's own
page, for that one address and on all their devices, until they take it
back. The site then keeps private files in folders it made: one for each
`key`, a world, with that world's versions in it. It never sees, lists or
touches a file it didn't make, can't make one public, pay a server or
choose one, and deletes nothing for good.

- **Offered and allowed** as in "Asking for more": `own-files` in `offers`
  says this signer has the calls, in `more` that the visitor allowed them.
  A kit asks for it only of a signer whose `offers` has it. A guest, and a
  headset's own key, have no such folder.
- **Never drawn by a world,** in VR neither. In a headset it is allowed on
  the phone, at the sign-in, or in a window the browser shows over the
  world.
- **A yes may come late.** It is written beside the sign-in, or given on
  another device, and `state` says it once the signer has read it. A site
  that has just asked asks for `state` again for about a minute before it
  takes the answer to be no. The kit does that by itself.
- **A no is said.** The visitor's own no to the question (`want` with
  `own-files`), pressed on the question's page, is `refused` with that `id`
  and `why: "declined"`. A window that is gone with no such word is nobody's
  no: the site says that nobody answered, and may ask at the next press. The
  signer keeps the question for up to five minutes and shows the same one
  again, under its first `id`, so a site takes the answer for any `want` of
  its own that hasn't been answered. `refused` without `declined` says that
  the question is over, and nothing of the visitor.

| From the site | The signer answers |
|---|---|
| `own-put`, with `key`, `name`, `bytes`, `type`; and `open`, `checkpoint`, `uses`, `base` where they apply | `own-saving` with `step` (`sending`, `checking`, `listing`) at once, at each step and again while one lasts; then `own-saved` with `file`, `sha256`, `size`, `at`, `listed`, `servers`, and `room`, `today` and `already: true` where they apply |
| `own-list` | `own-worlds` with `worlds`: each `key`, `name`, `versions`, `size`, `at` |
| `own-list`, with `key` | `own-versions` with `key`, `name` and `versions`: each `file`, `sha256`, `size`, `at`, `listed`, and `checkpoint`, `uses`, `base`, `sealed` where they apply; and `newest`, the id of the newest one |
| `own-get`, with `file` | `file` with `name`, `type`, `bytes` |
| `own-name`, with `file` and `name` | `own-done`: a checkpoint of that name; with an empty one, an ordinary version again |
| `own-remove`, with `file` | `own-done`: it is off the list and in the visitor's bin. Its bytes stay for as long as another version needs them |

- **What the fields are.** `file` is an id, 1 to 80 of `A-Z a-z 0-9 _ -`;
  `key` is 24 hex characters in small letters, made by the site, and never
  changes. `at` is in Unix seconds.
  `sha256` and `size` are of the bytes the site gave, not of the sealed
  ones. `listed` says whether the record naming the file has reached a
  relay. `room` and `today` are each `used` and `of`: bytes, and saves.
- **A version may need earlier files.** `uses` names every one of them
  directly, 40 at most, never "that version and whatever it uses". The signer keeps a
  file for as long as any version needs it. Where one is gone it answers
  `refused` with `why: "missing"` and the ids in `files`.
- **No branches unseen.** `base` is the version this one was made from. If
  the newest version is neither that one nor one it was made from, nothing
  is saved, and the answer is `refused` with `why: "newer"` and the newest
  one's id in `files`. The site asks the person. A kit never tries again
  with another `base` by itself.
- **Which version is the newest is the signer's to say,** as `newest`: by
  where each came from, not by `at`, since two devices' clocks may differ.
  A site can't work it out from `base`, as versions in between are cleared
  away.
- **Handing the same save over again is safe:** the same bytes with the
  same `base` are answered with the version that is there, `already: true`,
  before `newer` is looked at.
- **`sealed`** names a key other than the person's own. A site that meets
  one it doesn't know says so and doesn't open the file.
- **A no** is `refused` with `why`: `not-allowed`, `signed-out`,
  `no-server`, `no-fitting-server` (the person has file servers, and none
  takes such files), `unreachable`, `full`, `folders-full`,
  `too-many-today`, `too-big`, `server-refused`, `unread`, `slow`,
  `not-found`, `missing`, `newer`, or `unclear`: the bytes went out, and how
  it ended isn't known. It may carry `room`, `today`, `limit` (bytes),
  `after` (seconds from now) and `files`.
- **A save may begin again:** `sending` after `checking` means that one of
  the person's servers didn't take the file or couldn't hand it back, and the
  next on their list is being tried. A site shows the step it hears last.
- **Not knowing isn't a no.** Where nothing is heard for ten seconds, or no
  next word for two minutes, a site says that it doesn't know, and looks for
  the file's `sha256` in the list before it says anything was lost.

### The VR way: the questions drawn in VR

**Status:** the kit's half is implemented (`signer.vr`, `confirming`,
`confirm`, `vrOff`, `createFromPhone`; `ui/vr-way.ts`). BitLogin's half is
built behind its switch `VR_WAY`, off (its docs/vr-way.md). Nothing a
visitor sees changes until BitLogin turns it on.

In immersive VR a browser shows only what the world draws, so BitLogin's own
page can't be seen without leaving VR. A visitor may choose, at the pairing on
their phone and never from a world, to have these questions drawn by the
world instead: convenient, and riskier, since a world they let in could show
them anything. Where they did:

- **`state` says `vr`:** the parts the world may draw, of `"wallet"`,
  `"files"`, `"buy"`, `"post"` (a proposed profile, relay list or deletion)
  and `"lists"` (a world owner's lists).
- **A careful ask of one of those parts** (`buy`, `pay`, `file-save`,
  `file-pick`, `propose`, `guests`) is answered by `confirm`, under the ask's
  `id`, in place of `asking`: `confirm` (the question's own id, 24 hex),
  `what` (`pay`, `take`, `save`, `buy`, `have`, `pick`, `sign`, `list` or
  `allow`), and the signer's own words and amounts (`title`, `warning`,
  `words`, `sats`, `fee`, `total`, `seller`, `service`, `lines`, `files`,
  ...). The world draws exactly those words, as one question with a yes and
  a no.
- **An Allow** (`what: "allow"`) asks whether a site may do things as the
  visitor: `site` (as the browser reported it), `family` and `siteName`
  where the signer knows them, `lasts` (seconds), `more` (one line on where
  the rest, paying, is allowed instead: the signer never sends lines for
  money), `lines` as `{ group, words, sensitive }` in the signer's order,
  and `accounts` as `{ n, name, short, picture?, color? }` with `chosen`,
  the one offered first. The world draws a heading wherever `group`
  changes, marks each sensitive line and draws those before the rest, so
  that they are in sight before anything is scrolled, and draws Allow and Not now alike, neither one the
  default. A `picture` is only ever a PNG or JPEG sent whole as a `data:`
  address, at most 24 KB, and drawn only at most 96 pixels on a side;
  anything else is dropped and the account's `color` drawn instead. A
  world fetches nothing for it. Running out counts as Not now: nothing is
  granted. Vectors: `vectors/vr-way.json`.
- **An Allow asked from a world in VR** (the kit's half is built:
  `signer.allowInVr`, `signer.askAllow`, used by `askWorldSigner`; BitLogin's
  is not yet; docs/backlog/allow-in-vr.md). Where `state` says
  `allowInVr: true`, locked or not, and the visitor is in VR, the world's
  Allow is asked in VR rather than in BitLogin's own window: at the visitor's
  press, after `want` as before, the world sends `{ t: "allow", id }`. The
  signer answers `confirm` with `what: "allow"`, drawn as above, or `refused`
  at once. On `refused`, or nothing within 3 seconds, the world opens the
  signer's own window, out of VR for a moment, as without it. The press on
  the question is `confirmed` as below, and the signer answers it with
  `state`, under the `confirmed` request's `id`. Nothing is sent before the
  press. A question up stays while `state` still says `allowInVr`, whether or
  not `vr` names any part.
  **A signer gives `allowInVr` only to a world whose code it trusts** (for
  BitLogin, the bitblocks family's own worlds). The world's page draws the
  question and sends the press, so a stranger's page could send `confirmed`
  with a yes nobody pressed, and the signer couldn't tell. A stranger's world
  gets no `allowInVr` and keeps the signer's own window, out of VR for a
  moment, the same rule as the microphone in strangers' worlds.
- **The visitor's press** is `confirmed`, a request of its own: `confirm`,
  `yes`, for a pick the one `file` pressed, and for an Allow `answer`
  (`"allow"` or `"no"`, the same as `yes`) and the `account` chosen, by its
  `n` and nothing else. A world sends a yes no
  sooner than 0.9 seconds after the question was shown, and nothing after a
  minute. The answer to `confirmed` is what the ask was for: `bought`,
  `paid`, `file-saved`, `file`, `signed`, or `refused`.
- **A refusal may say what to do instead,** in `words`: "Do this on
  BitLogin's own page." The world shows the words, and offers that page, out
  of VR for a moment.
- **`vrOff`** turns it off for that world at once, from the visitor's press;
  the signer answers with `state`, without `vr`. On again only at a pairing.
- **What is answered is checked as any answer is:** a receipt, a signed
  note, a file. A `confirm` is only words to draw.

- **The wallet and the files, drawn by the world** where `vr` names them:
  `walletState` (answered by `wallet-state`: `balance`, and `mints` with
  each one's `sats`), `walletReceive` with `sats` (`invoice`: `invoice`,
  `quote`, `sats`, an invoice for the visitor's own wallet), `walletClaim`
  with `quote` (`wallet-state`, with `claimed` once it was paid),
  `walletSend` with `invoice` and `walletTake` with a cashu `token` (each a
  `confirm` first; then `paid`, or `wallet-state`), `filesList` (`files`:
  each one's `id`, `name`, `size`, `type`, `private` and `folder`),
  `fileOpen` with `file`, an id from that list (`file`), and `fileSave`
  (a `confirm`, then `file-saved`, into the world's own folder there).

A tip and a wallet connection are always asked on the sign-in address's own
page, VR way or not.

## Tips, buying, and receipts

**Status:** the kit's half is implemented (kit 0.69.0: `signer.tip`,
`signer.buy`, `signer.have`, and `readReceipt` in the core). BitLogin's
half is built and not yet live. The kit offers tips in its menu, and
since 0.73.0 a gate for a paid world ("The front room", below); no world
of ours is paid. The whole plan, and what the owner decided, is
`docs/plans/paying-for-things.md`.

**A world names what it wants, and never where the money goes or who is
buying.**

- **A tip** (`tip`): a person's key and an amount, or just an amount for
  the world itself. The sign-in address finds the lightning address (in
  that person's own profile; or, for the world, in the `tip` of the
  world's own `/.well-known/nswp.json`, read from the world's own
  address), shows the visitor who it is for with the address beside the
  name, and pays at their press. The world hears `paid` or `refused`,
  and nothing else, and reads them by "What a world may say of a payment". Nothing is owned afterwards and no one takes a share.
  A world can't call a payment to itself a tip to somebody.
- **A yes that came to nothing.** `refused` with `why: "failed"` says that the
  person said yes and nothing was done. A world says that it didn't work,
  and may offer it again; it never calls it their no. It isn't said of
  money: of a payment, a world reads it as `unclear`.
- **"Not now" in the world's own menu.** While the sign-in address's page is
  up for a question, a world may send `notNow`. That page decides, since
  only it knows whether Pay was just pressed. `putAway` says how it went.
  `closed`: put away, and the question was answered under its own `id`
  before. `paying`: it stays, since money may be on its way, and the world
  says that it is still being checked. `none`: no question stood. An older
  signer says nothing: after a moment the world brings the page forward, to
  be answered there. A world never closes that page itself.
- **A purchase** (`buy`): a listing's coordinate,
  `30078:<the seller's key>:<its name>`, or, for a thing sold through a
  platform, the thing's own (`37303:<the maker's key>:<its name>`: its note
  is the listing, "A maker's own note as the listing"). `have` takes the
  same. The sign-in address reads the
  listing, shows what it is, whose and what it costs, pays, and keeps the
  receipt. The world never signs as the buyer: that kind of note stays
  off a world's signer for good.
- **What a world may say of a purchase.** Only the sign-in address knows
  whether money went, so a world says no more than it was told:
  - `unconfirmed`: money went, a part of the price or all of it, and there
    is no receipt to give yet. The world says so, tells the person not to
    pay as if anew, and may ask `have` again by itself. A `bought` whose
    receipt doesn't check out is read the same way.
  - `refused` with `why: "declined"`: the person said no, before any
    payment. Only then may a world say that nothing was charged. A No to a
    question the world drew itself ("The VR way") is as certain.
  - `refused` with `why: "slow"` as the first answer, before any `asking` or
    `confirm`: this site has asked too often, and the person was never
    asked. As certain: the world says that nothing was paid, and to try
    again in a while. Once the question was taken up, `slow` says nothing
    certain, and is read as `unclear`, below.
  - `refused` with `why: "unclear"`: they said yes, and how it ended isn't
    known. Read as no answer, below, whatever `words` it carries.
  - `refused` with `words`: the world shows the words, and adds nothing
    about money.
  - Any other `refused`, or no answer: nothing is certain. A question that
    ran out gets the same plain no, perhaps with a payment under way. The
    world says it didn't finish, and that asking to buy again looks for
    what was paid first.
- **What is held** (`have`): answered at once, from what the signer has
  been handed, with no question and no network. A world is told only of
  its own listings (sold by a key its own manifest names) and of things
  bought through it. A world loaded again may hear `none` for something
  held, until the sign-in address has next been shown there; `buy` then
  returns the receipt and charges nothing. So a world may keep a receipt it
  has checked for that person's next visit, checks it again whenever it reads
  it, and takes neither silence nor `none` for its end: a receipt ends on its
  own last day, or by the service's list ("The receipts taken back").

**A receipt is the only proof.** It is the selling service's own signed
note: which key bought which listing, and until when. A world believes a
receipt and nothing else, and checks it itself (`readReceipt`): really
signed, by a service on the kit's list; in a form the kit knows (below); for
the listing asked about; the visitor's own; not run out. The word
`bought` is not believed without it. The list of services is short (one:
BitUnlock, by the key in its own signed policy), it can't be changed by
the page using it, and adding to it is not a world's to do.

**Two forms of receipt.** A reader takes both, and nothing else
([`receipts`](../vectors/receipts.json), whose second-form examples are
BitUnlock's own):

- **The first** (its name `bitunlock:entitlement:v1:<fulfillment>`): a thing
  sold by its seller. It names the buyer (`buyerPubkey`) and the seller, and
  the key in the listing's coordinate is the seller's.
- **The second** (`bitunlock:entitlement:v2:<fulfillment>`): beside a sale
  like the first, a thing granted with no price (an invitation), a gift, a
  sale paid in ecash, and a sale through a platform. It says:
  - how the thing was come by (`acquired`: `bought` or `granted`);
  - who has it (`holderPubkey`, who may not be who paid);
  - what paid for it (`paidBy`: `lightning` or `ecash`; none for a grant);
  - who gave a gift, where they chose to be named (`giftFrom`), and who
    granted a grant (`grantedBy`);
  - one mark for each payment (`shareMarks`), and never a mint, an amount or
    a recipient.

  Through a platform it names the maker (`makerPubkey`) and the terms it was
  sold under (`platformTerms`), both or neither. The seller is then the
  platform, and the coordinate is the thing's own, of its own kind (a hat's
  `37303:<the maker's key>:<its name>`, a world's `37300:…`), since the
  maker's own note for the thing is what was sold. So a receipt beside a
  held hat names that hat. Any other receipt names a listing of kind
  `30078` under the seller's key. Asked whose it is, a reader asks about its
  holder.

**What a receipt can't say** is whether it was taken back since it was
signed. Only the service that signed it knows, and it answers anyone at
`<its address>/entitlements/<the receipt's fulfillment>/status`. The
kit's gate asks ("The front room").

**The receipts taken back, for everyone at once** (settled 2026-12-03 with
BitUnlock; served by BitUnlock from its main 2b8b186, parts settled at
1621471; the kit reads it,
`readCancelled` and `createCancelled`; vectors in `vectors/cancelled.json`,
BitUnlock's own examples among them). A
person asks the status route only of their own
receipts: asked of everyone's, it would tell the service who stands in a
room with whom. For others, the service publishes **one signed list**: a
replaceable note signed by its service key, kind 30078, `d`
`bitunlock:cancelled:v1`, also at `GET /v1/cancelled`, which answers with
the signed note itself, to anyone, cached five minutes at most.
- **Its content:** `{ v, issuedAt, validUntil, cancelled }`, each entry
  `[mark, expiresAt]` or `[mark]`, sorted by mark. `validUntil` is the
  service's own choice, and a reader goes by what the note says. BitUnlock has
  settled on seven days after `issuedAt`, from the day it switches its list
  on. It can be that long because nobody can
  cancel anything through a service that is silent: while it is, its last
  list is still the whole truth. A receipt that has run out is left off.
- **A mark:** the first 16 bytes (32 lowercase hex) of
  sha256("bitunlock:cancelled:v1:" + the receipt's fulfillment id). It names a
  receipt without saying whose, or what for.
- **Parts:** past about a thousand entries the list splits into sixteen notes,
  `d` `bitunlock:cancelled:v1:<0-f>`, by the mark's first hex digit, each at
  `GET /v1/cancelled/<0-f>` and on relays under its own `d`. A reader reads
  only the part for the mark it holds. Every mark on a part begins with its
  digit.
- **Once it is split,** `GET /v1/cancelled` answers 409 with the error code
  `cancelled_list_split`, never an empty list a reader could take for "nothing
  cancelled". That 409 means: read the part. Anything else a reader can't read
  is no copy at all, never "clear". A reader's last copy of the whole list
  stays good until its `validUntil`, or until it holds a newer part: of two
  copies that cover a mark, the newer decides.
- **A copy is read whole or not at all.** One entry a reader can't read (a mark
  that isn't 32 lowercase hex, an end that isn't whole seconds, a mark on the
  wrong part) refuses the copy: one understood in part could leave out the
  very receipt taken back. The same mark twice: the later end counts, and an
  entry with no end beats any end.
- **A reader keeps it:** the newest copy whose signature it checked, by
  `created_at`, never an older one, until its `validUntil`, also between
  visits. It refuses any receipt on it. A cancellation it has seen stays
  known past `validUntil`, until a newer list no longer names it: the service
  gave that receipt back, and it counts again.
- **Where the service doesn't answer,** a reader asks relays for the same
  note, by its kind, `d` and the service's key. A copy from there is as good:
  its signature and its date are checked, and it is never taken over a newer
  one.
- **How fresh, apart from how long.** `validUntil` is how long a copy may be
  used when a newer one can't be had, not how often to look. The kit fetches
  a copy when a paid thing on someone else is about to be drawn and it has
  none in date, and again whenever the copy in hand is more than an hour old
  by its `issuedAt` (`CANCELLED_FRESH_SECONDS`, 3600), never more than once in
  five minutes per service. Where a fetch fails it keeps using the copy in
  hand until that copy's `validUntil`. So a cancel is seen by others within
  about an hour while the service answers. A receipt on the list is asked
  about again at the same pace, so one given back is seen as soon. Paid things
  stop being drawn on others only where no copy in date can be had from
  anywhere.
- **Past `validUntil` with no newer copy,** a reader draws nothing paid on
  others.

**A paid thing held or worn shows its proof** (settled 2026-12-03; built
in the kit: `proof:` in a room, [NSWP-06](06-rooms.md);
`createPaidShown`; `docs/plans/selling-a-paid-item-and-skin.md` and
`docs/plans/selling-what-a-world-learns.md`). Others are never handed the
receipt itself: it names the order, the payments, the shares and the terms,
and a room needs none of that. Instead the service signs, with each receipt,
a short **proof** (`bitunlock:proof:v1`): only "this key has this thing
until then", bound to the thing and the holder, carrying the receipt's mark
on the cancelled list. It travels beside the receipt as the field `proof`
wherever the holder's own kit is handed one. In a room it is the word
`proof:`, said with a person's other words as they arrive and when the thing
they hold or wear becomes a paid one.

**A proof's form** (settled 2026-12-03 with BitUnlock, its
`PLATFORM_SELLING_SHAPES.md` 6b at e82ccd4; the kit reads it, `readProof`;
vectors in `vectors/proofs.json`, BitUnlock's own among them):

- **What is signed:** a BIP-340 Schnorr signature by the service key over
  the SHA-256 of a UTF-8 message of five lines joined by a line feed, with
  no trailing newline: `bitunlock:proof:v1`, the thing's coordinate, the
  holder's key, the end (decimal Unix seconds, or `never`), and the
  receipt's mark on the cancelled list. Nothing else: no order, payment,
  seller, price or giver. The fixed first line keeps the signature from being
  good for anything else the service key signs.
- **On the wire:** `<end>.<mark>.<signature>`, in lowercase hex: 167
  characters for a thing held for good, 172 with a ten-digit end. The room's
  word is `proof:` followed by it.
- **Read exactly, never mended:** the coordinate exactly as named, with no
  line feed or carriage return; keys, marks and the signature (exactly 128
  characters) in lowercase hex; the end with no sign, leading zero or
  fraction, or exactly `never`; the word split on its first two dots only.
  Anything else isn't a proof.
- **Reading one:** rebuild the message from the thing (the member's `hold:`
  or `wear:`), the holder (their checked pass), and the end and mark in the
  word; verify the signature against each believed service key (a failure
  is another holder or another thing); refuse one at or past its end;
  refuse one whose mark is on that service's cancelled list in date, and
  refuse where no list in date is held. Otherwise it is held.
- **Drawing one on someone:** a thing is paid where its own signed note
  sells it, read by the kit that draws it, never on the holder's word. A
  paid thing is drawn on a member only beside a proof that is held, checked
  when the thing is about to be drawn; otherwise they are seen holding or
  wearing nothing, nobody is told, and nothing is asked again until they show
  a new proof. A guest can't show one. A kit looks again within the hour of
  drawing one, so a receipt taken back is put away within the hour while the
  service answers. An engine is told only whether to draw the thing.
- **Showing what you bought, turned off** (decision 14): a person's kit then
  says neither the paid thing they hold or wear nor its proof, so nobody sees
  it on them; they still see it. Kept on their device. Everyone who draws the thing on the holder checks the proof first (the
thing from `hold:` or `wear:`, the holder from their checked pass, and the
cancelled list), and draws nothing without it. The holder's own kit still
checks the whole receipt. The receipt comes to the holder's own kit only
with a press the world can't make:

- **Inside a client that draws the menu:** a Hold or Wear row of a paid
  thing names it, with the row field `sold` (its coordinate). The client
  draws that row itself: the thing's own title and the client's own verb
  and mark, never the world's label, and nothing to press where it can't
  read the thing's note. At the press it fetches the receipt from its own
  sign-in address, and carries it down with the press as the field
  `receipt`.
- **Elsewhere:** the world asks its signer `show` (`{t:"show", id,
  listing}`), answered with `receipt` or `none`. The sign-in address asks
  the person once, on its own page, per thing per world: "Show that you have
  this here? This world will see that you bought this." It is never a yes for
  everything in a world, and it is refused, with words, where the world's
  kit would draw the question itself (a headset's own way, for now).

**A bare payment is not a purchase.** `pay` pays an invoice and leaves
nothing behind. The kit treats nothing as bought without a receipt.

## A listing

**Status:** implemented in the core (kit 0.73.0: `readListing`,
`termWords`) · **Vectors:** [`listings`](../vectors/listings.json) ·
**Code:** [`listing.ts`](../packages/core/src/listing.ts)

A thing for sale is its seller's own signed note, kind `30078`, at the
coordinate `30078:<the seller's key>:<its name>`. It is the selling
service's product listing, with a few tags that say what it means here.
A world reads one only to show it; the visitor's sign-in address reads
it again for itself before anyone pays.

| Tag | What it says |
|---|---|
| `d` | Its name. With the seller's key, its coordinate |
| `price` | `["price", "<whole sats>", "SAT"]`, once |
| `status` | `active` while it is for sale |
| `br:delivery` | `seller-unlock-service-v1`: sold through a service that signs receipts |
| `br:unlock-service`, `br:unlock-service-pubkey` | That service: its address and the key it signs with |
| `nswp:for` | What buying it gives: a world's coordinate (`37300:…`) or an item's |
| `nswp:term` | How long it lasts, in whole seconds. Left out for something bought for good |
| `title` | What it is called. Without it, `title` or `name` in the content's JSON, and failing those its `d` |

Shown for sale only if all of these hold. The first that doesn't is why
not (`readListing`):

1. It was signed by the key in the coordinate asked for (`other-seller`),
   and the signature is real (`not-signed`). Nobody prices what isn't
   theirs.
2. Its `d` is the name asked for, once (`other-listing`).
3. It is `active`, through a service that signs receipts
   (`not-for-sale`).
4. It has one price in whole sats, and a term, where it has one, said
   once and in whole seconds (`not-a-listing`). A term that doesn't read
   is never taken as "for good".
5. The service it names is one whose receipts the reader believes
   (`unknown-service`). Bought anywhere else, it would end in a receipt
   nothing here could take.
6. It costs at least 500 sats (`too-cheap`). Nothing is sold under that:
   the selling service registers nothing under it, the sign-in address
   shows no purchase under it, and nor does a world.
7. Its price isn't divided between several people (`shared`), while
   shares are not in force.

Its name is the seller's own words: shown as plain text on one line, at
most eighty characters, with nothing in it a reader can't see. How long
it lasts is said after the price, in the largest whole unit: "500 sats,
for 30 days", "500 sats, once".

## The front room

**Status:** implemented (kit 0.73.0: `createPaidGate`, `worldGate`,
`addGateControls`), the `soft` kind only. Walked on one machine against
the selling service's sandbox with pretend sats, with a stand-in for the
sign-in address (`trials/front-room.mjs`). Not tried: a sign-in address's
own screen at a gate, a real headset, a receipt really taken back. No
world of ours is paid.
**Code:** SDK [`front-room.ts`](../packages/sdk/src/front-room.ts)

A paid world ([NSWP-01](01-worlds.md), "A paid world") has a gate. The
world puts it where it likes, and everything before it is free to
anyone: a taste first is the world's to choose. Past it is for someone
who holds a receipt.

**How shut it is.** This is the `soft` gate: the world and every honest
client keep to it. A world is a website and its files are public, so it
stops nobody who means to get round it, and it doesn't claim to. It is
right for anything whose worth is being there with others. A `sealed`
gate, where what is behind is encrypted and the key comes with the
purchase, is designed and not built.

**When it is open.** As the world loads it asks what is held (`have`),
for each listing its own manifest names. It opens only on a receipt it
checks itself, whoever checked it before: really signed, by a service on
the kit's list; for one of this world's own listings; the visitor's own;
not run out; and not taken back. It never opens on the word `bought`, a
flag in an address, or a bare payment. Open, it says nothing.

**When it is shut,** it shows what is for sale, read from the listing:
its name, its price and how long it lasts. And one control for each
thing, which asks the visitor's sign-in address to sell it (`buy`) at
their press. The world takes no money and draws no question about
paying: the sign-in address's own page does.

- **It fails closed, and says why in plain words.** While anything is
  unknown it is shut: the world's own manifest unread, the signer not
  heard from, nobody signed in.
- **Only the world's own listings.** Each must be sold by a key the
  world's manifest lets announce it. A world whose manifest names
  listings, none of them its own to sell, is shut and says so.
- **Only what was read is offered.** A listing that couldn't be read or
  doesn't hold up ("A listing") isn't offered, and the gate says why. A
  receipt still opens the gate while relays are down: it names its
  listing itself.
- **Signed out,** the same control offers sign-in first, the way a world
  already does ("One sign-in"). Signing out shuts the gate at once: a
  receipt is the buyer's, and signed out the visitor is nobody's.
- **In a headset,** where the sign-in address's page can't be seen, the
  control says to step out, press again, and come back in.
- **A pass for a time** closes the gate at its end. Someone inside is
  told, has two minutes, and is then stood in the front room again. No
  page is loaded again under them. Bought again before the end, or in
  those two minutes, it stays open. Someone who arrives after the end
  finds it shut.
- **Taken back.** The service that signed a receipt is asked whether it
  has taken it back, every five minutes at most, at its own address. If
  it says so the gate shuts then. If it can't be reached, a receipt
  found good within the last day stays good (a receipt was good the day
  it was signed); after that the gate is shut until the service answers.
  A paid world that draws no items is served with rules that let it
  reach that one service by name, and nothing else new; a free world's
  rules are untouched. What is asked carries the receipt's own name at
  that service and nothing more: no key, no cookie, no referrer, nothing
  about the visitor. A browser still says which site a request comes
  from, as it does of any request between sites, and the service sees
  the address it came from: so the service that sold a pass can tell that
  its holder is in that world now. A page can't switch that off.
- **A world with nothing for sale has no gate.** Nothing is read, asked
  or shown, and it behaves exactly as it did.

The control is one of the console's own ([NSWP-11](11-the-visitors-console.md)):
`gate-buy`, and `gate-buy-2` and on where a world sells more than one
thing. It comes after the things every place has, so the way home keeps
the first key.

```js
import { addGateControls, worldGate } from "nswp-sdk/three";

const gate = worldGate();                         // this page's signer, this world's own manifest
addGateControls(controls, gate, { presenting: () => renderer.xr.isPresenting });
const canStand = (x, z) => gate.open || !pastTheGate(x, z);   // where the gate stands is the world's
gate.onChange(() => (veil.visible = !gate.open));
```

In a world made in another engine it is the same gate, from the kit's
own script: `NSWP.gate()` and the `gate` event, and in Godot
`Nswp.gate()`, `gate_changed` and `gate_open()`
([other-engines.md](../docs/other-engines.md), "A paid world's gate"). The
engine draws the gate and stops the visitor at it; nothing else of it is
the engine's.

Not built: the taken-back answer for a held item, and a client's own mark
on a door for what the visitor already holds.

## A world's own lists

**Status:** the block list and a world by invitation are implemented (core
`readOwnerList`, `resolveOwnerList`; the gate and rooms), tried with
scripted visitors on a relay on one machine; the owner's screen in the
console is implemented (`changeOwnerList`, `isOwnerListAsked`, the
`guests` request, the gate's `changeList`), tried with a stand-in sign-in
address · **Vectors:**
[`governance-lists`](../vectors/governance-lists.json) (BitGate's own),
[`owner-list-writing`](../vectors/owner-list-writing.json) (writing one) ·
**Code:** [`owner-lists.ts`](../packages/core/src/owner-lists.ts)

A world's owner may keep someone out of their world, and no service, curator
or validator has any say in it: their own signature on a list is the whole
of it, and every visitor's copy of the kit checks it.

**The list's shape is BitGate's**, so that one allow list and one block list
read the same everywhere (PR0M3TH3AN/bitgate, `docs/governance-lists.md`,
commit `8b98ed9`). Its examples are copied here unchanged, and the kit is
held to every one of them.

- A list is kind `30078`, with `d` =
  `nswp:governance:<scope>:v1:37300:<the world's key>:<its d>`, `scope`
  `user-deny` for a block list and `user-allow` for an allow list: two
  notes. Tags `v` `1`, `scope` and `subject`, each equal to its part of the
  `d`, then one `["p", <64 lowercase hex>]` for each person. The content is
  empty.
- **Everything after the world's key is its name**, colons and spaces
  included, compared character for character.
- **It counts only when signed by the root the reader was given.** For a
  world, that is its manifest's `keepers` ([NSWP-01](01-worlds.md)), and
  nothing else: a world that names no keepers keeps no lists, and none is
  read for it. A given root replaces the default; the world's own key counts
  only if it is among the keepers.
- **The newest copy is the list.** One dated more than ten minutes ahead of
  the reader's clock is left out before choosing, and said. If the newest
  is refused, the list is unreadable, and an older copy is never used in its
  place. A reader also remembers the newest copy it has seen, so that an
  older one handed over later can't undo a change.
- At most 2,000 people are read; a list with more is refused. The kit's own
  writers stop at 500.

**Writing one, from one change** (allow, unallow, block, unblock), so that
every writer makes the same note
([`owner-list-writing`](../vectors/owner-list-writing.json)):

- Everyone already on the list stays, and the one change is made. A list
  with nobody left on it is still written and published, so the old one
  stops being read.
- The tags come in this order: `d`, `v`, `scope`, `subject`, then one `p`
  for each person, each once and in order of their keys. `content` is
  empty.
- It is dated now, or a second after the list it changes where that is
  later, so that it replaces it.
- A change that would put more than 500 people on it is refused, and
  nothing is written.
- A writer may add a `client` tag after the `p`s, saying which client wrote
  it. Readers ignore it, and the kit's own writers add none.

**What a world does with a block list:**

- A visitor signed in as a key on it is stopped at the world's gate
  ("The front room") and told plainly: "The owner of this world has asked
  you not to come in." Nothing is offered to press. Blocked beats
  everything: a receipt, or buying, does not open the gate for them.
- **A keeper is never kept out of their own world.**
- **A block stops a name, not a person.** Signed out, the same person is a
  guest, and walks in. A new key costs nothing. A world that wants a block
  to hold in its rooms says `named_only` ([NSWP-06](06-rooms.md), "A
  world's own rules"); one that wants it to hold at the gate will be by
  invitation, when that is built.
- **In the room** someone on it is let go the moment their pass shows who
  they are, by every visitor's kit that keeps the rule ([NSWP-06](06-rooms.md)).
- **A block list that can't be read stops nobody.** Where no relay answers,
  the copy this device remembers stands, and with none, nobody is blocked;
  it is asked for again within twenty seconds, then less often. A list
  whose newest copy is refused stops nobody either, and the gate says it is
  unreadable. This is so that a relay that is down can't shut a world.
- It is read as the world loads and every five minutes after.

**A world by invitation** says so twice: `by_invitation` in its manifest,
which is what it acts on, and `["by-invitation"]` in its announcement, so a
door can say it before anyone crosses ([NSWP-01](01-worlds.md)). Its owner's
allow list (`user-allow`) names who is invited.

- The gate opens only for a visitor signed in as a key on the allow list,
  or a keeper. Someone signed out is asked to sign in, so the world can see
  whether they are invited; someone signed in and not on it is told "This
  world is by invitation, and its owner hasn't invited you." and offered
  nothing to press.
- **Blocked beats invited:** someone on both is kept out.
- **A list that isn't found, doesn't read, or that no relay answered with
  lets nobody in but a keeper**, and the gate says which. An allow list that
  names nobody is a list: nobody but the owner, never "no list". Where no
  relay answers, the copy this device remembers still lets in whom it names.
- With no `keepers` named, the key that announced the world keeps its lists.
- A world that is by invitation and paid wants both: invited, and a receipt.
- **Its rooms show and hear only invited people** and the keepers
  ([NSWP-06](06-rooms.md), "A world's own rules"), as `named_only` does for
  everyone with a pass.
- **By invitation is not private.** It keeps people from walking in. The
  world's files are still handed to anyone who asks for them outside the
  kit. Only a world whose contents are sealed, with the key handed to each
  person invited, is private, and that is not built.

**Anyone can read the list.** That is the owner's decision (2026-11-21):
every screen that changes one says "Anyone can read this list", and a block
list shows the world whom its owner blocked. It is not the visitor's own
blocks, which stay on their device, published nowhere and told to nobody
("In a room"), and the two are never merged.

**Writing one.** `nswp sign-world-list <block|allow> <world> [people…] --key-file
<file>` signs the whole list as it should be, and `nswp publish` sends it,
which for a real world is its owner's word. A screen in the visitor's
console for the owner is the next section's.

**The owner's screen.** In the console of a keeper signed in here, and
nobody else's, a section "Who comes in" (`guests`):

- It says plainly that anyone can read the list, and how many people it
  invites and keeps out, as read.
- It offers the people on either list, the people here now (named: their
  pass checked out), the people the keeper follows, and someone whose key
  they copied. For each: "Let in" or "Take off the list", where the world
  is by invitation, and "Block" or "Unblock". Never the keeper themselves.
- Each press is **one change**, asked of their sign-in address with the
  `guests` request: the world's coordinate (the one whose keepers include
  the signed-in key, the first if more than one), the newest list found,
  and the change. The sign-in address shows it on its own page every time;
  no standing permission is granted for it. What comes back is taken only
  if it is exactly that list with that one change, by that keeper
  (`isOwnerListAsked`), and is then sent to relays and acted on at once.
- Where no list was found, the first press says so and only a second, for
  the same change, starts one. Nothing is changed while relays haven't
  answered and no copy is remembered: a list started then could wipe one a
  relay is holding.
- A sign-in address that refuses, or doesn't know the request, changes
  nothing, and the screen says so in those words.
- In a headset the sign-in address's page can't be seen, so the rows say to
  take the headset off, as buying does.

**Not built:** a newer list passed round
a room the moment it changes (a new word on the channel, to be asked for),
the owner's block list for every world of theirs (BitGate's
application-wide list, which has no examples yet), and the sealed kind.

## Shares

**Status: written down, and not in force.** Nothing pays a share: a
listing is paid to its seller whole, as it always was. The rule is in
the core (`readShares`, `readPlatforms`, `splitPrice`, and `stocks` for
what a world stocks) with examples every implementation is checked against
(`vectors/shares.json`), so that the service that sells, the sign-in address
that pays and anything that shows a price agree before any of them acts on
it. It comes into force when the owner says, and not before. The plans are
`docs/plans/paying-for-things.md`, section 8, and
`docs/plans/selling-in-its-final-form.md`, section 13.

**What a listing carries.** One tag for each person its price is divided
between, the seller included:

```
["nswp:share", <who>, <parts>, <a word for what it is for>]
```

- **who**: a key (64 hex characters), or one of two words, each standing
  for someone the listing can't know when it is signed:
  - `client`: whichever client brought the buyer;
  - `place`: the world the buyer stood in when they bought (a shop's
    share).
- **parts**: how many parts in ten thousand of the price, in digits, from
  1 to 10000, with no leading zero and no fraction.
- **a word**: at most 32 characters, on one line, with nothing unseen in
  it. Left out, the share is called `seller`, `client`, `place` or `share`.
  Under a platform (below), a kit writes `platform`, `maker` and `shop`.
  The rule never depends on a share's word: it is only shown to the buyer.

A listing with no such tag has no shares. One with any must have them
all right: at most four; nobody twice (`client` and `place` once each); the
seller among them; adding up to exactly 10000. Otherwise it can't be sold
with shares at all. Nothing is dropped, guessed or made to fit.

**A maker's own note as the listing.** A maker may let a platform (a
client such as BitPortal, with an account at the selling service) sell
what they made. Their own signed note for the thing (an item's, a skin's,
a world's) is then the listing, and names each platform that may sell it:

```
["nswp:platform", <the platform's key>]
```

**A note that speaks of a sale is never free.** A price (other than `0`), an
`nswp:platform`, an `nswp:share`, an `nswp:term` or any `br:` tag on a
thing's note says it is for sale (the kit's `saysForSale`). A reader that
can't read that sale, or sells nothing itself, shows the thing as for sale
and not sold there. It lets nobody hold, wear or show it but someone with a
receipt for it, and never takes "I can't read this" for "it costs nothing":
a note may be written by rules newer than its reader. A maker who gives a
thing away takes those tags off.

One tag for each platform. A note with none is sold by nobody but its
maker. Under a platform, the platform is the **seller**, and the maker is
the note's **author**. The platform's own share is the rate its terms
say, exactly, and the maker has a share of their own. The selling service
checks both (BitUnlock's platform terms note, `br:platform-rate`). A
1,000-sat hat with a share for shops:

```
["nswp:share", <the platform's key>, "800", "platform"]
["nswp:share", <the maker's key>, "8200", "maker"]
["nswp:share", "place", "1000", "shop"]
```

**Writing one** (the kit's `thingForSaleTags`; `nswp make-item --price`,
closed while the kit's `SELLING_OPEN` is false). Everything a maker's note
carries for a sale is read from the platform's own terms note (kind 30078,
`d` `bitunlock:platform-terms:v1`, signed by the platform: `br:platform-rate`
in parts, `br:unlock-service-pubkey`, `br:unlock-policy`, and
`br:place-max`, the most a shop's share may be, where it says one), never
fixed in a kit: `price` (`<sats> SAT`, whole sats, 1 or more), `nswp:term`
(seconds) where it is sold for a time, `br:status active`, `br:delivery
seller-unlock-service-v1`, `br:delivery-mode access`, `br:unlock-service`
and its key, `br:unlock-policy`, `br:claim-epoch 1`, the platform's
`nswp:platform`, its share at its rate, a shop's share where the maker
offers one, and the maker's own share, the rest, under the key that
signs. The 500-sat least of a seller's own listing doesn't hold here: the
rate sets the least, as every payment must be 10 sats or more (138 sats at
8% with a charge of 1%, one sat at least, over Lightning today). A note so
signed is for sale only once it is registered with the selling service.

**What a price comes to.** Everyone but the note's author is paid their
parts of the price, rounded down to a whole sat, the seller among them. The
author is paid what is left: their own parts, any share that isn't paid
(below), and what rounding down left over. The selling service's own
charge comes out of the seller's part and nobody else's. On a listing sold
by its own author (every listing until a platform sells one), the author is
the seller, so the seller is paid what is left, as it always was. Under a
platform, the platform is paid exactly its rate of the price, rounded down,
less the charge, and the maker what is left. The hat above, bought in a
world that stocks it, comes to 100 for the shop, 820 for the maker, and 80
for the platform, from which the service takes its charge.

Every payment is at least 10 sats, or the listing can't be sold this way.
They are paid smallest first and the seller last (two of one size in the
order of their keys), so that a payment cut short leaves as little astray
as it can, and nothing is handed over until every one is paid. The seller
is still the one paid last, and the one whose part bears the charge. The
four-share most and the 10-sat least are Lightning's reasons, one payment
for each share. They are to change by the way a sale is paid (none for
ecash), and that change is not made here.

**The client's share** names no key. It goes to the client that brought
the buyer, where one did and can be paid, and to the note's author where
none did (a world opened by its own address). A seller offers it by writing
it into the listing they sign, so nothing is taken that wasn't offered, and
any client may be the one it goes to. Who the client is, is not the
world's to say: a world would name itself. The sign-in address knows
which page is showing its panel, and reads that client's key from the
client's own `/.well-known/nswp.json` (`share`), at the client's own
address. A client who is also named in the listing is one person, paid
once.

**The place's share** names no key either. It goes to the world the buyer
stood in when they bought, and only where all of these hold:

- the platform's terms let that world be a shop (`br:shops` in its terms
  note: the operator's list, to begin);
- the world stocks the thing (`stock`, [NSWP-17](17-items.md), "What a world
  stocks");
- it is not the buyer, the seller or the author. So a buyer can't name a
  world of their own and take the share back, and nobody is paid twice;
- it can be paid, as any share must be (below).

Otherwise the place's share is the author's. Who the place is, is not the
world's to say either. The sign-in address knows the world from that
world's own signer frame, by the browser's word, and names it by its
coordinate (`37300:<key>:<its name>`). The key it is paid at is the key in
that coordinate: the one that signed its announcement. So the selling
service reads one signed event, the world's announcement, for who the place
is and what it stocks, and never leans on an unsigned page. A place doesn't
use a manifest's `share`, which stays a client's (a client has no
announcement).

A world signed by the seller's own key is no place to pay. BitPortal's own
worlds are signed by BitPortal's key, and BitPortal is the seller of what it
sells, so a thing bought in one of them pays no place, and that share is the
author's.

**Nobody is sent money they didn't agree to take.** The selling service
pays only a key that has told it, signed by that key, where to be paid.
A listing naming anyone else can't be sold with shares. The same holds
for a client and a place: where the service can't pay one, that share is
the author's. So for one listing there are several right plans, with and
without the client and the place paid, and the service's plan says which.
A sign-in address that checks the plan against the listing takes any of
those, and nothing else.

**The buyer sees every share,** by its word and by who it is for, before
paying.

## One sign-in

Where a visitor's client names a signer, there is one sign-in in a world, and
it is that one. A world never says "you are here as Alice" to someone who
hasn't signed in there.

- **A pass counts once the signer is unlocked for that world, as the same
  person.** A client may still hand the pass over on arrival. A reader holds
  it, and joins a room by name only while the signer is unlocked there and
  the key it reports is the key that signed the pass. Until then the visitor
  is a guest: to the room, and in everything the world says about them.
- **The name, the picture and the few words still come off the pass.**
  Nothing new is asked of anybody to show who is signed in.
- **Signing in or out in a world changes who the room sees.** A pass can't be
  shown late or taken back, so a reader leaves the room and joins it again:
  by name after signing in, as a guest after signing out.
- **A signer that remembers a world says so as the page loads.** A reader
  waits a moment for that before it joins a room (the reference kit: up to
  two and a half seconds), so someone who signed in there last week is by
  name from the first join, with nothing pressed.
- **Unlocked for a key the pass isn't for,** or with no pass at all, a
  reader asks the signer for one ("A pass from the signer", below). A signer
  that makes none leaves the visitor a guest in a room, able to sign: nobody
  has vouched for a name, and a reader says so.
- **A client's own pages are not a world it sent someone to.** There the
  visitor is signed in already, the client's own way.
- **A client that names no signer** is as before: its pass is its word.
- **However they came, it is the same sign-in.** A world that names a
  signer for visitors no client brought ("Signing from a world") shows
  them the same one row, and never the way to a client's sign-in place.
  The reference kit until 0.54.0 offered the row only to someone who had
  come through a door in that same tab; anyone else was sent to their
  client and came back still a guest, to be asked a second time.

What this costs: the first time in each world, one press and one yes in the
sign-in window, where "Signed in everywhere" asked for nothing. What it buys:
one meaning of "signed in", shown one way, and nothing said to a room that
the visitor's sign-in address didn't agree to for that world.

The reference kit shows it as one row under You, "Sign in, at
bitlogin.network" or "Signed in as Alice. Sign out here", under a card with
their picture, their name and their key. The older row ("Here as Alice.
Switch profile, or go as a guest") is not shown where a signer is named.

## A pass from the signer

A visitor who signs in at a world shouldn't need their client to have
vouched for them first. So the signer can make the pass.

- **A world asks with a session key and nothing else:** `pass`, with
  `session`, the public key of a session key the world's page made. The
  signer writes every other word of the pass itself: the site, from the
  address the browser reports, as for anything else it is asked; when it
  ends, four hours at most; and the name, the picture and the few words,
  from that key's own signed profile, read at the sign-in address and never
  by the world.
- **`sign` still refuses a pass.** Kind 27300 stays on the list a world can
  never have signed. A world can't write a pass and have it signed: it can
  only ask for the one the signer would write.
- **It is for a world the visitor allowed,** and has an allowance of its
  own for that world, apart from notes ("Signing from a world", "Limits").
- **What comes back is checked as any pass is** ("Checking a pass"), and
  then for whose it is: signed by the key the signer says it holds, for
  this site, naming the session that was asked for. Anything else is dropped
  and the visitor is a guest.
- **A reader asks when it has no pass for the signed-in key:** on signing
  in, and again once a pass has run out. A pass the visitor's client sent
  for the same key is used as it is. A reader that was refused doesn't
  ask again until the visitor signs in afresh or the page is loaded again: a
  refusal means "a guest", not "try later". Two things do mean later: a
  refusal with `why: "slow"`, and a signer that isn't answering. Then the
  reader asks again by itself, after a minute at the soonest and a few times
  at most, and tells the visitor once that the room sees a guest for now, and
  why. When the pass comes, they are known from then on. (The kit asks after
  1, 2, 5, 15 and 40 minutes.)
- **A signer that makes none says nothing,** and nothing breaks: the reader
  stops waiting, and the visitor is a guest in a room who can still sign. To
  tell it from one that isn't answering, a reader asks for `state`, which
  every signer answers. (The kit asks after five seconds without a pass, and
  waits three more. A signer that has answered an asking for a pass before
  makes them, so its silence is no answer.)
- **The `state` reply's `name`, `picture` and `about`** are for the
  visitor's own card. What a room sees comes off the pass.

With this a client need not send a pass on arrival at all, and a world then
learns nothing about a visitor until they say yes there. The reference
client sends none: its Airlock names the visitor's signer and nothing else
about them, and says at the door that signing in is done at the world.

## Posting from a world

What is written to a room stays in the room ([NSWP-06](06-rooms.md),
"Words"). A post is another thing, and a reader keeps the two apart so that
nobody takes one for the other.

- **It has a window of its own, named for what it is.** The reference kit
  calls it "My public feed": the visitor's own posts, newest first, with the
  place to write above them and one button, "Send out a post". It says, where
  they write, that anyone can read what is sent and that it can't be taken
  back. On a flat screen it is the other side of the panel the room's chat is
  on; in a headset, a panel of its own.
- **A post is a plain note:** kind 1, the words they wrote and no tags,
  signed by their signer ("Signing from a world"), checked, and sent from the
  page to relays. Nothing said in the room is ever posted, and nothing posted
  is said in the room.
- **It says how a post is marked.** A world's signer marks every note with
  the world that asked ("Signing from a world"). The window says so where
  the visitor writes: "Each post is marked as sent from" and the site. A
  client that signs in its own room says the same where its own sign-in
  marks what it signs (the kit's `RoomNotes.marked`).
- **A post goes to the relays its writer says they write to.** That is
  their own relay list (NIP-65: kind 10002, `r` tags, a tag with no marker
  or marked `write`), the newest one, looked for on the reader's usual
  relays. Only `wss` addresses on the open web are used, six at most. A list
  with fewer than two is filled out from the usual relays, to four in all,
  and someone who has published no list gets the usual ones. The window says
  which it was, and how many took the post.
- **Their earlier posts are read from the same relays, when they open the
  window,** and not before. Their posts and their relay list are the two
  things a world asks a relay about a person, and the person is the visitor,
  in their own browser, asking to see and to send their own posts. A world
  still never asks a relay about anyone else ("Pictures", "Who someone
  is"). Replies are left out: out of its thread a reply reads as nonsense.
- **A post is shown as plain words.** An address in it is text: nothing is
  fetched, and nothing opens. It is cut to 420 characters and one line.
- **It needs no room.** It is there whenever the visitor has a signer; signed
  out, the row says where they sign in first, and pressing it leads there.

**Deleting a post (kit 0.66.0).** Each of the visitor's own posts in that
window has a Delete. It is a deletion in the ordinary Nostr sense (NIP-09:
kind 5, naming the note), and a careful kind, so the world's signer signs
none on the world's word: it is put to the visitor at their sign-in
address ("Asking the person"), which tells them what it is and that it
can't be undone. The world checks what comes back (really signed, by
them, naming that one post and nothing else) and sends it to the relays
their posts go to. The window says what that is worth: relays are asked
to drop the post, and a copy kept somewhere else may remain. Nothing is
offered where nothing can ask them: a client's own room that signs as an
application has no Delete until its sign-in address lets it ask.

## In code

```js
import { hereAs } from "nswp-sdk/three";

controls.run("signer");   // where their client named a signer: opens its window, or signs them out. They stay in the world
hereAs();                 // who they are here now, checked, or undefined for a guest
// The kit's console has the row already, under "You" (addViewControls).
```

Where their client named no signer:

```js
import { arrival, portal } from "nswp-sdk";

portal.signIn();   // "who are you here?": leaves for the visitor's own client, and comes back
// The kit's console has the control already, under "You" (addViewControls). In another engine:
// NSWP.signIn(state), and in Godot Nswp.sign_in(). An `identity` event comes when the menu's is pressed.
```

```js
import { arrival } from "nswp-sdk";
import { createPresence, hereAs } from "nswp-sdk/three";

arrival.read();                       // reads, checks and scrubs, as always
const who = hereAs();                 // { pubkey, name, pass, sessionKey } only while their own signer holds that key; else undefined
createPresence({ look: () => arrival.look(), identity: () => hereAs() });
```

`verifyRoomPass(event, { origin, session })` in `@nswp/core` is the check
above, for a world that draws its own rooms.

## Proposed, not built

- **Taking a pass back early.** Today it lasts until it expires.
- **A pass for one room,** naming a room event, once rooms have them; and
  **hosted rooms** that check passes at the door (spec §9.1 to §9.5).
- **Going as another identity** than the one signed in.
- **Carrying the visitor's mute list,** so a world can leave out the people
  they have muted.
- **Proof for a world's server.** The entry assertion in
  [NSWP-03](03-arrival.md) is the format; no client issues one yet.

Background and reasoning: [`spec.md`](../spec.md) §4.3, §4.4, §9.2.
