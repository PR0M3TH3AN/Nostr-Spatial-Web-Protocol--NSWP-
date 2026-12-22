# BitRelay: a Files tab for your Blossom file room

- **Asked:** 2026-12-17, by the owner, after Plus's 1 GB of file room went live: "do we need to add a file manager
  section to bitrelay?" The orchestrator recommended yes.
- **Who:** BitRelay (the account page and the file host).
- **State (2026-12-21):** building in the BitRelay session: its own Files and Drive, drawn by BitRelay on BitLogin's
  Drive API, with no BitLogin frame (the owner, 2026-12-18, below).
  Earlier state (2026-12-17): sent to BitRelay. The Drive inside the page went in with bitrelay #92.

## Wanted

- A **Files** tab on relay.bitblocks.network/account, beside Records and Inbox: every file the key has on
  blossom.bitblocks.network, newest first, with a preview for pictures and video, name or type, size, date, and
  Copy link / Open / Delete (Delete asks first and says it cannot be undone).
- A **Files: X of 1 GB** meter (free allowance, then the plan's room), and what happens when it is full.
- **Upload** (button and drag-and-drop), signed through BitLogin (Blossom's kind 24242 authorisation), with progress
  and the errors-with-context rule.
- A file someone reported or a moderator held says so on its row.
- BitLogin will ask once more to allow the upload and delete signatures; the PR says so.

## One file manager, not two (2026-12-17)

- **Asked next:** "And these same files can be seen and edited in our bitportal/bitlogin files?"
- **What is true today:** BitLogin's Drive (packages/widget/src/drive) already keeps a person's files on Blossom
  servers, private ones sealed (AES-GCM) before upload, with names and folders in an encrypted drive record (kind
  30563). A blob listing on the relay would show those as nameless sealed bytes.
- **So:** BitRelay's Files tab shows **BitLogin's Drive** (BitLogin's panel in its "files" mode, framed in the page
  as the buy panel is), so names, folders and private files appear and are edited the same way everywhere: BitLogin,
  BitPortal (which shows the same panel) and the relay. BitRelay adds only what is its own: the "Files: X of 1 GB"
  meter, blossom.bitblocks.network as a server the Drive uses, and reported/held marks. Public files uploaded by
  other apps, which the Drive does not name, are listed under it as "Other files on this server" by hash, type and
  size, with Open and Delete.
- **Needs from BitLogin:** relay.bitblocks.network allowed to frame the panel in "files" mode (it is "ask" only
  today), and blossom.bitblocks.network offered as a Drive server.

## One Drive everywhere (owner, 2026-12-17)

- **Asked:** "lets unify the bitlogin and bitrelay files thing so we can depict files and folders in a way users will
  expect by adding whatever system on top to display things in a way users would like".
- **Decided:** BitLogin's Drive is the one file system (names, nested folders, private and public), shown the same
  in BitLogin, on the relay's Files tab, and in BitPortal. Blossom stays the store underneath.
- **No second list:** files another app put on a server, which the Drive has no name for, appear inside the Drive in a
  folder "From other apps" (type, size, date, a preview), and can be renamed, moved into folders, made private (a
  sealed copy) or deleted like any other file; moving one adopts it into the Drive's index. The relay's "Other files
  on this server" list goes once the Drive embed is live.
- **Expected behaviour:** breadcrumbs, grid and list views, drag to move, multi-select, search, sort, sizes and
  totals per folder, a share link for public files, a padlock on private ones, the storage meter in the Drive itself.
- **Leaves "Experimental"** only after an end-to-end run against blossom.bitblocks.network (upload, nested folders,
  private open, public link, move, delete, quota full) passes; the Drive has never saved to a real server before.

## Native to BitRelay, with no BitLogin frame (owner, 2026-12-18)

- **Asked:** "i dont like the bitlogin frame around the files... It should be native to bitrelay."
- **So:** BitRelay draws its own Files and Drive. It reads and writes through BitLogin's Drive API, so the files,
  folders and private files stay the same ones BitLogin and BitPortal show. The framed BitLogin panel goes.
- **What stays from above:** one Drive everywhere, Blossom underneath, and BitRelay's own parts (the meter, its file
  host, reported and held marks).

## Asked once, then open (decided 2026-12-22)

"Yes, ask once". The first time somebody opens their files on BitRelay, BitLogin asks "Let BitRelay open your files?". Each person
presses Allow once. The answer is kept with their account, so another device doesn't ask again. Not built yet: it comes with
BitLogin's part that lets a site draw the files itself, and BitRelay's page already has the words for "not yet allowed".
