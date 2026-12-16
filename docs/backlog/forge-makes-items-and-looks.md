# Items and looks made in the Forge, kept on Blossom

- **Asked:** 2026-12-16, by the owner: "Can add support for items, skins etc able to be created in forge and stored on
  blossom? I'll work with forge to develop a mesh modelling editor". Earlier the same day he asked how Forge worlds
  could carry more detailed models, and whether they should live in the Nostr note.
- **Who:**
  - BitRelay: the file host (blossom.bitblocks.network). The owner said yes to its plan on 2026-12-16, which is M6
    part 1 in bitrelay docs/blossom.md.
  - The kit: making, signing and saving items and looks from a page (NSWP builder).
  - Astra and the owner: the Forge's mesh editor and its make-an-item and make-a-look screens.
  - BitLogin: suggesting the host in a new account's file-server list (kind 10063), with the person's yes.
- **State:** building. On NSWP main: item tag vectors (1834, and for a thing for sale 1844), `makeItem` (1843, with
  a held thing's script), and `signer.look`, `makeLook` and `publishLook` (1857), with two presses (save, then sign)
  until BitLogin's one-press look is live. BitRelay's Blossom is live (2026-12-16) and in `FILE_HOSTS` (1859). Kit
  next: `signer.item` and `publishItem`, at one press. BitLogin's `item` ask and its look with the model's bytes are on
  its beta (its PR 234); they are not yet live at bitlogin.network, where an item ask gets no answer (`unanswered`).
- **Decided (2026-12-16):**
  - Scripted items are in the first version. The owner: "let's go ahead and use scripted items in the first version
    and just finish up whatever you need for that to work." A script runs only as NSWP-17's box allows, and each person
    approves it the first time they use it.
  - Selling an item (`sale`) is the next step after the first version, with its own page in BitLogin.
  - Worn items are in the first version.
  - Each item is asked for every time, at one press that saves its files and signs.

## What exists today

- **Items (NSWP-17)** are live. An item is a signed description that names its files (a GLB model, sounds, a script)
  by address and sha256. Every world fetches the files and keeps them only if the hash matches. Today an item is made
  at a terminal (`nswp make-item`, [making-an-item.md](../making-an-item.md)), and its files are served from a website
  the maker runs.
- **Looks (NSWP-05)**: a person's own model is drawn standing still in every world that allows it, since kit 0.84.0.
  Walking with the model's own clips, other engines and BitPortal's screen for choosing a look are parked
  ([avatars-own-models.md](avatars-own-models.md)).
- **Saving files**: the kit's `signer.saveFile` hands bytes to BitLogin. BitLogin uploads them to the person's own
  Blossom servers (kind 10063) with standard Blossom calls. The Forge already saves world files this way.
- **The Forge** saves a world as a signed note. Anything over about 15 KB goes to at most two Blossom files, terrain
  and studio, capped at 512 KB together (`sites/forge/src/release-codec.ts`).

## What is asked

A maker builds a model in the Forge, in VR or on a flat screen, then:
1. saves it as an item (held, placed, worn) or as their own look;
2. its files go to Blossom through BitLogin;
3. the signed item or look works in every world that allows it, with no website of their own.

Forge worlds then place items and models by hash instead of packing meshes into the world's note. One model is kept
once and shared by every world that uses it.

## The pieces, in order

1. **The file host (BitRelay, M6 part 1).** Before free uploads open, the owner does four steps: turn on R2, create
   the bucket bitblocks-blossom, approve blossom.bitblocks.network, and turn on CSAM scanning. Free room is 25 MB for
   BitLogin accounts and 5 MB for Public ones, with files up to 2 MB.
2. **The kit:**
   - adds blossom.bitblocks.network to `FILE_HOSTS`, worlds' connect-src and the hint checks;
   - a page-side `makeItem` that runs `make-item`'s checks in the browser (the model budget, one box to bump into,
     where it goes) and writes the NSWP-17 description;
   - `publishItem` and `publishLook`, which save the files through `signer.saveFile`, take the Blossom address back as
     the url hint, and have the description signed at the person's press;
   - un-parks looks step 3: walking with a model's own clips. A look made in the Forge needs it to look right in a
     world.
