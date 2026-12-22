# NSWP-03: Arriving

**Status:** Implemented, except the `room` and `carry` fields; no client issues an entry assertion yet · **Kinds:** 27235 (entry assertion) · **Schemas:** [`arrival`](../schemas/arrival.schema.json), [`entry-assertion`](../schemas/entry-assertion.schema.json) · **Vectors:** [`arrivals`](../vectors/arrivals.json), [`assertions`](../vectors/assertions.json) · **Code:** [`arrival.ts`](../packages/core/src/arrival.ts)

A world is on a different origin from the visitor's client. It can't see their
signer and shouldn't. What it needs to know about an arriving visitor travels
with them, in the address, and only as much as they chose.

## The arrival context

The client appends `nswp=<value>` to the fragment of the destination's
address. If the address already has a fragment, the two are joined with `&`.
The value is the base64url encoding, without padding, of a JSON object:

```json
{
  "v": "nswp/arrival/0.3",
  "entry": "main-entrance",
  "airlock": "https://portal.bitblocks.network/go/",
  "look": "{\"s\":\"g0123456789abcdef01234567\",\"head\":\"tall\"}",
  "pass": { "kind": 27300, "…": "…" },
  "sessionKey": "<64 hex characters>",
  "assertion": { "kind": 27235, "…": "…" },
  "avatar": "naddr1…",
  "receipts": []
}
```

| Field | What it is |
|---|---|
| `v` | The format's version |
| `entry` | Which entry point to arrive at: 1 to 128 of `A-Z a-z 0-9 . _ -` |
| `item` | One item the visitor followed a link to see, by its coordinate `37303:<maker>:<name>` ([NSWP-02](02-doors.md), "A door to one thing"). The world stands it near where they arrive, if it takes that item. It buys, signs, equips, holds and bags nothing, and is for this arrival only: a world never passes it on. Anything that isn't an item's coordinate is dropped |
| `airlock` | Where to send the visitor's next door, and the way home ([NSWP-02](02-doors.md)). `https` |
| `main` | The visitor's client's **main place**: `{ "title", "url" }`, the first row of every Travel tab ("Go to Cyberspace"), ahead of the way home ([NSWP-11](11-the-visitors-console.md)). The title is plain text, 1 to 80 characters, with nothing that hides or reorders text; the address is `https` and on the same site as `airlock`. Anything else, or one with no `airlock` to hold it to, is dropped whole: a link can write this field, and must not be able to point a world's first row anywhere else. Where the world is that place already, its first row says so, as a plain line |
| `signer` | Where the visitor's signer is: an `https` address, at most 300 characters. Its `signer/` and `connect/` pages are under it ([NSWP-10](10-identity.md), "Signing from a world"). Said by a client that keeps its signer somewhere other than beside its Airlock. Left out, it is beside the Airlock |
| `look` | The visitor's look, inline ([NSWP-05](05-looks.md)). At most 600 characters |
| `pass` | A pass: the visitor's identity key saying that a session key speaks for them here ([NSWP-10](10-identity.md)) |
| `sessionKey` | The secret half of that session key: a throwaway made for this trip. A pass and its key travel together or not at all; one without the other is dropped |
| `device` | The device grant behind the pass, where a headset's own key made it ([NSWP-10](10-identity.md), "A device's own key"): the identity saying that device key may make passes here. Present only with `pass`; one without a pass is dropped |
| `immersive` | `true` when the visitor left a headset session to make this trip. The world offers the way back into one before anything else ([NSWP-02](02-doors.md)). It says what they were doing, not who they are |
| `home` | `true` when this world is where the visitor starts, and their own client has brought them home ([NSWP-07](07-homes.md)). The world offers the way to their doors, since the way home leads nowhere new |
| `joined` | `true` when the visitor was in a room where they came from and stays among people here. The world joins its **open** room without asking again, tells them so at once, and puts leaving where joining was ([NSWP-02](02-doors.md), "Staying joined"). |
| `mic` | `true` when their microphone was on and they have told their client it may stay on as they travel. Read only with `joined`. The world offers the microphone, one press away beside leaving the room, and says that it is off here. It opens it only on its client's own word in the menu's first word ([NSWP-02](02-doors.md), "Staying joined"), never on this flag. |
| `moving` | `"intense"` when the visitor was moving the intense way where they came from: at a desk, the mouse looks and keys walk; in a headset, they walk and turn smoothly. A world that offers the two ways starts them in it, on the device they arrive on ([NSWP-02](02-doors.md), "How a visitor moves"). Left out, or `"casual"`, means the casual way at a desk. In a headset what they chose is `headset` in `settings`; left out there too, they never chose, and a world starts them its own way (the reference SDK: intense, with a note the first time). A preference, and theirs to change. |
| `form` | `"touch"` or `"desk"`: what the visitor was using a flat screen with where they came from. A world that lays itself out differently for the two starts them the same way, where their device can do both, and works it out for itself otherwise. A preference, and theirs to change by using the other ([NSWP-11](11-the-visitors-console.md)). A headset is `immersive`. |
| `settings` | The visitor's settings where they came from: `sound` (`off`, `effects`, `music`, `voices`, `hum`, `echo`), `text`, `motion`, `wrist`, `turn`, `hand`, `narrow`, `full`, `intense`, `look`, `fov`, `pictures`, `chat`, `pins`, `pinnedItems`, `filesOwnHosts` as `true` only (the stricter choice; a link may turn it on, never off), `unseen` as `true` only (arriving unseen; the same rule, [NSWP-06](06-rooms.md)), and the older `filesAnywhere`, read as `false` only and meaning nothing now. A world starts from them in place of what it remembered. A reader keeps what it knows and is in range and ignores the rest. Preferences ([NSWP-11](11-the-visitors-console.md), "Settings that travel"). |
| `blocked` | The identity keys of people the visitor has blocked: their own client's list, at most 64. The world connects them to nobody on it for this visit, and does not keep it ([NSWP-02](02-doors.md), "Blocks that travel"). A list with anything in it but keys is ignored whole. |
| `avatar` | The `naddr` of a published avatar event |
| `assertion` | An entry assertion, below |
| `receipts` | Up to 8 events proving the visitor paid for entry |

