# An item's files, from where its maker keeps them

The design, before anything is built (the owner, 2026-12-04: "yes design this carfuly. I thought this was already all
done"). Read from the code at main db385f9f (kit 0.126.0), not guessed: each fact says where it lives. Where something
would make a world do less for a visitor to protect their privacy, it is a question for the owner (docs/fleet.md, rule
18), not a decision here.

The decision, in his words: "using files from someone elses computer requires the address of the user. This is a fact
of the internet right? Im not going to host others items. Their worlds can host items they make and anyone on
anyworld if they are allowed should be able to use them".

## 1. What there is today

**How a note names its files.**
- **The tags:** an item's note (kind 37303) names each file by an address and a sha256: `model` (a `.glb`), `thumb`,
  `script`, up to 12 `sound`s and up to 4 `sends` models (core `item.ts` 665-705; read at 773-843).
- **Which addresses are taken (`cleanFile`, `item.ts` 320-330):** `https:` only, no user name or password, at most 300
  characters, and the hash 64 hex characters.
- **What is not checked:** nothing says the address must end with the hash, nor bars a `?query` or a `#fragment`.
  `make-item` writes `https://<host>/<sha256>.glb` every time, but a note signed by hand may name anything.

**Where the bytes are asked for.** One function, in the page, for every engine.
- **`fetchByHashSaying`** (SDK `file-hosts.ts` 169-181) asks a list of addresses one after another, and keeps the
  first answer whose bytes have the hash and are within the file's size.
- **The list (`addressesFor`, 155-159):**
  - each host on the viewer's own file host list (their kind 10063, at most 6), then `FILE_HOSTS`
    (`https://grove.bitblocks.network/items/`, core `file-hosts.ts` 21), each asked for `<host><sha256><ext>`;
  - the note's own address ("the hint") only where it is inside one of those hosts, or where the visitor turned on
    "Load people's files from anywhere".
- **The fetch itself (`fetchWithin`, 140-152):** `credentials: "omit"`, `referrerPolicy: "no-referrer"`,
  `redirect: "error"`, 30 s, refused past the size.
- **Who goes through it:**
  - `item-store.ts` (`file()` 289-309: models, sounds, thumbs, scripts, and what an item sends);
  - `look-models.ts` 79 (people's own avatar models);
  - the engine script (`engine-items.ts` 66-77, through the same store);
  - Godot, which has no fetch of its own and is handed the model's bytes (`nswp.gd` 369).
- **The world's content rules** already let a page reach any https address (`connect-src 'self' blob: https: wss:`,
  `scripts/build-sites.mjs` 281-289). Only the kit's own rule above stops a fetch.

**The 2026-11-22 rule.** Written in `docs/backlog/item-file-hosts.md`, built in 25eac75b the same day ("Item files
fetched only from file hosts the viewer already uses"). It was set by the orchestrator and never put to the owner.

**Before it, and after.**

|  | Before 25eac75b | Since, today |
| --- | --- | --- |
| How a file was asked for | at the note's own address (`item-store.ts` at 25eac75b^, 133-153), with the same fetch options, size cap and hash check | only on the viewer's hosts and the Grove |
| A stranger's item, its file on the stranger's site | drawn, in every world where items were allowed | a wireframe box of its size, with "Kept somewhere you don't load files from" on its card |
| A starter item | drawn | drawn (its file is on the Grove) |

That is what the owner remembers as done: it was, until 2026-11-22.

**The switch.**
- **The row:** "Load people's files from anywhere", under People (`room-controls.ts` 456-471), off unless pressed.
- **Kept:** in this world's own storage only (`nswp:files-anywhere`, `file-hosts.ts` 19-30).
- **How it travels:** only as off (core `settings.ts` 109, 218; `file-hosts.ts` 51-55). Every visitor who has not
  turned it on sends `filesAnywhere: false` onward, so a client or a link can't tell a chosen off from the default.

**What is drawn when a file doesn't come.**
- **In the world:**
  - Three.js: a wireframe box of the item's size (`items.ts` 149-156);
  - the engine script: a plain box (`engine-items.ts` 262);
  - Godot: a see-through box (`nswp_items.gd` 439-452);
  - a hat: not drawn at all (`items.ts` 218-229).
- **On the Bag card:** "Kept somewhere you don't load files from, so it is shown as a plain box. 'Load people's files
  from anywhere', under People, would fetch it." (`bagging.ts` 574). It is said for any failure whose address is off
  the list, a wrong file from a listed host included. A wrong file, or a host that didn't answer, has no words of its
  own; a hat has one line (`items.ts` 224).

**What is kept, and for how long.**
- **Models:** kept in the browser by hash (IndexedDB `nswp-items`, `files`, 32 MB, least recently used goes first, no
  expiry; `item-keep.ts`), and checked against the hash again when read. Sounds, thumbs and scripts are kept only in
  memory, for the page.
- **When nothing came:** asked again after 4 s (`item-store.ts` 191, 295-304).
- **When the wrong file came:** not asked again in that page.
- **When the file is kept elsewhere:** the hash is set aside until the switch changes or the viewer's list arrives
  (311-317).
- **Never asked again in a page:** the engine script (`engine-items.ts` 66-71) and Godot (`nswp_items.gd` 401). And a
  box already in someone's hand isn't redrawn when the switch changes (nothing calls `showHeld` again).

**When a file is first asked for.**
- **Pinned items:** the visitor's own pinned items, as soon as the bar is drawn (`hud.ts` 1655, 1662).
- **The Bag:** tiles of the tab in sight when the menu is open (`bagging.ts` 252-255, `hud.ts` 1639), and the card
  (582); the things offered here (at most 12, 615).
- **The visitor's own item:** when they take it in hand (`presence.ts` 2010-2016); its sounds and what it sends at
  the same moment, and its script if scripts are on (`play.ts` 1296-1301).
- **Someone else's item:** when the room says they hold it (`presence.ts` 1784, `showHeld` 1068-1091), or wear it
  (`showWorn` 1135-1153); in the engine, each frame for whoever is drawn holding something (`engine-items.ts` 236-239).
- **Before the page:** nothing is asked before the world's own page script runs.

## 2. The rule he chose, and what "if they are allowed" means where it is decided

**The rule:** an item's files are asked for at the address its note names, in any world, when the item is allowed
there. Then, as now, the visitor's own hosts and the Grove: a starter item, or anything already on a listed host,
still comes without touching a maker's site.

**Who can stop a file being fetched, and where:**

| Who | How | Where it is decided | Today |
| --- | --- | --- | --- |
| The world | its rule for items (`none`, `allowed`, `play`) and its own lists (`items_only`, `items_refused`) | `itemAllowed` (core `item-lists.ts` 81-92); `mayHold` (`hold.ts` 36-58) before the visitor holds one; `allows()` (`presence.ts` 804) before someone else's is fetched | an item refused here isn't fetched when held, by anyone. **But the Bag fetches a refused item's model for its dimmed tile** (`bagging.ts` 252-255): see question 3. A world's own bodies (`world-play.ts` 140-185) aren't checked: the world chose them |
| The visitor | the stricter choice (section 5) | `addressesFor` | new |
| The visitor's blocks | a blocked person's room messages are dropped and their connection ended | `room.ts` 793, 1086-1087 | their held item is never heard of, so never fetched |
| The visitor's mute of someone's items | stops what those items do | `presence.ts` 2151-2158, `play.ts` 1350 | their held model is still fetched and drawn: see question 6 |
| The operators' block lists (BitGate) | lists of worlds, people, items | **no kit code reads them for items** (`docs/backlog/item-allow-and-block-lists.md` 33-47: BitPortal would) | a framed world under BitPortal's shell doesn't know them: see question 7 |

## 3. The bounds

**Bounds that stay.** Each costs a visitor nothing.

| Bound | Why |
| --- | --- |
| `https` only, no user name or password | an address can't carry a login, or be asked over plain http |
| **Named by its hash:** the path's last part is `<sha256>` and the extension, nothing after `?` or `#` (new: today any https address passes) | the address can name only the file. A maker can't make every visitor's page send a request of their choosing (a query, any path) to a site, the world's own included (the orchestrator's bound on 1111). An address that isn't hash-named is asked nowhere but the hosts, as today. Checked when asked, not when the note is read, so no item now published stops parsing |
| **A public name, on the default port** (new): no IP address (v4 or v6), no `localhost`, no name of one label, nothing ending `.local`, `.localhost`, `.internal`, `.test` or `.home.arpa`, and no port but 443 | anyone can write a note, and with the address asked by default, a note could otherwise make every visitor's browser send a GET to a device on the visitor's own network (`https://192.168.1.1/…/<hash>.glb`, `https://localhost:8443/…`). No bytes would come back to the maker, but the request would be sent. An address that fails is asked nowhere but the hosts, with the "isn't the file's own" card line. Checked when asked, like the hash-named bound |
| No cookies (`credentials: "omit"`), no referrer, no redirect followed | nothing of the visitor's goes with it, and it can't be sent on somewhere else |
| Size: a model 2,000,000 bytes, a sound 150,000, a thumb 200,000, a script 64,000; per item 1 model, 1 thumb, 1 script, 12 sounds, 4 sent models | as now (core `glb.ts` 23-32, `item.ts` 28-29, `play.ts` 331, SDK `item-store.ts` 30-36) |
| Bytes kept only if they hash right | a maker can't change a file once signed |
| The locked box | an item's script runs in a sandboxed frame (`sandbox="allow-scripts"`) under `default-src 'none'`, its worker with `fetch`, `XMLHttpRequest`, `WebSocket` and `importScripts` taken away (core `item-box.ts` 26; SDK `item-box.ts` 46, 78). Its bytes are fetched by the page, never by the box. Nothing in it can reach the network, and that doesn't change |

**The public-name bound, more plainly.**
- **The default port only:** a hash-named file over https has no need of another port, and another port on a public
  host is likelier to be some other service than a file. A maker serving from a bare address or an odd port would
  see their item drawn nowhere but their own world, which https all but rules out already: a certificate is issued to
  a name, almost never to an address.
- **What it doesn't catch:** a public name that its owner points at a private address (DNS rebinding). That is left to
  the browser's own protections for private networks, where it has them (Chrome has been adding them: asking the
  device first, or the visitor). They aren't the kit's, and aren't counted on. It is said here so nobody thinks the
  name check stops it.
- **The world's own site isn't held to it:** a world served from a test name on the builder's own machine still asks
  its own files there (the kit's local serving, `isTryingHost`).

**One more that costs a visitor nothing: the world's name kept from the maker's site.** Recommended; section 4 says
why.
- **How:** files from a maker's site are asked for from a small page of the world's own, framed sandboxed (an opaque
  origin), which hands the bytes back.
- **What it costs:** one more page in each world's build and the template (`file-box.html`, with
  `connect-src https:` and nothing else), and one frame. A world without it, an older kit or another engine, asks
  directly as today.
- **What goes through it, if he says build it:** from an opaque origin, even the world's own site is another site. So
  the page's own site, the hosts on the visitor's list and the Grove are asked directly, as now. Only a maker's site
  that is none of those goes through the box.
- **What the box is handed, and hands back:**
  - It is handed one address that has already passed every bound above, the file's hash, and its size.
  - It asks that one address, with the same fetch options, and hands back the bytes or nothing. The page checks the
    hash, as for any file.
  - It checks the bounds again itself, takes words only from the page that frames it, and asks nothing else. A page
    that frames it can't make it fetch anything the direct path wouldn't.
- **What a maker's site must allow it:** `Access-Control-Allow-Origin: *`. That allows `null` too; a site that names
  allowed origins one by one would have to name `null` as well.

**Bounds that would narrow, so each is a question for the owner (section 10), not built:**
- a cap on how many different sites one room can make a visitor's browser ask (question 1);
- asking for someone else's item only when it is held near, or for a Bag tile only when pressed (question 2).

What there is today, for the questions:
- a room is at most 8 people (`ROOM_LIMITS`), so at most 7 others' held items and hats;
- each item may name up to 19 files, each on any site;
- each file is asked for once a page, by its hash;
- nothing caps fetches in flight or distinct sites.

**What a maker's site must answer with.**
- **The open header:** another world's page can read a file only if the maker's site sends
  `Access-Control-Allow-Origin: *`. Without it the browser refuses the bytes to the page, and the item is a box
  everywhere but the maker's own world.
- **Who sends it already:**
  - A world made from the template sends it for `/items/`: the build writes it in both header files. The orchestrator
    asked the live Tide Clock with a Gallery `Origin`: 200, `access-control-allow-origin: *`.
  - The Grove sends it for every file.
  - A maker on any other host must set it themselves.
- **Whether the page can tell "not allowed to read" from "didn't answer": it can't.**
  - Measured: a site that answers 200 without the header and a site that doesn't answer both fail the page's fetch the
    same way (`TypeError: Failed to fetch`).
  - A second, `no-cors` fetch doesn't tell them apart either: it failed for both. The browser blocks an opaque answer
    for a model file, and the closed site saw only the first request.
  - So the card's one line covers both (section 6).
- **Who tells the maker:**
  - `nswp check` (`npm run check:live`), run in the world's folder, reads the headers itself. It says, for each file
    the world's signed items name, whether it answers, whether it is sent with the open header, and whether it is the
    file signed, and fails if one isn't (stage B, stop 7).
  - `docs/making-an-item.md` step 3 says to run it before publishing. Both are on the branch with stage B's kit stops
    (`stage-b-kit-stops`), not merged yet.

## 4. What a maker's site learns

Measured, not read: two made-up sites on this machine. A page on `world.test` asked for a file on `maker.test` with
the kit's own fetch options, and `maker.test` recorded every header it was sent (Chrome, 2026-12-04).

| Sent to the maker's site | |
| --- | --- |
| The visitor's network address, and the time | yes, for every file asked, once per cache life (a model is kept in the browser until room is needed; anything else for the page, or as long as the maker's own cache headers allow) |
| `Origin` | **yes: `Origin: https://<the world>`.** A browser always names the page's site on a cross-site fetch whose bytes the page reads. So **the maker's site learns which world the visitor is in.** |
| User agent, language | yes (the browser's `User-Agent` and `Accept-Language`) |
| `Sec-Fetch-*` | on an https page, yes: that it is a cross-site `cors` fetch, nothing more. From the fetch standard, not measured: the two made-up sites were served over http |
| `Referer` | no (`no-referrer`: not the world's page, not its path) |
| Cookies | no, neither its own nor the world's |
| Who the visitor is (their key, name, sign-in) | no |
| What else they hold, or who else is in the room | no |

**From a sandboxed page (section 3), measured the same way:** `Origin: null`, and the bytes are still read. Then the
maker's site learns the address, the time, the user agent and the language, and not the world. That is what visiting
the maker's own world would tell them, minus where the visitor is. It is recommended because it costs a visitor
nothing; the owner may say it isn't worth the build.

## 5. The visitor's choice

**The default is the owner's rule:** files come from where their notes say. The stricter way is one row, under People:

> **Only load files from hosts I use: off**
>
> When turned on: "Things people carry are fetched only from the file hosts you already use. Anything kept elsewhere
> is shown as a plain box, and its card says where it is kept."
>
> When turned off: "Things people carry are fetched from where their makers keep them. Each maker's site learns your
> address, and when you were near the thing, as visiting their world would."

**What travels.**
- The stricter way (on) travels with them, as off does today: a new setting, `filesOwnHosts: true`.
- A client or a link can make it stricter, never looser: an arriving `true` is taken, anything else is ignored.
- **The old `filesAnywhere: false` is ignored.** Every visitor who never touched the old row sends it, so it isn't a
  choice anyone made.
- **"Someone who already turned it off keeps it off" can't be told apart.** Off was the default and was never kept, so
  nothing records who chose it. Everyone who hasn't turned the new row on gets the owner's default.
- A visitor who had turned the old row on keeps getting files from anywhere: the same as the new default.

## 6. What is said beside a box

The Bag card says which of these it is, in place of today's one line:

| Why the file didn't come | The card's line |
| --- | --- |
| The world doesn't allow it | "Not allowed here." (as now, `ITEM_REFUSED_WORDS`) |
| The visitor's own choice | "Kept at `<host>`, and you load files only from hosts you use. 'Only load files from hosts I use', under People, turned off would fetch it." |
| The address isn't the file's own (not hash-named), or isn't a public name on the default port | "Its maker named its file at an address that isn't the file's own, so it isn't fetched from there." |
| The maker's site didn't answer, or doesn't let other worlds read it | "Its file didn't come from `<host>` just now. Its site may be down, or may not let other worlds read it." (asked again after a moment, as now). The page can't tell the two apart (section 3), so one line says both |
| The wrong file came | "The file at `<host>` isn't the one its maker signed." |
| Someone the visitor blocked holds it | nothing: they aren't in the visitor's room at all |

Building this needs `item-store` to remember why, by hash, where today it remembers only "set aside". And when the
choice changes, boxes already in hand are drawn again: today nothing redraws them, and the engine script and Godot
never ask again in a page.

## 7. Looks and people's own models

`look-models.ts` asks through the same two calls, so it would follow the turn unless told not to. The owner spoke of
items. **Left on today's rule** (a person's own avatar model only from the viewer's hosts, or with files from
anywhere) until he says, which is question 4. That keeps a narrowing he hasn't decided, and it is on the list of
what is narrowed today (`docs/plans/narrowed-for-privacy.md`), not a new one.

## 8. What it does to the loop

| Where | Today | After |
| --- | --- | --- |
| The stranger's world (The Tide Clock), its own item, its file on its own site | a box (the 1111 finding) | drawn, for every visitor |
| The same item, held in The Gallery (items `allowed`) | a box | drawn; the stranger's site learns the visitor's address and (unless the sandboxed page is built) that they are in The Gallery |
| Under BitPortal's shell | a box | the same as the world beneath: the framed world asks |
| In a headset | a box | drawn, as on a screen |
| With the stricter choice on | a box | a box, with its card saying where it is kept |

**The pages that change:**
- protocol/17-items.md, "Where a file is fetched from": the rule above as the rule, and the old one as the visitor's
  stricter choice;
- `docs/making-an-item.md` step 3: an item is drawn in every world that allows it, from your world's own site; that
  site learns each visitor's address;
- the plugin's `make-an-item`, `make-item`'s printed line, and the template's `items/README.md`;
- `docs/backlog/item-file-hosts.md`: marked overruled by the owner on 2026-12-04, with his words.

**NSWP PR 1111** (a hint on the page's own site always asked) is closed, not folded in: its case is part of this rule,
with the hash-named bound it was sent back for.

## 9. How it is tried

- **Kit tests, one for each bound:**
  - a hash-named hint asked first;
  - a query, a fragment, another file name, `http:` and `user:pw@` not asked anywhere but the hosts;
  - an IP address (v4 and v6), `localhost`, a one-label name, each of `.local`, `.localhost`, `.internal`, `.test` and
    `.home.arpa`, and a port other than 443 not asked anywhere but the hosts, while the world's own test name still
    asks its own files;
  - the sandboxed page, if built: handed an address that fails a bound, it asks nothing; handed a good one, it hands
    back bytes or nothing, and a wrong file is refused by the page;
  - an item refused by the world not fetched when held;
  - the stricter choice: only the hosts, with the right card line;
  - each card line by its cause;
  - the setting: arriving `true` taken, arriving `false` or the old key ignored;
  - boxes in hand redrawn when the choice changes.
- **A trial with two sites, sealed to this machine:**
  - a world and a maker's site, the item's file on the maker's;
  - held in the world, it is drawn, and the maker's site records `Origin: null` (if the sandboxed page is built), no
    cookie and no referrer;
  - with the stricter choice on, a box, and the card's line;
  - the maker's site without the open header: a box, with the card's one line for both causes;
  - on a phone and in the made-up headset.
- **The live look,** after the release, by the orchestrator: The Tide Clock's item, offered and held in its own world,
  is drawn.

## 10. For the owner, each a word

1. **A cap on maker sites per room?** Today nothing caps it: up to 7 others' items, each naming files on up to 19
   sites. A cap would show the items past it as boxes. *No cap* or *cap at N*?
2. **When is someone else's item asked for?** Today: as soon as they hold it in the room. Holding it back until it is
   near, or pressed, would show boxes until then. *As now* or *when near*?
3. **A refused item in your own Bag:** today its picture is fetched for its dimmed tile even where the world refuses
   it. From its maker's site too? *Yes* (pictures as now) or *no* (a letter tile)?
4. **People's own avatar models:** turn them round the same way as items? *Yes* or *not yet*?
5. **Keep the world's name from a maker's site** (the sandboxed page): it costs visitors nothing and costs one small
   page in every world. *Build it* or *not worth it*?
6. **Someone whose items you muted:** their held model is still fetched and drawn. Stop fetching it? *As now* or
   *stop*?
7. **The operators' block lists for items:** no kit world reads them; only BitPortal's shell could. Should a framed
   world be told by its client which items are blocked, so it doesn't fetch them? *Yes* or *not now*?

## 11. The owner's answers, 2026-12-04

Put to him as seven rows with the orchestrator's pick on each. His words: "Take your picks". So:

1. **A cap on maker sites per room:** no cap.
2. **When someone else's item is asked for:** as now, as soon as they hold it in the room.
3. **A refused item's picture in your own Bag:** yes, fetched from its maker's site too; pictures as now.
4. **People's own avatar models:** yes, from where their makers keep them, the same way as items. Section 7's "left
   on today's rule" no longer holds: looks follow the same rule and the same bounds.
5. **The world's name kept from a maker's site:** build it (the sandboxed page, `file-box.html`, in every world's
   build and the template).
6. **Someone whose items you muted:** as now; their held model is still fetched and drawn.
7. **The operators' block lists for items:** yes, as its own piece of work after this one
   (`docs/backlog/item-allow-and-block-lists.md`).

The build may start. It follows this plan with sections 3's additions (the public-name bound, what a maker's site
must answer with, what goes through the sandboxed page).

