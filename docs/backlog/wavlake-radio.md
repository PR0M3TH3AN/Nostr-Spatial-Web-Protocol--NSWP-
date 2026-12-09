# Wavlake in the music tab: search and play any song or album

- **Asked:** 2026-12-09, by the owner, word for word: "For the music tab. I want to enable Wavelake radio as a music
  player. It should be able to search and play any music or albums on https://legacy.wavlake.com/"
- **Who:** the NSWP builder (the kit's music tab, in every world and the template), after VR chat paste and links.
  BitPortal for carrying what is playing through doors, as in [own-music-everywhere](own-music-everywhere.md).
- **State:** kit in review (2026-12-09): the Wavlake tab in our worlds, and as an export for a client's menu
  (`nswp-sdk/menu`); BitPortal takes the export into its shell after the kit release, and the template takes it in its
  own PR. Earlier: building, briefed (2026-12-09).

## What it is

Wavlake is a music service built on Nostr and Lightning. Its catalog (artists, albums, tracks) is public, at
legacy.wavlake.com and through its public catalog API. The owner wants it as a source in the music tab, beside the
visitor's own songs.

## The shape

- In the music tab, a Wavlake source: a search box (the kit's VR keyboard in a headset) for artists, albums and songs,
  and results to play. An album plays in order; a song plays alone or adds to the queue.
- It plays through the same player as the visitor's own music: play, pause, next, back, a place in the song, what is
  playing. Heard only by the visitor, like their own music, unless they offer it to the room as the jukebox does today.
- Works at a desk, on a phone and in a headset, the same rows in each (stay in the 3D world: no flat page).
- What is playing keeps playing through a door when own music does (own-music-everywhere's first piece).

## To find out before building

- Wavlake's public API today (search, album and track lookups, the stream addresses), whether the legacy site's catalog
  is what it serves, and its terms for playing streams in another app. Say if anything there limits this.
- The hosts the streams and pictures come from. They go into every world's content rules (media and images). These are
  new hosts in every world, on the owner's own ask.
- Paying artists: Wavlake is built on Lightning. Whether a visitor can boost or zap a track from the tab is a later
  step, and money stays the owner's word; note what it would take, build none of it now.

## Found and decided (2026-12-09)

- Wavlake's catalog is now signed Nostr events on its own relay, wss://relay.wavlake.com (legacy.wavlake.com says
  "Coming soon"): about 743 releases and 1,704 tracks so far, migrated from the old site. The kit reads them all and
  searches artist, album and song in the page.
- Free tracks (about 37%) play whole. Paywalled tracks (1 cent a play from a Wavlake account) play their 40-second
  preview, marked, with the song's Wavlake page to copy. Nothing pays.
- One new host: https://stream.wavlake.com in media-src, on world pages and BitPortal's shell only. The owner, word
  for word: "Yes, allow them" (2026-12-09). The relay is under the `wss:` worlds already allow; no picture host yet.
- Wavlake publishes no terms for other players; asking them in writing is the owner's, if he wants it.

## Later

- Album pictures (storage.googleapis.com/wavlake-images/, path-limited).
- Paying for whole songs, zaps and boosts (the feeds' 90/10 artist/Wavlake split), from the visitor's own wallet.

## Done looks like

- In any of our worlds, a visitor searches "Wavlake" for an artist, opens an album, and it plays in order, with the
  controls, at a desk, on a phone and in a headset.
- The template has it too, and the kit docs, the template's README and the plugin's skills say how a world keeps or
  leaves it out.

## What was found (the NSWP builder, 2026-12-09)

- **legacy.wavlake.com is a "Coming soon" page now**, with no catalog. player.wavlake.com redirects to wavlake.com.
  dev.wavlake.com's API, event and MCP pages are all placeholders, and its publishing guide says the new platform is
  not open to the public yet.
- **The catalog is signed Nostr events on Wavlake's own relay**, `wss://relay.wavlake.com` (strfry; reads open,
  writes only through Wavlake's publishing service; no search): a release is kind 34139 (title, artist, released, its
  tracks in order as `a` tags), a track kind 36787 (title, artist, album, duration, `access_mode`). About 743
  releases and 1,704 tracks on 2026-12-09, their pictures under `wavlake-images/migrated/`: the part of the old
  catalog moved over so far, not all of what legacy.wavlake.com had. The kit reads it all at the first search and
  searches it in the page.
- **Playing.** `https://stream.wavlake.com/v1/audio/<d>` answers with CORS `*` and ranges. A free track (about one in
  three) plays whole. A paywalled one answers 402: a cent a play, paid from a Wavlake account's credits (NIP-98,
  `ledger_debit`). That is money, and not built: those play `?preview=true`, their first 40 seconds, marked so.
- **Terms.** No terms for third-party players are published. The terms at docs.wavlake.com (2023, for the old site)
  forbid reaching the service by automated means or means not provided. The kit scrapes no page: it reads the signed
  events Wavlake serves from its public relay and plays its public stream addresses. Whether Wavlake welcomes a
  third-party player is not said anywhere; asking them (contact@wavlake.com) is the owner's.
- **Hosts in a world's content rules:** `media-src https://stream.wavlake.com`. The relay comes under the `wss:`
  worlds already reach. No pictures are drawn, so no picture host (theirs are on storage.googleapis.com).
- **Boosts and zaps (not built).** Each release's RSS feed (feeds.wavlake.com, Podcasting 2.0) names a Lightning
  keysend split to two Lightning addresses, 90 to the artist and 10 to Wavlake; the Nostr events carry no zap or split
  tags. A boost from the tab would take the visitor's own wallet (NWC or WebLN), the split read from the feed, and the
  visitor's word on each payment. Money is the owner's word.
- **Not yet:** playing on through a door (own-music-everywhere's first piece, not built for the visitor's own songs
  either); album pictures; engines other than our worlds' page (`engine-menu.ts` doesn't call it).

## Later (not built; money is the owner's word)

- **Boosting or zapping an artist from the tab.** What it would take: the visitor's own wallet (NWC or WebLN, never
  a key of ours); the release's split, read from its RSS feed (`podcast:value`, keysend to Lightning addresses, 90 to
  the artist and 10 to Wavlake); an amount the visitor chooses, and their word on each payment, in the headset too.
- **Paying for a whole paywalled song.** A Wavlake account's credits, debited per play with a NIP-98 signature by
  the visitor's own key. It would need the visitor's Wavlake account, and the owner's word.
- **Playing on through a door:** Wavlake in BitPortal's shell, on its own sounds, where it would outlive a door.
- **Album pictures** in the tab: one more host (storage.googleapis.com/wavlake-images/, path-limited) in the rules.
