# BitGate for who may sell, who may be paid, and what is shown

- **Asked:** 2026-11-21. Asked who may register to be paid a share, the
  owner answered: "Id like to go with the bitvid model of both a whitelist
  and black list. So early content is curated until all the kinks are
  worked out. We have a project called BitGate that is for this." And:
  "For gated stuff id like to intigrate and even improve the BitGate
  project."
- **Who:** BitGate (its session was started and briefed 2026-11-21; its
  first report is owed).
- **State (2026-12-08):** live in part: the operator's BitGate lists decide which worlds and items BitPortal shows,
  read through BitFeed (BitPortal 310, 325, 336 and 338, merged 2026-12-03/04; `worlds-by-block-list`), and BitUnlock
  asks BitGate about listings under a platform's terms (BitUnlock 37 and 42, merged 2026-12-03). Selling is still
  shut, so nobody is yet allowed or refused a sale by it.
  Earlier state: briefed
- **Decided 2026-12-08** (the orchestrator's recommendation, on the owner's word below): the root of the curated lists is the owner's own published key (the official key), signing rarely and only who the curators are, through his own signer, never a file. The curator is a separate key, also kept in a signer. Publishing the lists is still his word when they are built and tried. The owner, 2026-12-08: "go with your recommendations on everything so long as they are the best options for the user and developer experience. Leave any that i still need to physically test or something."

## What BitGate is

The owner's own project (`PR0M3TH3AN/bitgate` on GitHub; not on this
machine yet): moderation and access control for Nostr apps. It answers
"what may you see, and what may you do" where BitLogin answers "who are
you". Allow and block lists kept as signed Nostr events, and one evaluation
that gives four answers: how something is ranked, whether it is shown,
whether it may be interacted with, and whether it may be transacted with.
It carries no policy of its own: each application supplies one.

## Where it would be asked, as far as anyone has looked

- **BitUnlock:** who may register to sell, who may register to be paid a
  share, whether a listing may be sold. Today: one invitation list.
- **BitPortal and the kit:** which worlds a door or a list shows, and
  which people; today BitPortal has its own blocked list and a curator's
  starter set.
- **BitLogin:** whether a purchase or a tip is offered at all.

## What BitUnlock's session says of itself (2026-11-21, read only, its report)

BitUnlock does not use BitGate anywhere today. (Its folder
`bitunlock-moderation` is not this: it is a second checkout on another
branch, named for an experiment that was dropped.) Where a decision would
be asked in its code:

- **"This key may not sell":** when a key signs up as a seller
  (`src/onboarding-gate.ts`, asked by `POST /v1/tenants`), which today
  reads the operator's key and one invitation list in its database; and
  the suspension check at quote time (`src/api/quote.ts`).
- **"This key may not be paid a share":** payee registration
  (`src/api/payees.ts`), behind the same invitation gate, and the point in
  a quote where the people to pay are resolved.
- **"This listing may not be sold":** when a listing is registered
  (`src/api/product.ts`), and at quote time. There is no operator block on
  one listing today; only its seller can withdraw it.

Two rules its code already keeps, and any design keeps (the orchestrator
agrees, as a matter of design):

- A block stops new sales only. It never stops a paid buyer's unlock,
  refresh or recovery.
- Every such decision is answered from BitUnlock's own database, never by
  asking another service during a quote. BitGate's lists are copied into
  a table it reads.

## BitGate's first report (2026-11-21, its session)

