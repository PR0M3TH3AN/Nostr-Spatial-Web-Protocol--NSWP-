# Agents 6: provider keys kept in BitLogin, and spent without a world holding them

- **Asked:** 2026-11-23. The owner handed over a design pack ("NSWP Agent
  Platform, Modular Design Pack", 0.3 draft) and said of it: "This is not a
  priority. Id like for each to be added to the backlog."
- **The owner again, 2026-12-11:** "API driven LLM is something i want in. And keys stored in the bitlogin vault so
  its seamless across worlds." (With `agents-local-first-upgradeable-intelligence`; after BitLogin and the
  visitor's experience work well, by his word the same night.)
- **State:** asked; **wanted soon** (the owner, 2026-11-30, having read
  the agents session's plan for a playground world: "I think we will need
  a AI API key store vault soon in BitLogin for accounts that want to use
  AI tokens for their AI."). It was "not a priority" on 2026-11-23. Not
  briefed: BitLogin is finishing the release that switches on device keys
  and the VR way; a written design comes next after that, no code before
  the design is read.
- **The whole of it:** `ai-keys-and-agents`. The pack is the owner's own, for
  the private repository `PR0M3TH3AN/nswp-agents` (kept there under
  `docs/plans/agent-platform/` by the session that has that repository, since
  2026-11-23). This entry is a
  short account of one piece of it, not a copy.
- **In the pack:** M6, document 06.
- **Whose:** `bitlogin`.
- **Needs first:** agents-5-thinking-deciding-speaking; a security review of its own.

## What it is

A new profile in BitLogin's existing Connection Vault for AI providers, by
category: intelligence, System 1, voice, hearing, other. A screen to add,
rotate and remove them. A world asks for an operation and is granted it for
one site, one agent, some models, a time and a budget; it is never given the
key. The call is made where the world can't reach it: the sign-in address's
own page for a provider that takes calls from a browser, or a service somebody
runs for one that doesn't (a new host resource, the owner's word). A limit
shown on screen isn't called secure unless the provider enforces it too.

## Done looks like

A hostile world can't read or replay a key, widen its grant, swap in a dearer
model or spend past the budget; taking a grant back stops requests; the key is
in no note, log, link or message between pages.


## The order it would be built in (the orchestrator, 2026-11-30)

1. **Keeping keys:** a new profile on the Connection Vault that exists,
   by category (intelligence, System 1, voice, hearing, other); a screen
   to add, rotate and remove one, showing only its last characters. Typed
   on BitLogin's own page on a phone or a flat screen, never in a headset
   and never through a world. Modest work.
2. **Spending one for a world, without the world holding it:** the world
   asks for an operation; BitLogin's own signer page makes the call and
   hands back only the answer, as the VR way's wallet does, with the same
   kind of guard on where it may reach. A grant is for one site, some
   models, a time and a budget. The hard part, with a security review of
   its own.
3. **A ceiling the provider enforces too,** where a provider offers one
   (to be confirmed for each named provider): a limit on screen isn't
   called secure without it.
4. **A provider that takes no calls from a browser** needs a service
   somebody runs: a new host resource, the owner's word. Not in the first
   piece.

What needs none of this: an NPC-only playground (rules, faces and beeps
are free). The vault is what the paid tiers wait on (Cast member,
Companion, voice). A guest account spends nothing before it is secured.
