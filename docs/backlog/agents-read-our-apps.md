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

**State:** briefed; it is built after BitPulse's next release.