3. **The Forge (Astra, with the owner):** the mesh editor, exporting GLB; make-an-item and make-a-look screens;
   placing items by hash in a world (forge-release/2 lists them, with a HEAD before each upload to skip files already
   there; forge-release/1 keeps loading).
4. **BitLogin:** offers blossom.bitblocks.network in the person's file-server list on first save, with their yes.

## Later steps (decided 2026-12-16, not in the first version)

- **Scripts on placed and worn things.** A kit runs an item's script only while it is in a hand: play.ts starts it on
  holding, and a hat runs nothing of its own (`mayWear`). So `makeItem` takes a script only for a held thing, and
  refuses one on a placed or worn thing rather than let it be published to sit idle (the orchestrator: held only is
  right for the first version). Later: what a placed or worn thing hears about (touched, looked at, worn, taken off),
  and the world's side of running it, each within NSWP-17's box.
- **A script's yes carried with the account.** Today the first-use yes to an item's script (`mayHold`: the first press
  says whose code it is, a second press lets it) is kept by the script's hash on that device only, so a yes on the
  phone isn't one in the headset. Later: kept with the person's account, encrypted as the Forge's inbox save is, so a
  yes on one device is a yes everywhere (the owner's "BitPortal is one place").

- **A page can tell what the signer takes** (asked by Astra, 2026-12-16). Today BitLogin's `state` names no abilities,
  and live BitLogin drops an ask it doesn't know, or a `look` over 4 KB with bytes, without a reply: a page sees only a
  timeout (`publishItem` says `unanswered` after 8 seconds). BitLogin agreed (2026-12-16, for its release after its
  current one; not built yet, and its PR documents the shapes before the kit relies on them):
  - `state` gains `takes`, the ask kinds answered at that address now (e.g. `sign`, `item`, `look`, `look-bytes`,
    `files`, `tip`; a kind closed there is left out), and `most`, the largest message in bytes it reads. The same for
    everyone at that address; no `takes` means an older BitLogin.
  - Then the kit: `signer.takes(...)`; `publishItem` refuses at once with `why: "unsupported"`, and an ask over `most`
    is never sent; `publishLook` uses one press where `look-bytes` is taken and today's three where it isn't.
- **What was saved, on a failure** (Astra, 2026-12-16). `publishLook`, and `publishItem` when built, return the
  addresses of files already saved when a later step fails, so the Studio can show them or offer to delete them.
- **Why a save failed, told to the page** (Astra, 2026-12-16: quota, per-file limit and retry errors). Today a failed
  `saveFile` is `null`: BitLogin tells the person on its own page and gives a world no reason, and no server says its
  limits ahead (BitLogin docs/files.md). BitLogin agreed (2026-12-16, with `takes`) one vocabulary for every ask that
  saves, `file-save`, `item` and `look` alike: `too-large` (a retry won't help), `full` (room or payment), `host`
  (none chosen or answered; a retry may help), `slow` (over the ask limit; retry after a minute), `no` (declined; don't
  ask again unasked). `files` then means the wrong kind only; until then the kit reads it as possibly too large. Then
  the kit passes each on with words, and says which may be retried.
- **Watching a placed piece for revisions:** its own entry, [watch-a-signed-asset.md](watch-a-signed-asset.md).

## Must not

- Let a maker or holder choose which host a viewer's kit asks beyond the listed file hosts
  ([item-file-hosts.md](item-file-hosts.md)). The owner's 2026-12-04 default still holds: an item kept on its maker's
  site is seen everywhere.
- Load any model format other than GLB, or past the kit's decoded-size caps.
- Make anything public without the person's own press.

## Open

- Whether NPCs wear looks the same way, and whether a Forge world's NPCs can wear Forge-made looks.
- Whether a look made in the Forge needs a size limit beyond NSWP-05's (the owner's "size adjustments (within
  limits)", 2026-11-21).
