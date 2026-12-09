# Wavlake in the music tab: search and play any song or album

- **Asked:** 2026-12-09, by the owner, word for word: "For the music tab. I want to enable Wavelake radio as a music
  player. It should be able to search and play any music or albums on https://legacy.wavlake.com/"
- **Who:** the NSWP builder (the kit's music tab, in every world and the template), after VR chat paste and links.
  BitPortal for carrying what is playing through doors, as in [own-music-everywhere](own-music-everywhere.md).
- **State:** building (2026-12-09): the NSWP builder, in the kit's music tab and as an export for a client's menu;
  BitPortal takes the export into its shell after the kit release.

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
