# Agents: files and pictures in my own Blossom servers

**The owner, 2026-12-22, in the Agents panel:** "And these images do not show up correctly because they are not blossom
linked images. And to share a image I keep getting this error : File sharing needs BitLogin permission. Try Send again.
This should all be seamless and using the Nostr bitlogin blossom servers that account has. And bitrelay should be the
default"

Earlier the same day: "The runner should post them to blossom and link them as private image files in my blossom".

## What is so on 2026-12-22

- Pictures Claude sends go encrypted to blossom.bitblocks.network (BitRelay's) and show by themselves (nswp-agents 287,
  BitPortal 702). A page opened before that keeps the old buttons until it is loaded again.
- Pictures the owner sends go there as well, encrypted, for a day.
- The permission that was asked again and again: mended, live since 21:19 (BitPortal 708).

## To build

1. **An open page takes up a new version** by itself where nothing is lost (branch `bitagents/notice-new-version`).
2. **The account's own servers.** Read the person's server list (kind 10063). BitRelay's Blossom is the default, and is
   used where there is no list. Where they have servers of their own, theirs are used, in their order.
   - Everything stays encrypted before it leaves the device or the computer.
   - Only BitRelay's Blossom promises to delete after a day. On any other server a file stays until it is deleted, so
     the page or the helper has to delete it, or keep it on purpose.
   - The helper signs with its own key, not the owner's. A server that takes only the owner's files refuses it.
3. **Kept in the owner's Files.** Claude's pictures kept as private files in their BitLogin Files, not for a day only.
   This needs BitLogin's Drive (names and keys), so its session's part comes first.
4. **A picture named by its path alone** in a reply shows as a picture too, not as a path.

## Before 2 and 3 are built: a plan of one page

BitLogin and BitRelay are asked first. The measure is that it's seamless for the person. The plan has to settle:

- **Which key signs an upload to the person's own server.** The helper can't hold theirs, and a press each time isn't
  seamless.
- **What is kept, and what goes after a day**, and what takes pictures away when the space is full.
- **What a server sees** of the person, the computer and the picture.
- **What happens when their server refuses**, or can't be reached.
