# Agents: files and pictures in my own Blossom servers

**The owner, 2026-12-22, in the Agents panel:** "And these images do not show up correctly because they are not blossom
linked images. And to share a image I keep getting this error : File sharing needs BitLogin permission. Try Send again.
This should all be seamless and using the Nostr bitlogin blossom servers that account has. And bitrelay should be the
default"

Earlier the same day: "The runner should post them to blossom and link them as private image files in my blossom".

## What is so on 2026-12-22

- Pictures Claude sends go encrypted to blossom.bitblocks.network (BitRelay's) and show by themselves (nswp-agents 287,
  BitPortal 702). A page opened before that keeps the old buttons until it is loaded again.
- Pictures the owner sends go there as well, encrypted, for a day, signed with the owner's own key.
- The permission that was asked again and again: mended, live since 21:19 (BitPortal 708).

## To build

1. **An open page takes up a new version** by itself where nothing is lost (branch `bitagents/notice-new-version`).
2. **The account's own servers.** Read the person's server list (kind 10063). BitRelay's Blossom is the default, and is
   used where there is no list. Where they have servers of their own, theirs are used, in their order.
   - Everything stays encrypted before it leaves the device or the computer.
   - Only BitRelay's Blossom promises to delete after a day. On any other server a file stays until it is deleted, so
     the page or the helper has to delete it, or keep it on purpose.
   - Until stage 1 of the plan below, the helper signs with its own key, not the owner's.
3. **Kept in the owner's Files.** Claude's pictures kept as private files in their BitLogin Files, not for a day only.
   This needs BitLogin's Drive (names and keys), so its session's part comes first.
4. **A picture named by its path alone** in a reply shows as a picture too, not as a path.

## The plan (22 December 2026; nothing here is built)

**Decided by the owner,** in the BitRelay session: "The key the user signs in with should be the key used to upload data
to blossom. That is obviously how this should work". So every upload is theirs, Claude's pictures included. The computer's
own key uploads nothing any more, not even when a signature can't be had.

Read in the code of the page, the helper, BitRelay's server and BitLogin; tried nowhere yet. BitLogin and BitRelay have
both checked it, and neither has anything against stage 1.

### How a picture of Claude's goes

1. The page asks the computer for the pictures that come into view, as today.
2. The computer seals them and answers with each sealed file's hash and size. Nothing is uploaded yet.
3. The page writes the upload proof itself (kind 24242: these hashes, this server, five minutes, kept a day), and BitLogin
   signs it with the person's key. It never signs a proof the computer wrote. It signs only for pictures it asked for, from
   a computer the person added, in a thread they have, with a limit on number and size (2 MB a file).
4. The page sends the proof back over the sealed channel. The computer checks it, uploads, and answers as today.

The person's key never leaves BitLogin. It costs one more round trip, so a first look may take about a second longer.
Pictures the person sends already go this way, straight from the page.

### What had to be settled

- **Which key signs:** the person's, always. No press each time: the page already asks BitLogin for this permission when
  somebody first sends a picture. After this it's needed to see Claude's pictures as well, so it belongs in the one yes
  given when Agents is first allowed. Somebody who said yes to less gets one button in place of the first picture.
  Until BitLogin's `askMore` is there, that button opens BitLogin's full window.
- **How wide that yes is:** today it also covers listing and deleting the person's files. BitLogin would rather build a
  narrow one: upload only, one file, one server on the person's list, five minutes. Better, but not needed to start.
- **What stays, and how long:** pictures up to seven days, Claude's and the ones the person sends (the owner, 22 December
  2026: "If not then they should. Like 7 days maybe"). Then they delete themselves. Codex's downloads stay a day: they are
  fetched at once, and one or two of 32 MB would push a week of pictures out. Until BitRelay's server takes seven days, it
  is one day for all. Where people see a picture it says: "Pictures stay for up to 7 days, then they delete themselves."
  Opening the thread later sends the pictures again, if the computer still has them. "Keep" (stage 3) puts one in the person's own Files until they delete it.
- **Room:** it's the person's own now, 25 MB and 100 uploads a day on the free BitLogin plan, shared with all their files.
  Before, each computer had 5 MB and 20 uploads. The page never lists or deletes files under this yes (BitLogin's
  condition, as the yes is wider than it should be). BitRelay answered on 22 December, with the owner's yes to going live:
  chat files get a room of their own, 50 MB and 100 uploads a day for a BitLogin key, apart from the person's own files.
  When it's full, its server lets the oldest chat files go by itself, never one younger than ten minutes. So a file can go
  before its time: a 404 means "ask the computer again". First step: the room, still with one day. Second: seven days.
- **What a server sees:** the person's public key, the size, the time, the end time, which marks it as an agent's file, and
  the site that asked (BitLogin names it in every proof). Also the internet address of the computer that uploads and of the
  browser that looks; BitRelay writes neither down.
  Never the picture, its name or the thread. New: uploads now stand under the person, not under a computer.
- **When it can't be done** (page closed, permission refused, room full, server away): nothing is uploaded. The picture's
  place says why, with one button to try again. No other key and no other server is used silently.

### In this order

1. **Claude's pictures under the person's key**, on BitRelay's Blossom. Helper and page, two PRs. An open older page gets
   "Load this page again to see pictures" from the new helper. BitLogin confirmed that its side works today.
   **Not in this stage: Codex's downloads.** They go up to 32 MB, in pieces of 2 MB, each deleted before the next. Without
   deleting, a large one doesn't fit in 25 MB. They stay under the computer's key until BitLogin's narrow permission is
   there, so until then the owner's rule isn't whole.
2. **The person's own servers.** Their list (kind 10063) in their order; BitRelay's where there is none.
   Other servers may not know the one-day rule, so files would stay there. This stage therefore needs a narrow way to
   delete them first, or the person's choice to keep them. A server's address comes only from the person's own signed list, never from
   the computer. The page's content rules already allow it.
3. **"Keep".** From a press, the picture is sealed again by itself, with a key of its own, and uploaded for good under the
   person's key. (The same sealed bytes can't be held for a day and for good by one key: the server answers 409.) BitLogin
   gets a door that takes one file's name, type, size, hash, server and key, and nothing wider. It is new and needs the
   owner's yes.

### For whoever builds stage 1

- One proof may name several hashes; stop at 50. `X-SHA-256` then goes with the HEAD as well as the PUT.
- The proof must still be valid as each PUT begins. After a 401, ask for a new one.
- A file is at most 2,000,000 bytes after sealing. Each PUT of a new file is one of the day's uploads.
- 25 MB and 100 a day hold only for a key that has claimed the BitLogin allowance; otherwise 5 MB and 20. Show the reason
  the server gives (`X-Reason`), never an assumed one.
- Check that `X-Agent-Retention` on the HEAD's answer is what the proof says (86400, or 604800 once BitRelay takes it)
  before any byte goes, and `expires` after the PUT. Any other number is refused by the server.
- First try a proof signed in the page and sent by another machine against a local copy of BitRelay's server, on the
  desktop. BitRelay's `packages/protocol-tests/interop/agent-files.mjs` is the nearest start.

**Done looks like:** on the live site, a picture Claude sent shows without a press, on BitRelay it stands under the
person's key, and nothing new stands under the computer's.

**Left for the owner, only at stage 3:** keep a picture when they press "Keep" (recommended: 25 MB fills in days
otherwise), or keep all of them.
