# Every Nostr event in our apps links to BitRelay for its details (the owner, 2026-12-16)

> "in each of our bitplock apps, if we have a nostr event and the user wants to inspect or see more info about that
> event it should link to it in BitRelay so they can see the details and explore other events. Lets think about
> adding that across all our apps"

## The shape (the orchestrator, the same day)

1. **BitRelay gets public event pages**, readable with no sign-in:
   - `/e/<nevent | note | naddr | hex id>`: the event in words first (who, what kind, when, what it says), then its
     tags, its raw JSON, its signature checked in the page, and which relays have it.
   - `/p/<npub>`: that key's public records, newest first, filterable by kind.
   - Links between them: the author, the events it replies to or names, replies and reactions to it.
   - It reads from BitRelay and from the relays named in the link, in the visitor's browser. Unknown kinds show raw.
   - Nothing private: never a private archive record, never a gift-wrap's contents.
2. **The kit gets one helper**, so every world and app says it the same way:
   - `eventLink(event or id, { relays })` gives the BitRelay page's address, as a `nevent`/`naddr` with relay hints.
   - The kit's own event views (letters, chat, comments, Agents messages, items, places) gain a "Details" row or link.
3. **Each app adds it where it shows an event:**
   - BitPortal (Agents, the room's chat, items);
   - BitLogin (what a world asked it to sign, after signing);
   - BitFeed, BitRoad, Tessera listings and The Forge's spatial comments;
   - COMBATRIG where it shows players' or matches' events.
4. **The address:** links use https://relay.bitblocks.network. Until the owner attaches it at BitRelay's go-live, apps
   build the links but keep them hidden: the staging address is never published.

## Order

BitRelay's pages first (its M4, after M3's rebroadcast), then the kit helper, then each app in its next PR.
