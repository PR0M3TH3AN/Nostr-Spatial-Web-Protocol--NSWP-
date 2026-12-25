# NSWP-14: People and messages

**Status:** Following is implemented in the reference library and kit (a person's card, and a Following tab in the menu every world has; the signer's side as a function); BitLogin's signer answers `follow` for worlds, asked once per world. Messages are implemented the same way (a Messages tab, and a conversation on a panel of its own), and BitLogin's signer answers `seal`, `unwrap` and `reach` · **Kinds:** none of NSWP's own; Nostr's 3, 13, 14, 1059 and 10050 · **Vectors:** [`people`](../vectors/people.json) · **Code:** core [`people.ts`](../packages/core/src/people.ts), [`message.ts`](../packages/core/src/message.ts), [`signing.ts`](../packages/core/src/signing.ts); SDK [`people.ts`](../packages/sdk/src/people.ts), [`signer.ts`](../packages/sdk/src/signer.ts)

Following someone, and writing to them privately, are Nostr's own and are
used here as they are. Who a visitor follows in an NSWP client is who they
follow in every Nostr client, and a message sent from one is read in any
other that speaks NIP-17. NSWP adds no kinds. What it adds is where these
things may be done, and how a follow list is changed without losing it.

## Three rules

1. **A world is a Nostr client, and is trusted as one: when its visitor
   says so.** Following can be done from inside a world the visitor has let
   do it ([NSWP-10](10-identity.md), "Asking for more"). Nothing is allowed
   by default, and nothing by the world's own word.
2. **A world never builds a follow list.** It hands the visitor's signer
   their newest list and one change. The signer makes the change and signs.
   So a world can follow or unfollow one person at a time, and can't have a
   list of its own making signed.
3. **A follow list is changed, never rewritten.** A client that writes one
   from an old copy, or from nothing, wipes out everyone its visitor
   followed.

## Following (NIP-02, kind 3)

A follow list is one note, replaced whole each time. So a client that
changes one:

