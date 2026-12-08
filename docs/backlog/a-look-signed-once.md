# A look signed once, known in every world

- **Asked:** 2026-12-03, as option (b) of the Docent's phase 3 plan (`docs/plans/docent-figure.md`, "Phase 3: your
  look, in the game", question 1), answered by the orchestrator with the owner's direction: "(a) for now", with (b)
  written down here. The reason is the owner's: one identity known in every world. On 2026-11-23 he said "one account
  and known as the same user across all worlds" and "like i said. BitPortal is one place".
- **Who:** BitLogin (a method that signs a look note, in its own window); NSWP-05 (the text); the NSWP builder (the
  kit's "Your look" saving through it); BitPortal (its store keeping or reading the signed note). A decision of the
  owner's first.
- **State (2026-12-08):** building. The protocol's text is in kit 0.131.0 (NSWP 1181), and BitLogin's side is live on
  bitlogin.network since its release f4b84d3 (BitLogin 102, released by BitLogin 107, 2026-12-07); it is unused until
  the kit sends `look`. The kit's "Your look" saving through BitLogin is not built.
  Earlier state: wanted by the owner, 2026-12-03: "That works for now but yes i like the long term version as well. Keep
  working through the backlog". BitLogin is briefed for a design first (no code, no deploy). Building follows phase 3.

## Why it is wanted

Today a look is kept only on the visitor's device by their client (BitPortal), and reaches a world inline through the
Airlock (NSWP-05, "How a look reaches a world"). So:
- a world opened without BitPortal can't offer "Your look": NSWP-05 says a world never edits a look, since a look a
  world could write would be a mark it could follow a visitor by;
- a signed-in person's look doesn't follow them to another device or another client.

## The way proposed

- The look is an avatar note (kind 37301, `d` `default`), as NSWP-05 already defines it, **signed in BitLogin's own
  window at the visitor's press**. BitLogin shows the colours and choices in words before signing, so no world can slip
  a mark into it.
- Then any world's menu can offer the kit's "Your look" (`addLookEditor` with a store that saves through BitLogin), and
  every world reads the signed note by the visitor's key.
- A guest has no key to sign with: their look stays on the device, as today.

## Must not

- Never let a world sign or change a look without the visitor's own press in BitLogin's window.
- Never publish a look nobody chose: a visitor who never made one goes plain, as today.

## Done looks like

A signed-in visitor changes their look in any world's menu, BitLogin asks once in its own window, and every world they
visit after, on any device, draws them so.
