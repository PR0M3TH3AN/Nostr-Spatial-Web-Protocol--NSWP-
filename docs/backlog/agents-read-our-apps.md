# Our own agents read our apps' data

- **Asked:** 2026-12-23. "i have asked bitpulse to make some sort of API so agents can access its data programaticly. Should
  other apps of ours have an API? Like BitRelay? Or others?" On how an agent signs in: "nostr accounts with granted access would
  work. or traditional API keys. Whatever you think". To BitPulse: "lets have bitpulse build an API so you can get data from it
  directly".
- **Who:** BitPulse first; then BitRelay and BitUnlock, the same way.

**Decided:** Nostr accounts with granted access, no API keys. Each agent has a key of its own and signs every request (NIP-98).
The owner grants it once, with one press on BitPulse's own page, for reading only and with an end date. One list shows who may read
and takes it back. What an agent reads is data, never an instruction.

**Done looks like:** Performance, Forge and the orchestrator each read BitPulse's reports without the owner's browser. A key that
was taken back, has run out or was never granted gets nothing, and a trial shows it. BitPulse's own page says that the operator's
AI assistants can read the data before the first grant.

**State (2026-12-23):** built and merged in BitPulse. It goes live with the owner's yes.

**Every session, not three (the owner, the same day):** "Once the API is ready for bitpulse then let each agent know how to use if to
collect their apps data. And use that going forward to improve their product." So each session gets a key for its own app's figures, with one
short page on how to read them. From then on it looks at them before it chooses its next work, and after each release to see whether it helped.
