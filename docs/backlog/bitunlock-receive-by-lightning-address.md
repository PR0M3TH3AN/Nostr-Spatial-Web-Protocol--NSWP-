# BitUnlock: sellers receive by Lightning address (NWC removed from /connect)

**Asked:** 2026-12-16, by the owner, after his Coinos wallet failed to connect over NWC on bitunlock.network/connect
("NWC get_info relay request failed"; neither his browser nor the Worker got a reply from the wallet). His words: "we
might not want to support NWC for recieving if this is not reliable".

**Decided (orchestrator, for UX):** the connect step leads with "Your Lightning address" (one box, e.g. you@coinos.io).
BitUnlock probes the address on the spot for LUD-21 verify and says in plain words whether it can take and confirm payments.
The Worker already has that path (`src/api/lightning-address.ts`): it stores nothing that can move money, and settlements are
confirmed over HTTPS, not relays. NWC stays as a second option under "Other ways", for wallets without LUD-21. It gets
retries across relays, a slow-first-reply timeout, a NIP-44/NIP-04 fallback, errors that say what to do, and "Try again".

**Why:** an address is public, so a breach leaks nothing spendable (Coinos NWC strings can't drop pay_invoice). It is one
box anyone can fill, and it doesn't depend on a wallet service answering over a relay in time.

**With:** the Bitunlock session, as site PRs, plus any Worker route still missing (a Worker deploy is the owner's word).
Test wallets approved by the owner 2026-12-16 ("Yes, make test wallets"), free accounts only.

**Changed 2026-12-16, later:** after his second Coinos NWC try also failed on the live retry fix (BitUnlock 102: 25 s of
rounds, no reply to his browser or the Worker), the owner said "yeah lets just remove NWC for this. The address should be
the default". So /connect offers only the Lightning address box. Bitcoin Connect and the NWC paste box go, and a wallet
without LUD-21 is told plainly which wallets can confirm payments. The server keeps its NWC code for any existing seller.
Checked the same day: a Cloudflare Worker reaches Coinos's LNURL and verify again (200s). The August note in
production.ts no longer holds, so no gateway routing is needed. LUD-21: Coinos yes, Alby yes, Primal no.

**Done when:** the owner connects his Coinos address on live /connect in one step, and his store shows ready.
