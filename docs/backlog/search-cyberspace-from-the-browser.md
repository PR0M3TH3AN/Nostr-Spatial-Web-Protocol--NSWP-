# Search Cyberspace from BitBrowser's home page: what was typed arrives as Cyberspace's search

- **Asked:** 2026-12-04, by the owner, in the BitBrowser session, about BitBrowser's home page: "And a search
  bar over it so any site could be searched or you can click, "Search Cyberspace". When you do the user enters
  cyberspace and the search is applied to cyberspace as the search." Again 2026-12-07, after trying the build on
  the headset: "i dont think its default URL is set correctly to go into the cyberspace level when we click
  "enter cyberspace" on the search bar."
- **Who:** BitBrowser (its home page, built); BitPortal (Cyberspace reading the search it is handed).
- **State (2026-12-08):** BitBrowser's half is built: its home page opens
  `https://portal.bitblocks.network/walk/cyberspace/#q=<text>`. BitPortal's half is live (BitPortal 417, fd49460, deployed 2026-12-08; the owner's Quest check 57). Before it:
  Cyberspace doesn't read `#q=` yet, so the visitor lands in Cyberspace with nothing searched. Written in from
  BitBrowser's to-do PR (BitBrowser 23).

## Wanted

- **Cyberspace reads `#q=`** on arrival: the text goes into the search panel's box and the search runs at once,
  so the search hall is lined with what it found, as if typed there. The visitor can change it and search again.
- **The fragment is taken off the address** once read (as an arrival is), so a reload or a shared link doesn't
  search again unasked.
- **Any page may link to it the same way,** not only BitBrowser: a world's own "Search Cyberspace" door or a
  link on a site.
- **"Enter Cyberspace" with nothing typed** lands in Cyberspace as today.

## It must not

Send what was typed anywhere: the search stays on the device, as Cyberspace's own does (`cyberspace`).
