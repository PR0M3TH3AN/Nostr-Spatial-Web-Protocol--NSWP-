# BitRelay: a Files tab for your Blossom file room

- **Asked:** 2026-12-17, by the owner, after Plus's 1 GB of file room went live: "do we need to add a file manager
  section to bitrelay?" The orchestrator recommended yes.
- **Who:** BitRelay (the account page and the file host).
- **State (2026-12-17):** sent to BitRelay.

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
