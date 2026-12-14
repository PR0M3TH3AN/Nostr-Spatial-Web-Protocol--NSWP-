# BitLogin's Allow answered in VR, from a world's press

- **Asked:** 2026-12-09, by the orchestrator, agreed with the BitLogin session: "Today, for an Allow, the kit calls
  signer.want(...) then unlock(), which opens the window and takes the visitor out of VR. 1381's confirm card only
  answers asks the kit put through putToThem." The shape is below, in the orchestrator's words made into steps.
- **Who:** NSWP builder (kit), after arrive-facing-the-room. BitLogin builds its side to the same shape, after its
  storage-access step 1.
- **State:** building. The kit's half is live in kit 0.145.0 (`signer.allowInVr`, `signer.askAllow`, `askWorldSigner`; tests `allow-in-vr.test.ts`). BitLogin's half (VS2) is being built on its branch feat/vs2-allow-in-vr (2026-12-09).
  2026-12-11: the kit's trial, `trials/allow-in-vr.mjs`, does "Done looks like" below in the Grove in a made-up
  headset against a stand-in frame: the world's press, the window where there is no `allowInVr` or it is `refused`, and
  the card, `confirmed` and the next `state`, with the press that asked then done.

## The shape

1. BitLogin's `state` carries `allowInVr: true` to every world.
2. When presenting and the state says so, the kit sends `{ t: "allow", id }` through `putToThem`, from the visitor's
   press, after `want` as today (`signer-ask.ts`, where it now calls `signer.unlock()` through `outOfVr`).
3. The frame answers `confirm` `{ what: "allow", ... }`, which the kit draws with 1381's card (NSWP-10, "The VR way",
   "An Allow"); or `refused` at once, and the kit falls back to `outOfVr` and the window, as today.
4. The visitor's answer goes back as `confirmed` `{ answer, account }`, and the frame answers `state`.

Nothing is sent before the visitor's press.

**Only for worlds whose code is ours** (the orchestrator, 2026-12-09, told to BitLogin): BitLogin says `allowInVr`
only to the bitblocks family's own worlds. The page draws the card and sends the press, so a stranger's page could
forge the answer. A stranger's world gets no `allowInVr` and keeps the window through `outOfVr`, the same rule as the
microphone in strangers' worlds. The kit's side is the same either way.

**Family means both of our domains** (the orchestrator to BitLogin, 2026-12-09): the worlds at bitblocks.network and at
bitportal.network, the owner's own domain and the planned home of all our worlds. Strangers still keep the window.

**What VS2 covers** (BitLogin's reading, agreed by the orchestrator, 2026-12-09):
- Only on a grant the headset already holds from pairing with the phone, for a site or the whole family: a family world
  asking for more than the family's set, or the application's own client asking for its set. A headset with no such
  grant, or with "Step out each time" chosen, never gets `allowInVr`.
- The press widens that grant through BitLogin's worker by exactly the lines the card showed. The frame never restores
  the account's session. Money parts are never widened (VS3a). The phone is told by a note to self, with the take-back.
- A family guest asked for more gets the card too, with the guest as its one account, widening the guest's own grant the
  same way, with no trip to the window.

## The kit's half, and BitLogin's half

The kit's: reading `allowInVr`, sending the ask from the press, drawing the card, the fallback, and the trial. Every
world has it through the kit. BitLogin's: saying `allowInVr`, and answering `{ t: "allow" }` with `confirm` or
`refused`.

## Done looks like

Tested against a stand-in frame:

- `allowInVr` absent: today's path, the window, exactly as now.
- A `refused` answer: the window, at once, as today.
- `confirm`: the card is shown once; `confirmed` goes back with the answer and the account's `n`; the next `state` is
  taken.
- Nothing goes to the frame before the visitor's press.

NSWP-10's "The VR way" says the trigger (marked proposed until both halves are built).
