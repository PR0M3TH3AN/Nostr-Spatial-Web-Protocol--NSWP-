# BitAgents inside other apps

**The rule** ([files-money-and-agents-everywhere](files-money-and-agents-everywhere.md)): BitAgents is a protocol, with one
description and one shared piece of code. This page is the plan for both. The Forge's comments are the first user. Nothing
here is built.

## What there is

- **The messages work without us.** An app and a computer's helper talk in sealed Nostr messages (kind 24140 inside a
  NIP-59 wrap), over any relay. No server of ours, no listening port. A session takes words only from its owner's key.
- **The client's core is already separate.** Asking computers, sending, following a thread and answering is 11 files, about
  3,200 lines, and needs only `@nswp/core`. It is handed the person's signer and list of computers.
- **The panel isn't.** The full workspace (49 files with the core, about 10,600 lines) takes its sign-in straight from
  BitPortal in a few files.
- **The description is out of date and private.** It lives in the helper's repository, and lacks messages the helper
  answers today (steering, backlog, downloads, pictures and more).

## What an app gets

| Piece | What it is | For |
|---|---|---|
| **1. The messages** | A public page in NSWP's `protocol/`, written from the code, with examples a test runs | anybody, in any language |
| **2. The core** | `bitagents`, one package without a screen: computers, threads, send, answer, files | an app that draws its own, as the Forge does for a comment |
| **3. The panel** | The whole workspace, put into a box on the app's page, in the app's colours | an app that wants everything: all functions at once, no copy |

Both packages are built in BitPortal's repository, where the code is, and our apps take them in as they take BitLogin's
client. BitPortal's own pages use the same packages, so no app has an older or smaller BitAgents by design.

## What must be the same in every app

- **One sign-in, one yes.** Whoever is signed in and has allowed BitAgents just presses Send.
  - Today the yes is given to BitPortal, and it covers *all* private messages. An app shouldn't need that.
  - **BitLogin can build "Your agents"** (agreed 2026-12-23, not started). An app gets no general "decrypt". It can write to
    and read from the person's own computers, and nothing else. BitLogin opens each message itself and hands over only
    BitAgents' kind.
  - Files go up by BitLogin's narrower "upload only": one file's hash, a short life, the person's own servers.
  - One yes for all our own apps, by a short list of exact addresses, is the owner's to decide. Other people's apps ask once
    each. The kit's signer has to carry the permission too.
  - BitPortal's present yes stays valid, and adding a computer stays there.
- **One list of computers.** It is sealed in the person's account under BitPortal's name. It gets a neutral one that every
  app reads and none may write: an app that could add a computer could have the person's words sent to it. Both names are
  written for a time: **nobody pairs again.**
- **The same thread everywhere.** An app never keeps a copy of a thread; it asks the computer.
- **The same words** for sent, confirmed, not sent and waiting. They come from the core.

## The first user: a comment in the Forge

1. The person comments at a spot and presses **Send to an agent**. The last used thread is chosen; others show their name,
   computer, and working or waiting.
2. The message carries the words or a sound note, the spot, the lines drawn, a picture (as in chat, gone after seven days)
   and the version of the world.
3. The Forge keeps the thread and the message's id with the comment. The answer that follows that message shows at the same
   spot, and "Open the thread" goes to the whole of it.

Agreed with the Forge on 2026-12-23:

- **One form for every world,** `spatial-comment` version 1, written in the protocol page. The Forge's own `forge-review`
  stays as it is. The form has the words (they may be empty beside a sound note), references to the sealed sound and
  picture, lines and pins, the view, the world (address, name, which app wrote it), its version if it has one, the unit,
  which way is up and what the zero point is, and, if known, the object pointed at.
- **The ids are private.** The Forge keeps them in a list of its own, sealed in the account, by comment id. They are never in
  the comment's record, which can be sent to a reviewer, nor in a published world.
- **Sending twice is safe:** the helper remembers comment ids. That needs a change in the helper; until then the Forge says
  "not confirmed" and the person decides.
- **"Waiting for you"** shows at the spot when an agent asks something back, and "why" comes as a code with words.
- **A change made for a comment:** the agent names the comment's id to the Forge's own tools, which note the version before
  and after. Those tools aren't built. Until then the answer shows with the version it was asked about.

To check in the helper: that an answer can always be matched to the message it answers, also when several wait.

## Order

1. The public description, written from the code, with its examples tested. Needs nobody else.
2. The core as a package; BitPortal uses it itself first, with nothing changed for anyone.
3. The Forge's comments on it. Until "Your agents" is there, the Forge can't send by itself, so BitLogin's answer decides
   when this goes live.
4. The panel as a package; first in the Forge, then BitRelay.
5. A page for other people's apps, with an example of a few lines.

This comes after the same words and threads in every place, BitAgents in the person's own worlds, answering Claude and
stopping a turn (the orchestrator, 2026-12-23).