- **Starts from the newest it can find:** asked for from the person's own
  relays ([NIP-65](https://github.com/nostr-protocol/nips/blob/master/65.md))
  and the usual ones, each signature checked, the newest taken.
- **Changes one line.** Following adds a `p` tag; unfollowing takes out
  every `p` tag naming that person.
- **Keeps the rest as it was, in its order:** everyone else, the relay and
  the name each was written with, tags of other kinds, and the content,
  where older clients keep their relays.
- **Writes one newer than the one it replaces,** so that a relay keeps it.
- **Refuses when it found no list.** "No list was found" is not "follows
  nobody": a relay may have been down. A client writes a first list only
  when its visitor has said they follow nobody yet.
- **Sends it where it will be found:** the person's own relays and the
  usual ones.

A follow is public. Anyone can read who a person follows, and a client says
so the first time.

## Private messages (NIP-17)

A message is three notes, one inside another:

| | Kind | Signed by | Says |
|---|---|---|---|
| The message | 14 | Nobody. It is never published as itself | Who wrote it, who it is to, the words, when |
| The seal | 13 | Its writer | Nothing: no tags, and the message encrypted (NIP-44) to its reader |
| The wrap | 1059 | A key made for this one message and thrown away | Who it is for (a `p` tag), and the seal encrypted to them |

What a relay holds says who a message is for. It doesn't say who sent it,
what it says, or exactly when: a wrap's time is moved back by up to two
days.

**Sending one.** The writer's client writes the message, has their signer
encrypt it to the reader and sign the seal, and wraps the seal itself with
a throwaway key. It does this twice: once for the reader, and once for the
writer, so that they can read back what they sent. Each wrap goes to the
relays its reader has said their messages reach them at (kind 10050).

**What a reader checks, in order:**

1. The wrap: a real signature, kind 1059, a `p` tag naming the reader.
2. The seal inside: a real signature, kind 13, no tags at all.
3. The message inside: kind 14, **written by the key that signed the
   seal**. A message that says it is from one person, sealed by another, is
   somebody passing themselves off. It is dropped.
4. That the reader wrote it or is one of the people it is to.
5. That it has words. Its id is worked out from what it says, never taken
   from what it claims.

**The words are plain text,** 2,000 characters at most as this library
writes and shows them, with new lines kept. Nothing in a message is a link
that opens, a picture that loads, or an address that is fetched.

**Where messages reach someone (kind 10050).** A short list of relays, of
the person's own choosing. Someone who has published none can't be sent a
message this way, and a client says so, never falling back to somewhere the
reader isn't looking. A client offers to write its visitor's list the first
time they open their messages, from their own relays, with their say.

**Relays that ask the reader to sign in (NIP-42).** An inbox relay may keep
a person's messages for them alone, and refuse to give them, or to take
new ones, until whoever asks signs in. It refuses with a reason beginning
"auth-required:". A client signs in to exactly that relay, with the
challenge that relay sent on that connection, and asks again. It never
signs in to a relay that didn't ask, and never sends one relay's challenge
to another. In code: core's `queryRelays` and `publishEvent` take an
`auth`, `isRelayAuthFor` checks what it signed, and `createMessages`' hand
takes an `auth` the same way.

**What a reader keeps beside the words,** where a message says it, each
the first of its kind and only in its one form: the message it answers
(`replyTo`, an `e` tag with an id, marked `reply`), its subject (`subject`,
on one line), and a Claude Code session's start (`session`, from
`["nswp-session", "start", name, folder, branch]`, its name not empty).
These are a session thread's: the owner's messages to one session and its
replies (nswp-agents `docs/sessions-thread-format.md`;
docs/backlog/build-from-inside-a-world.md, part 3). A reader of such a
thread takes up to 8,000 characters of a message (`SESSION_LIMITS`), which
keeps a message, sealed and wrapped, inside what NIP-44 encrypts in one
piece; every other reader keeps to 2,000. Anything else a message carries is
left out.

**Not here:** the older kind of message (NIP-04, kind 4), which tells every
relay who is writing to whom; files in messages (kind 15); and a
conversation among several, which a reader recognises and this version
doesn't show.

## Messages from inside a world

A visitor may let a world send and read their private messages, as they
may let any Nostr client ([NSWP-10](10-identity.md), "Asking for more",
`messages`). It is asked for the first time they press something that needs
it, and shown in their signer's own window.

- **To send one,** the world asks its visitor's signer to `seal` it: who it
  is to, and the words. The signer writes the message, seals it to its
  reader and again to the visitor, and hands back the two seals
  (`sealMessage`). The world wraps each with a key of its own making, used
  once, and sends them: the reader's to where their messages reach them,
  the visitor's to where theirs do.
- **To read one,** the world asks relays for what was wrapped for its
  visitor, and hands each wrap to the signer (`unwrap`). The signer opens
  both layers and makes every check above (`openWrap`), and answers with
  the message, or refuses.
- **To say where messages reach them,** the world asks for that list to be
  signed (`reach`), from the visitor's own press, naming the relays.
- **A world is never given a key,** and can't have anything else encrypted
  or decrypted. `sign` still refuses every kind a message is made of.
- **How often:** ten sealed a minute and two hundred an hour for one world.
- **A message to the comments' address** is a comment on its way to an agent
  of the visitor's ([NSWP-19](19-spatial-comments.md)), and is kept out of
  every conversation. Its wrap alone carries a label and an end date.

**What trusting a world with this means.** It can read every private
message sent to the visitor that it can find, and write as them to anyone:
what any Nostr client they use can do. It can change where their messages
reach them. A world shows a visitor's messages on their own screen; it is
also able to send them elsewhere, and nothing here can stop a world that
means to. That is the trust the visitor gives, and why it is asked for by
name, in plain words, one world at a time.

**In the menu.** The **Messages** tab lists who the visitor has been
writing with. A conversation is on a panel of its own: beside the room's
chat on a flat screen, named for who it is with, and on a panel in the
world in a headset, written to with the headset's keyboard. It is kept
apart from the room's chat and from the visitor's public feed, and says who
can read it where the words are typed. Nothing that was read is kept once
the page is closed: only how far each conversation had been read.

## Messages from people the visitor doesn't know

Anyone can wrap a message for any key. So a client shows what comes from
the people its visitor follows, and from anyone the visitor has written to,
as messages. Everything else waits apart, as a request: shown by the
sender's key and name only until the visitor opens it, and never counted in
anything that asks for their attention. Someone the visitor has blocked is
never shown.

## A person's own Claude Code sessions

A page served from the address of its visitor's own Sessions relay (a
development server that carries it: docs/local-server.md) may talk to their
Claude Code sessions there (nswp-agents `docs/sessions-thread-format.md`;
BitLogin's `docs/sessions-relay.md`). Their sign-in address signs and seals
for that one relay, which the visitor set in it, and for no other page. Three
asks, each answered by the signer making the event itself:

- `sessionsAuth { relay, challenge }`: the relay's sign-in (NIP-42, kind
  22242), for the address the page connected to, answered `signed`.
