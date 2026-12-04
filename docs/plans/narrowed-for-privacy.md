# Where a world does less for a visitor to protect their privacy, today

Asked by the owner's standing instruction of 2026-12-04 (docs/fleet.md, rule 18): each session was asked to list
every place where function is narrowed for privacy's sake, what a visitor misses because of it, and who decided
it. Nothing here is changed until the owner decides it. Answers still to come are marked.

## Already decided by the owner

- **An item's files come from its maker's own site,** in any world where the item is allowed; no host of ours
  takes copies (2026-12-04; `docs/backlog/a-strangers-item-in-other-worlds.md`). The 2026-11-22 rule (only from
  hosts the visitor uses, `docs/backlog/item-file-hosts.md`) becomes a visitor's own stricter choice. A design
  first, by the NSWP builder.

## Still to come

- The kit, the template and the protocol (the NSWP builder).
- BitPortal.
- BitLogin.
- BitFeed.

## For the owner to decide: BitGate (one)
- **Who reported or muted is hidden by default** (`exposeEvidence`; `packages/core/src/evaluator.js:489`, `redactEvidence` in `packages/core/src/evidence.js:166`; presets in `packages/core/src/presets.js`). When a decision hides or warns, an app gets only counts ("3 trusted reports: 2 spam, 1 nudity"), not the reporters' or muters' keys, on the social `feed` and `profile` and commerce `browse`, `detail`, `checkout` profiles; `playback`, `seller-dashboard` and BitVid compat show them. So an app on those presets can say "hidden: 3 reports" and not "hidden because alice and bob reported it". Reports and mutes are public Nostr events anyway. BitUnlock's vendored copy has the same default. One line per profile to turn on. Its docs' reason: "public surfaces get counts, appeal surfaces get identities".
- Not a narrowing on visitors: other people's private mutes (encrypted to their owner); the shadow-log rule (what operators record); v1 lists have no hidden entries.

## For the owner to decide: nswp-agents (three; all in the owner's lab pages, none in the playground world)
- **A tick-box before a conversation goes to a model or voice service.** OpenRouter refuses to start without it ("Allow remote conversation sharing before enabling OpenRouter", `src/openrouter.ts:300`); the same for JEV (`play.ts`) and ElevenLabs voice and speech-to-text (`voice-selection.ts`, `speak.ts`). Unticked, those agents and voices don't run. `play.ts` already passes `consent: true` in two places.
- **Earlier sessions' conversation reaches a model only by a separate opt-in** (`src/history.ts`, `openrouter.ts` `historyTurns`). Off, an agent doesn't remember earlier sessions.
- **The default character's prompt** (`src/core.ts:185-191`): "Remember what matters to them, but only when they agree" and "Respect the visitor's privacy, consent and the world's rules": can make the model hold back from remembering or asking.
- Not counted (they protect keys): the journal masks keys and tokens; keys held in memory and never stored. In the playground world's own code: nothing held back for privacy.

## For the owner to decide: BitUnlock (three)
- **Sellers see only a shortened buyer key** (first 8 and last 8 characters) in the tenant portal's order list and the operator console (`src/storage/tenant-reporting-store.ts` `buyerPreview`; `admin-reporting-store.ts`). A seller can't tell exactly who bought, look them up or message them. Per-buyer reporting is an open TODO ("privacy-reviewed buyer reporting").
- **Meal art (a Satisfied product) never sends the buyer's photo to the art provider**; the art is made from the text description of the dish (`src/execution/validate-input.ts`, "a privacy property the input schema enforces"). The picture follows the written description, not the photo.
- **Purchase receipts have one public tag (a `d` tag) and their relay copy is wrapped**: nobody but the buyer can see on relays who owns what, so there is no public proof of ownership.
- Not counted (guard money or keys): no keys or ids in logs, refusing private hosts, write-only secrets, prompts never returned. Promised, not built: limited keeping of buyer and product links and expired quotes.
