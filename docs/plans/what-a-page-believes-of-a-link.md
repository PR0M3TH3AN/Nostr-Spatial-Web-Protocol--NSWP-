# What a page believes of a link

Written 2026-12-04, after kit 0.125.0 went live on all ten sites. Everything below was found and closed on
2026-12-04, in kit 0.124.0 and 0.125.0. It was kept out of the public record until both releases were live. Nothing
here is open on a live site of ours today. A world someone else built on an older kit keeps the older behaviour until
its builder brings in 0.125.0 or newer (`npm run update`).

The backlog entry is `docs/backlog/what-a-page-believes-of-a-link.md`. The protocol says the rule in
`protocol/03-arrival.md`, "What a page believes of an arrival", and `protocol/10-identity.md`, "Where it is, is
the client's to say" and "Checking a pass".

## The one fact behind it

An arrival is the `nswp=` part of the fragment of a world's address. A client's Airlock writes it when it sends a visitor through
a door: which Airlock brought them, their settings, what they carry, and sometimes where they sign in, the client's
main place and a pass. But an address is text. Anyone can write one, put it in a link, and send the link to anyone.
A page that read an arrival could not tell a real Airlock's from a link-maker's.

So the rule, the orchestrator's (rule 11), 2026-12-04:

> nothing a link writes is believed as a sign-in, or shown as a name

A page still takes from a link what it would take from anyone, since any client may be a visitor's way home:

- which Airlock brought the visitor, so Home leads back there;
- their settings;
- what they carry.

What it no longer takes from a link alone is in the four sections below. Each was a separate change, merged and
released the same day.

## The sites a page names

All four changes rest on one test, `namedHere(address)` in the SDK (`index.ts`). An address is believed only when it is
on a site the page names itself:

- its own signer's (`configure({ defaultSigner })`, `"signer"` in `world.json` or `sites.json`);
- its own default Airlock's;
- a site in `configure({ trustedClients: [...] })`. This list is empty unless a page sets it. It is how a page names
  BitLogin's beta or a trial's stand-in client. The page names it, never the link.