Rules for the client that sends it:

- **Only a site with a manifest gets one.** A site that hasn't adopted the
  protocol gets a plain visit, with nothing added to its address.
- **Everything about the visitor is optional,** and present only if they chose
  it at the Airlock, on this trip. `airlock` and `entry` say nothing about
  them, and `item` only which link they followed: both describe a place, so
  they go to a site with a manifest even when the visitor shares nothing. A
  world reads both as written by a stranger.

Rules for the world that reads it:

- **Scrub it at once.** Read the value, then remove it from the address with
  `history.replaceState`, before loading any third-party script. Otherwise it
  stays in history and every script on the page can read it.
- **Trust none of it unread.** A value longer than 16,384 characters, or not
  JSON, is refused. A field that is malformed is dropped with a warning and
  the rest is kept: a bad `airlock` must not stop a visitor arriving.
- The return address, the main place, the look and the pass are kept for the
  browser tab's session and no longer. A world opened by its own address, with
  no arrival, may offer its home client's main place, as it offers that
  client's Airlock and signer. Arriving again without a pass clears the one
  that was kept. The look is set or cleared only by an arrival from an Airlock
  (one that says `airlock`): each crossing says afresh how the visitor wants to
  be seen, and any other arrival, a reload or a link inside the world leaves the
  look the tab has. Under a client, its own first word rules ([NSWP-05](05-looks.md),
  "Your look goes with you").

### What a page believes of an arrival

An arrival is part of an address, and anyone can write an address. So a page
takes from it what it would take from anyone: which Airlock brought the
visitor (a page sends them home through it, as any client may be a visitor's
way home), their settings, and what they carry, each as held above. It does
not take from it, unchecked, where to sign in or what to call a place. An
arrival's `signer`, the signer beside its `airlock`, and the title of its
`main` are believed only when the address is on a site the page names itself:
its own signer's, its own default Airlock's, or a client it names
(`configure({ trustedClients })` in the reference SDK). Each is checked by
itself: an Airlock the page names is kept while a `signer` beside it on
another site is dropped. A `signer` that isn't believed is dropped, and the
page offers its own; a `main` from an Airlock it doesn't name is not offered
at all; and a page that names no signer, for a visitor nothing it names
brought, offers none and frames nothing. Who the visitor is and how they look,
which a page sends them to their own client to change, are offered only
towards an Airlock on a site the page names, and nothing is said of any other
as the place they set out from. Any Airlock may still be their way home. A client above the page in a frame
is a different thing: it speaks through the port ([NSWP-02](02-doors.md),
"The client has the menu"), whose words are known by their own origin.

## The entry assertion

This is proof for a world's **server**, good for one request. Proof for the
people in a room is a pass ([NSWP-10](10-identity.md)). The reference
client sends neither on arrival: a visitor's pass is made by their signer,
at the world, once they sign in there.

A visitor who chose to arrive as themselves can carry a short-lived signed event:

```json
{
  "kind": 27235,
  "tags": [
    ["u", "https://museum.example/world"],
    ["method", "GET"],
    ["nswp:origin", "https://museum.example"],
    ["nswp:nonce", "<at least 16 characters, random>"],
    ["expiration", "<at most 60 seconds on>"]
  ],
  "content": ""
}
```

It has the shape of a NIP-98 event so existing verifiers can check it.

- It is bound to the destination's **origin** and a random nonce, and expires
  within 60 seconds.
- A world with a **server** rejects a reused event ID and any assertion for
  another origin, then issues its own session. After that it never needs the
  visitor's signer.
- A **static** world can check the signature and show a name, but can't stop a
  replay within the minute. It treats the identity as cosmetic and gates
  nothing on it.
- An anonymous arrival carries no assertion.

**What it gives away, for good.** A signature can't be taken back. An
assertion is transferable proof that this key chose to enter this world at
this time. A client says so in plain words the first time a visitor uses their
main identity.

## In code

```js
import { arrival } from "nswp-sdk";
const { context, warnings } = arrival.read(); // reads, validates and scrubs
arrival.returnAirlock();                       // for this tab
arrival.look();                                // what they chose to wear here
arrival.identity();                            // who they chose to be here, checked, or undefined
addRoomControls(controls, presence, { arrived: context }); // stays joined, and heard, if their client says so
```

A world acts on `joined` and `mic` only from the arrival context its
visitor's client wrote, never from its own address, a link, or anything
another page says. And only for its open room: an invitation to a private
room is a link of its own, and is still asked about.

## Proposed, not built

`room` (joining a room on arrival, [NSWP-06](06-rooms.md)) and `"carry": false`
(asking a world not to draw what the visitor carries) are written in the spec
and are not in the schema or the library. No client yet makes an entry
assertion: the library verifies them, and the vectors cover that. Background
and reasoning: [`spec.md`](../spec.md) §4.3, §4.4.