In its repository: [the report](https://github.com/PR0M3TH3AN/bitgate/blob/main/docs/reports/2026-11-21-integration-report.md) and [the answer on lists](https://github.com/PR0M3TH3AN/bitgate/blob/main/docs/reports/2026-11-21-lists-answer.md) (merged at 8396b05). The list shape is specified in [`docs/governance-lists.md`](https://github.com/PR0M3TH3AN/bitgate/blob/main/docs/governance-lists.md) with vectors (merged at 3594470); a follow-up adds a root the reader is given and refuses lists dated in the future.

What it does today: targets are a person, an event or an address; one
evaluation gives four answers (ranking, visibility, interaction,
transaction); a root key, roles and capabilities; lists on kind 30078,
and it reads NIP-32 labels, NIP-56 reports and NIP-51 mutes. Its own
checks pass (914 tests). Nobody has run it against a real relay, and it
has never run in a Worker.

What it lacks, in the order that blocks an integration:

1. **The licence.** GPL-3.0 there, MIT in BitLogin, BitPortal and NSWP.
   It blocks copying its code into any of them. The owner's word.
2. Allow for worlds and listings, not only people ("curated until the
   kinks are worked out" is an allow list of worlds and listings).
3. Reading the lists that already exist: BitPortal's allow list and
   starter set are NSWP-08 kind 30004 sets, which it can't read. Without
   that a curator publishes the same worlds twice, the second list this
   entry forbids.
4. Several named lists under one curator (sellers, payees, starter
   worlds), with an agreed vocabulary written as vectors.
5. Signature checks that fail closed where there is no runtime.
6. A trial end to end against the stand-in relay.
7. A target that is a website (an origin), for "block this website" and a
   tip to a website. Needs a design decision first.

Its proposed way in: shadow first (each project computes BitGate's answer
beside its own list, logs disagreements, enforces nothing); then the
curator's signed lists are filled from the lists that exist, which is a
publish and the owner's word; then each project switches, one at a time,
BitUnlock last.

**The keys, which need the owner:** its recommendation is the owner's own
published key as root, signing one thing rarely (who the curators are),
through the owner's own signer and never a file; and a curator key of its
own, held in a signer too, because a curator who may allow can let a
seller be paid.

## Built in BitGate since (2026-11-21, its session; merged in its repository)

- Lists of worlds (NSWP-08, kind 30004) read as they are, held to NSWP's
  own vectors (its pull request 9). BitPortal's allow list and starter
  set are BitGate input without being published again.
- Named lists for BitUnlock, as vectors (its pull request 10): sellers,
  payees, listings allowed, listings blocked, people blocked; and the
  decisions may-sell, may-be-paid, may-sell-listing. Blocked beats
  allowed; payable is not the same as able to sell. Names given under
  rule 11 (`docs/fleet.md`).
- A required signature check on every path that reads events (its pull
  request 11).
- MIT since its pull request 8, on the owner's word.

Nothing of it is used by BitUnlock, BitPortal or BitLogin yet. Next is
BitGate's own proposal: shadow first, each project computing the answer
beside its own list and logging disagreements.

## The shadow comparison, written down (2026-11-22)

[`docs/shadow-comparison.md`](https://github.com/PR0M3TH3AN/bitgate/blob/main/docs/shadow-comparison.md)
in BitGate's repository (merged at 07e8190): each project computes
BitGate's answer beside its own list and logs one line when they disagree
(the answer, never the subject: no keys, coordinates, names, amounts or
ids), enforces nothing, and never asks a service or relay during a request.
Off by default (`BITGATE_SHADOW`). BitUnlock (may-sell, may-be-paid,
may-sell-listing) and BitPortal (which worlds a shelf shows, from a script,
never in visitors' pages) first; BitLogin not in the first round. A
decision is ready to switch after 14 days on the real lists with no
unexplained disagreement and, for BitUnlock, 20 decisions of each kind.
Switching is the owner's word, one project and one decision at a time.

Waiting on the owner: publishing the lists. The keys are decided (2026-12-08, above): his own key as the root through his signer, a separate curator key in a signer.
Meanwhile BitPortal's script may read public relays read-only (the
orchestrator's answer), and everything else runs on the stand-in relay.

## Done looks like

To be written when briefed. The first piece is a report from a session
that has read BitGate: what it does today, what each of the three projects
would ask it and when, what it lacks for that ("improve"), and what stays
as it is meanwhile. Until then nothing changes: BitUnlock's invitation
list is the whitelist.

## Must not

Put a second, different list of who is allowed in each project.