A client above the page in a frame is a different thing. It speaks through the port (`protocol/02-doors.md`, "The
client has the menu"), and the port knows each message's origin from the browser, not from anything a page says.

## 1. The sign-in address (NSWP 1082, live in 0.124.0)

**Before.** An arrival could say where to sign in: a `signer` address, or an `airlock` with `/signer/` beside it. A
page believed either, whatever site it was on. It framed that address hidden as its signer, and its "Sign in" press
opened that site's `/connect/` window. A link could name a site of its maker's. The visitor would then press "Sign
in" in one of our worlds and get a window that looked like the world's own sign-in but was someone else's. This was
live on every world of ours through kit 0.123.0.

**Found** while tracing the stranger's walk's stop 12 (a clean template with `"signer": ""` still framed a signer,
beside its own default Airlock, at a 404). That fallback and this were the same code path.

**Now.**

- An arrival's `signer`, and the signer beside its `airlock`, are taken only from a site the page names.
- Each is checked by itself: a named Airlock is kept while a `signer` beside it on another site is dropped.
- A `signer` not believed is dropped, and the page offers its own.
- A page that names no signer, for a visitor nothing it names brought, frames nothing. That was stop 12.
- The window a world opens as its sign-in is always one it named.

**What it cost us: nothing.** BitPortal's Airlock hands `signer: https://bitlogin.network/`, and every world of ours,
the template's default and the playground name BitLogin. BitPortal's room makes its own signer (`useWorldSigner`)
and hands nothing by a link.

**Tried:** `trials/sign-in-address.mjs`. A world opened by a link naming a strange Airlock and signer framed only
`https://bitlogin.network/signer/`. A real mouse press on "Sign in" asked for BitLogin's `/connect/` and nothing of
the other site. Kit tests: `signer-place.test.ts`.

## 2. The main place's name (in NSWP 1082; never live in the open form)

**The risk.** NSWP 1069 had just added `main: { title, url }` to the arrival: the client's main place, the first row of
every Travel tab ("Go to Cyberspace"). It was held to the same site as the arrival's `airlock`, but a link writes
the `airlock` too. So a link could have put "Go to <anything>" first in Travel, leading to its own site.

**Now.** A `main` is offered only from an Airlock on a site the page names. From any other Airlock, no main place is
offered at all. Home from such an Airlock still leads there, and its going card shows the host it leads to, never a
title the link gave.

1069 was merged and not yet released when this was found. The fix went out in the same release, 0.124.0, so the open
form was never live.

## 3. Who the visitor is and how they look (NSWP 1085, live in 0.125.0)

**Before.** "Change how you look", the guest's "Sign in" where no signer is named, and `portal.ask("identity" |
"look")` all sent the visitor to the Airlock that brought them. That Airlock could be a link's. The You tab's note
also named it as "the place you set out from". From 0.124.0 to 0.125.0 the guest's "Sign in" already went only
towards a named Airlock, but the look did not.

**Now.**

- `portal.ask`, `identityHost()`, `figureAction`, and the engine menu's rows (one helper, `whoRows`) act only towards
  an Airlock on a site the page names. For any other, the rows hide and the calls (`signIn()`, `changeLook()` in the
  engine) return false and go nowhere.
- Nothing is said of such an Airlock as the place the visitor set out from.
- The page's own sign-in rows are kept whatever brought the visitor. Hiding the whole block would have taken a
  world's own sign-in away from them.
- Any Airlock is still their way home.

**Tried:** `identity-named.test.ts`, and a no-signer case in `trials/sign-in-address.mjs`.

## 4. The pass, by one gate (NSWP 1089, live in 0.125.0)

A pass is a short signed note that says "this key is here, in this world, until then". It comes with a session key,
which the room signs the visitor's presence with. A pass checks itself (`verifyRoomPass`: its own signature, this
origin, expiry). But anyone can make a key and a pass with it, so a pass that checks out says only that its maker
holds that key.

**Before.** `arrival.identity()` took a pass from the arrival, checked it that way, and kept it for the tab.

- **On a page that names a signer** (every world of ours), the one room join (`presence.ts`, through `byName()`) gave
  the room the pass only while that signer was unlocked and held the pass's own key. So from 0.124.0, a link's pass
  never reached a room of ours. Through 0.123.0 it could, but only together with the first fault: a link naming its
  own signer too, which then claimed to hold the key.
- **On a page that names no signer and is handed none**, the pass was believed as it stood, in the room and the menu.
  None of our live sites was in that state.

**What a link could do where the pass was believed** (traced in the code at main 2e2c8b70):

- **Who the visitor was:** they joined the room as a key the link's maker held, under any name the maker chose, even
  someone else's. Where no signer was named, they were also told "Signed in as <that name>".
- **The session key:** the room took the pass's session key, which the link's maker also held. Each room handshake
  is NIP-44-encrypted between session keys and addressed to one, and a NIP-44 conversation key is the same from either
  side. So the maker could:
  - read the handshakes sent to the visitor's session;
  - read the visitor's own handshakes, whose connection candidates carry their network addresses;
  - answer as that session, racing the visitor, so a peer could connect to the maker instead. Chat, poses, faces and
    voice go over those peer connections.
- **How long:** until the visitor signed in there, a new arrival came, the pass ran out, or the tab closed.
- **Not reachable:** private messages (sealed and opened by the visitor's signer, not the session key), scores,
  saves, the Bag and receipts. All of those go by the signer.

**Now.** `hereAs()` (SDK `ui/identity.ts`) is the one gate, and the room, the menu, an engine's arrival (`who`) and
an item's credit all ask it:

- A pass counts only while a signer the page has is unlocked for this world and holds the pass's own key. That signer
  is one the page names, or one a client's own page holds itself (`useWorldSigner`).
- With no signer, there is no pass. The visitor is a guest, and the room joins with a throwaway session key no link
  knows.
- Our worlds' page and the engine script hand the room `hereAs()`. The template's page does too, since template PR 207,
  and `import.hereAs` has left `scripts/template-parity.json`.

**What it cost us: nothing.** BitPortal's Airlock writes no pass in any arrival on our copy, where the signer is
BitLogin (`sendsPass()` is false whenever a signer is set). A world gets its pass from BitLogin's signer in its own
frame, for a signed-in visitor and for the automatic guest alike. So on our sites the only pass an arrival can carry
is a link's, and the gate believes exactly the passes our signer gives. Visitors are known in rooms under the shell
the same way after 0.125.0 as before.

**What a copy with no signer of its own loses.** A client that sets no signer can hand a pass by its Airlock. A world
on its own no longer believes that pass, so that client's visitors are guests in a world's room and menu until a
signer the world has says who they are. `protocol/10-identity.md`, "What a client does at the Airlock", says so. No
such client exists today. Section 5 is how one would be known at once again.

**Tried:** `pass-gate.test.ts`, 11 tests, among them:

- a pass the page's own signer gave is believed and the room joins with it, for someone signed in and for the
  automatic guest;
- a pass no signer of the page holds is not believed in the room, the engine's `who` or item credit;
- on a page naming a signer, `byName` gives the room nothing for such a pass, signed out or signed in as someone else.

**Left as it is, on purpose.** `look-models.ts` and `item-store.ts` still read the arrival's key, as their default
"viewer". They use it only to choose which relays to ask and to check that a look note is the visitor's own. Nothing
is signed, credited or shown by it.

## 5. Shelved: `vouch` / `vouched`, for a client with no signer of its own

**When to build it.** Only when a client appears that sets no signer of its own and hands passes by its Airlock, and
wants its visitors known at once in the worlds it frames. None exists. Until then it is not built (the
orchestrator, 2026-12-04, after BitPortal read its Airlock and found it writes no pass).

**The shape, settled (rule 11, 2026-12-04).** Under a client that has the menu, a world that holds a checked pass asks
the client whether it vouches for it. Two port words:

- **Up, world to client:** `{ nswp: "menu", vouch: { pass } }`. The pass event only, never its session key. JSON of
  at most 4,000 characters.
- **Down, client to world:** `{ nswp: "menu", vouched: { id, yes } }`, with the pass's `id`.

Why this shape and not the client handing a pass down:

- no secret crosses the port;
- the client makes no new calls to its signer;
- a world can't use it to learn who the visitor is, since the client answers only about a pass already signed by
  that key for this world;
- a link's own pass gets "no", so the visitor stays a guest, as section 4 has it.

**The five points to hold to:**

1. **What "yes" means.** The client vouches only for a pass it would itself hand this world now. All three must hold:
   - the pass checks out for that frame's own origin (`verifyRoomPass`, expiry included);
   - its key is the visitor signed in to the client now;
   - the client is at that moment presenting this visitor to worlds by name.

   The third closes a small oracle: a world that kept someone's unexpired pass from an earlier visit must not be able
   to ask "is this them?" of a visitor the client brought without one. If the client can send a signed-in visitor in
   with no pass (hidden, or a guest by choice), it answers yes only for the very pass id its own Airlock wrote for
   that frame this visit.
2. **No flicker of "guest" then the name.** Where a page holds a checked pass under a client that has the menu, the
   room waits for the answer before it joins, up to a short limit (`MENU_VOUCH_WAIT_MS`, beside `MENU_WAIT_MS`). If no
   answer comes, it joins as a guest, and joins again as the visitor if a yes comes later. The PR says what a visitor
   in the room sees in each case, and what a peer sees.
3. **Held in memory only,** for that page load, never in sessionStorage. A later `vouched` no, or the client's menu
   going away, takes it back, and the room joins again as a guest. A `vouched` for an id the page didn't ask about
   is ignored.
4. **Bounded.**
   - One `vouch` per pass id, and at most `MENU_LIMITS.vouches` (4) a page load; a client ignores more.
   - The word's size is limited like the menu's other words, and it has vectors from `scripts/generate-vectors.ts`.
   - A `vouched` from an origin the page doesn't name is ignored, with a test.
   - The trial's hostile cases: a framed page vouching for a pass of another key (no); for a pass for another origin
     (no); a stand-in client on an unnamed site saying yes (ignored).
5. **The message's origin passed on.** `client-frame.ts` hands `menuHearer` the message's own origin (`e.origin`), so a
   `vouched` is believed only when `namedHere(origin)`. The PR lists what else could now use that origin and doesn't
   yet, so a reviewer can see that nothing else changes by it.

**What is on the branch.** `vouch` (commit 46f3162e, pushed, based on kit 0.124.0 with the pass gate's work-in-progress
under it) has most of the kit's half:

- the words in core `menu.ts`, with `MENU_LIMITS.vouches = 4` and `MENU_VOUCH_WAIT_MS = 600`;
- the origin passed on in `client-frame.ts`, and the asking and answering in `menu-above.ts` and `ui/identity.ts`;
- the room's wait in `room-controls.ts`;
- `port-below.ts`, the client's end, for a client built on the kit;
- `vouch.test.ts`, generator vectors, a paragraph in `protocol/02-doors.md` ("A pass the client vouches for"), and
  `trials/vouch.mjs` with a stand-in client.

**What is left when it is picked up:**

- Bring the branch onto the main of the day. 1089 landed since, so `hereAs()` and the room wiring will conflict.
- Measure the port's round trip in `trials/vouch.mjs` and settle `MENU_VOUCH_WAIT_MS` from it. 600 ms is a starting
  number, not a measured one.
- Write point 2's "what each sees" and point 5's list.
- Write the client's exact ask, with the line numbers of its end of the port. The client is whoever needs it.
- Rule 16's engine steps (rebuild core, `build:engine`, `engine:check`, sorted-line counts) and the whole SDK
  folder, since the room and menu change.

## Written down, not planned

- **C: a pass the signer attests.** A pass would carry a grant signed by a signer the page names: the device field,
  made required and checked against that signer's published key. It would let a visitor be known before their
  signer is unlocked in a world, everywhere and not only under a client. It needs BitLogin to sign grants under a
  published key, and a protocol change (`protocol/10-identity.md`, "A pass from the signer"). It is the owner's to
  decide. Not now.
- **B: a pass believed only from a named Airlock.** Refused: a link can name a trusted Airlock and still carry its own
  pass, so it closes nothing.