- `sessionsSeal { to, text, replyTo? }`: a message to a session that has
  announced itself there, sealed to it and to the visitor, answered
  `sessionsSealed`; the page wraps and sends, as for a person.
- `sessionsOpen { event }`: a wrap opened, answered `sessionsMessage` with
  the message whole, or `refused` with `why: "not-sessions"` for one that
  isn't a session's (a friend's private message is never read there).

The page checks each answer (`isSessionsAuthAsked`, `isSessionsSealAsked`,
`readSessionsMessage`) and reads a thread at its own length (8,000
characters). 22242, 13, 14 and 1059 stay among the kinds a world may never
have signed: none of this goes through `sign`.

## A person's agents on their own computers

BitAgents (docs/plans/bitportal-agents.md, "The messages") lets a
person's panel ask a host on each of their computers for its agent sessions,
and send them words. Each message is sealed and wrapped as a private message
is, with a rumor of kind 24140 inside instead of 14. The rumor's tags are `p`
(whom it is for), `v` (`1`), `verb`, `nonce` (16 random bytes, as hex) and,
in an answer, `e` (the command's rumor id). Its content is a JSON object.
The panel sends `list`, `send`, `wake`, `start`, `stop`, `attach`, `detach`
and `answer`; a host sends `state`, `result` and `turn`.

`@nswp/core` has the one copy the panel and the hosts share
(`buildAgentsRumor`, `wrapAgentsRumor`, `readAgentsRumor`, `openAgentsWrap`,
`isAgentsFresh`; vectors `agents.json`). A reader drops a wrap it can't open,
a rumor that isn't the seal signer's, whose id isn't its own hash, that isn't
for it, of another version, or whose content isn't a JSON object. The
rumor's own time is the one that counts: a host takes a command only within
two minutes of its own clock, only from a key on its allowlist, and only once
by rumor id and one-time number.

A world never has one written or read for it. A host takes only what is
inside a seal, and 13 and 1059 stay among the kinds a world may never have
signed.

### Answering a live request

A host may add one `interaction` to the newest sealed `messages` snapshot
for the owner who started that turn. An older page, transcript text, tool
output or a link never asks for permission. Omission from the next current
snapshot withdraws the request. See `schemas/agents-interaction.schema.json`.

The host generates a fresh random 16-byte lowercase hex id for each live
request and binds it to the owner, host, session, provider connection, turn
and provider request id. `expires` is UTC in whole Unix seconds. The panel
shows the whole title, questions and choices as plain text with no default
selection. Secret inputs, incomplete scopes and durable grants are excluded.
A permission has one question with exactly “Allow once” and “Deny”.

Only the person's explicit press sends a sealed `answer` command. It has
`session`, `id` and an `answers` array in question order. Each answer is a
zero-based option number or, where `free` is true, nonblank text up to 1,000
characters. A question can instead use `skip:true` without `answers`.
See `schemas/agents-answer.schema.json` and the answer in `vectors/agents.json`.

The host checks the exact binding, current pairing, deadline and every
choice before consuming that request once. Resolution, disconnect, ending
the turn or losing the pairing invalidates it. Timeout never grants access.
A sealed `result` acknowledges the answer or explains a refusal. Do not
replay on timeout or queue the answer as chat.

### Optional private downloads

A host advertising `downloads: 1` can replace a link to an exported file in an
agent reply with `agent-file:ID/NAME`. ID is an opaque 32-character lowercase
hex handle bound to the paired signer and session. NAME is a display basename.
The panel never resolves a file path from chat or follows this as a URL. Only
a visitor's explicit selection requests the first part with the `download`
command described by `schemas/agents-download.schema.json` and the download
case in `vectors/agents.json`. Its content is `{session,id}`. A host accepts
only its own current offers for the authenticated owner and thread.

The sealed `result` contains `{ok:true,file:{id,transfer,name,size,sha256,
part,total,hash,key,expires}}`. Transfer is a fresh 16-byte identifier in hex.
Size is the original byte count (1 to 32,000,000). SHA-256 of the original is
sha256. Parts are numbered from zero, 1,999,972 plaintext bytes each except
the last, total rounded up. Each part has a fresh AES-256-GCM key, a random
12-byte IV prepended to ciphertext and a 16-byte tag. Hash is SHA-256 of
those stored bytes. Digests and key use lowercase hex. Expires is Unix seconds.
The server and panel use the configured temporary Blossom service, never a
URL in a reply. The service must promise 24-hour removal before each upload.

Verify each part and acknowledge it with `{session,id,transfer,ack:hash}`.
The runner drops its claim before sending the next part, answering the final
acknowledgement with `{ok:true,done:true}`. Adding `cancel:true` to an
acknowledgement drops the part and ends the transfer. A failure has `ok:false`.
Abandoned parts expire. Check total size and digest before offering a download.
Content is a file to save, never an executable part of the panel.

## Following from inside a world

A world shows a card about a person ([NSWP-10](10-identity.md), "Who
someone is"). Beside muting and blocking it offers **Follow**, for someone
who came by name, to a visitor who is signed in there, or who can sign in
from that press. Pressed signed out, `want` goes before the sign-in window
opens, so that one page asks both, and the follow is made once they are
signed in.

1. **The first press in a world asks.** The world sends `want` with
   `follows` and opens the signer's window, where the visitor is asked
   whether this world may change who they follow. Until they have said yes,
   the world asks no relay who they follow, and the control says "Follow".
2. **The world finds their newest list:** on their own relays and the usual
   ones, and on the device.
3. **It hands the signer that list and the one change** (`follow`, with
   `list` and `add` or `remove`). `list` is null only where relays answered
   and had none, and the visitor pressed a second time to start one.
4. **The signer checks and signs.** The list must be the visitor's own,
   with a real signature. It makes the one change (`followForWorld`) and
   signs the result. It marks nothing on it: a follow list that named the
   world it was last changed in would say where its owner had been.
5. **The world checks what came back** is that list with that change and no
   other, and sends it to the visitor's relays.

**Who they follow, in the menu.** Once a visitor has let a world see to
who they follow, the menu's **Following** tab lists them by name, there as
at their home: choose one to see who they are and to unfollow them, or
follow someone by their key (copied, or typed on a headset's keyboard).
Names come from each person's own profile, asked of relays a page at a
time, for the people on show, and kept on the device.

**What a signer does beside that:**

- Counts them: six a minute and sixty an hour for one world, the pace of a
  person.
- Remembers the time of the newest list of theirs it has signed or been
  handed, and refuses one older than that, or none at all once it has seen
  one. A world can't take a visitor back to an old list.

**What trusting a world with this means.** It can follow and unfollow
people for the visitor without asking each time, as any Nostr client they
use can. It can't sign anything else, read anything, or write a list of its
own. A signer that has never seen the visitor's list has to take a world's
word that there is none: a world that lied could start a new list over an
old one. That is the trust the visitor gives, and why it is asked for by
name, one world at a time.

## What it gives away

- **Following:** who follows whom is public, as everywhere on Nostr.
- **A message, to a relay:** that this key has been sent something, and
  roughly when. Not by whom.
- **A message, to its reader:** who wrote it and when, which they could
  show to anyone, though nothing they hold proves it to a stranger: the
  message itself carries no signature.
- **To a world the visitor let follow for them:** who they follow, which is public already. To any other world: nothing.

## In code

```ts
import { changeFollows, newestFollows, buildMessage, sealTemplate, wrapSeal, readSeal, readMessage } from "@nswp/core";

// Following, in a world built with the kit: all of the above.
const people = worldPeople();                      // nswp-sdk/three
const done = await people.follow(theirKey, "Ada"); // { ok, why, said }

// Following, in a client with its own signer: the newest list, one line changed.
const next = changeFollows(newestFollows(events, me), { add: theirKey, now: Date.now() / 1000 });

// Sending: the signer seals and signs; the client wraps with a throwaway key.
const written = buildMessage({ from: me, to: theirKey, text, now: Date.now() / 1000 });
const seal = await signer.signEvent(sealTemplate(await signer.nip44.encrypt(theirKey, JSON.stringify(written)), Date.now() / 1000));
const wrap = wrapSeal(seal, theirKey, { now: Date.now() / 1000 });

// Reading: the signer opens each layer; the client checks what came out.
const sealIn = readSeal(await signer.decryptEvent(wrapIn));
const message = sealIn && readMessage(await signer.decryptEvent(sealIn), sealIn, me);
```

## Proposed, not built

- **BitLogin's side of `want` and `follow`.** Until a signer answers them,
  Follow in a world says where following is done.
- **People and messages at the visitor's home,** in BitPortal.
- **BitLogin's side of `seal`, `unwrap` and `reach`.** Until a signer
  answers them, Messages in a world asks and is never answered.
- **Word of a new message as it arrives.** The kit looks once a minute. A
  relay could be listened to, and isn't.
- **Taking a message back, and messages that vanish.**
- **Conversations among several, and files.**
