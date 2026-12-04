# What a page believes of a link

- **Found:** 2026-12-04, by the NSWP builder, while tracing the stranger's walk's stop 12 (a clean template that names
  no signer still framed one). Not asked by the owner: it is a fault, and the fix only narrows what a page believes.
- **Ruled:** 2026-12-04, by the orchestrator (rule 11), told to the owner, who may overrule the shape later:
  "nothing a link writes is believed as a sign-in, or shown as a name".
- **Who:** the NSWP builder (the kit, all of it). BitPortal, BitLogin and the playground needed nothing: each was read,
  and none hands a sign-in address, a main place or a pass by a link that a page of ours stops believing.
- **State:** **live** for all four parts: kit 0.124.0 (the sign-in address, the main place's name) and kit 0.125.0
  (who and look, the pass), on all ten sites and the template. The fifth part, `vouch` / `vouched`, is
  **shelved** until a client needs it.

The whole account (what was possible before, what each change does, what was tried, and the shelved shape) is in
`docs/plans/what-a-page-believes-of-a-link.md`.

## Why

An arrival is the `nswp=` part of a world's address, which a client's Airlock writes when it sends a visitor through a
door. Anyone can write an address and send it as a link. A page believed what an arrival said about where to sign in,
what the client's main place is called, where to change who you are and how you look, and who you are in a room.

## What was done

| Part | PR | Live | What a page takes from a link now |
| --- | --- | --- | --- |
| The sign-in address | NSWP 1082 | 0.124.0 | A `signer`, or the signer beside an `airlock`, only from a site the page names: its own signer's, its default Airlock's, or `configure({ trustedClients })`. Otherwise its own signer, or nothing framed. |
| The main place's name | NSWP 1082 (on 1069, unreleased) | 0.124.0 | A `main` only from an Airlock on a site the page names; otherwise no main place row. Never live in the open form. |
| Who and look | NSWP 1085 | 0.125.0 | "Change how you look", the guest's "Sign in" and `portal.ask` lead only towards an Airlock on a site the page names. The page's own sign-in stays. |
| The pass | NSWP 1089; template 207 | 0.125.0 | `hereAs()` is the one gate: a pass counts only while a signer the page has is unlocked and holds its key. Otherwise a guest, with a throwaway room key. |

Unchanged: a link still says which Airlock brought the visitor (their way home), their settings and what they carry.
What a framed world takes from its client through the port is unchanged too.

## Done looks like

- A world opened by a link that names someone else's site frames only its own signer, offers no main place from it,
  sends nobody there to change who they are or how they look, and puts nobody in its room under a pass no signer of
  its own holds. Done. The orchestrator looked at it live at 0.125.0: the Gallery, opened by a link naming another
  site, framed only BitLogin's signer, asked nothing of the other site, and showed no "Change how you look" row and no
  main place row, with "Go home" kept. The room's half is tried in kit tests (`pass-gate.test.ts`), not live.
- Visitors under BitPortal's shell are known in rooms exactly as before. Done: BitPortal's Airlock writes no pass on
  our copy, and every world of ours names BitLogin.

## What is left

- **`vouch` / `vouched` (shelved).** For a client with no signer of its own that hands passes by its Airlock, so its
  visitors are known at once in the worlds it frames. No such client exists. The settled shape, the five points and the
  branch (`vouch`, 46f3162e) are in the plan.
- **C, a pass the signer attests,** is the owner's to decide, and needs BitLogin and a protocol change. Written down in
  the plan; not planned.
