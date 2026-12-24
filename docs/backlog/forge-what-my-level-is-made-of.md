# The Forge: what my level is made of (its size, its files, its posts and its doors)

- **Asked:** 2026-12-23, by the owner, in the Forge session: "Do we have a good way of showing the user how large the total
  size of their level is? And how many blossom blobs it's split into? Including Nostr event for forge, the door. And other
  doors it connects to, what the file names and versions are and links to them in bitlogin files or other blossom servers?
  As they build it would be nice to see this info."
- **Who:** the Forge session. BitLogin for opening one file in its Files.
- **State (2026-12-23):** asked. Not started.
- **Related:** [forge-one-press-publish](forge-one-press-publish.md) (its part 2 asked for the size on Blossom on
  2026-12-21), [forge-doors-and-level-transitions](forge-doors-and-level-transitions.md),
  [bitrelay-files-tab](bitrelay-files-tab.md).

## What there is today

- **My Worlds → Check world size** measures on a press, and says it once in a line, in bytes: the public post, the account data
  and the file. It doesn't add up the files on Blossom or count them.
- While publishing, each file's size, hash and place in the list ("3/37") is shown as it is approved, and the names of the servers.
  Afterwards the list is gone.
- The last public post's address can be copied, and a saved version's. Nothing lists the door's event beside them.
- No screen lists the doors in a level and where each one leads.

## Wanted

1. **One line while building:** the level's total size, how many files it is split into, and what the next publish would add.
   Measured off the page after a change has settled, never while a stroke is drawn, and at no cost to the frame rate.
2. **A page for the whole level**, opened from that line:
   - **Totals:** size, files, how it compares with the last published version, and the room left on the person's plan.
   - **Files:** what each one is in words ("Ground, north-east", "Plants and buildings", "List of files"), its size, since which
     version it is unchanged, the servers it is on, **Open** and **Copy link**, and **Show in BitLogin Files**. A file's real name
     is its fingerprint (hash): that is how Blossom works, and why an unchanged piece is never uploaded twice.
   - **Nostr posts:** the level's own post and the door's event, each with its size, date, version and links.
   - **Doors:** each door in the level, the name and address it leads to, which version it opens, and whether that world still
     answers. Doors the maker's other levels have to this one, where they are known.
3. The same list in VR, on the menu's own pages, short first and the details behind a press.

## To find out first

- BitLogin's Files shows only what was saved through its Drive. A level's public files need to be named there, or
  **Show in BitLogin Files** has nothing to open. Ask BitLogin.
- "Still answers" asks a server. Only on opening the page, never while building.
