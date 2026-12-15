# Four kit pieces from the COMBATRIG port (Astra's recommendation, 2026-12-14)

- **Asked:** not the owner's ask. Astra's recommendation, 2026-12-14: lessons from the full COMBATRIG port, relayed by
  the orchestrator over the Sessions bridge ("part 3/3 — kit, NSWP and BitPortal. Prioritize reusable acceptance tests
  before new wire formats."). Recorded here deduplicated against this backlog; nothing below is the owner's word until
  the owner says so.
- **Who:** the NSWP builder (the kit and the world template). COMBATRIG itself now belongs to the Worlds session.
- **State:** asked (a recommendation); the order below approved by the orchestrator, 2026-12-14 (the Forge, and any
  part of these about editing a world live or agents editing from outside, is Astra's study). The arch toggle merged
  (NSWP 1627).
  - **Item 1, first piece (merged, NSWP 1635; in the release gate since NSWP 1637):** `trials/game-standard.mjs` runs the standard at a desk, on a phone and in a
    made-up headset against `trials/game-example/game.js` (a reference game) or any world's build (`GAME_DIST`);
    docs/world-owned-interface.md, "Checks". It found three kit faults, fixed with it: the quiet mark opened the
    game's menu where the arch is a toggle; the way back called the game's press (pausing a game that toggles its
    menu); and Escape that put BitPortal's menu away reached the game too.
  - **Item 1, the template's game example (building, against template 270, kit 0.156.0):** the kit-drawn menu, the
    orchestrator's answer of 2026-12-14 ("VR is the point, and the example a builder copies first must work in a
    headset from the first second"): `worldMenu({ name, icon, tabs })` with the game's own rows (pause, start over, a
    Sign in press that opens the kit's own sign-in), drawn by the kit at a desk, on a phone and on the arm. Not the
    reference's page panels, which a headset never shows. The README and RULES keep a game that draws its own menu
    (`press` with `toggle: true`) as the second path.
  - **Item 1, next after it:** teach `trials/game-standard.mjs` a kit-menu game, so `GAME_DIST` runs against the
    template's build: it finds the game by its `worldMenu` tab instead of `data-nswp-game`, and checks the same rows
    (arrival, the summons, the way back, the Sign in press, the arm).
  - **Item 1, still to do:** the rows a browser trial doesn't run yet: a door's arrival (flat and immersive), an invitation and a deep link,
    pointer lock, the microphone's asking, leaving VR, offline play, a host's game going on in a two-player room,
    and the wrist's tilt; and saying when the template's pinned kit drifts.

## The four

1. **The game standard as runnable checks.** Turn `docs/world-owned-interface.md` (with NSWP 1609's toggle) into a
   game example in the template and release checks: the same game interface on a direct visit, a door (flat and
   immersive), an invitation and a reload, on a phone, a desk and in a headset; only the Arch swaps interfaces. Restore
   the exact panel, focus, scroll, pointer, pause reason and controls; no double HUD and no dead input. Test the wrist,
   tilt and rotation, the microphone's asking, leaving VR, offline play, a save screen's Sign in press and a host's
   game going on while they are in the menu. Pin the kit version and say when the template drifts from it.
   - **Already here:** `game-worlds-kit-gaps`, "A public template with a game example, and testing on a real
     headset" (later, no game example yet); the acceptance matrix in `docs/world-owned-interface.md` is written but not
     run by anything.
   - **New:** a template game example and checks that run.
2. **A door preflight, read only.** What a fresh visitor will see at a door, explained: the signed note on the
   relays, the canonical address and any redirect, the listing, the publisher, the XR modes, older revisions, audience
   filters, the panorama's bytes and digest, CORS and shader support, and the preview decision the client actually
   makes. A formal content warning still needs a press even when the picture is fine; that policy stays. Discovery,
   crossing and Home tested apart from an HTTP answer.
   - **Already here:** pieces of it are checked in different places (`npm run check` for a world's own files,
     `door-pictures-own-site-refused`, `door-title-and-world-details`); nothing puts them together from the visitor's
     side.
   - **New:** the whole preflight.
3. **A large-save helper, optional.** Taken from COMBATRIG's `src/portal/saves.ts`: encrypted slots, read back from
   the account only, bounded chunks, the manifest checked last with conflicts said, retries, and a device-only state.
   Tested with a new device, a guest's progress adopted, two updates at once, a relay write that half landed and a
   change of account. A failed read must never become a fresh save over the old one.
   - **Already here:** saves (NSWP-12, `controls-kit.md` "Keeping their progress") for saves that fit one note.
   - **New:** the large-save path, as a helper a game may take.
4. **Being in the room kept apart from joining a match.** Social presence (the kit's room) separate from consent to
   join a game's match, with a two-client fixture for reconnecting, a change of authority, who owns a seat, durable
   Director event ids and outcomes counted exactly once across consecutive contracts. Local AI and the world's rules
   stay authoritative. Seeded comparisons of behaviour and performance. Portable assets tried in closed, gallery and
   participating worlds with issuer, digest and consent checks, stowed and restored; the receiving world owns
   full-size behaviour.
   - **Already here:** `game-worlds-kit-gaps`, "A presence source" (a world's own netcode feeding the kit's room);
     `rooms-start-or-join`; items' issuer and digest checks (`items-quick-and-for-guests`).
   - **New:** the split between room and match, and the two-client fixture.

## Proposed order (the builder's, for the owner or the orchestrator to change)

1. With or right after the arch toggle: **item 1**, since the toggle is what its checks check first, and every other
   piece wants a game example to be tried in.
2. **Item 2**, the door preflight: read only, every world gains from it, and nothing on the wire changes.
3. **Item 3**, the large-save helper: COMBATRIG's code exists to take it from; the Worlds session to be asked first.
4. **Item 4**, room and match apart: the largest, and a design note first, with the Worlds session.

Later, and not the kit's alone: optional campaign entitlements across BitRoad, BitLogin and BitUnlock, kept apart from
ordinary items and world admission (COMBATRIG's `docs/bitportal/10-experiences.md` is a proposal); free play stays
independent. Astra asked for no commerce, release or signing.
